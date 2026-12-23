import { describe, expect, it } from 'vitest';
import { selectQuote } from '../../supabase/functions/fetch-stock-price/quote';

const unix = (iso: string) => Date.parse(iso) / 1000;
const now = unix('2026-12-23T09:37:00Z');
const previous = unix('2026-12-21T08:00:00Z');
const latest = unix('2026-12-22T08:00:00Z');
const empty = unix('2026-12-23T08:00:00Z');
const bars = { timestamp: [previous, latest, empty], indicators: { quote: [{ close: [62.9, 63.5, null] }] } };

describe('Yahoo chart quote selection', () => {
  it('uses the latest valid daily bar instead of the stale Freetrailer live field', () => {
    expect(selectQuote({ ...bars, meta: { regularMarketPrice: 32.2, regularMarketTime: 1706888617 } }, now))
      .toEqual({ price: 63.5, previousClose: 62.9, asOf: latest, priceKind: 'daily_bar' });
  });
  it('keeps a valid newer live quote', () => {
    expect(selectQuote({ ...bars, meta: { regularMarketPrice: 63.8, regularMarketTime: now - 60 } }, now))
      .toMatchObject({ price: 63.8, priceKind: 'market' });
  });
  it('rejects unusable, excessively old, and future prices', () => {
    expect(selectQuote({
      timestamp: [now - 8 * 86400, now + 3600, empty],
      indicators: { quote: [{ close: [32.2, 63.5, NaN] }] },
      meta: { regularMarketPrice: 34, regularMarketTime: now + 3600 },
    }, now)).toBeNull();
  });
});
