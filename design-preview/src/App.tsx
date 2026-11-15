import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowDownUp, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen,
  Check, ChevronDown, ChevronRight, CircleHelp, FilePenLine, Globe2,
  LayoutDashboard, LayoutGrid, List, LockKeyhole, Menu, Plus, Search, SlidersHorizontal,
  StickyNote, TrendingUp, X,
} from 'lucide-react';
import { copy, type Copy, type Language } from './copy';
import {
  companies, financials, marginOfSafety, modelValue, scenarios,
  type Assumptions, type Company, type CompanyType,
} from './data';

type View = 'overview' | 'company' | 'analysis';
type CompanyTab = 'overview' | 'financials' | 'notes';
type Modal = 'about' | 'new' | 'note' | null;
interface Route { view: View; companyId: string; tab: CompanyTab }
interface Note { id: number; companyId: string; text: string; date: string }

function parseRoute(): Route {
  const [path, query = ''] = window.location.hash.slice(1).split('?');
  const [view, companyId = 'nordverk'] = path.split('/');
  const tab = new URLSearchParams(query).get('tab');
  return {
    view: view === 'company' || view === 'analysis' ? view : 'overview',
    companyId,
    tab: tab === 'financials' || tab === 'notes' ? tab : 'overview',
  };
}

function routeTo(view: View, companyId = 'nordverk', tab: CompanyTab = 'overview') {
  return `#${view}${view === 'overview' ? '' : `/${companyId}`}${tab === 'overview' ? '' : `?tab=${tab}`}`;
}

