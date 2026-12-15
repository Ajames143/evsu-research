/**
 * Campus and Department dropdowns for a research list.
 *
 * Options come from the rows already loaded (`records`, each carrying `campus`
 * and `department`), so only places that actually have research are offered.
 * Department options narrow to the chosen campus; picking a campus that has no
 * research in the chosen department clears the department.
 */
const selectStyle = {
  paddingLeft: 32, paddingRight: 36, fontSize: '0.82rem', borderRadius: 'var(--radius-full, 9999px)',
};
const iconStyle = {
  position: 'absolute', left: 11, color: 'var(--text-muted)', pointerEvents: 'none', fontSize: '0.78rem',
};

const sortedUnique = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export default function CampusDepartmentFilter({ records = [], campus, department, onCampusChange, onDepartmentChange }) {
  const campuses = sortedUnique(records.map(r => r.campus));
  const inCampus = campus === 'all' ? records : records.filter(r => r.campus === campus);
  const departments = sortedUnique(inCampus.map(r => r.department));

  const changeCampus = (next) => {
    onCampusChange(next);
    if (department !== 'all' && next !== 'all' &&
        !records.some(r => r.campus === next && r.department === department)) {
      onDepartmentChange('all');
    }
  };

  return (
    <>
      <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
        <span className="sr-only">Campus</span>
        <i className="fas fa-building-columns" aria-hidden="true" style={iconStyle} />
        <select
          className="form-select registry-filter__select"
          aria-label="Campus"
          value={campus}
          onChange={event => changeCampus(event.target.value)}
          style={{ ...selectStyle, width: 170, minWidth: 170 }}
        >
          <option value="all">All Campuses</option>
          {campuses.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
        <span className="sr-only">Department</span>
        <i className="fas fa-sitemap" aria-hidden="true" style={iconStyle} />
        <select
          className="form-select registry-filter__select"
          aria-label="Department"
          value={department}
          onChange={event => onDepartmentChange(event.target.value)}
          style={{ ...selectStyle, width: 240, minWidth: 240 }}
        >
          <option value="all">All Departments</option>
          {departments.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
    </>
  );
}
