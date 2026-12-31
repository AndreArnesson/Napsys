import { expect, it } from 'vitest';
import { defaults, evaluateHoldings, readRules } from './holdingAlerts';

const company = { name: 'A', id: 'a', current_price: 120, trading_currency: 'SEK' };
const analysis = { created_at: '2025-01-01T00:00:00Z', current_price: 100, margin_of_safety: 20 };
const now = new Date('2026-01-01T00:00:00Z');
const weights = new Map([['a', 0.1]]);
it('only checks owned companies and ignores drafts including imported drafts', () => {
  const result = evaluateHoldings([{...company, id:'b'}, {...company, analyses: [
    {...analysis, is_draft:true}, {...analysis, imported:true, is_draft:true},
  ]}], weights, defaults, now);
  expect(result).toHaveLength(1);
  expect(result[0].alerts).toEqual(['missing']);
});
it('matches a saved positive MOS and calendar age at the threshold despite a newer draft', () => {
  expect(evaluateHoldings([{...company, analyses:[analysis,{...analysis,created_at:'2025-12-01',is_draft:true}]}], weights, defaults, now)[0].alerts).toEqual(['stale','mos']);
});
it('uses the configured fall and respects disabled alerts', () => {
  const rows = [{...company,current_price:85,analyses:[analysis]}];
  expect(evaluateHoldings(rows, weights, {...defaults,months:13,drop:15}, now)[0].alerts).toEqual(['decline']);
  expect(evaluateHoldings(rows, weights, {...defaults,stale:false,decline:false}, now)[0].alerts).toEqual([]);
});
it('skips invalid prices and currency changes', () => {
  for (const row of [{...analysis,current_price:0},{...analysis,visible_sections:{ trading_currency:'USD' }}]) {
    expect(evaluateHoldings([{...company,analyses:[row]}],weights,defaults,now)[0].alerts).toEqual(['stale']);
  }
  expect(readRules({drop:-1,months:0,missing:false})).toEqual({...defaults,missing:false});
});

it('counts a completed import for coverage and all price and age alerts', () => {
  const imported = { ...analysis, imported: true, is_draft: false };
  const aq = { ...company, name: 'AQ Group', analyses: [imported] };
  const [result] = evaluateHoldings([aq], weights, defaults, now);
  expect(result.latest).toBe(imported);
  expect(result.alerts).toEqual(['stale', 'mos']);
  expect(evaluateHoldings([{ ...aq, current_price: 80 }], weights, defaults, now)[0].alerts)
    .toEqual(['stale', 'decline']);
});

it.each(['etf', 'fund'])('excludes %s from missing analyses and every holding alert', company_type => {
  for (const analyses of [[], [analysis]]) {
    for (const current_price of [80, 120]) {
      expect(evaluateHoldings([{ ...company, company_type, analyses, current_price }], weights, defaults, now)).toEqual([]);
    }
  }
});
it('keeps investment companies in scope', () => {
  expect(evaluateHoldings([{ ...company, company_type: 'investment_company' }], weights, defaults, now)[0].alerts).toEqual(['missing']);
});
