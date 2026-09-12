/**
 * Three of the EVSU R&D Proposal Submission form's classification sections —
 * Cluster, Priority Agenda and Socioeconomic Objective. (The fourth,
 * Sustainable Development Goal, is no longer rendered here — ProposalCreate
 * and ProposalEdit now render it themselves via the shared SdgAgendaCard,
 * the same agenda -> target -> indicator hide/show component the EVSU
 * In-House Review Submission form uses for its URDEA section.)
 *
 * Shared by ProposalCreate and ProposalEdit so the two can't drift: the same
 * options, the same wording and the same selection rules on both.
 *
 * Cluster and Socioeconomic Objective are single-select (radio buttons) — a paper
 * picks one answer per section. Priority Agenda is multi-select (checkboxes).
 * The selection is carried as an id array for each section.
 * The options themselves come from the admin-editable form_options catalogue
 * via useFormOptions.
 *
 * @param {object}   lists      grouped options, as returned by useFormOptions
 * @param {object}   selection  { cluster_ids, priority_agenda_ids,
 *                                socioeconomic_objective_ids } — arrays of ids
 * @param {function} onChange   (field, nextIds) => void
 */
export default function ClassificationSections({ lists, selection, onChange }) {
  return (
    <>
      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Cluster</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Indicate which cluster your paper belongs to.
        </p>
        <RadioList
          name="cluster"
          options={lists.cluster || []}
          selectedId={(selection.cluster_ids || [])[0]}
          onSelect={id => onChange('cluster_ids', id ? [id] : [])}
          emptyText="No clusters have been configured yet."
        />
      </div>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Priority Agenda</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Indicate which EVSU Priority Agenda your paper belongs to.
        </p>
        <CheckboxList
          name="priorityAgenda"
          options={lists.priority_agenda || []}
          selectedIds={selection.priority_agenda_ids || []}
          onToggle={id => {
            const current = selection.priority_agenda_ids || [];
            const next = current.includes(id)
              ? current.filter(x => x !== id)
              : [...current, id];
            onChange('priority_agenda_ids', next);
          }}
          emptyText="No priority agenda items have been configured yet."
        />
      </div>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Socioeconomic Objective</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Socioeconomic objective that your paper contributed to. *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
        </p>
        <RadioList
          name="socioeconomicObjective"
          options={lists.socioeconomic_objective || []}
          selectedId={(selection.socioeconomic_objective_ids || [])[0]}
          onSelect={id => onChange('socioeconomic_objective_ids', id ? [id] : [])}
          emptyText="No socioeconomic objectives have been configured yet."
        />
      </div>
    </>
  );
}

function CheckboxList({ name, options, selectedIds = [], onToggle, showCode = false, align = 'center', emptyText }) {
  if (!options.length && emptyText) {
    return <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>{emptyText}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: align === 'start' ? 'var(--space-3)' : 'var(--space-2)' }}>
      {options.map(o => {
        const isChecked = selectedIds.includes(o.id);
        return (
          <label key={o.id} style={{ display: 'flex', alignItems: align === 'start' ? 'flex-start' : 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              name={name}
              checked={isChecked}
              onChange={() => onToggle(o.id)}
              style={align === 'start' ? { marginTop: 4, flexShrink: 0 } : { flexShrink: 0 }}
            />
            <span>{showCode && o.code ? `${o.code} ${o.label}` : o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

// `align: 'start'` is for the long wrapping SDG target/indicator text, where
// a vertically centred box drifts away from the first line.
function RadioList({ name, options, selectedId, onSelect, showCode = false, align = 'center', emptyText }) {
  if (!options.length && emptyText) {
    return <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>{emptyText}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: align === 'start' ? 'var(--space-3)' : 'var(--space-2)' }}>
      {options.map(o => (
        <label key={o.id} style={{ display: 'flex', alignItems: align === 'start' ? 'flex-start' : 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
          <input
            type="radio"
            name={name}
            checked={selectedId === o.id}
            onChange={() => onSelect(o.id)}
            onClick={() => { if (selectedId === o.id) onSelect(null); }}
            style={align === 'start' ? { marginTop: 4, flexShrink: 0 } : { flexShrink: 0 }}
          />
          <span>{showCode && o.code ? `${o.code} ${o.label}` : o.label}</span>
        </label>
      ))}
    </div>
  );
}
