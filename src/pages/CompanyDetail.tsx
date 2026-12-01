import { useState, useCallback, useEffect } from 'react';
import debounce from 'lodash/debounce';
import { useParams, Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { ShareCompanyDialog } from '@/components/company/ShareCompanyDialog';
import { CompanyAssistant } from '@/components/company/CompanyAssistant';
import { BorsdataLink } from '@/components/company/BorsdataLink';
import { companyLinksTranslations } from '@/i18n/companyLinks';
import { companyAssistantTranslations } from '@/i18n/companyAssistant';
import { researchExperience } from '@/i18n/researchExperience';
import { MOSBadge } from '@/components/company/MOSBadge';
import { AISummaryCard } from '@/components/company/AISummaryCard';
import { RatingBadge } from '@/components/company/RatingBadge';
import { CEOSection } from '@/components/company/CEOSection';
import { PilotskolanSection } from '@/components/company/PilotskolanSection';
import { KeyDataEditor } from '@/components/company/KeyDataEditor';
import { InsiderTable, InsiderTrade } from '@/components/company/InsiderTable';
import { InsiderOwnership, OwnershipEntry } from '@/components/company/InsiderOwnership';
import { InsiderOwnershipHistory } from '@/components/company/InsiderOwnershipHistory';
import { FileImportDialog, ParsedFinancialData, ParsedInsiderTrade, ParsedCompanyInfo } from '@/components/company/FileImportDialog';
import { ImageUpload } from '@/components/company/ImageUpload';
import { FundMetadataEditor } from '@/components/analysis/FundMetadataEditor';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ArrowLeft, Loader2, ChevronDown, Plus, Trash2, FileText, Settings2, Eye, EyeOff, ExternalLink, Building2, LockKeyhole } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { formatDistanceToNow, format } from 'date-fns';
import { sv, enUS } from 'date-fns/locale';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, BarChart, Bar } from 'recharts';
import { Pencil } from 'lucide-react';
import { createAnalysisWithSnapshot } from '@/lib/createAnalysis';

function CompanyNameEditor({ name, onSave }: { name: string; onSave: (name: string) => void }) {
  const { t, language } = useLanguage();
  const copy = researchExperience[language];
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(name);

  if (editing) {
    return (
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (editName.trim()) { onSave(editName.trim()); setEditing(false); } }}>
        <Input aria-label={copy.companyName} value={editName} onChange={(e) => setEditName(e.target.value)} className="h-auto min-w-0 flex-1 py-1 text-2xl font-semibold sm:text-3xl" autoFocus />
        <Button type="submit" variant="secondary" size="sm">{t.common.save}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => { setEditName(name); setEditing(false); }}>{t.common.cancel}</Button>
      </form>
    );
  }

  return (
    <div className="group flex min-w-0 items-center gap-2">
      <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">{name}</h1>
      <Button aria-label={copy.renameCompany} variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground" onClick={() => setEditing(true)}>
        <Pencil className="h-4 w-4" />
      </Button>
    </div>
  );
}

