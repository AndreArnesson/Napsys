import { OwnershipList } from './HistoricalPortfolio';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMontrose } from '@/hooks/useMontrose';
import { useLanguage } from '@/i18n/LanguageContext';
import { montroseCopy } from '@/i18n/montrose';
import { supabase } from '@/integrations/supabase/client';

type Action = { action: 'connect' | 'disconnect' | 'sync' } | { action: 'callback'; code: string; state: string };

export function MontrosePanel({ userId, compact = false }: { userId: string; compact?: boolean }) {
  const { language } = useLanguage();
  const copy = montroseCopy[language];
  const locale = language === 'sv' ? 'sv-SE' : 'en-GB';
  const amount = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
  const [params, setParams] = useSearchParams();
  const [matching, setMatching] = useState(false);
  const [date, setDate] = useState('');
  const history = !!date;
  const [search, setSearch] = useState('');
  const [unlinked, setUnlinked] = useState(false);
  const cache = useQueryClient();
  const refresh = () => cache.invalidateQueries({ queryKey: ['montrose', userId] });
  const { data, isError } = useMontrose(userId, date);
  const settings = useQuery({
    queryKey: ['montrose', userId, 'settings'],
    retry: 1,
    queryFn: async () => {
      const [connection, history, companies] = await Promise.all([
        supabase.from('montrose_connections').select('status').eq('user_id', userId).maybeSingle(),
        supabase.from('montrose_snapshots').select('snapshot_date, synced_at').eq('user_id', userId).order('snapshot_date', { ascending: false }),
        supabase.from('companies').select('id, name, ticker').eq('user_id', userId).order('name'),
      ]);
      if (connection.error || history.error || companies.error) throw connection.error || history.error || companies.error;
      return { status: connection.data?.status, history: history.data, companies: companies.data };
    },
  });
  const stateKey = 'montrose-state-' + userId;
  const sync = useMutation({
    mutationFn: async (body: Action) => {
      const { data: result, error } = await supabase.functions.invoke('montrose-sync', { body });
      if (error || !result) throw error || Error();
      if (body.action === 'connect') {
        if (new URL(result.url).origin !== 'https://mcp.montrose.io' || !result.state) throw Error();
        sessionStorage.setItem(stateKey, result.state);
        window.location.assign(result.url);
        return;
      }
      if (result.status === 'active') {
        setDate('');
        toast.success(copy.saved);
      } else if (result.status === 'busy') toast.info(copy.busy);
      else if (result.status !== 'disconnected') toast.error(result.status === 'renew' ? copy.expired : copy.retry);
      await refresh();
    },
    onError: () => toast.error(copy.failed),
  });
  const handled = useRef(false);
  useEffect(() => {
    const state = params.get('state');
    if (!state || handled.current) return;
    handled.current = true;
    const code = params.get('code');
    const expected = sessionStorage.getItem(stateKey);
    sessionStorage.removeItem(stateKey);
    setParams({ view: 'portfolios' }, { replace: true });
    if (state !== expected || !code || (params.has('iss') && params.get('iss') !== 'https://mcp.montrose.io')) {
      toast.error(copy.failed);
      return;
    }
    sync.mutate({ action: 'callback', code, state });
  }, [params, stateKey, setParams, sync, copy.failed]);

  const link = useMutation({
    mutationFn: async ({ id, company }: { id: number; company: string }) => {
      const { error } = await supabase.from('montrose_links').upsert({
        user_id: userId, orderbook_id: id, company_id: company || null,
      });
      if (error) throw error;
      await refresh();
    },
    onError: () => toast.error(copy.matchFailed),
  });
  const status = settings.data?.status;
  const connected = status === 'active' || status === 'retry';
  const latest = settings.data?.history[0];
  const rows = data?.positions.filter(p => (!matching || !unlinked || !data.links.get(p.id)) &&
    (p.name + ' ' + p.ticker).toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  const selectClass = 'h-9 max-w-full rounded-md border bg-background px-2 text-sm';
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-6" aria-label="Montrose">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Montrose {history && (language === 'sv' ? '· Historik' : '· History')}</h2>
          {!history && latest && <p className="mt-1 text-xs text-muted-foreground">{copy.synced} {new Date(latest.synced_at).toLocaleString(locale)}</p>}
        </div>
        {!history && (!compact || status !== 'active' || !latest) && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={sync.isPending || settings.isLoading} onClick={() => sync.mutate({ action: connected ? 'sync' : 'connect' })}>
            <RefreshCw className={sync.isPending ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
            {connected ? copy.sync : status === 'renew' ? copy.renew : copy.connect}
          </Button>
        </div>}
      </div>
      {(isError || settings.isError) && <p role="alert" className="text-sm text-destructive">{copy.load}</p>}
      {history && settings.data && !latest && <p>{copy.missing}</p>}
      {!history && settings.data && (status !== 'active' || !latest) && <p className="text-sm text-muted-foreground" role="status">
        {status === 'renew' ? copy.expired : status === 'retry' ? copy.retry : connected ? copy.active : copy.setup} {copy.private}
      </p>}
      {latest && <>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div>
            <p className="text-xs text-muted-foreground">{copy.summary}</p>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">{data ? amount.format(data.total) + ' SEK' : '—'}</p>
            {data && <p className="text-sm">{data.positions.length} {copy.positions}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!compact && <select className={selectClass} value={date || latest.snapshot_date} aria-label={copy.history}
              onChange={event => { setMatching(false); setDate(event.target.value === latest.snapshot_date ? '' : event.target.value); }}>
              {settings.data.history.map(item => <option key={item.snapshot_date}>{item.snapshot_date}</option>)}
            </select>}
          </div>
        </div>
        {!history && <p className="text-xs text-muted-foreground">{copy.description}</p>}
        {history && data && <OwnershipList rows={data.positions.map(p => ({
          company_name: p.name, ticker: p.ticker, shares_count: p.quantity, value_sek: p.value,
        }))} />}
        {compact && <Link className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" to="?view=distribution">{language === 'sv' ? 'Visa portföljfördelning' : 'View allocation'} →</Link>}
        {!compact && !history && data && <>
          <div className="flex flex-wrap items-center gap-3">
            <Input className="max-w-xs" aria-label={copy.search} placeholder={copy.search} value={search} onChange={e => setSearch(e.target.value)} />
            {!history && <Button variant="ghost" aria-pressed={matching} onClick={() => setMatching(!matching)}>{copy.match}</Button>}
            {matching && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unlinked} onChange={e => setUnlinked(e.target.checked)} />{copy.onlyMissing}</label>}
          </div>
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
              <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                <tr>{[copy.instrument, copy.quantity, copy.value, copy.weight, copy.gain, ...(matching ? [copy.match] : [])].map(label =>
                  <th key={label} className="px-3 py-2 first:text-left">{label}</th>)}</tr>
              </thead>
              <tbody>{rows.map(p => {
                const company = data.links.get(p.id);
                return <tr className="border-t" key={p.id}>
                  <td className="px-3 py-2 text-left">
                    {company ? <Link className="font-medium text-primary hover:underline" to={'/company/' + company}>{p.name}</Link> : p.name}
                    <div className="text-xs text-muted-foreground">{p.ticker} · {p.currency}</div>
                  </td>
                  <td className="px-3">{p.quantity.toLocaleString(locale, { maximumFractionDigits: 6 })}</td>
                  <td className="px-3">{amount.format(p.value)}</td>
                  <td className="px-3">
                    {data.total ? percent.format(p.value / data.total) : '—'}
                    {data.total > 0 && <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-primary" style={{ width: Math.max(0, p.value / data.total * 100) + '%' }} />
                    </div>}
                  </td>
                  <td className="px-3">{p.gain == null ? '—' : amount.format(p.gain)}</td>
                  {matching && <td className="px-3">
                    <select className={selectClass + ' w-48'} aria-label={copy.match + ' ' + p.name} disabled={!!date || link.isPending}
                      value={company ?? ''} onChange={e => link.mutate({ id: p.id, company: e.target.value })}>
                      <option value="">{copy.none}</option>
                      {settings.data.companies.map(c => <option key={c.id} value={c.id}>{c.name} {c.ticker}</option>)}
                    </select>
                  </td>}
                </tr>;
              })}</tbody>
            </table>
            {!rows.length && <p className="py-4 text-sm">{data.positions.length ? copy.noResults : copy.missing}</p>}
          </div>
        </>}
      </>}
      {!compact && !history && (connected || status === 'renew') && <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">{language === 'sv' ? 'Anslutning' : 'Connection'}</summary>
        <p className="mt-2">{status === 'active' && copy.active} {copy.private}</p>
        <Button variant="ghost" disabled={sync.isPending} onClick={() => { if (confirm(copy.confirm)) sync.mutate({ action: 'disconnect' }); }}>{copy.disconnect}</Button>
      </details>}
    </section>
  );
}
