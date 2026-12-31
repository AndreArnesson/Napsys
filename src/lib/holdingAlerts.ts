import { addMonths } from 'date-fns';

export const defaults = { missing: true, stale: true, mos: true, decline: true, months: 12, drop: 20 };
export type Rules = typeof defaults;
export type AlertKind = 'missing' | 'stale' | 'mos' | 'decline';

export function readRules(value: Partial<Rules> | undefined): Rules {
  const rules = { ...defaults };
  if (!value) return rules;
  for (const key of ['missing', 'stale', 'mos', 'decline'] as const) {
    if (typeof value[key] === 'boolean') rules[key] = value[key];
  }
  for (const key of ['months', 'drop'] as const) {
    const n = value[key];
    if (n != null && Number.isInteger(n) && n >= 1 && n <= (key === 'months' ? 120 : 100)) rules[key] = n;
  }
  return rules;
}

type Analysis = {
  created_at: string; is_draft?: boolean | null; imported?: boolean;
  current_price?: number | null; margin_of_safety?: number | null;
  visible_sections?: unknown;
};
export type WatchedCompany = {
  id: string; name: string; current_price?: number | null; trading_currency?: string | null;
  company_type?: string | null;
  analyses?: Analysis[] | null;
};

export function evaluateHoldings(companies: WatchedCompany[], weights: Map<string, number>, rules: Rules, now = new Date()) {
  return companies.filter(c => weights.has(c.id) && c.company_type !== 'etf' && c.company_type !== 'fund').map(c => {
    const latest = (c.analyses ?? []).filter(a => !a.is_draft)
      .sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    const alerts: AlertKind[] = [];
    if (!latest && rules.missing) alerts.push('missing');
    if (latest && rules.stale && addMonths(new Date(latest.created_at), rules.months) <= now) alerts.push('stale');
    const base = latest?.current_price;
    const price = c.current_price;
    const currency = (latest?.visible_sections as { trading_currency?: string } | null)?.trading_currency;
    const comparable = !currency || currency === c.trading_currency;
    const change = comparable && base && base > 0 && price && price > 0 ? (price / base - 1) * 100 : null;
    const mos = latest?.margin_of_safety;
    if (change != null && rules.mos && mos != null && mos > 0 && change + 1e-8 >= mos) alerts.push('mos');
    if (change != null && rules.decline && -change + 1e-8 >= rules.drop) alerts.push('decline');
    return { company: c, weight: weights.get(c.id)!, latest, change, alerts };
  }).sort((a,b) => b.weight - a.weight);
}
