import { SDG_AGENDAS } from '../../utils/sdgCatalog.js';

const CARD_STYLE = { padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' };
const HEADER_STYLE = { fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' };
const OPTIONS_STYLE = { display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' };
const OPTION_STYLE = { display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' };
const RADIO_STYLE = { marginTop: '3px' };

const CHOOSE_ONE_HINT = '(Choose 1 that fit best your Paper)';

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
        <h3 className="card__title">{title}</h3>
        {description && <p>{description}</p>}
      </div>

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
          {questionLabel} <span style={{ color: 'var(--color-danger)' }}>*</span>
        </h3>

        <div style={OPTIONS_STYLE}>
          {values.map(v => (
            <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
              <input
                type="radio"
                name="urdeaAgenda"
                checked={agenda === v}
                onChange={() => onSelect(v)}
                onClick={() => { if (agenda === v) onSelect(''); }}
              />
              {v}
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
