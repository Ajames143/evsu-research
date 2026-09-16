import api from './axios';

/**
 * Campuses and schools (migration 069) — the lists that used to be the
 * hard-coded CAMPUS_OPTIONS / SCHOOL_OPTIONS arrays in utils/constants.js.
 *
 * Reads are open to any authenticated user because every campus/school
 * dropdown in the app needs them; the writes here are admin-only server-side.
 * `includeInactive` is what System Configuration uses to show retired units so
 * they can be re-enabled — the plain read returns only what forms may offer.
 */
function resource(path) {
  return {
    list: (includeInactive = false) => api.get(includeInactive ? `${path}?all=1` : path),
    create: (form) => api.post(path, form),
    update: (id, form) => api.put(`${path}/${id}`, form),
    toggleActive: (unit) => api.patch(`${path}/${unit.id}/toggle`, { is_active: unit.is_active ? 0 : 1 }),
    remove: (id) => api.delete(`${path}/${id}`),
  };
}

export const campusesApi = resource('/campuses');
export const schoolsApi  = resource('/schools');
export const programsApi = resource('/programs');

/** The resources keyed by the `kind` OrgUnitManager is given. */
export const orgUnitApis = { campus: campusesApi, school: schoolsApi, program: programsApi };

export default orgUnitApis;