function AnalysisListItem({ analysis, companyId, locale, onDelete, onRename, readOnly = false }: {
  analysis: any;
  companyId: string;
  locale: any;
  onDelete: () => void;
  onRename: (name: string) => void;
  readOnly?: boolean;
}) {
  const { t, language } = useLanguage();
  const copy = researchExperience[language];
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState((analysis as any).name || '');

  return (
    <Card className="transition-colors hover:border-primary/30">
      <CardContent className="py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to={`/company/${companyId}/analysis/${analysis.id}`} className="flex min-w-0 flex-1 items-center gap-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary"><FileText className="h-5 w-5" /></span>
            <div className="min-w-0 space-y-1.5">
              {!editing && <span className="block truncate font-semibold">{analysis.name || copy.untitledAnalysis}</span>}
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-sm text-muted-foreground">{format(new Date(analysis.created_at), 'yyyy-MM-dd', { locale })}</span>
                <RatingBadge rating={analysis.rating as 'buy' | 'hold' | 'sell' | null} />
                <MOSBadge value={analysis.margin_of_safety} size="sm" />
                {analysis.is_draft && <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{copy.draft}</span>}
              </div>
            </div>
          </Link>
          {!readOnly && <div className="flex min-w-0 flex-wrap items-center gap-1">
            {editing ? (
              <form className="flex min-w-0 flex-1 flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); onRename(editName); setEditing(false); }}>
                <Input aria-label={copy.analysisName} value={editName} onChange={(e) => setEditName(e.target.value)} className="h-9 min-w-0 flex-[1_1_10rem] text-sm" autoFocus placeholder={copy.analysisNamePlaceholder} />
                <Button type="submit" variant="ghost" size="sm">{t.common.save}</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>{t.common.cancel}</Button>
              </form>
            ) : (
              <Button aria-label={copy.renameAnalysis} variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground" onClick={(e) => { e.stopPropagation(); setEditing(true); }}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button aria-label={copy.deleteAnalysis} variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={(e) => e.stopPropagation()}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{copy.deleteAnalysisQuestion}</AlertDialogTitle>
                  <AlertDialogDescription>{copy.deleteAnalysisDescription}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onDelete}>{t.common.delete}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>}
        </div>
        {analysis.summary_comment && (
          <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{analysis.summary_comment}</p>
        )}
      </CardContent>
    </Card>
  );
}

interface CEOData {
  name: string;
  since?: string;
  background?: string;
  compensation?: string;
  ownership?: string;
  notes?: string;
}

export default function CompanyDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const copy = researchExperience[language];
  const queryClient = useQueryClient();
  const locale = language === 'sv' ? sv : enUS;

  const navigate = useNavigate();
  const location = useLocation();
  const [enteredWithoutHistory] = useState(location.key === 'default');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') || 'overview';
  const activeTab = ['overview', 'financials', 'balance-sheet', 'insiders', 'analysis', 'assistant'].includes(requestedTab) ? requestedTab : 'overview';
  const goBack = () => {
    if (enteredWithoutHistory) navigate('/');
    else navigate(-1);
  };
  // Insider trades from DB
  const { data: insiderTrades = [] } = useQuery({
    queryKey: ['insider_trades', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('insider_trades' as any).select('*').eq('company_id', id!).order('date', { ascending: false });
      if (error) throw error;
      return (data || []).map((d: any) => ({
        id: d.id,
        date: d.date,
        person: d.person,
        position: d.position,
        type: d.type,
        volume: Number(d.volume),
        price: Number(d.price),
        currency: d.currency,
        instrument: d.instrument,
        isin: d.isin,
        nature: d.nature,
      })) as InsiderTrade[];
    },
    enabled: !!id,
  });
  const [descriptionOpen, setDescriptionOpen] = useState(true);
  const [moatsOpen, setMoatsOpen] = useState(true);
  const [creatingAnalysis, setCreatingAnalysis] = useState(false);
  const [localDescription, setLocalDescription] = useState('');
  const [localMoats, setLocalMoats] = useState('');
  const [localBusinessModel, setLocalBusinessModel] = useState('');
  const [localCompetition, setLocalCompetition] = useState('');
  const [richTextInited, setRichTextInited] = useState(false);

  const [generatingFinSummary, setGeneratingFinSummary] = useState(false);
  const [generatingInsiderSummary, setGeneratingInsiderSummary] = useState(false);
  const [generatingBalanceSummary, setGeneratingBalanceSummary] = useState(false);
  const [localFinSummary, setLocalFinSummary] = useState('');
  const [localInsiderSummary, setLocalInsiderSummary] = useState('');
  const [localBalanceSummary, setLocalBalanceSummary] = useState('');
  const [finSummaryInited, setFinSummaryInited] = useState(false);

  const { data: company, isLoading } = useQuery({
    queryKey: ['company', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('companies').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
  const isOwner = !!user && company?.user_id === user.id;

  // Init rich text values when company loads, preferring any unsaved localStorage draft
  useEffect(() => {
    if (!company || richTextInited) return;
    try {
      const draft = isOwner ? JSON.parse(localStorage.getItem(draftKey) || 'null') : null;
      setLocalDescription(draft?.description ?? company.description ?? '');
      setLocalMoats(draft?.moats ?? company.moats ?? '');
      setLocalBusinessModel(draft?.business_model ?? (company as any)?.business_model ?? '');
      setLocalCompetition(draft?.competition ?? (company as any)?.competition ?? '');
      if (draft && Object.keys(draft).length > 0) {
        supabase.from('companies').update(draft).eq('id', company.id).then(
          () => { try { localStorage.removeItem(draftKey); } catch {} },
          () => {}
        );
      }
    } catch {
      setLocalDescription(company.description || '');
      setLocalMoats(company.moats || '');
      setLocalBusinessModel((company as any)?.business_model || '');
      setLocalCompetition((company as any)?.competition || '');
    }
    setRichTextInited(true);
  }, [company]);

  useEffect(() => {
    if (!company || finSummaryInited) return;
    setLocalFinSummary((company as any)?.financial_summary || '');
    setLocalInsiderSummary((company as any)?.insider_summary || '');
    setLocalBalanceSummary((company as any)?.balance_sheet_summary || '');
    setFinSummaryInited(true);
  }, [company]);

  const { data: allAnalyses } = useQuery({
    queryKey: ['all-analyses', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('analyses').select('*').eq('company_id', id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const latestAnalysis = allAnalyses?.[0];

  const { data: incomeData } = useQuery({
    queryKey: ['income_statement', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('income_statement').select('*').eq('company_id', id).is('analysis_id', null).order('fiscal_year', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });

  const { data: balanceSheetData } = useQuery({
    queryKey: ['balance_sheet', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('balance_sheet').select('*').eq('company_id', id).is('analysis_id', null).order('fiscal_year', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id,
  });


  const updateCompany = useMutation({
    mutationFn: async (updates: Record<string, any>) => {
      if (!isOwner) throw new Error('Only the owner can edit this company');
      const { error } = await supabase.from('companies').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company', id] });
    },
    onError: () => toast.error(t.common.error),
  });

  const draftKey = `company-draft-${id}`;

  const saveFieldDraft = useCallback((field: string, value: string) => {
    if (!isOwner) return;
    try {
      const existing = JSON.parse(localStorage.getItem(draftKey) || '{}');
      localStorage.setItem(draftKey, JSON.stringify({ ...existing, [field]: value }));
    } catch {}
  }, [draftKey, isOwner]);

  const debouncedRemoteSave = useCallback(
    debounce(() => {
      if (!isOwner) return;
      try {
        const raw = localStorage.getItem(`company-draft-${id}`);
        if (!raw) return;
        const draft = JSON.parse(raw);
        updateCompany.mutate(draft, {
          onSuccess: () => { try { localStorage.removeItem(`company-draft-${id}`); } catch {} },
        });
      } catch {}
    }, 1500),
    [id, isOwner]
  );

  const handleTextChange = useCallback((field: string, value: string, setter: (v: string) => void) => {
    if (!isOwner) return;
    setter(value);
    saveFieldDraft(field, value);
    queryClient.setQueryData(['company', id], (old: any) => old ? { ...old, [field]: value } : old);
    debouncedRemoteSave();
  }, [saveFieldDraft, debouncedRemoteSave, id, queryClient, isOwner]);

  useEffect(() => () => { debouncedRemoteSave.flush(); }, [debouncedRemoteSave]);

  const ceoData: CEOData = (() => {
    const m = company?.management;
    if (!m) return { name: '' };
    if (typeof m === 'object') return m as unknown as CEOData;
    try { return JSON.parse(m) as CEOData; } catch { return { name: String(m) }; }
  })();

  const handleCEOUpdate = (newCeo: CEOData) => { updateCompany.mutate({ management: JSON.stringify(newCeo) }); };
  const handleKeyDataUpdate = (updates: Record<string, any>) => {
    const mapped: Record<string, any> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (key === 'reportingCurrency') mapped.reporting_currency = value;
      else if (key === 'tradingCurrency') mapped.trading_currency = value;
      else if (key === 'currentPrice') mapped.current_price = value;
      else if (key === 'exchange') mapped.exchange = value;
      else if (key === 'companyType') mapped.company_type = value;
      else mapped[key] = value;
    }
    updateCompany.mutate(mapped);
  };
  const handleOwnershipUpdate = (data: OwnershipEntry[]) => { updateCompany.mutate({ insider_ownership: data }); };

  const rawOwnership = (company as any)?.insider_ownership;
  const ownershipData: OwnershipEntry[] = Array.isArray(rawOwnership)
    ? rawOwnership.map((o: any) => ({ name: o.name || '', role: o.role || '', shares: o.shares || 0, percentage: o.percentage || 0 }))
    : [];

  const companyImages: string[] = ((company as any)?.images as string[]) || [];

  const generateFinancialSummary = async () => {
    if (!incomeData || incomeData.length === 0) return;
    setGeneratingFinSummary(true);
    try {
      const payload = {
        type: 'financial',
        companyName: company?.name,
        data: {
          income: incomeData,
          balance: balanceSheetData || [],
          currentPrice: company?.current_price,
          sharesOutstanding: company?.shares_outstanding,
        },
      };
      const { data: result, error } = await supabase.functions.invoke('ai-summary', { body: payload });
      if (error) throw error;
      if (result?.summary) {
        setLocalFinSummary(result.summary);
        toast.success('AI-sammanfattning genererad');
      }
    } catch (e: any) {
      console.error('Financial summary error:', e);
      const msg = e?.context ? ((await e.context.json().catch(() => null))?.error) : null;
      toast.error(msg || e?.message || 'Kunde inte generera sammanfattning');
    } finally {
      setGeneratingFinSummary(false);
    }
  };

  const saveFinancialSummary = async () => {
    await supabase.from('companies').update({ financial_summary: localFinSummary } as any).eq('id', id);
    queryClient.invalidateQueries({ queryKey: ['company', id] });
    toast.success('Sammanfattning sparad');
  };

  const generateInsiderSummary = async () => {
    if (!insiderTrades || insiderTrades.length === 0) return;
    setGeneratingInsiderSummary(true);
    try {
      const payload = {
        type: 'insider',
        companyName: company?.name,
        data: insiderTrades.slice(0, 100),
      };
      const { data: result, error } = await supabase.functions.invoke('ai-summary', { body: payload });
      if (error) throw error;
      if (result?.summary) {
        setLocalInsiderSummary(result.summary);
        toast.success('AI-sammanfattning genererad');
      }
    } catch (e: any) {
      console.error('Insider summary error:', e);
      const msg = e?.context ? ((await e.context.json().catch(() => null))?.error) : null;
      toast.error(msg || e?.message || 'Kunde inte generera sammanfattning');
    } finally {
      setGeneratingInsiderSummary(false);
    }
  };

  const saveInsiderSummary = async () => {
    await supabase.from('companies').update({ insider_summary: localInsiderSummary } as any).eq('id', id);
    queryClient.invalidateQueries({ queryKey: ['company', id] });
    toast.success('Sammanfattning sparad');
  };

  const generateBalanceSummary = async () => {
    if (!balanceSheetData || balanceSheetData.length === 0) return;
    setGeneratingBalanceSummary(true);
    try {
      const payload = {
        type: 'balance_sheet',
        companyName: company?.name,
        data: balanceSheetData,
      };
      const { data: result, error } = await supabase.functions.invoke('ai-summary', { body: payload });
      if (error) throw error;
      if (result?.summary) {
        setLocalBalanceSummary(result.summary);
        toast.success('AI-sammanfattning genererad');
      }
    } catch (e: any) {
      console.error('Balance summary error:', e);
      const msg = e?.context ? ((await e.context.json().catch(() => null))?.error) : null;
      toast.error(msg || e?.message || 'Kunde inte generera sammanfattning');
    } finally {
      setGeneratingBalanceSummary(false);
    }
  };

  const saveBalanceSummary = async () => {
    await supabase.from('companies').update({ balance_sheet_summary: localBalanceSummary } as any).eq('id', id);
    queryClient.invalidateQueries({ queryKey: ['company', id] });
    toast.success('Sammanfattning sparad');
  };

  const handleImportFinancials = async (data: ParsedFinancialData[], companyInfo?: ParsedCompanyInfo) => {
    if (!id || !user) return;

    if (companyInfo) {
      const updates: Record<string, any> = {};
      if (companyInfo.ticker) updates.ticker = companyInfo.ticker;
      if (companyInfo.reportingCurrency) updates.reporting_currency = companyInfo.reportingCurrency;
      if (companyInfo.tradingCurrency) updates.trading_currency = companyInfo.tradingCurrency;
      if (companyInfo.latestPrice) updates.current_price = companyInfo.latestPrice;
      if (companyInfo.sharesOutstanding) updates.shares_outstanding = companyInfo.sharesOutstanding;
      if (Object.keys(updates).length > 0) {
        await supabase.from('companies').update(updates).eq('id', id);
        queryClient.invalidateQueries({ queryKey: ['company', id] });
      }
    }

    // Fallback: check parsed data rows for shares_outstanding
    if (!companyInfo?.sharesOutstanding) {
      const sortedYearly = [...data.filter(d => !d.quarter)].sort((a, b) => b.fiscal_year - a.fiscal_year);
      const latestShares = sortedYearly.find(d => d.shares_outstanding)?.shares_outstanding;
      if (latestShares) {
        await supabase.from('companies').update({ shares_outstanding: Math.round(latestShares) }).eq('id', id);
        queryClient.invalidateQueries({ queryKey: ['company', id] });
      }
    }

    const yearly = data.filter(d => !d.quarter);
    const quarterly = data.filter(d => !!d.quarter);

    if (yearly.length > 0) {
      const incomeRows = yearly.map(d => ({
        company_id: id,
        fiscal_year: d.fiscal_year,
        revenue: d.revenue ?? null,
        ebit: d.ebit ?? d.operating_income ?? null,
        ebitda: d.ebitda ?? null,
        net_income: d.net_income ?? null,
        gross_margin: d.gross_margin ?? null,
        operating_margin: d.operating_margin ?? null,
        net_margin: d.net_margin ?? null,
        dividend: d.dividend ?? null,
        earnings_per_share: d.earnings_per_share ?? null,
        shares_outstanding: d.shares_outstanding ? Math.round(d.shares_outstanding) : null,
      }));

      await supabase.from('income_statement').delete().eq('company_id', id).is('analysis_id', null);
      const { error } = await supabase.from('income_statement').insert(incomeRows as any);
      if (error) { console.error('[Import] Insert error:', error); toast.error('Failed to save income data'); return; }

      const balanceRows = yearly
        .filter(d => d.total_assets || d.total_equity || d.total_liabilities || d.cash_equivalents)
        .map(d => ({
          company_id: id,
          fiscal_year: d.fiscal_year,
          total_assets: d.total_assets ?? null,
          total_liabilities: d.total_liabilities ?? null,
          shareholders_equity: d.total_equity ?? null,
          current_assets: d.current_assets ?? null,
          current_liabilities: d.current_liabilities ?? null,
          long_term_debt: d.non_current_liabilities ?? null,
          cash_equivalents: d.cash_equivalents ?? null,
          equity_ratio: d.equity_ratio ?? null,
        }));

      if (balanceRows.length > 0) {
        await supabase.from('balance_sheet').delete().eq('company_id', id).is('analysis_id', null);
        await supabase.from('balance_sheet').insert(balanceRows as any);
      }
    }

    if (quarterly.length > 0) {
      const qRows = quarterly.map(d => ({
        company_id: id,
        fiscal_year: d.fiscal_year,
        quarter: d.quarter,
        revenue: d.revenue ?? null,
        ebit: d.ebit ?? d.operating_income ?? null,
        ebitda: d.ebitda ?? null,
        net_income: d.net_income ?? null,
        earnings_per_share: d.earnings_per_share ?? null,
        dividend: d.dividend ?? null,
        gross_margin: d.gross_margin ?? null,
        operating_margin: d.operating_margin ?? null,
        net_margin: d.net_margin ?? null,
      }));
      await supabase.from('quarterly_income_statement' as any).delete().eq('company_id', id).is('analysis_id', null);
      await supabase.from('quarterly_income_statement' as any).insert(qRows);
    }

    queryClient.invalidateQueries({ queryKey: ['income_statement', id] });
    queryClient.invalidateQueries({ queryKey: ['balance_sheet', id] });
    toast.success(`Imported ${data.length} periods of financial data`);
  };

  const handleImportInsiders = async (data: ParsedInsiderTrade[]) => {
    if (!id) return;
    // Delete existing trades for this company, then insert new ones
    await supabase.from('insider_trades' as any).delete().eq('company_id', id);
    const rows = data.map(d => ({
      company_id: id,
      date: d.date,
      person: d.person,
      position: d.position || '',
      type: d.type,
      volume: d.volume,
      price: d.price,
      currency: d.currency || 'SEK',
      instrument: d.instrument || null,
      isin: d.isin || null,
      nature: d.nature || null,
    }));
    const { error } = await supabase.from('insider_trades' as any).insert(rows);
    if (error) { console.error('[Import] Insider insert error:', error); toast.error('Failed to save insider trades'); return; }
    queryClient.invalidateQueries({ queryKey: ['insider_trades', id] });
    toast.success(`Imported ${data.length} insider transactions`);
  };

  if (isLoading) {
    return <MainLayout><div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div></MainLayout>;
  }

  if (!company) {
    return <MainLayout><div className="rounded-2xl border bg-card px-6 py-20 text-center"><Building2 className="mx-auto mb-4 h-10 w-10 text-muted-foreground" /><h1 className="mb-4 text-xl">{copy.companyNotFound}</h1><Link to="/" className="text-primary hover:underline">{t.common.back}</Link></div></MainLayout>;
  }

  const formatCurrency = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '—';
    return new Intl.NumberFormat(language === 'sv' ? 'sv-SE' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
  };

  const formatPercent = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '—';
    return `${(value * 100).toFixed(1)}%`;
  };

  const hasIncomeData = incomeData && incomeData.length > 0;
  const hasBalanceData = balanceSheetData && balanceSheetData.length > 0;
  const handleCreateAnalysis = async () => {
    if (!user || !isOwner || creatingAnalysis) return;
    setCreatingAnalysis(true);

    // Keep the existing fresh-price and immutable snapshot creation workflow.
    let freshPrice = company.current_price ?? null;
    if (company.ticker) {
      try {
        const { data: priceData } = await supabase.functions.invoke('fetch-stock-price', {
          body: { ticker: company.ticker, exchange: company.exchange || 'stockholm' },
        });
        if (priceData?.price) {
          freshPrice = priceData.price;
          await supabase.from('companies').update({ current_price: priceData.price }).eq('id', id);
          queryClient.invalidateQueries({ queryKey: ['company', id] });
        }
      } catch { /* use existing price */ }
    }

    try {
      const newAnalysisId = await createAnalysisWithSnapshot({
        companyId: id!, userId: user.id, currentPrice: freshPrice,
        sharesOutstanding: company.shares_outstanding ?? null,
        reportingCurrency: company.reporting_currency ?? 'SEK',
        tradingCurrency: company.trading_currency ?? company.reporting_currency ?? 'SEK',
        companyType: (company as any).company_type ?? 'operating',
      });
      navigate(`/company/${id}/analysis/${newAnalysisId}`);
    } catch (error) {
      console.error('[Create analysis]', error);
      toast.error(t.analysis.createFailed);
    } finally {
      setCreatingAnalysis(false);
    }
  };

  return (
    <MainLayout>
      <div className="space-y-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 space-y-4">
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <button onClick={goBack} className="inline-flex items-center gap-1.5 rounded-md transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <ArrowLeft className="h-4 w-4" />{t.common.back}
              </button>
              <span aria-hidden="true" className="text-border">/</span>
              <span>{copy.companyResearch}</span>
            </div>
            <div className="flex items-center gap-4">
              <span aria-hidden="true" className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-primary/10 bg-primary/5 text-xl font-semibold text-primary sm:flex">{company.name.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 space-y-1.5">
                {isOwner ? <CompanyNameEditor name={company.name} onSave={(newName) => updateCompany.mutate({ name: newName })} />
                  : <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">{company.name}</h1>}
                <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
                  {company.ticker && <span className="font-mono font-medium">{company.ticker}</span>}
                  {company.ticker && <span aria-hidden="true">·</span>}
                  <span>{company.trading_currency || company.reporting_currency}</span>
                  {!isOwner && <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5"><LockKeyhole className="h-3.5 w-3.5" />{t.sharing.sharedReadOnly}</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {latestAnalysis && (
                <Link
                  to={`/company/${id}/analysis/${latestAnalysis.id}`}
                  className="inline-flex items-center gap-2 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {(latestAnalysis as any).name || copy.latestAnalysis}
                </Link>
              )}
              <RatingBadge rating={latestAnalysis?.rating as 'buy' | 'hold' | 'sell' | null} size="lg" />
              <MOSBadge value={latestAnalysis?.margin_of_safety} size="lg" />
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://marknadssok.fi.se/Publiceringsklient/sv-SE/Search/Search?SearchFunctionType=Insyn&Utgivare=${encodeURIComponent(company.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <ExternalLink className="h-3 w-3" />
                  FI Insyn
                </a>
                <BorsdataLink companyId={company.id} name={company.name} ticker={company.ticker} exchange={company.exchange} />
                <a
                  href={`https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(company.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={companyLinksTranslations[language].glassdoorTitle}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  {companyLinksTranslations[language].glassdoor}
                </a>
                <a
                  href={`https://x.com/search?q=${encodeURIComponent([company.name, company.ticker].filter(Boolean).join(' '))}&src=typed_query&f=live`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={companyLinksTranslations[language].latestXTitle}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  {companyLinksTranslations[language].latestX}
                </a>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:pt-8">
            <Button variant="outline" size="sm" onClick={() => setSearchParams(previous => { const next = new URLSearchParams(previous); next.set('tab', 'assistant'); return next; }, { replace: true })}>
              <Building2 className="h-4 w-4" aria-hidden="true" />
              {companyAssistantTranslations[language].tab}
            </Button>
            <ShareCompanyDialog companyId={id!} companyName={company.name} ownerId={company.user_id} />
            {isOwner && <FileImportDialog companyId={id!} onImportFinancials={handleImportFinancials} onImportInsiders={handleImportInsiders} />}
            {isOwner && <Button disabled={creatingAnalysis} onClick={handleCreateAnalysis}>
              {creatingAnalysis ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {copy.newAnalysis}
            </Button>}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={(tab) => setSearchParams((previous) => { const next = new URLSearchParams(previous); next.set('tab', tab); return next; }, { replace: true })} className="space-y-6">
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList aria-label={copy.companyNavigation} className="h-auto min-w-full justify-start gap-1 whitespace-nowrap rounded-none border-b border-border bg-transparent p-0 [&>button]:rounded-none [&>button]:border-b-2 [&>button]:border-transparent [&>button]:px-4 [&>button]:py-3.5 [&>button]:data-[state=active]:border-primary [&>button]:data-[state=active]:bg-transparent [&>button]:data-[state=active]:text-primary [&>button]:data-[state=active]:shadow-none">
            <TabsTrigger value="overview">{t.company.overview}</TabsTrigger>
            <TabsTrigger value="financials">{t.company.financials}</TabsTrigger>
            <TabsTrigger value="balance-sheet">{t.company.balanceSheet}</TabsTrigger>
            <TabsTrigger value="insiders">{t.company.insiders}</TabsTrigger>
            <TabsTrigger value="analysis">{t.analysis.title}{!!allAnalyses?.length && <span aria-hidden="true" className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums">{allAnalyses.length}</span>}</TabsTrigger>
          </TabsList>
          </div>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            {/* Section visibility settings */}
            {(() => {
              const defaultSections = { description: true, moats: true, ceo: true, pilotskolan: true, insiderOwnership: true, images: true, foundedYear: false, businessModel: false, competition: false, management: true };
              const sections = { ...defaultSections, ...((company as any)?.visible_sections || {}) };
              const toggleSection = (key: string) => {
                const updated = { ...sections, [key]: !sections[key as keyof typeof sections] };
                updateCompany.mutate({ visible_sections: updated } as any);
              };
              const sectionLabels: Record<string, string> = {
                description: 'Beskrivning', moats: 'Vallgravar', competition: 'Konkurrens', management: 'Ledning & Styrelse',
                images: 'Bilder', foundedYear: 'Grundat', businessModel: 'Affärsmodell',
              };
              return (
                <>
                  {isOwner && <div className="flex justify-end">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="gap-2">
                          <Settings2 className="h-4 w-4" />{copy.sections}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-64" align="end">
                        <div className="space-y-3">
                          <p className="text-sm font-medium">{copy.sectionsDescription}</p>
                          {Object.entries(sectionLabels).map(([key, label]) => (
                            <div key={key} className="flex items-center justify-between">
                              <Label className="text-sm">{label}</Label>
                              <Switch checked={sections[key as keyof typeof sections] as boolean} onCheckedChange={() => toggleSection(key)} />
                            </div>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>}

                  <KeyDataEditor readOnly={!isOwner} data={{ ticker: company.ticker || undefined, reportingCurrency: company.reporting_currency, tradingCurrency: company.trading_currency, currentPrice: company.current_price, exchange: (company as any).exchange || 'stockholm', companyType: (company as any).company_type || 'stock' }} onUpdate={handleKeyDataUpdate} companyId={id} />

                  {(company as any).company_type === 'fund' && (
                    <fieldset disabled={!isOwner}><FundMetadataEditor companyId={id!} /></fieldset>
                  )}

                  {sections.foundedYear && (
                    <div className="flex items-center gap-3">
                      <Label className="text-sm font-medium whitespace-nowrap">Grundat</Label>
                      <Input
                        disabled={!isOwner}
                        type="text"
                        inputMode="numeric"
                        placeholder="t.ex. 1999"
                        defaultValue={(company as any)?.founded_year || ''}
                        onBlur={(e) => {
                          const val = e.target.value ? parseInt(e.target.value) : null;
                          if (val !== ((company as any)?.founded_year || null)) updateCompany.mutate({ founded_year: val } as any);
                        }}
                        className="max-w-[120px] font-mono h-8"
                      />
                    </div>
                  )}

                  {sections.businessModel && (
                    <Card>
                      <CardHeader className="pb-2"><CardTitle>Affärsmodell</CardTitle></CardHeader>
                      <CardContent>
                        <RichTextEditor disabled={!isOwner}
                          value={localBusinessModel}
                          onChange={(val) => handleTextChange('business_model', val, setLocalBusinessModel)}
                          placeholder="Beskriv bolagets affärsmodell..."
                          minHeight="150px"
                        />
                      </CardContent>
                    </Card>
                  )}

                  <div className="grid gap-6 lg:grid-cols-2">
                    {sections.description && (
                      <Collapsible open={descriptionOpen} onOpenChange={setDescriptionOpen}>
                        <Card>
                          <CardHeader className="pb-2">
                            <CollapsibleTrigger className="flex items-center justify-between w-full">
                              <CardTitle>{t.company.description}</CardTitle>
                              <ChevronDown className={`h-4 w-4 transition-transform ${descriptionOpen ? 'rotate-180' : ''}`} />
                            </CollapsibleTrigger>
                          </CardHeader>
                          <CollapsibleContent>
                            <CardContent>
                              <RichTextEditor disabled={!isOwner} value={localDescription} onChange={(val) => handleTextChange('description', val, setLocalDescription)} placeholder="Add a detailed description..." minHeight="200px" />
                            </CardContent>
                          </CollapsibleContent>
                        </Card>
                      </Collapsible>
                    )}
                    {sections.moats && (
                      <Collapsible open={moatsOpen} onOpenChange={setMoatsOpen}>
                        <Card>
                          <CardHeader className="pb-2">
                            <CollapsibleTrigger className="flex items-center justify-between w-full">
                              <CardTitle>{t.company.moats}</CardTitle>
                              <ChevronDown className={`h-4 w-4 transition-transform ${moatsOpen ? 'rotate-180' : ''}`} />
                            </CollapsibleTrigger>
                            <CardDescription>Competitive advantages</CardDescription>
                          </CardHeader>
                          <CollapsibleContent>
                            <CardContent>
                              <RichTextEditor disabled={!isOwner} value={localMoats} onChange={(val) => handleTextChange('moats', val, setLocalMoats)} placeholder="Describe the company's moats..." minHeight="200px" />
                            </CardContent>
                          </CollapsibleContent>
                        </Card>
                      </Collapsible>
                    )}
                  </div>

                  {sections.competition && (
                    <Card>
                      <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2">Konkurrens</CardTitle></CardHeader>
                      <CardContent>
                        <RichTextEditor disabled={!isOwner}
                          value={localCompetition}
                          onChange={(val) => handleTextChange('competition', val, setLocalCompetition)}
                          placeholder="Beskriv konkurrenslandskapet, huvudkonkurrenter, marknadsposition..."
                          minHeight="150px"
                        />
                      </CardContent>
                    </Card>
                  )}

                  {sections.management && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="flex items-center gap-2">Ledning & Styrelse</CardTitle>
                        <CardDescription>VD, insiders och ägande</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        <CEOSection readOnly={!isOwner} ceo={ceoData} onUpdate={handleCEOUpdate} companyId={id!} />
                        <PilotskolanSection
                          readOnly={!isOwner}
                          value={(company as any)?.pilotskolan || ''}
                          onUpdate={(val) => updateCompany.mutate({ pilotskolan: val } as any)}
                        />
                        <InsiderOwnership readOnly={!isOwner} data={ownershipData} onUpdate={handleOwnershipUpdate} currentPrice={company?.current_price} tradingCurrency={(company as any)?.trading_currency || 'SEK'} companyId={id!} />
                        <InsiderOwnershipHistory readOnly={!isOwner} companyId={id!} currentPrice={company?.current_price} tradingCurrency={(company as any)?.trading_currency || 'SEK'} />
                        
                        {/* Ägarbild */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Ägarbild</Label>
                          <RichTextEditor disabled={!isOwner}
                            value={(company as any)?.ownership_description || ''}
                            onChange={(val) => updateCompany.mutate({ ownership_description: val } as any)}
                            placeholder="Beskriv ägarbilden – t.ex. huvudägare, institutionella ägare, ägarstruktur..."
                          />
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {sections.images && (
                    <>
                      <ImageUpload
                        readOnly={!isOwner}
                        images={companyImages}
                        onImagesChange={(imgs) => updateCompany.mutate({ images: imgs })}
                        title="Bilder"
                        folder={`company/${id}`}
                      />
                      {/* Analysis-linked images */}
                      {allAnalyses && allAnalyses.filter((a: any) => {
                        const imgs = (a as any).images as string[] | null;
                        return imgs && imgs.length > 0;
                      }).map((a: any) => {
                        const imgs = (a as any).images as string[];
                        const label = (a as any).name || 'Namnlös analys';
                        return (
                          <Card key={a.id}>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-lg flex items-center gap-2">
                                <FileText className="h-4 w-4" />
                                Bilder från analys: {label}
                              </CardTitle>
                              <CardDescription>
                                <Link to={`/company/${id}/analysis/${a.id}`} className="text-primary hover:underline text-xs">
                                  Öppna analys →
                                </Link>
                              </CardDescription>
                            </CardHeader>
                            <CardContent>
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {imgs.map((url: string, i: number) => (
                                  <div key={i} className="relative group aspect-video rounded-lg overflow-hidden border cursor-pointer">
                                    <img src={url} alt="" className="w-full h-full object-cover" />
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </>
                  )}
                </>
              );
            })()}
          </TabsContent>

          {/* Financials Tab */}
          <TabsContent value="financials" className="space-y-6">
            {!hasIncomeData ? (
              <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground mb-4">No financial data yet. Import from Börsdata to get started.</p>{isOwner && <FileImportDialog companyId={id!} onImportFinancials={handleImportFinancials} onImportInsiders={handleImportInsiders} />}</CardContent></Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>{t.financials.incomeStatement}</CardTitle>
                  <CardDescription>{incomeData!.length} years ({incomeData![0].fiscal_year}–{incomeData![incomeData!.length - 1].fiscal_year})</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={incomeData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="fiscal_year" className="text-xs" />
                        <YAxis className="text-xs" />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                        <Legend />
                        <Bar dataKey="revenue" name={t.financials.revenue} fill="hsl(var(--primary))" />
                        <Bar dataKey="ebit" name={t.financials.ebit} fill="hsl(var(--success))" />
                        <Bar dataKey="net_income" name={t.financials.netIncome} fill="hsl(var(--warning))" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t.financials.fiscalYear}</TableHead>
                          <TableHead className="text-right">{t.financials.revenue}</TableHead>
                          <TableHead className="text-right">{t.financials.ebit}</TableHead>
                          <TableHead className="text-right">{t.financials.ebitda}</TableHead>
                          <TableHead className="text-right">{t.financials.netIncome}</TableHead>
                          <TableHead className="text-right">{t.financials.operatingMargin}</TableHead>
                          <TableHead className="text-right">{t.financials.netMargin}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {incomeData!.map((row) => (
                          <TableRow key={row.fiscal_year}>
                            <TableCell className="font-medium">{row.fiscal_year}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.revenue)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.ebit)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.ebitda)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.net_income)}</TableCell>
                            <TableCell className="text-right font-mono">{formatPercent(row.operating_margin)}</TableCell>
                            <TableCell className="text-right font-mono">{formatPercent(row.net_margin)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* AI Financial Summary */}
            {hasIncomeData && (
              <AISummaryCard
                  readOnly={!isOwner}
                title="AI-sammanfattning"
                summary={localFinSummary}
                onGenerate={generateFinancialSummary}
                onSave={saveFinancialSummary}
                generating={generatingFinSummary}
                hasUnsavedChanges={!!localFinSummary && localFinSummary !== ((company as any)?.financial_summary || '')}
                emptyText="Klicka &quot;Generera&quot; för att få en AI-sammanfattning av den finansiella datan."
              />
            )}

          </TabsContent>
          <TabsContent value="assistant" className="space-y-6">
            <CompanyAssistant companyId={id!} isOwner={isOwner} />
          </TabsContent>

          {/* Balance Sheet Tab */}
          <TabsContent value="balance-sheet" className="space-y-6">
            {!hasBalanceData ? (
              <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground mb-4">No balance sheet data yet.</p>{isOwner && <FileImportDialog companyId={id!} onImportFinancials={handleImportFinancials} onImportInsiders={handleImportInsiders} />}</CardContent></Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>{t.financials.balanceSheet}</CardTitle>
                  <CardDescription>{balanceSheetData!.length} years</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[300px] mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={balanceSheetData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="fiscal_year" className="text-xs" />
                        <YAxis className="text-xs" />
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                        <Legend />
                        <Line type="monotone" dataKey="total_assets" name={t.financials.totalAssets} stroke="hsl(var(--primary))" strokeWidth={2} />
                        <Line type="monotone" dataKey="shareholders_equity" name={t.financials.shareholdersEquity} stroke="hsl(var(--success))" strokeWidth={2} />
                        <Line type="monotone" dataKey="total_liabilities" name={t.financials.totalLiabilities} stroke="hsl(var(--destructive))" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t.financials.fiscalYear}</TableHead>
                          <TableHead className="text-right">{t.financials.totalAssets}</TableHead>
                          <TableHead className="text-right">{t.financials.totalLiabilities}</TableHead>
                          <TableHead className="text-right">{t.financials.shareholdersEquity}</TableHead>
                          <TableHead className="text-right">{t.financials.cashEquivalents}</TableHead>
                          <TableHead className="text-right">{t.financials.equityRatio}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {balanceSheetData!.map((row) => (
                          <TableRow key={row.fiscal_year}>
                            <TableCell className="font-medium">{row.fiscal_year}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.total_assets)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.total_liabilities)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.shareholders_equity)}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(row.cash_equivalents)}</TableCell>
                            <TableCell className="text-right font-mono">{formatPercent(row.equity_ratio)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* AI Balance Sheet Summary */}
            {hasBalanceData && (
              <AISummaryCard
                  readOnly={!isOwner}
                title="AI-sammanfattning Balansräkning"
                summary={localBalanceSummary}
                onGenerate={generateBalanceSummary}
                onSave={saveBalanceSummary}
                generating={generatingBalanceSummary}
                hasUnsavedChanges={!!localBalanceSummary && localBalanceSummary !== ((company as any)?.balance_sheet_summary || '')}
                emptyText="Klicka &quot;Generera&quot; för att få en AI-sammanfattning av balansräkningen."
              />
            )}
          </TabsContent>

          {/* Insiders Tab */}
          <TabsContent value="insiders" className="space-y-6">
            {insiderTrades.length === 0 ? (
              <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground mb-4">No insider trades imported yet.</p>{isOwner && <FileImportDialog companyId={id!} onImportFinancials={handleImportFinancials} onImportInsiders={handleImportInsiders} />}</CardContent></Card>
            ) : (
              <>
                <InsiderTable trades={insiderTrades} />
                <AISummaryCard
                  readOnly={!isOwner}
                  title="AI-sammanfattning"
                  summary={localInsiderSummary}
                  onGenerate={generateInsiderSummary}
                  onSave={saveInsiderSummary}
                  generating={generatingInsiderSummary}
                  hasUnsavedChanges={!!localInsiderSummary && localInsiderSummary !== ((company as any)?.insider_summary || '')}
                  emptyText="Klicka &quot;Generera&quot; för att få en AI-sammanfattning av insynshandeln."
                />
              </>
            )}
          </TabsContent>

          {/* Analysis Tab */}
          <TabsContent value="analysis" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1"><h2 className="text-xl font-semibold">{copy.analysisHistory}</h2><p className="text-sm text-muted-foreground">{copy.analysesDescription}</p></div>
            </div>
            {!allAnalyses?.length ? (
              <Card><CardContent className="px-6 py-16 text-center"><div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/5 text-primary"><FileText className="h-6 w-6" /></div><h3 className="mb-2 text-lg font-semibold">{isOwner ? copy.noAnalyses : t.analysis.title}</h3><p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">{isOwner ? copy.noAnalysesDescription : copy.noSharedAnalyses}</p></CardContent></Card>
            ) : (
              <div className="space-y-3">
                {allAnalyses.map((analysis) => (
                  <AnalysisListItem
                    key={analysis.id}
                    analysis={analysis}
                    companyId={id!}
                    locale={locale}
                    readOnly={!isOwner}
                    onDelete={async () => {
                      await supabase.from('income_statement').delete().eq('analysis_id', analysis.id);
                      await supabase.from('balance_sheet').delete().eq('analysis_id', analysis.id);
                      await supabase.from('analyses').delete().eq('id', analysis.id);
                      queryClient.invalidateQueries({ queryKey: ['all-analyses', id] });
                      toast.success('Analys borttagen');
                    }}
                    onRename={async (newName: string) => {
                      await supabase.from('analyses').update({ name: newName || null } as any).eq('id', analysis.id);
                      queryClient.invalidateQueries({ queryKey: ['all-analyses', id] });
                      toast.success('Namn uppdaterat');
                    }}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
