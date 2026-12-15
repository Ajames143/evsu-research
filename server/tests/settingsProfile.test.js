jest.mock('../repositories/settingsRepository', () => ({ updateProfile: jest.fn(), updateFacultyName: jest.fn(), saveOfficerProfile: jest.fn(), saveAccountProfileName: jest.fn(), findPhoto: jest.fn(), findAccountProfile: jest.fn(), setPhoto: jest.fn(), setAccountPhoto: jest.fn() }));
jest.mock('../middleware/auth', () => ({ revokeSessions: jest.fn() }));
jest.mock('../middleware/upload', () => ({ validateMagicBytes: jest.fn() }));
jest.mock('../middleware/photoUpload', () => ({ PHOTO_DIR: '' }));
jest.mock('../infrastructure/fileStore', () => ({ removeFile: jest.fn() }));

const settings = require('../repositories/settingsRepository');
const service = require('../services/settingsService');
const profile = { first_name: 'Maria', last_name: 'Santos' };

beforeEach(() => {
  jest.clearAllMocks();
  settings.updateProfile.mockResolvedValue({ affectedRows: 1 });
});

it('allows legacy profile submissions without updating the assigned campus', async () => {
  await service.updateProfile(12, { ...profile, campus: 'Other campus' });
  const [, sets] = settings.updateProfile.mock.calls[0];
  expect(sets).not.toContain('campus=?');
});

describe('highest degree profile updates', () => {
  it('saves a trimmed degree on the signed-in user profile', async () => {
    await service.updateProfile(12, { ...profile, highest_degree: '  Master of Science  ' });
    const [userId, sets, values] = settings.updateProfile.mock.calls[0];
    expect(userId).toBe(12);
    expect(values[sets.indexOf('highest_degree=?') - 1]).toBe('Master of Science');
  });

  it.each(['', '   ', null])('clears the degree with %p', async highest_degree => {
    await service.updateProfile(12, { ...profile, highest_degree });
    const [, sets, values] = settings.updateProfile.mock.calls[0];
    expect(values[sets.indexOf('highest_degree=?') - 1]).toBeNull();
  });

  it('preserves an existing degree when older clients omit it', async () => {
    await service.updateProfile(12, profile);
    expect(settings.updateProfile.mock.calls[0][1]).not.toContain('highest_degree=?');
  });

  it('rejects values longer than the database column before writing', async () => {
    await expect(service.updateProfile(12, { ...profile, highest_degree: 'x'.repeat(151) }))
      .rejects.toThrow('Highest degree must be 150 characters or less.');
    expect(settings.updateProfile).not.toHaveBeenCalled();
  });

  it.each([42, {}, [], true].map(value => [value]))('rejects non-text values: %p', async highest_degree => {
    await expect(service.updateProfile(12, { ...profile, highest_degree }))
      .rejects.toThrow('Highest degree must be text.');
    expect(settings.updateProfile).not.toHaveBeenCalled();
  });
});

describe('M&E Officer profile updates', () => {
  it('saves the trimmed name on the officer profile when there is no faculty row', async () => {
    settings.updateFacultyName.mockResolvedValue({ affectedRows: 0 });
    await service.updateProfile(7, { first_name: ' Liza ', last_name: ' Cruz ', bio: 'ignored' }, 'monitoring_viewer');
    expect(settings.updateFacultyName).toHaveBeenCalledWith(7, 'Liza', 'Cruz');
    expect(settings.saveOfficerProfile).toHaveBeenCalledWith(7, 'Liza', 'Cruz');
    expect(settings.updateProfile).not.toHaveBeenCalled();
  });

  it('renames the faculty row of an officer drawn from the roster', async () => {
    settings.updateFacultyName.mockResolvedValue({ affectedRows: 1 });
    await service.updateProfile(7, { first_name: 'Liza', last_name: 'Cruz' }, 'monitoring_viewer');
    expect(settings.saveOfficerProfile).not.toHaveBeenCalled();
  });

  it('requires both names', async () => {
    await expect(service.updateProfile(7, { first_name: 'Liza', last_name: ' ' }, 'monitoring_viewer'))
      .rejects.toThrow('First and last name are required.');
    expect(settings.saveOfficerProfile).not.toHaveBeenCalled();
  });
});

describe('account profile (no faculty row: ORME admin, ORME staff)', () => {
  it('saves the trimmed name on account_profiles when no faculty row matched', async () => {
    settings.updateProfile.mockResolvedValue({ affectedRows: 0 });
    await service.updateProfile(46, { first_name: ' Jasten ', last_name: ' Treceñe ' }, 'admin');
    expect(settings.saveAccountProfileName).toHaveBeenCalledWith(46, 'Jasten', 'Treceñe');
  });

  it('leaves account_profiles alone for a user with a faculty row', async () => {
    await service.updateProfile(12, profile, 'faculty');
    expect(settings.saveAccountProfileName).not.toHaveBeenCalled();
  });

  it('stores the photo on account_profiles when there is no faculty row', async () => {
    const { validateMagicBytes } = require('../middleware/upload');
    validateMagicBytes.mockReturnValue(true);
    settings.findPhoto.mockResolvedValue(null);
    settings.findAccountProfile.mockResolvedValue({ photo: null });
    const name = await service.replacePhoto(46, { path: 'x', mimetype: 'image/png', filename: 'admin.png' });
    expect(name).toBe('admin.png');
    expect(settings.setAccountPhoto).toHaveBeenCalledWith(46, 'admin.png');
    expect(settings.setPhoto).not.toHaveBeenCalled();
  });
});
