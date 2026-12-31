import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { evaluateHoldings, readRules, type Rules, type WatchedCompany } from '@/lib/holdingAlerts';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function AlertSettings({ rules, onChange }: { rules: Rules; onChange: (rules: Rules) => void }) {
  const sv = useLanguage().language === 'sv';
  const labels = {
    missing: sv ? 'Saknar egen färdig analys' : 'No completed analysis of my own',
    stale: sv ? 'Tid sedan senaste analys' : 'Time since last analysis',
    mos: sv ? 'Kursuppgången har nått analysens MOS' : 'Price gain has reached the saved MOS',
    decline: sv ? 'Kursfall sedan analysen' : 'Price drop since analysis',
  };
  return <section className="rounded-xl border bg-card p-5">
    <h2 className="text-lg font-semibold">{sv ? 'Bolagsnotiser' : 'Company alerts'}</h2>
    <p className="mt-1 mb-4 text-sm text-muted-foreground">{sv
      ? 'Visas på startsidan för kopplade Montrose-innehav. Importerade analyser räknas också. Utkast, ETF:er och fonder räknas inte.'
      : 'Shown on the dashboard for linked Montrose holdings. Imported analyses count. Drafts, ETFs and funds are excluded.'}</p>
    <div className="divide-y">{(['missing','stale','mos','decline'] as const).map(key => {
      const field = key === 'stale' ? 'months' : key === 'decline' ? 'drop' : null;
      return <div key={key} className="flex flex-wrap items-center gap-3 py-3 text-sm">
        <Switch aria-label={labels[key]} checked={rules[key]} onCheckedChange={v => onChange({ ...readRules(rules), [key]: v })} />
        <span className="flex-1">{labels[key]}</span>
        {field && <label className="flex items-center gap-2">
          <Input className="w-20" type="number" min={1} max={field === 'months' ? 120 : 100} step={1}
            value={rules[field] || ''} disabled={!rules[key]} onChange={e => onChange({ ...rules, [field]: Number(e.target.value) })} />
          {field === 'months' ? (sv ? 'månader' : 'months') : '%'}
        </label>}
      </div>;
    })}</div>
    <p className="text-xs text-muted-foreground">{sv
      ? 'Kursen jämförs med priset i senaste färdiga analysen. MOS är den sparade positiva uppsidan, normalt för år tre.'
      : 'Prices are compared with the last completed analysis. MOS uses the saved positive upside, usually for year three.'}</p>
  </section>;
}

export function HoldingAlerts({ companies, weights, unlinked }: {
  companies: WatchedCompany[]; weights: Map<string, number>; unlinked: string[];
}) {
  const { user } = useAuth();
  const sv = useLanguage().language === 'sv';
  const rules = readRules(user?.user_metadata?.holdingAlerts);
  const items = evaluateHoldings(companies, weights, rules);
  const missing = items.filter(i => !i.latest);
  const active = items.filter(i => i.alerts.length);
  const [params] = useSearchParams();
  const [view, setView] = useState<'missing' | 'alerts' | 'unknown' | null>(params.get('review') === 'missing' ? 'missing' : params.get('review') === 'alerts' ? 'alerts' : null);
  const percent = new Intl.NumberFormat(sv ? 'sv-SE' : 'en-GB', { maximumFractionDigits: 2 });
  const tabs = [
    { key: 'missing', label: sv ? 'Äger utan egen analys' : 'Owned without my analysis', count: missing.length },
    { key: 'alerts', label: sv ? 'Aktiva notiser' : 'Active alerts', count: active.length },
    { key: 'unknown', label: sv ? 'Ej kopplade' : 'Unlinked', count: unlinked.length },
  ] as const;
  return <section id="holding-alerts" className="scroll-mt-20 rounded-xl border bg-card p-4 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <Bell className={active.length ? "mr-1 h-4 w-4 fill-primary/20 text-primary" : "mr-1 h-4 w-4 text-muted-foreground"} />
      {tabs.map(tab => <Button key={tab.key} size="sm" variant={view === tab.key ? 'secondary' : 'ghost'}
        aria-expanded={view === tab.key} onClick={() => setView(view === tab.key ? null : tab.key)}>
        {tab.label} <span className="ml-2 rounded-full bg-primary/10 px-2 text-primary">{tab.count}</span>
      </Button>)}
      <Link to="/settings" className="text-xs text-muted-foreground hover:underline sm:ml-auto">{sv ? 'Notisinställningar' : 'Alert settings'}</Link>
    </div>
    {!view && active.length > 0 && <button className="mt-2 flex flex-wrap gap-3 px-2 text-xs text-muted-foreground hover:text-primary" onClick={() => setView('alerts')}>
      {(['missing', 'stale', 'mos', 'decline'] as const).map((kind,index) => {
        const count = active.filter(row => row.alerts.includes(kind)).length;
        const names = sv ? ['Saknar analys', 'Dags att uppdatera', 'MOS uppnådd', 'Kursfall'] : ['Missing analysis', 'Due for review', 'MOS reached', 'Price decline'];
        return count ? <span key={kind}>{names[index]} · {count}</span> : null;
      })}
    </button>}
    {view && <div className="mt-3 max-h-96 divide-y overflow-auto border-t">
      {view === 'unknown' ? <>
        <Link className="block py-3 text-primary" to="/portfolio?view=distribution">{sv ? 'Koppla innehav för att kontrollera analysstatus' : 'Link holdings to check analysis status'} →</Link>
        {unlinked.map((name,i) => <p className="py-2" key={i}>{name}</p>)}
      </> : (view === 'missing' ? missing : active).map(({ company, latest, weight, change, alerts }) => {
        const labels = {
          missing: sv ? 'Ingen färdig analys' : 'No completed analysis',
          stale: (sv ? 'Senast analyserat ' : 'Last analysed ') + latest?.created_at.slice(0,10),
          mos: 'MOS +' + percent.format(latest?.margin_of_safety ?? 0) + '% · +' + percent.format(change ?? 0) + '%',
          decline: (sv ? 'Sedan analys ' : 'Since analysis ') + percent.format(change ?? 0) + '%',
        };
        return <Link key={company.id} to={'/company/' + company.id} className="flex flex-wrap items-center gap-2 py-3 hover:text-primary">
          <span className="font-medium">{company.name}</span>
          {view === 'alerts' && alerts.map(reason => <span key={reason} className="rounded bg-muted px-2 py-1 text-xs">{labels[reason]}</span>)}
          <span className="ml-auto tabular-nums">{percent.format(weight * 100)}%</span>
        </Link>;
      })}
      {view !== 'unknown' && !(view === 'missing' ? missing : active).length && <p className="py-3">{sv ? 'Inga träffar bland kopplade innehav.' : 'No matches among linked holdings.'}</p>}
    </div>}
  </section>;
}