function useNumbers(language: Language) {
  const locale = language === 'sv' ? 'sv-SE' : 'en-GB';
  return {
    number: (value: number, decimals = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value),
    percent: (value: number | null) => value === null ? '—' : `${value > 0 ? '+' : ''}${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} %`,
    date: (value: string | null) => value ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`)) : '—',
  };
}

function CompanyMark({ company, large = false }: { company: Company; large?: boolean }) {
  return <span className={`company-mark ${company.color}${large ? ' large' : ''}`} aria-hidden="true">{company.initials}</span>;
}

function Rating({ company, t }: { company: Company; t: Copy }) {
  return <span className={`rating ${company.rating}`}><span />{t[company.rating]}</span>;
}

function Dialog({ title, description, close, t, children }: { title: string; description: string; close: () => void; t: Copy; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('textarea, select')?.focus();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" aria-describedby="dialog-description" onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="dialog-content">
        <button className="icon-button dialog-close" onClick={close} aria-label={t.close}><X size={18} /></button>
        <span className="dialog-symbol"><BookOpen size={23} /></span>
        <h2 id="dialog-title">{title}</h2>
        <p id="dialog-description" className="muted">{description}</p>
        {children}
      </div>
    </dialog>
  );
}

function Overview({ t, language, notes, companyData: companies, setModal }: { t: Copy; language: Language; notes: Note[]; companyData: Company[]; setModal: (modal: Modal) => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CompanyType | 'all'>('all');
  const [sort, setSort] = useState('recent');
  const [display, setDisplay] = useState<'list' | 'grid'>(() => window.matchMedia('(max-width: 620px)').matches ? 'grid' : 'list');
  const fmt = useNumbers(language);
  const filtered = companies.filter(company => (filter === 'all' || company.type === filter) && `${company.name} ${company.ticker}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a, b) => {
    if (sort === 'alphabetical') return a.name.localeCompare(b.name, language);
    if (sort === 'mos') return (marginOfSafety(b.price, b.fairValue) ?? -Infinity) - (marginOfSafety(a.price, a.fairValue) ?? -Infinity);
    return (b.analysedAt || '').localeCompare(a.analysedAt || '');
  });
  const tabs: { id: CompanyType | 'all'; label: string }[] = [{ id: 'all', label: t.all }, { id: 'stock', label: t.stock }, { id: 'investment', label: t.investment }, { id: 'fund', label: t.fund }];
  const defaultNotes = [
    { company: companies[0], text: t.noteOne, date: '2026-11-12' },
    { company: companies[2], text: t.noteTwo, date: '2026-11-08' },
    { company: companies[1], text: t.noteThree, date: '2026-11-06' },
  ];
  const notebook = [...notes.map(note => ({ company: companies.find(company => company.id === note.companyId)!, text: note.text, date: note.date })), ...defaultNotes].slice(0, 3);

  return <>
    <header className="page-heading">
      <div><p className="eyebrow">{t.workspace}</p><h1>{t.title}</h1><p className="page-subtitle">{t.subtitle}</p></div>
      <button className="button primary" onClick={() => setModal('new')}><Plus size={17} />{t.newAnalysis}</button>
    </header>

    <section className="stats-strip" aria-label={t.overview}>
      {[
        { label: t.tracked, value: companies.length, suffix: '01' },
        { label: t.completed, value: companies.filter(company => company.complete).length, suffix: '02' },
        { label: t.opportunities, value: companies.filter(company => (marginOfSafety(company.price, company.fairValue) ?? 0) > 20).length, suffix: '03', positive: true },
        { label: t.drafts, value: companies.filter(company => !company.complete).length, suffix: '04' },
      ].map(stat => <div className="stat" key={stat.suffix}><div className="stat-top"><span>{stat.label}</span><span className="stat-index">{stat.suffix}</span></div><strong className={stat.positive ? 'positive' : ''}>{String(stat.value).padStart(2, '0')}</strong></div>)}
    </section>

    <div className="resume-row">
      <section className="resume-card">
        <div className="resume-copy"><p className="eyebrow"><span className="live-dot" />{t.resumeEyebrow}</p><h2>{t.resumeTitle}</h2><p>{t.resumeText}</p></div>
        <div className="resume-action"><span className="draft-label"><FilePenLine size={13} />{t.draft}<span>·</span>{t.resumeProgress}</span><a className="button primary" href={routeTo('analysis')}>{t.resumeAction}<ArrowRight size={16} /></a></div>
      </section>
      <section className="focus-card"><h2>{t.focus}<span>02</span></h2>
        <a href={routeTo('analysis', 'alva')}><span className="focus-icon"><SlidersHorizontal size={16} /></span><span><strong>{t.focusOne}</strong><small>{t.focusOneMeta}</small></span><ChevronRight size={15} /></a>
        <a href={routeTo('company', 'viken')}><span className="focus-icon"><BookOpen size={16} /></span><span><strong>{t.focusTwo}</strong><small>{t.focusTwoMeta}</small></span><ChevronRight size={15} /></a>
      </section>
    </div>

    <div className="library-layout">
      <section className="library">
        <div className="section-heading"><div><h2>{t.library}<span className="count">{companies.length}</span></h2><p>{t.librarySubtitle}</p></div><div className="view-switch" aria-label={t.library}><button className={display === 'list' ? 'active' : ''} aria-label={t.listView} aria-pressed={display === 'list'} onClick={() => setDisplay('list')}><List size={17} /></button><button className={display === 'grid' ? 'active' : ''} aria-label={t.gridView} aria-pressed={display === 'grid'} onClick={() => setDisplay('grid')}><LayoutGrid size={16} /></button></div></div>
        <div className="filter-tabs" aria-label={t.company}>
          {tabs.map(tab => <button key={tab.id} onClick={() => setFilter(tab.id)} className={filter === tab.id ? 'active' : ''} aria-pressed={filter === tab.id}>{tab.label}<span>{companies.filter(company => tab.id === 'all' || company.type === tab.id).length}</span></button>)}
        </div>
        <div className="table-tools"><label className="search-field"><Search size={16} /><input type="search" aria-label={t.searchLabel} placeholder={t.search} value={query} onChange={event => setQuery(event.target.value)} /></label><label className="sort-field"><ArrowDownUp size={14} /><select aria-label={t.sortLabel} value={sort} onChange={event => setSort(event.target.value)}><option value="recent">{t.recent}</option><option value="mos">{t.highestMos}</option><option value="alphabetical">{t.alphabetical}</option></select><ChevronDown size={13} /></label></div>
        {filtered.length === 0 ? <div className="empty-state"><Search size={25} /><p>{t.noResults}</p><button className="text-button" onClick={() => { setQuery(''); setFilter('all'); }}>{t.clearSearch}</button></div> : display === 'list' ? <div className="table-scroll"><table className="company-table"><caption className="sr-only">{t.tableCaption}</caption><thead><tr><th>{t.company}</th><th className="numeric">{t.price}</th><th className="numeric">{t.fairValue}</th><th className="numeric"><abbr title={t.mos}>MOS</abbr>{sort === 'mos' && <ArrowDown size={11} />}</th><th>{t.rating}</th><th><span className="sr-only">{t.openAnalysis}</span></th></tr></thead><tbody>
          {filtered.map(company => <tr key={company.id}><td><a className="company-identity" href={routeTo('company', company.id)}><CompanyMark company={company} /><span><strong>{company.name}</strong><small>{company.ticker}<span>·</span>{t[company.sector]}</small></span></a></td><td className="numeric">{fmt.number(company.price)}</td><td className="numeric fair-value">{company.fairValue === null ? '—' : fmt.number(company.fairValue)}</td><td className={`numeric mos-value ${(marginOfSafety(company.price, company.fairValue) ?? 0) >= 20 ? 'positive' : ''}`}>{fmt.percent(marginOfSafety(company.price, company.fairValue))}</td><td><Rating company={company} t={t} /></td><td><a className="row-link" href={routeTo('company', company.id)} aria-label={`${t.openCompany} ${company.name}`}><ArrowUpRight size={16} /></a></td></tr>)}
        </tbody></table></div> : <div className="company-grid">{filtered.map(company => <a className="company-tile" href={routeTo('company', company.id)} key={company.id}><div className="tile-top"><CompanyMark company={company} /><ArrowUpRight size={17} /></div><h3>{company.name}</h3><p className="muted small">{company.ticker} · {t[company.sector]}</p><div className="tile-values"><span>{t.price}<strong>{fmt.number(company.price)}</strong></span><span>{t.mos}<strong className={(marginOfSafety(company.price, company.fairValue) ?? 0) >= 20 ? 'positive' : ''}>{fmt.percent(marginOfSafety(company.price, company.fairValue))}</strong></span></div><Rating company={company} t={t} /></a>)}</div>}
        <div className="table-footnote"><span>{t.tableCaption}</span><span>SEK</span></div>
      </section>

      <aside className="notebook"><div className="section-heading"><h2><StickyNote size={16} />{t.notebook}</h2></div><div className="notebook-entries">{notebook.map((note, index) => <a href={routeTo('company', note.company.id, 'notes')} className="notebook-entry" key={`${note.company.id}-${index}`}><div><span className="note-company">{note.company.name}</span><ArrowUpRight size={13} /></div><p>{note.text}</p><small>{fmt.date(note.date)}</small></a>)}</div><div className="perspective"><span className="eyebrow">{t.methodEyebrow}</span><span className="perspective-line" /><h3>{t.methodTitle}</h3><p>{t.methodText}</p></div></aside>
    </div>
  </>;
}

