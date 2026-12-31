import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { useMontrose } from '@/hooks/useMontrose';
import { useSavedBalances } from '@/components/economy/EconomySnapshotHistory';

type Row = {
  company_name: string | null;
  ticker?: string | null;
  shares_count?: number | null;
  value_sek?: number | null;
  weight_percent?: number | null;
};

function add(a?: number | null, b?: number | null) {
  return a == null || b == null ? null : a + b;
}

export function groupHoldings(rows: Row[]) {
  const groups = new Map<string, Row>();
  for (const row of rows) {
    const name = row.company_name?.trim() || row.ticker?.trim();
    if (!name || (row.shares_count === 0 && !row.value_sek && !row.weight_percent)) continue;
    const key = name.toLocaleLowerCase('sv-SE');
    const prev = groups.get(key);
    groups.set(key, prev ? {
      ...prev,
      value_sek: add(prev.value_sek, row.value_sek),
      shares_count: add(prev.shares_count, row.shares_count),
      weight_percent: add(prev.weight_percent, row.weight_percent),
    } : { ...row, company_name: name });
  }
  const holdings = [...groups.values()];
  const total = holdings.every(h => h.value_sek != null)
    ? holdings.reduce((sum, h) => sum + Number(h.value_sek), 0) : 0;
  return holdings.map(h => ({
    ...h, weight: total > 0 ? 100 * Number(h.value_sek) / total : h.weight_percent,
  })).sort((a, b) => (b.weight ?? -1) - (a.weight ?? -1) ||
    (b.value_sek ?? -1) - (a.value_sek ?? -1) || (b.shares_count ?? 0) - (a.shares_count ?? 0));
}

export function OwnershipList({ rows }: { rows: Row[] }) {
  const sv = useLanguage().language === 'sv';
  const holdings = groupHoldings(rows);
  const number = new Intl.NumberFormat(sv ? 'sv-SE' : 'en-GB', { maximumFractionDigits: 6 });
  const money = new Intl.NumberFormat(sv ? 'sv-SE' : 'en-GB', { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(sv ? 'sv-SE' : 'en-GB', { maximumFractionDigits: 2 });
  const largest = holdings[0]?.weight || 1;
  if (!holdings.length) return <p>{sv ? 'Inga sparade innehav.' : 'No holdings saved.'}</p>;
  return <ul className="divide-y rounded-xl border bg-card px-4 sm:px-6">
    {holdings.map(h => <li key={h.company_name} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 tabular-nums sm:grid-cols-[minmax(0,1fr)_30%_6rem_9rem]">
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold">{h.company_name}</p>
        {h.shares_count != null && <p className="text-xs text-muted-foreground">{number.format(h.shares_count)} {sv ? 'st' : 'units'}</p>}
      </div>
      <div className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        {h.weight != null && <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: Math.max(0, 100 * h.weight / largest) + '%' }} />
        </div>}
      </div>
      <span className="text-right font-semibold">{h.weight == null ? '—' : percent.format(h.weight) + '%'}</span>
      {h.value_sek != null && <span className="col-start-1 row-start-3 text-xs text-muted-foreground sm:col-start-4 sm:row-start-1 sm:text-right sm:text-sm">{money.format(h.value_sek)} SEK</span>}
    </li>)}
  </ul>;
}

type Choice = { id: string; date: string; name: string; saved?: Row[] };

export function HistoricalPortfolio({ userId }: { userId: string }) {
  const sv = useLanguage().language === 'sv';
  const [selected, setSelected] = useState('');
  const saved = useSavedBalances();
  const dates = useQuery({
    queryKey: ['montrose', userId, 'portfolio-dates'],
    queryFn: async () => {
      const [manual, broker] = await Promise.all([
        supabase.from('portfolio_snapshots').select('id,snapshot_date,portfolios(name)').order('created_at', { ascending: false }),
        supabase.from('montrose_snapshots').select('snapshot_date').eq('user_id', userId).order('snapshot_date', { ascending: false }),
      ]);
      if (manual.error || broker.error) throw manual.error || broker.error;
      const choices: Choice[] = broker.data.map(s => ({ id: 'm:' + s.snapshot_date, date: s.snapshot_date, name: 'Montrose' }));
      for (const s of manual.data) choices.push({ id: s.id, date: s.snapshot_date, name: s.portfolios?.name ?? (sv ? 'Portfölj' : 'Portfolio') });
      return choices;
    },
  });
  const options = new Map((dates.data ?? []).map(c => [c.id, c]));
  for (const snapshot of saved.data ?? []) {
    for (const p of snapshot.portfolio_data ?? []) {
      if (!options.has(p.snapshot_id)) options.set(p.snapshot_id, {
        id: p.snapshot_id, date: p.snapshot_date || snapshot.snapshot_date, name: p.portfolio_name, saved: p.holdings,
      });
    }
  }
  const choices = [...options.values()].sort((a, b) => b.date.localeCompare(a.date));
  const choice = options.get(selected) ?? choices[0];
  const broker = choice?.id.startsWith('m:');
  const montrose = useMontrose(broker ? userId : undefined, choice?.date);
  const manual = useQuery({
    queryKey: ['historical-holdings', userId, choice?.id],
    enabled: !!choice && !broker && !choice.saved,
    queryFn: async () => {
      const { data, error } = await supabase.from('portfolio_holdings')
        .select('company_name,ticker,shares_count,value_sek,weight_percent').eq('snapshot_id', choice.id);
      if (error) throw error;
      return data;
    },
  });
  const active = broker ? montrose : manual;
  if (dates.isError || active.isError || (saved.isError && !choice)) return <p role="alert">{sv ? 'Kunde inte läsa innehaven.' : 'Could not load holdings.'}</p>;
  if (dates.isLoading || saved.isLoading) return <p>…</p>;
  if (!choice) return <OwnershipList rows={[]} />;
  const rows = broker ? montrose.data?.positions.map(p => ({
    company_name: p.name, ticker: p.ticker, shares_count: p.quantity, value_sek: p.value,
  })) : choice.saved ?? manual.data;
  return <div className="max-w-3xl space-y-4">
    <select aria-label={sv ? 'Datum och portfölj' : 'Date and portfolio'} value={choice.id} onChange={e => setSelected(e.target.value)}
      className="h-10 max-w-full rounded-lg border bg-background px-3 text-sm font-medium">
      {choices.map(c => <option key={c.id} value={c.id}>{c.date} · {c.name}</option>)}
    </select>
    {active.isLoading ? <p>…</p> : <OwnershipList rows={rows ?? []} />}
  </div>;
}
