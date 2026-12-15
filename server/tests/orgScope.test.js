jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/orgScopeRepository', () => ({
  findFacultyOrg: jest.fn(),
  campusExists:   jest.fn(),
  collegeExists:  jest.fn(),
  colleges:       jest.fn(),
  findDepartment: jest.fn(),
}));

const repo = require('../repositories/orgScopeRepository');
const OrgScopeService = require('../services/orgScopeService');
const { orgScopeOf, orgScopeSql, isScoped } = require('../utils/scope');
const { recordConditions, PROPOSAL_FILTERS } = require('../domain/proposalFilters');

const ADMIN        = { id: 1, role: 'admin' };
const COORD_NONE   = { id: 2, role: 'coordinator' };
const COORD_MAIN   = { id: 3, role: 'coordinator', scope_campus: 'Main' };
const EXEC         = { id: 4, role: 'executive' };
const EXEC_ENG     = { id: 5, role: 'executive', scope_campus: 'Main', scope_college: 'College of Engineering' };

beforeEach(() => jest.clearAllMocks());

describe('orgScopeOf', () => {
  it('leaves admins, staff and unscoped executives university-wide', () => {
    expect(orgScopeOf(ADMIN)).toBeNull();
    expect(orgScopeOf({ role: 'staff', scope_campus: 'Main' })).toBeNull();
    expect(orgScopeOf(EXEC)).toBeNull();
  });

  it('fails closed for a coordinator with no scope', () => {
    expect(orgScopeOf(COORD_NONE)).toEqual({ none: true });
    expect(orgScopeSql(COORD_NONE, 'rp.instructor_id')).toEqual({ sql: '1 = 0', params: [] });
  });

  it('limits by campus and college through the owning faculty', () => {
    const { sql, params } = orgScopeSql(EXEC_ENG, 'p.instructor_id');
    expect(sql).toContain('scope_f.id = p.instructor_id');
    expect(params).toEqual(['Main', 'College of Engineering']);
  });

  it('keeps the executive an oversight role, not a faculty-scoped one', () => {
    expect(isScoped(EXEC)).toBe(false);
  });
});

describe('recordConditions', () => {
  it('adds the scope condition ahead of the filters', () => {
    const { conditions, params } = recordConditions(COORD_MAIN, PROPOSAL_FILTERS, { stage: 'ongoing' });
    expect(conditions[0]).toContain('EXISTS (SELECT 1 FROM faculty scope_f');
    expect(params[0]).toBe('Main');
    expect(params).toContain('ongoing');
  });

  it('adds nothing for an unscoped user', () => {
    const { conditions } = recordConditions(ADMIN, PROPOSAL_FILTERS, {});
    expect(conditions.join(' ')).not.toContain('scope_f');
  });
});

describe('OrgScopeService.covers', () => {
  it('matches a record by its owner\'s campus and college', async () => {
    repo.findFacultyOrg.mockResolvedValue({ id: 7, campus: 'Main', college: 'College of Engineering' });
    expect(await OrgScopeService.covers(EXEC_ENG, 7)).toBe(true);

    repo.findFacultyOrg.mockResolvedValue({ id: 8, campus: 'Main', college: 'College of Education' });
    expect(await OrgScopeService.covers(EXEC_ENG, 8)).toBe(false);
    expect(await OrgScopeService.covers(COORD_MAIN, 8)).toBe(true);
  });

  it('never looks up a record for an unrestricted user, and refuses an unassigned coordinator', async () => {
    expect(await OrgScopeService.covers(ADMIN, 7)).toBe(true);
    expect(repo.findFacultyOrg).not.toHaveBeenCalled();
    await expect(OrgScopeService.assertCovers(COORD_NONE, 7)).rejects.toMatchObject({ status: 403 });
  });
});

describe('OrgScopeService.resolveScope', () => {
  it('validates the scope for coordinators and executives', async () => {
    repo.campusExists.mockResolvedValue(true);
    repo.collegeExists.mockResolvedValue(false);
    expect(await OrgScopeService.resolveScope('coordinator', { scope_campus: 'Main' }))
      .toEqual({ scope_campus: 'Main', scope_college: null, scope_department_id: null });
    await expect(OrgScopeService.resolveScope('executive', { scope_college: 'Nowhere' })).rejects.toMatchObject({ status: 400 });
  });

  it('clears the scope for every other role', async () => {
    expect(await OrgScopeService.resolveScope('faculty', { scope_campus: 'Main' }))
      .toEqual({ scope_campus: null, scope_college: null, scope_department_id: null });
    expect(repo.campusExists).not.toHaveBeenCalled();
  });
});

describe('Department scope (migration 115)', () => {
  const ENGINEERING = { id: 5, name: 'Engineering Department', college: 'College of Engineering', campus: 'Tanauan' };
  const COORD_DEPT = { id: 41, role: 'coordinator', scope_campus: 'Tanauan', scope_college: 'College of Engineering', scope_department_id: 5 };

  beforeEach(() => {
    jest.clearAllMocks();
    repo.campusExists.mockResolvedValue(true);
    repo.collegeExists.mockResolvedValue(true);
    repo.findDepartment.mockResolvedValue(ENGINEERING);
  });

  it('saves a department and fills a blank college from it', async () => {
    expect(await OrgScopeService.resolveScope('coordinator', { scope_campus: 'Tanauan', scope_department_id: '5' }))
      .toEqual({ scope_campus: 'Tanauan', scope_college: 'College of Engineering', scope_department_id: 5 });
  });

  it('refuses a department outside the chosen college or campus, or one that does not exist', async () => {
    await expect(OrgScopeService.resolveScope('coordinator', { scope_college: 'College of Education', scope_department_id: 5 }))
      .rejects.toMatchObject({ status: 400 });
    await expect(OrgScopeService.resolveScope('coordinator', { scope_campus: 'Main', scope_department_id: 5 }))
      .rejects.toMatchObject({ status: 400 });
    repo.findDepartment.mockResolvedValue(null);
    await expect(OrgScopeService.resolveScope('coordinator', { scope_department_id: 99 }))
      .rejects.toMatchObject({ status: 400 });
  });

  it('keeps a blank department as the whole campus/college', async () => {
    expect(await OrgScopeService.resolveScope('coordinator', { scope_college: 'College of Engineering', scope_department_id: '' }))
      .toEqual({ scope_campus: null, scope_college: 'College of Engineering', scope_department_id: null });
    expect(repo.findDepartment).not.toHaveBeenCalled();
  });

  it('covers only records from that department', async () => {
    repo.findFacultyOrg.mockResolvedValue({ id: 60, campus: 'Tanauan', college: 'College of Engineering', department_id: 5 });
    expect(await OrgScopeService.covers(COORD_DEPT, 60)).toBe(true);
    repo.findFacultyOrg.mockResolvedValue({ id: 61, campus: 'Tanauan', college: 'College of Engineering', department_id: 6 });
    expect(await OrgScopeService.covers(COORD_DEPT, 61)).toBe(false);
  });

  it('narrows list queries to the department', () => {
    expect(orgScopeOf(COORD_DEPT)).toEqual({ campus: 'Tanauan', college: 'College of Engineering', departmentId: 5 });
    const { sql, params } = orgScopeSql(COORD_DEPT, 'rp.instructor_id');
    expect(sql).toContain('scope_f.department_id = ?');
    expect(params).toEqual(['Tanauan', 'College of Engineering', 5]);
  });
});