function FinancialHistory({ company, t, language, table = false }: { company: Company; t: Copy; language: Language; table?: boolean }) {
  const fmt = useNumbers(language);
  const factor = company.eps / 7.63;
  const history = financials.map(row => ({ ...row, revenue: Math.round(row.revenue * factor), ebit: Math.round(row.ebit * factor), cashflow: Math.round(row.cashflow * factor) }));
  return <section className="panel financial-panel"><div className="panel-heading"><div><h2>{t.development}</h2><p>{t.developmentSubtitle}</p></div><span className="period-label">2021 — 2025</span></div>{table ? <div className="table-scroll"><table className="financial-table"><caption className="sr-only">{t.financialCaption}</caption><thead><tr><th>{t.year}</th><th>{t.revenue}</th><th>{t.ebit}</th><th>{t.margin}</th><th>{t.cashflow}</th></tr></thead><tbody>{history.map(row => <tr key={row.year}><th>{row.year}</th><td>{fmt.number(row.revenue, 0)}</td><td>{fmt.number(row.ebit, 0)}</td><td>{fmt.number(row.ebit / row.revenue * 100)} %</td><td>{fmt.number(row.cashflow, 0)}</td></tr>)}</tbody></table></div> : <>
    <div className="chart-legend"><span><i />{t.revenue}</span><span><i />{t.ebit}</span></div>
    <div className="history-chart" role="img" aria-label={`${t.financialCaption}. ${history.map(row => `${row.year}: ${t.revenue} ${row.revenue}, ${t.ebit} ${row.ebit}`).join('; ')}`}>
      <div className="chart-grid" aria-hidden="true">{[100, 75, 50, 25, 0].map(value => <div key={value}><span>{fmt.number(history[4].revenue * 1.15 * value / 100, 0)}</span><i /></div>)}</div>
      <div className="chart-bars" aria-hidden="true">{history.map(row => <div className="bar-group" key={row.year}><div className="bars"><div style={{ height: `${row.revenue / history[4].revenue / 1.15 * 100}%` }} /><div style={{ height: `${row.ebit / history[4].revenue / 1.15 * 100}%` }} /></div><span>{row.year}</span></div>)}</div>
    </div>
    <a className="text-button chart-table-link" href={routeTo('company', company.id, 'financials')}>{t.financialsTab}<ArrowRight size={14} /></a>
  </>}</section>;
}

