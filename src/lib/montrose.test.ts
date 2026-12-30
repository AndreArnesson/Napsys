import { expect, it, vi } from 'vitest';
import { aggregate } from '../../supabase/functions/montrose-sync/holdings';
import { summarize } from '@/hooks/useMontrose';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const accounts = [{ accountId: 'one' }, { accountId: 'two' }];
const position = {
  orderbookId: 7, instrumentName: 'Example', ticker: 'EX', quantity: 3, instrumentCurrency: 'DKK',
  marketValue: { accountCurrency: 150, instrumentCurrency: 100 }, unrealizedResult: { accountCurrency: 50 },
};
const first = { accountId: 'one', currency: 'SEK', positions: [position] };
const second = { accountId: 'two', currency: 'SEK', positions: [position, { ...position, orderbookId: 8 }] };

it('combines accounts by orderbook and includes unlinked instruments in portfolio weight', () => {
  const holdings = aggregate(accounts, [second, first]);
  expect(holdings).toHaveLength(2);
  expect(holdings[0]).toMatchObject({ quantity: 6, value: 300, gain: 100, localValue: 200 });
  const result = summarize(holdings, new Map([[7, 'example']]));
  expect(result.total).toBe(450);
  expect(result.weights.get('example')).toBeCloseTo(2 / 3);
  expect(result.unmatched).toBe(1);
});

it('rejects partial, duplicate or invalid accounts before replacing a snapshot', () => {
  expect(() => aggregate(accounts, [first])).toThrow();
  expect(() => aggregate(accounts, [first, first])).toThrow();
  expect(() => aggregate(accounts, [first, { ...second, error: 'failed' }])).toThrow();
  expect(() => aggregate(accounts, [first, { ...second, currency: 'USD' }])).toThrow();
  expect(() => aggregate(accounts, [first, { ...second, positions: [{ ...position, quantity: NaN }] }])).toThrow();
  expect(aggregate(accounts, accounts.map(account => ({ ...account, currency: 'SEK', positions: [] })))).toEqual([]);
});
