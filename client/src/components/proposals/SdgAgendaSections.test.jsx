import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import SdgAgendaSections, { SdgAgendaPicker } from './SdgAgendaSections';
import { SDG_AGENDAS, SDG_AGENDA_VALUES } from '../../utils/sdgCatalog.js';

// Drives the component the way ProposalCreate does, so the tests exercise the
// real selection cascade rather than a stubbed one.
function Harness({ agenda }) {
  const [selection, setSelection] = useState({});
  return (
    <SdgAgendaSections
      agenda={agenda}
      selection={selection}
      onChange={(field, choice) => setSelection(s => ({ ...s, [field]: choice }))}
    />
  );
}

const noPoverty = SDG_AGENDAS[0];

describe('SdgAgendaSections', () => {
  it('shows a distinct visual goal mark beside every SDG option', () => {
    const { container } = render(
      <SdgAgendaPicker
        title="Sustainable Development Goal"
        questionLabel="Sustainable Development Goal"
        values={SDG_AGENDA_VALUES.slice(0, 3)}
        agenda="Zero Hunger"
        onSelect={() => {}}
      />
    );

    expect(container.querySelectorAll('.sdg-goal-mark')).toHaveLength(3);
    expect(container.querySelector('.sdg-wheel')).toBeInTheDocument();
    expect(screen.getByText('2', { selector: '.sdg-goal-mark strong' })).toBeInTheDocument();
  });

  it('renders nothing until an agenda in the catalogue is chosen', () => {
    const { container } = render(<Harness agenda="" />);
    expect(container).toBeEmptyDOMElement();

    const { container: unknown } = render(<Harness agenda="Not An Agenda" />);
    expect(unknown).toBeEmptyDOMElement();
  });

  it('shows the chosen agenda\'s targets, and no indicators yet', () => {
    render(<Harness agenda={noPoverty.agenda} />);

    expect(screen.getByText(noPoverty.title)).toBeInTheDocument();
    noPoverty.targets.forEach(t => expect(screen.getByText(t.value)).toBeInTheDocument());
    expect(screen.queryByText(noPoverty.targets[0].title)).not.toBeInTheDocument();
  });

  it('reveals only the selected target\'s indicators', () => {
    render(<Harness agenda={noPoverty.agenda} />);
    const target = noPoverty.targets[1];

    fireEvent.click(screen.getByLabelText(target.value));

    expect(screen.getByText(target.title)).toBeInTheDocument();
    target.indicators.forEach(i => expect(screen.getByText(i)).toBeInTheDocument());
    noPoverty.targets[0].indicators.forEach(
      i => expect(screen.queryByText(i)).not.toBeInTheDocument()
    );
  });

  it('drops the indicator when the target changes underneath it', () => {
    render(<Harness agenda={noPoverty.agenda} />);
    const [first, second] = noPoverty.targets;

    fireEvent.click(screen.getByLabelText(first.value));
    const indicator = screen.getByLabelText(first.indicators[0]);
    fireEvent.click(indicator);
    expect(indicator).toBeChecked();

    fireEvent.click(screen.getByLabelText(second.value));
    second.indicators.forEach(i => expect(screen.getByLabelText(i)).not.toBeChecked());
  });

  it('groups target and indicator radios under the agenda\'s submit fields', () => {
    render(<Harness agenda={noPoverty.agenda} />);
    const target = noPoverty.targets[0];

    expect(screen.getByLabelText(target.value)).toHaveAttribute('name', 'sdg_no_poverty_target');
    fireEvent.click(screen.getByLabelText(target.value));
    expect(screen.getByLabelText(target.indicators[0]))
      .toHaveAttribute('name', 'sdg_no_poverty_indicator');
  });

  it('renders every agenda in the catalogue with all of its targets', () => {
    expect(SDG_AGENDA_VALUES).toHaveLength(18);

    SDG_AGENDAS.forEach(agenda => {
      const { unmount } = render(<Harness agenda={agenda.agenda} />);
      // Titles are matched on collapsed whitespace: a couple of them carry a
      // double space from the original form, which is preserved as-is.
      expect(screen.getByText(agenda.title.replace(/\s+/g, ' '))).toBeInTheDocument();
      expect(agenda.targets.length).toBeGreaterThan(0);
      agenda.targets.forEach(t => {
        expect(screen.getByLabelText(t.value)).toBeInTheDocument();
        expect(t.indicators.length).toBeGreaterThan(0);
      });
      unmount();
    });
  });

  it('gives every agenda a distinct submit field', () => {
    const fields = SDG_AGENDAS.map(a => a.field);
    expect(new Set(fields).size).toBe(fields.length);
  });

  it('offers the "choose one" hint only where there is a choice', () => {
    render(<Harness agenda={noPoverty.agenda} />);

    // Scoped to the indicator card: the agenda's own target card always lists
    // several targets, so it always carries the hint.
    const indicatorCard = target => screen.getByText(target.title).closest('.card');

    // 1.1 has a single indicator, 1.2 has two.
    const [single, multiple] = [noPoverty.targets[0], noPoverty.targets[1]];

    fireEvent.click(screen.getByLabelText(single.value));
    expect(single.indicators).toHaveLength(1);
    expect(indicatorCard(single)).not.toHaveTextContent('Choose 1 that fit best');

    fireEvent.click(screen.getByLabelText(multiple.value));
    expect(multiple.indicators.length).toBeGreaterThan(1);
    expect(indicatorCard(multiple)).toHaveTextContent('Choose 1 that fit best');
  });

  it('states each target once, so no two share a stored value', () => {
    SDG_AGENDAS.forEach(agenda => {
      const values = agenda.targets.map(t => t.value);
      expect(new Set(values).size).toBe(values.length);
    });
  });
});