function CompanyPage({ company, tab, t, language, notes, savedAssumptions, setModal }: { company: Company; tab: CompanyTab; t: Copy; language: Language; notes: Note[]; savedAssumptions?: Assumptions; setModal: (modal: Modal) => void }) {
  const fmt = useNumbers(language);
  const value = savedAssumptions ? modelValue(company, savedAssumptions) : company.fairValue;
  const companyNotes = notes.filter(note => note.companyId === company.id);
  const existingNote = company.id === 'nordverk' ? t.noteOne : company.id === 'alva' ? t.noteTwo : company.id === 'lund' ? t.noteThree : null;
  return <>
    <a className="back-link" href={routeTo('overview')}><ArrowLeft size={15} />{t.library}</a>
    <header className="page-heading company-page-heading"><div className="company-page-title"><CompanyMark company={company} large /><div><p className="eyebrow">{company.ticker}<span> / </span>{t[company.sector]}</p><h1>{company.name}</h1><p className="page-subtitle">{t.companySubtitle}</p></div></div><div className="heading-actions"><button className="button secondary" onClick={() => setModal('note')}><Plus size={16} />{t.writeNote}</button>{company.eps > 0 && <a className="button primary" href={routeTo('analysis', company.id)}>{t.openAnalysis}<ArrowUpRight size={16} /></a>}</div></header>
    <section className="stats-strip company-stats"><div className="stat"><span>{t.currentPrice}</span><strong>{fmt.number(company.price)}<small>SEK</small></strong></div><div className="stat"><span>{t.fairValue}</span><strong>{value === null ? '—' : fmt.number(value)}<small>SEK</small></strong></div><div className="stat"><span>{t.mos}</span><strong className={(marginOfSafety(company.price, value) ?? 0) >= 20 ? 'positive' : ''}>{fmt.percent(marginOfSafety(company.price, value))}</strong></div><div className="stat"><span>{t.rating}</span><div className="stat-rating"><Rating company={company} t={t} /></div></div></section>
    <nav className="company-tabs" aria-label={t.companies}>{(['overview', 'financials', 'notes'] as const).map(id => <a key={id} href={routeTo('company', company.id, id)} aria-current={tab === id ? 'page' : undefined} className={tab === id ? 'active' : ''}>{id === 'overview' ? t.overviewTab : id === 'financials' ? t.financialsTab : t.notesTab}{id === 'notes' && <span>{companyNotes.length + (existingNote ? 1 : 0)}</span>}</a>)}</nav>
    {tab === 'notes' ? <section className="panel notes-panel"><div className="panel-heading"><div><h2>{t.notesTab}</h2><p>{company.name}</p></div><button className="button secondary" onClick={() => setModal('note')}><Plus size={16} />{t.writeNote}</button></div>{!existingNote && !companyNotes.length ? <p className="empty-state">{t.notesEmpty}</p> : <div className="company-notes">{companyNotes.map(note => <article key={note.id}><span>{fmt.date(note.date)}</span><p>{note.text}</p></article>)}{existingNote && <article><span>{fmt.date(company.analysedAt)}</span><p>{existingNote}</p></article>}</div>}</section> : company.eps === 0 ? <section className="panel empty-state"><BookOpen size={28} /><p>{t.unreviewed}</p><button className="button secondary" onClick={() => setModal('note')}>{t.writeNote}</button></section> : <div className="research-layout"><div className="research-main">{tab === 'overview' && <section className="panel thesis-panel"><div className="panel-heading"><div><p className="eyebrow">{t.companies}</p><h2>{t.research}</h2><p>{t.researchSubtitle}</p></div><BookOpen size={19} /></div><div className="thesis-items">{[{ title: t.thesisOne, text: t.thesisOneText }, { title: t.thesisTwo, text: t.thesisTwoText }, { title: t.thesisThree, text: t.thesisThreeText }].map((item, index) => <article key={item.title}><span>0{index + 1}</span><div><h3>{item.title}</h3><p>{item.text}</p></div></article>)}</div></section>}<FinancialHistory company={company} t={t} language={language} table={tab === 'financials'} /></div><aside className="research-aside"><section className="valuation-summary"><p className="eyebrow">{t.valuationSummary}</p><span>{t.fairValue}</span><strong>{value === null ? '—' : fmt.number(value)}<small>SEK</small></strong><p>{t.valuationSummaryText}</p><div className="valuation-price"><span>{t.currentPrice}</span><span>{fmt.number(company.price)} SEK</span></div><a className="button primary" href={routeTo('analysis', company.id)}>{t.seeAssumptions}<ArrowUpRight size={16} /></a><small className="disclaimer">{t.valuationDisclaimer}</small></section><section className="observation"><span className="observation-icon"><Search size={18} /></span><h3>{t.observation}</h3><p>{t.observationText}</p><span className="small muted">{company.name}</span></section></aside></div>}
  </>;
}

