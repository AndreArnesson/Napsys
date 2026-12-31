import { HoldingAlerts } from '@/components/company/HoldingAlerts';
import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { CompanyCard } from '@/components/company/CompanyCard';
import { CompanySearch } from '@/components/company/CompanySearch';
import { WatchlistSection } from '@/components/watchlist/WatchlistSection';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Plus, Search, Building2, Loader2, Trash2, Pencil, ArrowUpDown, AlertTriangle, X, Clock, FileText, Users, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { CURRENCIES, EXCHANGES } from '@/lib/companyMarkets';
import { borsdataCompanyFields } from '@/lib/borsdata';
import { borsdataTranslations } from '@/i18n/borsdata';
import { dashboardExperience } from '@/i18n/dashboardExperience';
import { useMontrose } from '@/hooks/useMontrose';
import { montroseCopy } from '@/i18n/montrose';
import { Skeleton } from '@/components/ui/skeleton';

type Ownership = 'all' | 'owned' | 'unowned';
type SortOption = 'weight' | 'latest_updated' | 'latest_analysis' | 'name_asc' | 'name_desc' | 'price_up' | 'price_down' | 'mos_high' | 'mos_low';
type TypeFilter = 'all' | 'stock' | 'investment_company' | 'fund' | 'etf';

