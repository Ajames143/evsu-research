import { SDG_AGENDAS } from '../../utils/sdgCatalog.js';

const CARD_STYLE = { padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' };
const HEADER_STYLE = { fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' };
const OPTIONS_STYLE = { display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' };
const OPTION_STYLE = { display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' };
const RADIO_STYLE = { marginTop: '3px' };

const CHOOSE_ONE_HINT = '(Choose 1 that fit best your Paper)';

const SDG_GOAL_VISUALS = {
  'No Poverty':                            { number: 1,  color: '#e5243b', icon: 'fa-hand-holding-heart' },
  'Zero Hunger':                           { number: 2,  color: '#dda63a', icon: 'fa-bowl-food' },
  'Good Health and Well-being':            { number: 3,  color: '#4c9f38', icon: 'fa-heart-pulse' },
  'Quality Education':                     { number: 4,  color: '#c5192d', icon: 'fa-graduation-cap' },
  'Gender Equality':                       { number: 5,  color: '#ff3a21', icon: 'fa-venus-mars' },
  'Clean Water and Sanitation':            { number: 6,  color: '#26bde2', icon: 'fa-droplet' },
  'Affordable and Clean Energy':           { number: 7,  color: '#fcc30b', icon: 'fa-sun' },
  'Decent Work and Economic Growth':       { number: 8,  color: '#a21942', icon: 'fa-chart-line' },
  'Industry, Innovation and Infrastructure': { number: 9, color: '#fd6925', icon: 'fa-industry' },
  'Reduced Inequality':                    { number: 10, color: '#dd1367', icon: 'fa-equals' },
  'Sustainable Cities and Communities':    { number: 11, color: '#fd9d24', icon: 'fa-city' },
  'Responsible Consumption and Production': { number: 12, color: '#bf8b2e', icon: 'fa-recycle' },
  'Climate Action':                        { number: 13, color: '#3f7e44', icon: 'fa-earth-americas' },
  'Life Below Water':                      { number: 14, color: '#0a97d9', icon: 'fa-fish' },
  'Life On Land':                          { number: 15, color: '#56c02b', icon: 'fa-tree' },
  'Peace, Justice, and Strong Institutions': { number: 16, color: '#00689d', icon: 'fa-scale-balanced' },
  'Partnerships for the Goals':            { number: 17, color: '#19486a', icon: 'fa-people-group' },
};

function SdgGoalMark({ goal }) {
  const visual = SDG_GOAL_VISUALS[goal] || { number: 'W', color: '#7c3aed', icon: 'fa-masks-theater' };
  return (
    <span className="sdg-goal-mark" style={{ '--sdg-color': visual.color }} aria-hidden="true">
      <strong>{visual.number}</strong>
      <i className={`fas ${visual.icon}`} />
    </span>
  );
}

/**
 * One card of the URDEA section: a heading, a helper line and a single-answer
 * radio group whose options are long sentences, hence the top-aligned radios.
 *
 * The "choose one" hint only earns its place when there is in fact a choice to
 * make, so it follows the option count rather than being set per card.
 */
function RadioCard({ title, prompt, name, options, value, onChange }) {
  return (
    <div className="card" style={CARD_STYLE}>
      <div style={HEADER_STYLE}>
        <h3 className="card__title">{title}</h3>
        <p>{prompt}{options.length > 1 && <><br />{CHOOSE_ONE_HINT}</>}</p>
      </div>

      <div style={OPTIONS_STYLE}>
        {options.map(v => (
          <label key={v} style={OPTION_STYLE}>
            <input
              type="radio"
              name={name}
              checked={value === v}
              onChange={() => onChange(v)}
              onClick={() => { if (value === v) onChange(''); }}
              style={RADIO_STYLE}
            />
            {v}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * The agenda-picking card that precedes the target/indicator cards below —
 * a heading, an optional intro paragraph and a single-answer radio group of
 * agenda names. Used as-is by both the EVSU In-House Review Submission form
 * (its URDEA section, all 18 agendas) and the EVSU R&D Proposal Submission
 * form (its Sustainable Development Goal section, the same hide/show
 * behaviour with the agenda list it's given — e.g. minus one agenda that
 * doesn't apply there).
 *
 * @param {string}   title        card heading
 * @param {string}   [description] optional intro paragraph under the heading
 * @param {string}   questionLabel the radio group's own heading line
 * @param {string[]} values       agenda names to offer
 * @param {string}   agenda       the currently selected agenda
 * @param {function} onSelect     (agenda) => void
 */
export function SdgAgendaPicker({ title, description, questionLabel, values, agenda, onSelect }) {
  return (
    <div className="card" style={CARD_STYLE}>
      <div style={HEADER_STYLE}>
        <h3 className="card__title sdg-picker__title">
          <span className="sdg-wheel" aria-hidden="true" />
          {title}
        </h3>
        {description && <p>{description}</p>}
      </div>

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
          {questionLabel} <span style={{ color: 'var(--color-danger)' }}>*</span>
        </h3>

        <div style={OPTIONS_STYLE}>
          {values.map(v => (
            <label key={v} className={`sdg-picker__option${agenda === v ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="urdeaAgenda"
                checked={agenda === v}
                onChange={() => onSelect(v)}
                onClick={() => { if (agenda === v) onSelect(''); }}
              />
              <SdgGoalMark goal={v} />
              <span>{v}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * The target and indicator cards that follow the URDEA agenda radio group.
 *
 * The form asks the same question three levels deep — pick an agenda, then one
 * of its targets, then one of that target's indicators — for all 18 agendas.
 * Rather than 175 hand-written blocks, the cards are rendered from the
 * SDG_AGENDAS table and only the chosen agenda's branch is on screen.
 *
 * @param {string}   agenda     the selected URDEA agenda; nothing renders
 *                              until it names an entry in SDG_AGENDAS
 * @param {object}   selection  { [field]: { target, indicator } } keyed by the
 *                              agenda's submit-field prefix
 * @param {function} onChange   (field, { target, indicator }) => void
 * @param {object[]} [agendas]  the agenda table — agendasFromOptions() for the
 *                              editable catalogue; the hard-coded one by default
 */
export default function SdgAgendaSections({ agenda, selection, onChange, agendas = SDG_AGENDAS }) {
  const active = agendas.find(a => a.agenda === agenda);
  if (!active) return null;

  const { target = '', indicator = '' } = selection[active.field] || {};
  const activeTarget = active.targets.find(t => t.value === target);

  return (
    <>
      <RadioCard
        title={active.title}
        prompt={active.prompt}
        name={`${active.field}_target`}
        options={active.targets.map(t => t.value)}
        value={target}
        // Changing target orphans the indicator picked under the old one.
        onChange={v => onChange(active.field, { target: v, indicator: '' })}
      />

      {activeTarget && (
        <RadioCard
          title={activeTarget.title}
          prompt={activeTarget.prompt}
          name={`${active.field}_indicator`}
          options={activeTarget.indicators}
          value={indicator}
          onChange={v => onChange(active.field, { target, indicator: v })}
        />
      )}
    </>
  );
}
