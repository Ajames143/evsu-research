import { toggleSelection } from '../../hooks/useFormOptions.js';

/**
 * The four classification sections of the EVSU R&D Proposal Submission form —
 * Sustainable Development Goal (Goal -> Target -> Indicator), Cluster,
 * Priority Agenda and Socioeconomic Objective.
 *
 * Shared by ProposalCreate and ProposalEdit so the two can't drift: the same
 * options, the same wording and the same selection rules on both.
 *
 * Every section is multi-select — a paper that genuinely spans two clusters
 * or contributes to two SDGs can now say so, where the old radio groups
 * forced a single answer. The options themselves come from the
 * admin-editable form_options catalogue via useFormOptions.
 *
 * @param {object}   lists      grouped options, as returned by useFormOptions
 * @param {object}   selection  { sdg_goal_ids, sdg_target_ids,
 *                                sdg_indicator_ids, cluster_ids,
 *                                priority_agenda_ids,
 *                                socioeconomic_objective_ids } — arrays of ids
 * @param {function} onChange   (field, nextIds) => void
 */
export default function ClassificationSections({ lists, selection, onChange }) {
  const goals      = lists.sdg_goal || [];
  const targets    = lists.sdg_target || [];
  const indicators = lists.sdg_indicator || [];

  const selectedGoalIds      = selection.sdg_goal_ids || [];
  const selectedTargetIds    = selection.sdg_target_ids || [];
  const selectedIndicatorIds = selection.sdg_indicator_ids || [];

  // Unticking a goal has to take its targets — and their indicators — with
  // it, otherwise the proposal would keep a target whose goal it no longer
  // claims and nothing on screen would show it. Same one level down.
  const toggleGoal = (goalId) => {
    const nextGoals = toggleSelection(selectedGoalIds, goalId);
    onChange('sdg_goal_ids', nextGoals);
    if (nextGoals.includes(goalId)) return;

    const orphanedTargets = targets.filter(t => t.parent_id === goalId).map(t => t.id);
    const nextTargets = selectedTargetIds.filter(id => !orphanedTargets.includes(id));
    onChange('sdg_target_ids', nextTargets);
    onChange('sdg_indicator_ids', selectedIndicatorIds.filter(
      id => !indicators.some(i => i.id === id && orphanedTargets.includes(i.parent_id))
    ));
  };

  const toggleTarget = (targetId) => {
    const nextTargets = toggleSelection(selectedTargetIds, targetId);
    onChange('sdg_target_ids', nextTargets);
    if (nextTargets.includes(targetId)) return;
    onChange('sdg_indicator_ids', selectedIndicatorIds.filter(
      id => !indicators.some(i => i.id === id && i.parent_id === targetId)
    ));
  };

  const selectedGoals = goals.filter(g => selectedGoalIds.includes(g.id));

  return (
    <>
      {/* Sustainable Development Goal — Goal -> Target -> Indicator, each
            level a checkbox list, each level revealed by the one above. */}
      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Sustainable Development Goal</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Tick every goal your paper contributes to.
        </p>
        <CheckboxList
          options={goals}
          selectedIds={selectedGoalIds}
          onToggle={toggleGoal}
          emptyText="No Sustainable Development Goals have been configured yet."
        />

        {selectedGoals.map(goal => {
          const goalTargets = targets.filter(t => t.parent_id === goal.id);
          return (
            <div key={goal.id} style={{ marginTop: 'var(--space-5)', paddingTop: 'var(--space-5)', borderTop: '1px solid var(--border-color-subtle)' }}>
              <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                SDG {goal.code} {goal.label} — Description
              </h4>
              {goalTargets.length === 0 ? (
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  Target and indicator options for SDG {goal.code} aren't available yet.
                </p>
              ) : (
                <>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                    Tick every target that fits your paper.
                  </p>
                  <CheckboxList
                    options={goalTargets}
                    selectedIds={selectedTargetIds}
                    onToggle={toggleTarget}
                    showCode
                    align="start"
                  />

                  {goalTargets.filter(t => selectedTargetIds.includes(t.id)).map(target => {
                    const targetIndicators = indicators.filter(i => i.parent_id === target.id);
                    return (
                      <div key={target.id} style={{ marginTop: 'var(--space-4)', paddingLeft: 'var(--space-4)', borderLeft: '2px solid var(--border-color-subtle)' }}>
                        <h5 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
                          SDG {goal.code} {goal.label} — Indicator ({target.code})
                        </h5>
                        {targetIndicators.length === 0 ? (
                          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            Indicator options for target {target.code} aren't available yet.
                          </p>
                        ) : (
                          <CheckboxList
                            options={targetIndicators}
                            selectedIds={selectedIndicatorIds}
                            onToggle={id => onChange('sdg_indicator_ids', toggleSelection(selectedIndicatorIds, id))}
                            showCode
                            align="start"
                          />
                        )}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Cluster</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Indicate which cluster(s) your paper belongs to.
        </p>
        <CheckboxList
          options={lists.cluster || []}
          selectedIds={selection.cluster_ids || []}
          onToggle={id => onChange('cluster_ids', toggleSelection(selection.cluster_ids || [], id))}
          emptyText="No clusters have been configured yet."
        />
      </div>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Priority Agenda</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Indicate which EVSU Priority Agenda your paper belongs to.
        </p>
        <CheckboxList
          options={lists.priority_agenda || []}
          selectedIds={selection.priority_agenda_ids || []}
          onToggle={id => onChange('priority_agenda_ids', toggleSelection(selection.priority_agenda_ids || [], id))}
          emptyText="No priority agenda items have been configured yet."
        />
      </div>

      <div className="card" style={{ padding: 'var(--space-6)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Socioeconomic Objective</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
          Socioeconomic objective(s) that your paper contributed to. *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
        </p>
        <CheckboxList
          options={lists.socioeconomic_objective || []}
          selectedIds={selection.socioeconomic_objective_ids || []}
          onToggle={id => onChange('socioeconomic_objective_ids', toggleSelection(selection.socioeconomic_objective_ids || [], id))}
          emptyText="No socioeconomic objectives have been configured yet."
        />
      </div>
    </>
  );
}

// `align: 'start'` is for the long wrapping SDG target/indicator text, where
// a vertically centred box drifts away from the first line.
function CheckboxList({ options, selectedIds, onToggle, showCode = false, align = 'center', emptyText }) {
  if (!options.length && emptyText) {
    return <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>{emptyText}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: align === 'start' ? 'var(--space-3)' : 'var(--space-2)' }}>
      {options.map(o => (
        <label key={o.id} style={{ display: 'flex', alignItems: align === 'start' ? 'flex-start' : 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={selectedIds.includes(o.id)}
            onChange={() => onToggle(o.id)}
            style={align === 'start' ? { marginTop: 4, flexShrink: 0 } : { flexShrink: 0 }}
          />
          <span>{showCode && o.code ? `${o.code} ${o.label}` : o.label}</span>
        </label>
      ))}
    </div>
  );
}
