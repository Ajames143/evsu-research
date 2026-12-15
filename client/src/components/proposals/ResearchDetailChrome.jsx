import '../../pages/proposals/ProposalDetail.css';

const STAGE_ACCENTS = {
  draft: ['120,120,110', '#78786E'],
  submitted: ['74,109,140', '#4A6D8C'],
  research_hearing: ['160,120,48', '#A07830'],
  in_house_review: ['160,120,48', '#A07830'],
  review_completed: ['160,120,48', '#A07830'],
  deferred: ['176,112,48', '#B07030'],
  rejected: ['184,80,80', '#B85050'],
  suspended: ['176,112,48', '#B07030'],
  terminated: ['120,120,110', '#78786E'],
  revision: ['176,112,48', '#B07030'],
  approved: ['78,138,110', '#4E8A6E'],
  ongoing: ['74,127,160', '#4A7FA0'],
  completed: ['124,51,56', '#7C3338'],
};

export function researchStageAccent(stage) {
  const [rgb, color] = STAGE_ACCENTS[stage] || STAGE_ACCENTS.draft;
  return { bg: `rgba(${rgb},0.1)`, border: color, label: color };
}

export function ResearchSummaryTiles({ items, onSelect }) {
  return (
    <div className="research-detail__summary" aria-label="Research summary">
      {items.map(({ label, value, icon, tab }) => {
        const Tile = tab ? 'button' : 'div';
        return (
          <Tile key={label} className="research-detail__summary-item"
            {...(tab ? { type: 'button', 'aria-label': `${value} ${label}`, onClick: () => onSelect(tab) } : {})}>
            <span className="research-detail__summary-icon"><i className={`fas ${icon}`} aria-hidden="true" /></span>
            <span><strong>{value}</strong><small>{label}</small></span>
          </Tile>
        );
      })}
    </div>
  );
}

export function ResearchDetailTabs({ tabs, activeTab, onSelect, badges = {} }) {
  const navigateTabs = (event, index) => {
    const last = tabs.length - 1;
    const targetIndex = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (typeof targetIndex !== 'number') return;
    event.preventDefault();
    const { key } = tabs[targetIndex];
    onSelect(key);
    event.currentTarget.parentElement.querySelector(`#research-tab-${key}`)?.focus();
  };

  return (
    <div className="research-detail__tabs" role="tablist" aria-label="Research information">
      {tabs.map(({ key, label, icon }, index) => {
        const selected = activeTab === key;
        return (
          <button key={key} type="button" role="tab" className="research-detail__tab" id={`research-tab-${key}`}
            aria-selected={selected} aria-controls={selected ? `research-panel-${key}` : undefined}
            tabIndex={selected ? 0 : -1} onClick={() => onSelect(key)} onKeyDown={event => navigateTabs(event, index)}>
            {icon && <i className={`fas ${icon}`} aria-hidden="true" />}
            {label}
            {badges[key] > 0 && <span className="research-detail__tab-count">{badges[key]}</span>}
          </button>
        );
      })}
    </div>
  );
}