function AnalysisPage({ company, t, language, savedAssumptions, save }: { company: Company; t: Copy; language: Language; savedAssumptions?: Assumptions; save: (assumptions: Assumptions) => void }) {
  const [assumptions, setAssumptions] = useState<Assumptions>(savedAssumptions || scenarios.base);
  const fmt = useNumbers(language);
  const value = modelValue(company, assumptions);
  const mos = marginOfSafety(company.price, value);
  const isSaved = !!savedAssumptions && Object.keys(assumptions).every(key => assumptions[key as keyof Assumptions] === savedAssumptions[key as keyof Assumptions]);
  const fields: { key: keyof Assumptions; title: string; help: string; min: number; max: number; step: number; suffix: string }[] = [
    { key: 'growth', title: t.growth, help: t.growthHelp, min: 0, max: 25, step: 0.5, suffix: '%' },
    { key: 'margin', title: t.operatingMargin, help: t.marginHelp, min: 5, max: 35, step: 0.5, suffix: '%' },
    { key: 'multiple', title: t.multiple, help: t.multipleHelp, min: 5, max: 45, step: 1, suffix: '×' },
  ];
  return <>
    <a className="back-link" href={routeTo('company', company.id)}><ArrowLeft size={15} />{company.name}</a>
    <header className="page-heading"><div><p className="eyebrow">{company.name} <span>/</span> 2026 — 2028</p><h1>{t.analysisTitle}</h1><p className="page-subtitle">{t.analysisSubtitle}</p></div><button className="button primary" onClick={() => save({ ...assumptions })}><Check size={16} />{t.saveDraft}</button></header>
    {company.eps === 0 ? <section className="panel empty-state">{t.unreviewed}</section> : <div className="analysis-layout"><div className="assumptions-column"><section className="panel assumptions-panel"><div className="panel-heading"><div><h2>{t.assumptions}</h2><p>{t.assumptionsSubtitle}</p></div><SlidersHorizontal size={19} /></div><fieldset className="scenario-fieldset"><legend>{t.scenario}</legend><div className="scenario-switch">{(['bear', 'base', 'bull'] as const).map(id => <button key={id} aria-pressed={Object.keys(assumptions).every(key => assumptions[key as keyof Assumptions] === scenarios[id][key as keyof Assumptions])} onClick={() => setAssumptions({ ...scenarios[id] })}>{t[id]}</button>)}</div></fieldset><div className="assumption-fields">{fields.map(field => <div className="assumption" key={field.key}><div><label htmlFor={`assumption-${field.key}`}>{field.title}</label><span className="assumption-value">{fmt.number(assumptions[field.key], field.key === 'multiple' ? 0 : 1)}<small>{field.suffix}</small></span></div><p id={`help-${field.key}`}>{field.help}</p><input id={`assumption-${field.key}`} aria-describedby={`help-${field.key}`} aria-valuetext={`${fmt.number(assumptions[field.key])} ${field.suffix}`} type="range" min={field.min} max={field.max} step={field.step} value={assumptions[field.key]} style={{ '--range-progress': `${(assumptions[field.key] - field.min) / (field.max - field.min) * 100}%` } as CSSProperties} onChange={event => setAssumptions(current => ({ ...current, [field.key]: Number(event.target.value) }))} /><div className="range-labels"><span>{field.min}{field.suffix}</span><span>{field.max}{field.suffix}</span></div></div>)}</div><button className="text-button reset-button" onClick={() => setAssumptions({ ...scenarios.base })}>{t.assumptionsReset}</button></section><section className="base-data"><h3>{t.baseData}</h3><div><span>{t.baseEps}</span><strong>{fmt.number(company.eps, 2)} SEK</strong></div><div><span>{t.baseMargin}</span><strong>{fmt.number(18.5)} %</strong></div><div><span>{t.horizon}</span><strong>{t.years}</strong></div></section></div>
      <div className="results-column"><section className="model-result" aria-live="polite" aria-atomic="true"><p className="eyebrow"><span className="live-dot" />{t.resultEyebrow}</p><span className="result-label">{t.resultLabel}</span><div className="result-number">{fmt.number(value)}<span>SEK</span></div><div className="model-price"><span>{t.currentPrice}</span><strong>{fmt.number(company.price)} SEK</strong></div><div className="result-rule" /><div className="result-metric"><span>{t.marginOfSafety}</span><strong>{fmt.percent(mos)}</strong></div><div className="mos-track" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, mos ?? 0))}%` }} /></div><div className="result-metric secondary-metric"><span>{t.difference}</span><strong>{fmt.percent(((value - company.price) / company.price) * 100)}</strong></div><p className="result-disclaimer">{t.valuationDisclaimer}</p></section>
      <section className="panel projection-panel"><div className="panel-heading"><div><h2>{t.projection}</h2><p>{t.projectionSubtitle}</p></div><TrendingUp size={19} /></div><table className="projection-table"><thead><tr><th>{t.year}</th><th><abbr title={t.eps}>EPS</abbr></th><th>P/E</th><th>{t.modelValue}</th></tr></thead><tbody>{[1, 2, 3].map(year => <tr key={year}><th>{2025 + year}</th><td>{fmt.number(modelValue(company, assumptions, year) / assumptions.multiple, 2)}</td><td>{assumptions.multiple}×</td><td>{fmt.number(modelValue(company, assumptions, year))}</td></tr>)}</tbody></table></section><p className="formula"><CircleHelp size={15} /><span>{t.formula}</span></p></div></div>}
    <div className={`save-status ${isSaved ? 'saved' : ''}`} role="status">{isSaved ? <Check size={14} /> : <span className="unsaved-dot" />}{isSaved ? t.savedShort : t.unsaved}</div>
  </>;
}

export default function App() {
  const [language, setLanguage] = useState<Language>('sv');
  const [route, setRoute] = useState(parseRoute);
  const [modal, setModal] = useState<Modal>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [noteText, setNoteText] = useState('');
  const [newCompanyId, setNewCompanyId] = useState('nordverk');
  const [drafts, setDrafts] = useState<Record<string, Assumptions>>({});
  const [announcement, setAnnouncement] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const t: Copy = copy[language];
  const companyData = companies.map(item => drafts[item.id] ? { ...item, fairValue: modelValue(item, drafts[item.id]) } : item);
  const company = companies.find(item => item.id === route.companyId) || companies[0];
  const valuationCompanyId = company.eps > 0 ? company.id : 'nordverk';
  const pageLabel = route.view === 'overview' ? t.overview : route.view === 'company' ? t.companies : t.valuation;
  useEffect(() => {
    const update = () => { setRoute(parseRoute()); setMobileMenu(false); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `Napsys — ${pageLabel}`;
  }, [language, pageLabel]);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [route]);
  useEffect(() => {
    if (!mobileMenu) return;
    const workspace = workspaceRef.current;
    if (workspace) workspace.inert = true;
    const focusable = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') || []);
    const focusFrame = window.requestAnimationFrame(() => focusable[0]?.focus());
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenu(false);
      if (event.key !== 'Tab') return;
      if (!sidebarRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        focusable[0]?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      if (workspace) workspace.inert = false;
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', handleKey);
      if (!document.querySelector('dialog[open]')) menuButtonRef.current?.focus();
    };
  }, [mobileMenu]);
  useEffect(() => {
    if (!announcement) return;
    const timeout = window.setTimeout(() => setAnnouncement(''), 4500);
    return () => window.clearTimeout(timeout);
  }, [announcement]);

  function saveNote(event: FormEvent) {
    event.preventDefault();
    if (!noteText.trim()) return;
    setNotes(current => [{ id: Date.now(), companyId: company.id, text: noteText.trim(), date: '2026-11-14' }, ...current]);
    setNoteText('');
    setModal(null);
    setAnnouncement(t.noteSaved);
    window.location.hash = routeTo('company', company.id, 'notes');
  }

  const navItems = [
    { view: 'overview' as const, label: t.overview, Icon: LayoutDashboard, href: routeTo('overview') },
    { view: 'company' as const, label: t.companies, Icon: BookOpen, href: routeTo('company', company.id) },
    { view: 'analysis' as const, label: t.valuation, Icon: SlidersHorizontal, href: routeTo('analysis', valuationCompanyId) },
  ];
  return <div className="app-shell">
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); mainRef.current?.focus(); }}>{t.skip}</a>
    {mobileMenu && <button className="sidebar-backdrop" aria-label={t.close} onClick={() => setMobileMenu(false)} />}
    <aside ref={sidebarRef} className={`sidebar ${mobileMenu ? 'is-open' : ''}`} role={mobileMenu ? 'dialog' : undefined} aria-modal={mobileMenu || undefined} aria-label={t.navigation}>
      <button className="icon-button sidebar-close" onClick={() => setMobileMenu(false)} aria-label={t.close}><X size={18} /></button>
      <a className="brand" href={routeTo('overview')}><span className="brand-mark"><TrendingUp size={22} strokeWidth={2.2} /></span><span>napsys<span className="brand-period">.</span></span></a>
      <div className="workspace-badge"><span className="workspace-avatar">N</span><span>{t.workspace}<small>Napsys</small></span><LockKeyhole size={13} /></div>
      <p className="nav-label">{t.navigation}</p>
      <nav>{navItems.map(item => <a href={item.href} onClick={() => setMobileMenu(false)} key={item.view} className={route.view === item.view ? 'active' : ''} aria-current={route.view === item.view ? 'page' : undefined}><item.Icon size={18} strokeWidth={1.7} /><span>{item.label}</span>{route.view === item.view && <span className="nav-active-dot" />}</a>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-rule" /><p className="sidebar-tagline">{t.tagline}</p><button className="sidebar-about" onClick={() => { setModal('about'); setMobileMenu(false); }}><CircleHelp size={16} />{t.about}<ArrowUpRight size={13} /></button><div className="proposal-label"><span />{t.sample}</div></div>
    </aside>
    <div ref={workspaceRef} className="workspace-shell"><header className="topbar"><div className="breadcrumb"><button ref={menuButtonRef} className="icon-button mobile-menu" aria-label={t.menu} aria-expanded={mobileMenu} onClick={() => setMobileMenu(current => !current)}><Menu size={20} /></button><span>Napsys</span><ChevronRight size={12} /><strong>{pageLabel}</strong></div><div className="topbar-end"><span className="sample-indicator"><span />{t.sample}</span><span className="topbar-divider" /><button className="language-button" onClick={() => setLanguage(current => current === 'sv' ? 'en' : 'sv')} aria-label={t.languageLabel}><Globe2 size={15} />{language.toUpperCase()}</button></div></header>
      <main id="main-content" className="main-content" ref={mainRef} tabIndex={-1}><div className="page-content" key={route.view}>
        {route.view === 'overview' ? <Overview t={t} language={language} notes={notes} companyData={companyData} setModal={setModal} /> : route.view === 'company' ? <CompanyPage company={company} tab={route.tab} t={t} language={language} notes={notes} savedAssumptions={drafts[company.id]} setModal={setModal} /> : <AnalysisPage key={company.id} company={company} t={t} language={language} savedAssumptions={drafts[company.id]} save={assumptions => { setDrafts(current => ({ ...current, [company.id]: assumptions })); setAnnouncement(t.saved); }} />}
        <footer className="page-footer"><span><span className="footer-dot" />{t.sampleNote}</span><span>Napsys / 2026</span></footer>
      </div></main>
    </div>
    {announcement && <div className="toast" role="status"><Check size={16} />{announcement}</div>}
    {modal === 'about' && <Dialog title={t.aboutTitle} description={t.aboutDescription} close={() => setModal(null)} t={t}><div className="about-items">{[{ title: t.aboutOne, text: t.aboutOneText }, { title: t.aboutTwo, text: t.aboutTwoText }, { title: t.aboutThree, text: t.aboutThreeText }].map((item, index) => <div key={item.title}><span>0{index + 1}</span><div><h3>{item.title}</h3><p>{item.text}</p></div></div>)}</div><p className="modal-footnote">{t.aboutFootnote}</p></Dialog>}
    {modal === 'new' && <Dialog title={t.newTitle} description={t.newDescription} close={() => setModal(null)} t={t}><form onSubmit={event => { event.preventDefault(); setModal(null); window.location.hash = routeTo('analysis', newCompanyId); }}><label className="form-label" htmlFor="new-company">{t.selectCompany}</label><select className="form-select" id="new-company" value={newCompanyId} onChange={event => setNewCompanyId(event.target.value)}>{companies.filter(item => item.eps > 0).map(item => <option key={item.id} value={item.id}>{item.name} · {item.ticker}</option>)}</select><div className="dialog-actions"><button className="button secondary" type="button" onClick={() => setModal(null)}>{t.cancel}</button><button className="button primary" type="submit">{t.begin}<ArrowRight size={16} /></button></div></form></Dialog>}
    {modal === 'note' && <Dialog title={t.noteTitle} description={t.noteDescription} close={() => setModal(null)} t={t}><form onSubmit={saveNote}><label className="form-label" htmlFor="note-text">{t.noteLabel} · {company.name}</label><textarea id="note-text" autoFocus value={noteText} onChange={event => setNoteText(event.target.value)} placeholder={t.notePlaceholder} maxLength={2000} rows={5} required /><div className="dialog-actions"><button className="button secondary" type="button" onClick={() => setModal(null)}>{t.cancel}</button><button className="button primary" type="submit" disabled={!noteText.trim()}>{t.saveNote}<Check size={16} /></button></div></form></Dialog>}
  </div>;
}