export default function Dashboard() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const copy = dashboardExperience[language];
  const typeFilters: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: copy.all }, { value: 'stock', label: copy.stocks },
    { value: 'investment_company', label: copy.investmentCompanies },
    { value: 'fund', label: copy.funds }, { value: 'etf', label: copy.etfs },
  ];
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyTicker, setNewCompanyTicker] = useState('');
  const [newReportingCurrency, setNewReportingCurrency] = useState('');
  const [newTradingCurrency, setNewTradingCurrency] = useState('');
  const [newExchange, setNewExchange] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const broker = montroseCopy[language];
  const { data: holdings, isError: holdingsError } = useMontrose(user?.id);
  const [ownership, setOwnership] = useState<Ownership>('all');
  const ownershipFilter = holdings?.snapshot ? ownership : 'all';
  const [sortBy, setSortBy] = useState<SortOption>('latest_analysis');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  // Fetch user's companies with their latest analysis
  const { data: companies, isLoading: companiesLoading, isError: companiesError, refetch: refetchCompanies } = useQuery({
    queryKey: ['companies', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('companies')
        .select(`
          *,
          analyses (
            id,
            rating,
            is_draft,
            margin_of_safety,
            visible_sections,
            user_id,
            updated_at,
            created_at,
            imported,
            current_price,
            projections
          )
        `)
        .eq('user_id', user!.id)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  // Fetch companies shared with user
  const { data: sharedCompanies, isLoading: sharedLoading, isError: sharedError, refetch: refetchShared } = useQuery({
    queryKey: ['shared-companies', user?.id],
    queryFn: async () => {
      // RLS includes both individual grants and a companion sharing all analyses.
      const { data, error } = await supabase
        .from('companies')
        .select(`
          *,
          analyses (
            id,
            rating,
            margin_of_safety,
            updated_at,
            created_at,
            imported,
            current_price,
            projections
          )
        `)
        .neq('user_id', user!.id)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  // Fetch unresolved price fetch errors
  const { data: priceErrors, refetch: refetchErrors } = useQuery({
    queryKey: ['price-fetch-errors', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('price_fetch_errors')
        .select('id, ticker, error_message, created_at, company_id')
        .eq('resolved', false)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const dismissError = async (errorId: string) => {
    await supabase.from('price_fetch_errors').update({ resolved: true } as any).eq('id', errorId);
    refetchErrors();
  };

  const dismissAllErrors = async () => {
    if (!priceErrors?.length) return;
    const ids = priceErrors.map(e => e.id);
    for (const id of ids) {
      await supabase.from('price_fetch_errors').update({ resolved: true } as any).eq('id', id);
    }
    refetchErrors();
    toast.success(copy.allResolved);
  };

  const marketFieldsValid = CURRENCIES.includes(newReportingCurrency) && CURRENCIES.includes(newTradingCurrency)
    && EXCHANGES.some(exchange => exchange.value !== 'other' && exchange.value === newExchange);

  const handleCreateCompany = async () => {
    if (!user || creating) return;
    if (!newCompanyName.trim()) {
      toast.error(t.dashboard.companyNameRequired);
      return;
    }
    if (!marketFieldsValid) {
      toast.error(t.dashboard.companyMarketFieldsRequired);
      return;
    }

    const name = newCompanyName.trim();
    const ticker = newCompanyTicker.trim();
    const exchange = newExchange;
    setCreating(true);
    try {
      const { data: newCompany, error } = await supabase
        .from('companies')
        .insert({
          name,
          ticker: ticker || null,
          user_id: user.id,
          reporting_currency: newReportingCurrency,
          trading_currency: newTradingCurrency,
          exchange,
        })
        .select()
        .single();
      if (error) throw error;

      toast.success(t.dashboard.companyCreated);
      setNewCompanyName('');
      setNewCompanyTicker('');
      setNewReportingCurrency('');
      setNewTradingCurrency('');
      setNewExchange('');
      setDialogOpen(false);
      refetchCompanies();

      // Auto-fetch stock price if ticker was provided
      if (ticker && newCompany) {
        supabase.functions.invoke('fetch-stock-price', {
          body: { ticker, exchange },
        }).then(({ data: priceData }) => {
          if (priceData?.price) {
            supabase.from('companies').update({ current_price: priceData.price }).eq('id', newCompany.id)
              .then(() => refetchCompanies());
          }
        }).catch(() => { /* silent fail for auto-fetch */ });
      }
    } catch (error) {
      toast.error(t.dashboard.companyCreateFailed);
      console.error(error);
    } finally {
      setCreating(false);
    }
  };

  const getPriceChange = (company: any) => {
    const sorted = [...(company.analyses || [])].sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const latest = sorted[0];
    if (!latest?.current_price || !company.current_price) return undefined;
    return ((company.current_price - latest.current_price) / latest.current_price) * 100;
  };

  const getLatestAnalysisDate = (company: any) => {
    const sorted = [...(company.analyses || [])].sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return sorted[0]?.created_at ? new Date(sorted[0].created_at).getTime() : 0;
  };

  const getLatestMOS = (company: any) => {
    const sorted = [...(company.analyses || [])].sort(
      (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const projections = sorted[0]?.projections;
    if (!Array.isArray(projections)) return null;
    const currentYear = new Date().getFullYear();
    for (const year of [currentYear, currentYear + 1]) {
      const projection = projections.find((item: any) =>
        (item?.quarter === undefined || item?.quarter === null) && item?.year === year &&
        typeof item?.mos === 'number' && Number.isFinite(item.mos)
      );
      if (projection) return projection.mos;
    }
    return null;
  };

  const sortCompanies = (list: any[]) => {
    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'weight':
          return (holdings?.weights.get(b.id) ?? -1) - (holdings?.weights.get(a.id) ?? -1);
        case 'latest_updated':
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        case 'latest_analysis':
          return getLatestAnalysisDate(b) - getLatestAnalysisDate(a);
        case 'name_asc':
          return a.name.localeCompare(b.name, 'sv');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'sv');
        case 'price_up':
          return (getPriceChange(b) ?? -Infinity) - (getPriceChange(a) ?? -Infinity);
        case 'price_down':
          return (getPriceChange(a) ?? Infinity) - (getPriceChange(b) ?? Infinity);
        case 'mos_high':
          return (getLatestMOS(b) ?? -Infinity) - (getLatestMOS(a) ?? -Infinity);
        case 'mos_low':
          return (getLatestMOS(a) ?? Infinity) - (getLatestMOS(b) ?? Infinity);
        default:
          return 0;
      }
    });
  };

  const matchesFilters = (company: any) => {
    const matchesSearch =
      company.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      company.ticker?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType =
      typeFilter === 'all' || (company.company_type || 'stock') === typeFilter;
    return matchesSearch && matchesType;
  };

  const filtersActive = !!searchQuery.trim() || typeFilter !== 'all' || ownershipFilter !== 'all';
  const resetFilters = () => { setSearchQuery(''); setTypeFilter('all'); setOwnership('all'); };
  const filteredCompanies = sortCompanies(companies?.filter(company => {
    if (!matchesFilters(company)) return false;
    return ownershipFilter === 'all' || holdings?.weights.has(company.id) === (ownershipFilter === 'owned');
  }) || []);
  const filteredShared = sortCompanies(sharedCompanies?.filter(matchesFilters) || []);

  const unfinishedAnalyses = useMemo(() => {
    const result: { companyId: string; companyName: string; analysisId: string; createdAt: string }[] = [];
    for (const company of companies || []) {
      const latestAnalysis = [...(company.analyses || [])].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )[0];
      if (latestAnalysis?.is_draft) {
        result.push({ companyId: company.id, companyName: company.name, analysisId: latestAnalysis.id, createdAt: latestAnalysis.created_at });
      }
    }
    return result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [companies]);


  return (
    <MainLayout>
      <div className="space-y-8 md:space-y-10">
        {/* Header */}
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="section-eyebrow">{copy.eyebrow}</p>
            <h1 className="text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-4xl">{copy.title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{copy.description}</p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={(open) => { if (!creating) setDialogOpen(open); }}>
            <DialogTrigger asChild>
              <Button className="shrink-0 gap-2 self-start xl:self-auto">
                <Plus className="h-4 w-4" />
                {t.dashboard.addCompany}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{t.dashboard.addCompany}</DialogTitle>
                <DialogDescription>
                  {t.dashboard.addCompanyDescription}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={(event) => { event.preventDefault(); void handleCreateCompany(); }}>
              <div className="space-y-4 py-4">
                <CompanySearch disabled={creating} onSelect={instrument => {
                  const fields = borsdataCompanyFields(instrument);
                  setNewCompanyName(fields.name);
                  setNewCompanyTicker(fields.ticker);
                  setNewExchange(fields.exchange);
                  if (fields.currency) {
                    setNewReportingCurrency(fields.currency);
                    setNewTradingCurrency(fields.currency);
                  }
                }} />
                <p className="text-xs text-muted-foreground">{borsdataTranslations[language].checkMarket}</p>
                <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
                <div className="space-y-2">
                  <Label htmlFor="company-name">{t.company.name} *</Label>
                  <Input
                    id="company-name"
                    placeholder={t.company.namePlaceholder}
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    required
                    disabled={creating}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-ticker">{t.company.ticker}</Label>
                  <Input
                    id="company-ticker"
                    placeholder={t.company.tickerPlaceholder}
                    value={newCompanyTicker}
                    onChange={(e) => setNewCompanyTicker(e.target.value.toUpperCase())}
                    disabled={creating}
                  />
                </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="company-reporting-currency">{t.company.reportingCurrency} *</Label>
                    <Select value={newReportingCurrency} onValueChange={setNewReportingCurrency} required disabled={creating}>
                      <SelectTrigger id="company-reporting-currency"><SelectValue placeholder={t.company.selectCurrency} /></SelectTrigger>
                      <SelectContent>{CURRENCIES.map(currency => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company-trading-currency">{t.company.tradingCurrency} *</Label>
                    <Select value={newTradingCurrency} onValueChange={setNewTradingCurrency} required disabled={creating}>
                      <SelectTrigger id="company-trading-currency"><SelectValue placeholder={t.company.selectCurrency} /></SelectTrigger>
                      <SelectContent>{CURRENCIES.map(currency => <SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-exchange">{t.company.exchange} *</Label>
                  <Select value={newExchange} onValueChange={setNewExchange} required disabled={creating}>
                    <SelectTrigger id="company-exchange"><SelectValue placeholder={t.company.selectExchange} /></SelectTrigger>
                    <SelectContent>{EXCHANGES.filter(exchange => exchange.value !== 'other').map(exchange =>
                      <SelectItem key={exchange.value} value={exchange.value}>{language === 'en' ? exchange.englishLabel ?? exchange.label : exchange.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={creating} onClick={() => setDialogOpen(false)}>
                  {t.common.cancel}
                </Button>
                <Button type="submit" disabled={creating || !newCompanyName.trim() || !marketFieldsValid}>
                  {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t.common.add}
                </Button>
              </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {[
            { label: copy.companies, value: companies?.length, icon: Building2, loading: companiesLoading, error: companiesError },
            { label: copy.analyses, value: companies?.reduce((sum, company) => sum + (company.analyses?.length || 0), 0), icon: FileText, loading: companiesLoading, error: companiesError },
            { label: copy.inProgress, value: unfinishedAnalyses.length, icon: Clock, loading: companiesLoading, error: companiesError },
            { label: copy.shared, value: sharedCompanies?.length, icon: Users, loading: sharedLoading, error: sharedError },
          ].map(({ label, value, icon: Icon, loading, error }) => (
            <Card key={label} className="shadow-none">
              <CardContent className="p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
                  <Icon className="h-4 w-4 shrink-0 text-primary/60" />
                </div>
                {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-3xl font-semibold tracking-tight tabular-nums">{error ? '—' : value ?? 0}</p>}
              </CardContent>
            </Card>
          ))}
        </div>

        {holdings?.snapshot && companies && !companiesError && !holdingsError && (
          <HoldingAlerts companies={companies.map(c => ({ ...c, analyses: c.analyses?.filter(a => a.user_id === user?.id) }))} weights={holdings.weights}
            unlinked={holdings.positions.filter(p => !holdings.links.get(p.id)).map(p => p.name)} />
        )}

        {/* Unfinished Analyses */}
        {unfinishedAnalyses.length > 0 && (
          <div className="rounded-xl border border-primary/15 bg-primary/[0.025] p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10"><Clock className="h-4 w-4 text-primary" /></div>
              <div><h2 className="text-sm font-semibold">{copy.continueTitle}</h2><p className="mt-0.5 text-xs text-muted-foreground">{copy.continueDescription}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              {unfinishedAnalyses.map((item) => {
                const daysAgo = Math.floor((Date.now() - new Date(item.createdAt).getTime()) / 86_400_000);
                return (
                  <Link
                    key={item.analysisId}
                    to={`/company/${item.companyId}/analysis/${item.analysisId}`}
                    className="inline-flex min-h-10 items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm font-medium transition-colors hover:border-primary/30 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item.companyName}
                    <span className="text-xs font-normal text-muted-foreground">{daysAgo === 0 ? copy.today : `${daysAgo}${copy.daysAgo}`}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Price Fetch Error Notifications */}
        {priceErrors && priceErrors.length > 0 && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-destructive font-medium">
                <AlertTriangle className="h-4 w-4" />
                <span>{copy.priceErrors} ({priceErrors.length})</span>
              </div>
              <Button variant="ghost" size="sm" onClick={dismissAllErrors} className="text-xs text-muted-foreground">
                {copy.resolveAll}
              </Button>
            </div>
            <div className="space-y-1">
              {priceErrors.map((err) => (
                <div key={err.id} className="flex items-center justify-between text-sm">
                  <span>
                    <span className="font-mono font-medium">{err.ticker}</span>
                    <span className="text-muted-foreground ml-2">{err.error_message}</span>
                  </span>
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`${copy.resolve}: ${err.ticker}`} onClick={() => dismissError(err.id)}>
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}


        {/* Search and Sort */}
        <div className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-semibold">{copy.library}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{copy.libraryDescription}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={copy.search}
                aria-label={copy.search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-background/50 pl-10 pr-10"
              />
              {searchQuery && <Button type="button" size="icon" variant="ghost" className="absolute right-1 top-1 h-8 w-8" aria-label={copy.resetFilters} onClick={() => setSearchQuery('')}><X className="h-4 w-4" /></Button>}
            </div>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger className="w-full gap-2 sm:w-[220px]" aria-label={copy.sort}>
                <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {holdings?.snapshot && <SelectItem value="weight">{broker.sort}</SelectItem>}
                <SelectItem value="latest_updated">{copy.latestUpdated}</SelectItem>
                <SelectItem value="latest_analysis">{copy.latestAnalysis}</SelectItem>
                <SelectItem value="name_asc">{copy.nameAsc}</SelectItem>
                <SelectItem value="name_desc">{copy.nameDesc}</SelectItem>
                <SelectItem value="price_up">{copy.priceUp}</SelectItem>
                <SelectItem value="price_down">{copy.priceDown}</SelectItem>
                <SelectItem value="mos_high">{copy.mosHigh}</SelectItem>
                <SelectItem value="mos_low">{copy.mosLow}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            {typeFilters.map((f) => (
              <Button
                key={f.value}
                variant={typeFilter === f.value ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setTypeFilter(f.value)}
                aria-pressed={typeFilter === f.value}
                className={`h-9 rounded-lg px-3 text-sm ${typeFilter === f.value ? 'bg-primary/10 text-primary hover:bg-primary/15' : 'text-muted-foreground'}`}
              >
                {f.label}
              </Button>
            ))}
          </div>
          {holdingsError && <p role="alert" className="text-sm text-destructive">{broker.load}</p>}
          {holdings?.snapshot && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-4" role="group" aria-label={broker.ownership}>
              {(['all', 'owned', 'unowned'] as const).map(value => (
                <Button key={value} size="sm" variant={ownership === value ? 'secondary' : 'ghost'}
                  aria-pressed={ownership === value} onClick={() => setOwnership(value)}>{broker[value]}</Button>
              ))}
              <Link to="/portfolio?view=distribution" className="text-xs text-muted-foreground hover:underline sm:ml-auto">
                Montrose · {holdings.snapshot.snapshot_date} · {holdings.unmatched ? holdings.unmatched + ' ' + broker.unmatched : broker.link}
              </Link>
            </div>
          )}
        </div>

        <section className="space-y-4" aria-labelledby="my-companies-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="my-companies-heading" className="text-lg font-semibold">{t.dashboard.myCompanies} <span className="ml-1.5 rounded-md border bg-card px-2 py-0.5 align-middle text-xs font-medium text-muted-foreground">{companies?.length ?? '—'}</span></h2>
            {filtersActive && <span className="text-xs text-muted-foreground" role="status">{filteredCompanies.length} {copy.results}</span>}
          </div>
          {companiesLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={t.common.loading} aria-busy="true">
              {[0, 1, 2].map(index => <Card key={index}><CardContent className="space-y-5 p-6"><Skeleton className="h-11 w-3/4" /><Skeleton className="h-8 w-1/2" /><Skeleton className="h-20 w-full" /></CardContent></Card>)}
            </div>
          ) : companiesError ? (
            <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center"><AlertTriangle className="h-7 w-7 text-muted-foreground" /><h3 className="font-semibold">{copy.loadFailed}</h3><p className="text-sm text-muted-foreground">{copy.loadFailedDescription}</p><Button variant="outline" onClick={() => refetchCompanies()}>{copy.retry}</Button></CardContent></Card>
          ) : filteredCompanies.length === 0 ? (
            <Card className="border-dashed bg-card/60 shadow-none">
              <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-card">{filtersActive ? <Search className="h-6 w-6 text-primary/60" /> : <Building2 className="h-6 w-6 text-primary/60" />}</div>
                <CardTitle className="mt-5 text-lg">{filtersActive ? copy.noMatches : t.dashboard.noCompanies}</CardTitle>
                <CardDescription className="mt-2 max-w-sm leading-relaxed">
                  {filtersActive ? copy.noMatchesDescription : t.dashboard.noCompaniesDescription}
                </CardDescription>
                <Button variant={filtersActive ? 'outline' : 'default'} className="mt-5 gap-2" onClick={filtersActive ? resetFilters : () => setDialogOpen(true)}>
                  {!filtersActive && <Plus className="h-4 w-4" />}
                  {filtersActive ? copy.resetFilters : t.dashboard.addCompany}
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredCompanies.map((company) => {
                const sortedAnalyses = [...(company.analyses || [])].sort(
                  (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );
                const latestAnalysis = sortedAnalyses[0];
                const priceChangeSinceAnalysis = getPriceChange(company);
                return (
                  <div key={company.id} className="relative group">
                    {renamingId === company.id ? (
                      <Card className="animate-fade-in">
                        <CardContent className="py-4">
                          <form onSubmit={async (e) => {
                            e.preventDefault();
                            if (!renameValue.trim()) return;
                            await supabase.from('companies').update({ name: renameValue.trim() }).eq('id', company.id);
                            queryClient.invalidateQueries({ queryKey: ['companies'] });
                            setRenamingId(null);
                            toast.success(copy.renamed);
                          }} className="flex items-center gap-2">
                            <Input aria-label={copy.rename} value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus className="flex-1" />
                            <Button type="submit" size="sm">OK</Button>
                            <Button type="button" variant="ghost" size="icon" aria-label={t.common.cancel} onClick={() => setRenamingId(null)}><X className="h-4 w-4" /></Button>
                          </form>
                        </CardContent>
                      </Card>
                    ) : (
                      <>
                        <CompanyCard
                          company={company}
                          portfolioWeight={holdings?.weights.get(company.id)}
                          analysis={latestAnalysis ? {
                            rating: latestAnalysis.rating as 'buy' | 'hold' | 'sell' | null,
                            created_at: latestAnalysis.created_at,
                            projections: latestAnalysis.projections as any[],
                          } : null}
                          priceChange={priceChangeSinceAnalysis}
                          onlyImported={company.analyses?.length > 0 && company.analyses.every((a: any) => a.imported)}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="absolute right-10 top-3 z-10 h-8 w-8 text-muted-foreground/60 transition-colors hover:text-foreground"
                          aria-label={`${copy.rename}: ${company.name}`}
                          onClick={(e) => { e.preventDefault(); setRenamingId(company.id); setRenameValue(company.name); }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="absolute right-2 top-3 z-10 h-8 w-8 text-muted-foreground/60 transition-colors hover:text-destructive"
                              aria-label={`${copy.deleteCompany}: ${company.name}`}
                               type="button"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>{copy.deleteTitle} {company.name}?</AlertDialogTitle>
                              <AlertDialogDescription>{copy.deleteDescription}</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => {
                                // Delete all related data before company
                                await supabase.from('report_documents').delete().eq('company_id', company.id);
                                await supabase.from('quarterly_income_statement').delete().eq('company_id', company.id);
                                await supabase.from('quarterly_balance_sheet').delete().eq('company_id', company.id);
                                await supabase.from('income_statement').delete().eq('company_id', company.id);
                                await supabase.from('balance_sheet').delete().eq('company_id', company.id);
                                await supabase.from('timeline_events').delete().eq('company_id', company.id);
                                await supabase.from('insider_trades').delete().eq('company_id', company.id);
                                await supabase.from('shares').delete().eq('company_id', company.id);
                                await supabase.from('watchlist').delete().eq('company_id', company.id);
                                await supabase.from('analyses').delete().eq('company_id', company.id);
                                await supabase.from('companies').delete().eq('id', company.id);
                                queryClient.invalidateQueries({ queryKey: ['companies'] });
                                toast.success(`${company.name} ${copy.deleted}`);
                              }}>{t.common.delete}</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Shared With Me */}
        {ownershipFilter === 'all' && <section className="space-y-4" aria-labelledby="shared-companies-heading">
          <div className="flex items-start justify-between gap-3">
            <div><h2 id="shared-companies-heading" className="text-lg font-semibold">{t.dashboard.sharedWithMe} <span className="ml-1.5 rounded-md border bg-card px-2 py-0.5 align-middle text-xs font-medium text-muted-foreground">{sharedCompanies?.length ?? '—'}</span></h2><p className="mt-1 text-sm text-muted-foreground">{copy.sharedDescription}</p></div>
            <Link to="/companions" className="shrink-0 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-primary/5">{t.companions.title}</Link>
          </div>
          {sharedLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : sharedError ? (
            <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center"><h3 className="font-semibold">{copy.loadFailed}</h3><Button variant="outline" onClick={() => refetchShared()}>{copy.retry}</Button></CardContent></Card>
          ) : filteredShared.length === 0 ? (
            <Card className="border-dashed bg-card/60 shadow-none">
              <CardContent className="flex flex-col items-center justify-center py-8">
                <CardTitle className="text-base text-muted-foreground">
                  {filtersActive ? copy.noMatches : t.dashboard.noSharedCompanies}
                </CardTitle>
                <CardDescription className="mt-1 text-center text-sm">
                  {filtersActive ? copy.noMatchesDescription : t.dashboard.noSharedCompaniesDescription}
                </CardDescription>
                {filtersActive && <Button variant="outline" size="sm" className="mt-4" onClick={resetFilters}>{copy.resetFilters}</Button>}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredShared.map((company) => {
                const sortedAnalyses = [...(company.analyses || [])].sort(
                  (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );
                const latestAnalysis = sortedAnalyses[0];
                const priceChangeSinceAnalysis = getPriceChange(company);
                return (
                <CompanyCard
                  key={company.id}
                  company={company}
                  analysis={latestAnalysis ? {
                    rating: latestAnalysis.rating as 'buy' | 'hold' | 'sell' | null,
                    created_at: latestAnalysis.created_at,
                    projections: latestAnalysis.projections as any[],
                  } : null}
                  priceChange={priceChangeSinceAnalysis}
                  onlyImported={company.analyses?.length > 0 && company.analyses.every((a: any) => a.imported)}
                  isShared
                />
              )})}
            </div>
          )}
        </section>}
        <WatchlistSection />
      </div>
    </MainLayout>
  );
}
