interface Account { accountId: string }
interface Position {
  orderbookId: number;
  instrumentName: string;
  ticker: string;
  quantity: number;
  instrumentCurrency: string;
  marketValue: { accountCurrency: number; instrumentCurrency: number };
  unrealizedResult?: { accountCurrency?: number };
}
interface Holdings extends Account {
  currency: string;
  error?: unknown;
  positions: Position[];
}
export interface Holding {
  id: number;
  name: string;
  ticker: string;
  currency: string;
  quantity: number;
  value: number;
  localValue: number;
  gain: number | null;
}

export function aggregate(accounts: Account[], holdings: Holdings[]): Holding[] {
  const remaining = new Set(accounts.map(account => account.accountId));
  if (!remaining.size || remaining.size !== accounts.length) throw Error('Invalid accounts');
  const positions = new Map<number, Holding>();
  for (const account of holdings) {
    if (!account.accountId || !remaining.delete(account.accountId) || account.error ||
        account.currency !== 'SEK' || !Array.isArray(account.positions)) throw Error('Incomplete accounts');
    for (const position of account.positions) {
      const { orderbookId: id, instrumentName: name, ticker, quantity, instrumentCurrency: currency } = position;
      const { accountCurrency: value, instrumentCurrency: localValue } = position.marketValue;
      const gain = position.unrealizedResult?.accountCurrency;
      if (!Number.isSafeInteger(id) || id <= 0 || !name || !ticker || !currency ||
          ![quantity, value, localValue].every(Number.isFinite) || quantity < 0 || value < 0 || localValue < 0) {
        throw Error('Invalid holding');
      }
      if (!quantity && !value) continue;
      if (!quantity) throw Error('Missing quantity');
      const row = positions.get(id) ?? { id, name, ticker, currency, quantity: 0, value: 0, localValue: 0, gain: 0 };
      if (row.currency !== currency || row.ticker !== ticker) throw Error('Conflicting instrument');
      row.quantity += quantity;
      row.value += value;
      row.localValue += localValue;
      row.gain = row.gain !== null && typeof gain === 'number' && Number.isFinite(gain) ? row.gain + gain : null;
      positions.set(id, row);
    }
  }
  if (remaining.size) throw Error('Missing accounts');
  return [...positions.values()].sort((a, b) => b.value - a.value);
}
