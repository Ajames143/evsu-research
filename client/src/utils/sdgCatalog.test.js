import { describe, it, expect } from 'vitest';
import { agendasFromOptions, selectSdgAgenda, SDG_AGENDAS } from './sdgCatalog.js';

const opt = (id, list_key, label, code, parent_id = null, sort_order = 1, is_active = 1) =>
  ({ id, list_key, label, code, parent_id, sort_order, is_active });

describe('agendasFromOptions', () => {
  it('builds the agenda table from the editable catalogue, values as records store them', () => {
    const lists = {
      sdg_goal: [opt(2, 'sdg_goal', 'Waray Culture and the Arts', null, null, 18), opt(1, 'sdg_goal', 'Quality Education', '4', null, 4)],
      sdg_target: [opt(10, 'sdg_target', 'Ensure equal access', '4.3', 1), opt(11, 'sdg_target', 'Retired target', '4.9', 1, 2, 0)],
      sdg_indicator: [opt(20, 'sdg_indicator', 'Participation rate', '4.3.1', 10)],
    };
    const agendas = agendasFromOptions(lists, SDG_AGENDAS);
    expect(agendas.map(a => a.agenda)).toEqual(['Quality Education', 'Waray Culture and the Arts']);
    expect(agendas[0]).toMatchObject({ field: 'Quality Education', title: 'SDG 4 Quality Education — Target' });
    expect(agendas[0].targets).toEqual([expect.objectContaining({ value: '4.3 Ensure equal access', indicators: ['4.3.1 Participation rate'] })]);
    expect(agendas[1].targets).toEqual([]);
  });

  it('falls back to the hard-coded table until the catalogue loads', () => {
    const agendas = agendasFromOptions({ sdg_goal: [opt(-1, 'sdg_goal', 'No Poverty', '1')] }, SDG_AGENDAS);
    expect(agendas).toHaveLength(SDG_AGENDAS.length);
    expect(agendas[0].field).toBe('No Poverty');
  });

  it('keeps the selection of the agenda being switched to', () => {
    const agendas = agendasFromOptions(null, SDG_AGENDAS);
    const selection = { 'No Poverty': { target: 't' }, 'Zero Hunger': { target: 'u' } };
    expect(selectSdgAgenda(selection, 'Zero Hunger', agendas)).toEqual({ 'Zero Hunger': { target: 'u' } });
  });
});
