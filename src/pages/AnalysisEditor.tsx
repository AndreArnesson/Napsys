import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/i18n/LanguageContext';
import { researchExperience } from '@/i18n/researchExperience';
import { MainLayout } from '@/components/layout/MainLayout';
import { ShareCompanyDialog } from '@/components/company/ShareCompanyDialog';
import { MOSBadge } from '@/components/company/MOSBadge';
import { RatingBadge } from '@/components/company/RatingBadge';
import { HistoricalDataTable, HistoricalYear } from '@/components/analysis/HistoricalDataTable';
import { SpreadsheetAnalysis, YearlyProjection } from '@/components/analysis/SpreadsheetAnalysis';
import { DebtSection } from '@/components/analysis/DebtSection';
import { AdjustmentsEditor, Adjustment } from '@/components/analysis/AdjustmentsEditor';
import { ImageUpload } from '@/components/company/ImageUpload';
import { ReportAnalyzer } from '@/components/analysis/ReportAnalyzer';
import { InvestmentHoldings, InvestmentHolding } from '@/components/analysis/InvestmentHoldings';
import { NapkinCalculation, NapkinAssumption } from '@/components/analysis/NapkinCalculation';
import { AnalysisChatBubble } from '@/components/analysis/AnalysisChatBubble';
import type { AnalysisChatDraft } from '@/lib/analysisChat';
import type { AnalysisValuationContext } from '@/lib/analysisValuation';
import { analysisPeriod, calculationSettings, type AnalysisCalculationSettings } from '@/lib/analysisTimeline';
import type { OutcomeRow } from '@/components/analysis/EstimateOutcomeComparison';
import { FileImportDialog, ParsedFinancialData, ParsedCompanyInfo } from '@/components/company/FileImportDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ArrowLeft, Loader2, Save, CheckCircle, Settings2, Trash2, LayoutDashboard, BarChart3, FileText, Lock, Unlock, Calculator, ChevronDown } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import debounce from 'lodash/debounce';

export default function AnalysisEditor() {
  const { analysisId } = useParams();
  return <AnalysisEditorContent key={analysisId} />;
}

function AnalysisEditorContent() {
  const { id, analysisId } = useParams<{ id: string; analysisId: string }>();
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const copy = researchExperience[language];
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [rating, setRating] = useState<'buy' | 'hold' | 'sell' | undefined>();
  const [notes, setNotes] = useState('');
  const [projections, setProjections] = useState<YearlyProjection[]>([]);
  const [calculatedProjections, setCalculatedProjections] = useState<YearlyProjection[]>([]);
  const [currentPrice, setCurrentPrice] = useState<string>('');
  const [sharesOutstanding, setSharesOutstanding] = useState<string>('');
  const [analysisName, setAnalysisName] = useState('');
  const [analysisImages, setAnalysisImages] = useState<string[]>([]);
  const [showQuarterly, setShowQuarterly] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [employees, setEmployees] = useState<string>('');
  const [analysisSections, setAnalysisSections] = useState<Record<string, any>>({ debt: true, images: true, employees: false });
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [isLocked, setIsLocked] = useState(false);
  const [investmentHoldings, setInvestmentHoldings] = useState<InvestmentHolding[]>([]);
  const [navDiscount, setNavDiscount] = useState<string>('');
  const [priceFxRate, setPriceFxRate] = useState<string>('1');
  const [napkinMode, setNapkinMode] = useState<boolean>(false);
  const [napkinAssumptions, setNapkinAssumptions] = useState<NapkinAssumption[]>([]);
  const [editorReady, setEditorReady] = useState(false);
  const [settings, setSettings] = useState<AnalysisCalculationSettings>(() => calculationSettings(null));
  const [compareActuals, setCompareActuals] = useState(false);
  const chatValuationRef = useRef<{ analysisId: string; value: AnalysisValuationContext } | null>(null);
  const handleValuationContext = useCallback((value: AnalysisValuationContext) => {
    if (analysisId) chatValuationRef.current = { analysisId, value };
  }, [analysisId]);
  const getValuationContext = useCallback(() =>
    chatValuationRef.current?.analysisId === analysisId ? chatValuationRef.current.value : undefined, [analysisId]);

  // Undo/Redo stacks for projections
  const undoStackRef = useRef<YearlyProjection[][]>([]);
  const redoStackRef = useRef<YearlyProjection[][]>([]);
  const handleProjectionsChange = useCallback((newProjections: YearlyProjection[]) => {
    undoStackRef.current.push([...projections]);
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    redoStackRef.current = []; // Clear redo on new change
    setProjections(newProjections);
  }, [projections]);

  const handleCalculatedProjectionsChange = useCallback((rows: YearlyProjection[]) => {
    setCalculatedProjections(rows);
  }, []);

  // Ctrl+Z / Ctrl+Shift+Z handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'z') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();

      if (e.shiftKey) {
        // Redo
        const next = redoStackRef.current.pop();
        if (next) {
          undoStackRef.current.push([...projections]);
          setProjections(next);
        }
      } else {
        // Undo
        const prev = undoStackRef.current.pop();
        if (prev) {
          redoStackRef.current.push([...projections]);
          setProjections(prev);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [projections]);

  const { data: company } = useQuery({
    queryKey: ['company', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('companies').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  // Historical analyses only use their own snapshots. A missing snapshot is
  // unknown, never an invitation to substitute current company financials.
  const { data: incomeData, isLoading: incomeLoading, error: incomeError } = useQuery({
    queryKey: ['income_statement', id, analysisId],
    queryFn: async () => {
      const { data, error } = await supabase.from('income_statement').select('*').eq('company_id', id!).eq('analysis_id', analysisId!).order('fiscal_year', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && !!analysisId,
  });

  const { data: balanceData, isLoading: balanceLoading, error: balanceError } = useQuery({
    queryKey: ['balance_sheet', id, analysisId],
    queryFn: async () => {
      const { data, error } = await supabase.from('balance_sheet').select('*').eq('company_id', id!).eq('analysis_id', analysisId!).order('fiscal_year', { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!id && !!analysisId,
  });

  // Fetch quarterly data
  const { data: quarterlyIncomeData, isLoading: quartersLoading, error: quartersError } = useQuery({
    queryKey: ['quarterly_income', id, analysisId],
    queryFn: async () => {
      const { data, error } = await supabase.from('quarterly_income_statement' as any).select('*').eq('company_id', id!).eq('analysis_id', analysisId!).order('fiscal_year', { ascending: true });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!id && !!analysisId,
  });

  const { data: actualData, isLoading: actualsLoading, error: actualsError } = useQuery({
    queryKey: ['analysis-comparison-actuals', id],
    queryFn: async (): Promise<OutcomeRow[]> => {
      const results = await Promise.all([
        supabase.from('income_statement').select('*').eq('company_id', id!).is('analysis_id', null).order('fiscal_year'),
        supabase.from('quarterly_income_statement' as any).select('*').eq('company_id', id!).is('analysis_id', null).order('fiscal_year'),
      ]);
      for (const result of results) if (result.error) throw result.error;
      const now = analysisPeriod();
      return results.flatMap((result, index) => (result.data || []).filter((row: any) => index === 0
        ? row.fiscal_year < now.year : row.fiscal_year * 4 + row.quarter < now.year * 4 + now.quarter)
        .map((row: any) => ({ year: row.fiscal_year, quarter: index === 1 ? row.quarter : undefined,
          revenue: row.revenue ?? undefined, ebit: row.ebit ?? undefined, netIncome: row.net_income ?? undefined })));
    },
    enabled: !!id && compareActuals && (analysisSections.reporting_currency ?? company?.reporting_currency) === company?.reporting_currency,
  });

  // Transform DB data to HistoricalYear format
  const historicalData: HistoricalYear[] = useMemo(() => {
    if (!incomeData || incomeData.length === 0) return [];
    return incomeData.map((row: any, index: number) => {
      const prevRow = incomeData[index - 1] as any;
      const revenueGrowth = prevRow?.revenue && row.revenue
        ? ((row.revenue - prevRow.revenue) / prevRow.revenue) * 100 : undefined;
      const bs = balanceData?.find((b: any) => b.fiscal_year === row.fiscal_year) as any;
      return {
        fiscal_year: row.fiscal_year,
        revenue: row.revenue ?? undefined,
        revenue_growth: revenueGrowth,
        ebit: row.ebit ?? undefined,
        ebitda: row.ebitda ?? undefined,
        net_income: row.net_income ?? undefined,
        earnings_per_share: row.earnings_per_share ?? undefined,
        dividend: row.dividend ?? undefined,
        gross_margin: row.gross_margin ? row.gross_margin * 100 : undefined,
        operating_margin: row.operating_margin ? row.operating_margin * 100 : undefined,
        net_margin: row.net_margin ? row.net_margin * 100 : undefined,
        total_debt: bs ? ((bs.long_term_debt ?? 0) + (bs.short_term_debt ?? 0)) || undefined : undefined,
        cash: bs?.cash_equivalents ?? undefined,
        shareholders_equity: bs?.shareholders_equity ?? undefined,
      };
    });
  }, [incomeData, balanceData]);

  const quarterlyHistoricalData: HistoricalYear[] = useMemo(() => {
    if (!quarterlyIncomeData || quarterlyIncomeData.length === 0) return [];
    return quarterlyIncomeData.map((row: any) => ({
      fiscal_year: row.fiscal_year,
      quarter: row.quarter,
      revenue: row.revenue ?? undefined,
      ebit: row.ebit ?? undefined,
      ebitda: row.ebitda ?? undefined,
      net_income: row.net_income ?? undefined,
      earnings_per_share: row.earnings_per_share ?? undefined,
      dividend: row.dividend ?? undefined,
      gross_margin: row.gross_margin ? row.gross_margin * 100 : undefined,
      operating_margin: row.operating_margin ? row.operating_margin * 100 : undefined,
      net_margin: row.net_margin ? row.net_margin * 100 : undefined,
    }));
  }, [quarterlyIncomeData]);

  // Fetch the analysis record
  const { data: currentAnalysis, isLoading } = useQuery({
    queryKey: ['analysis', analysisId],
    queryFn: async () => {
      const { data, error } = await supabase.from('analyses').select('*').eq('id', analysisId!).eq('company_id', id!).single();
      if (error) throw error;
      return data;
    },
    enabled: !!analysisId,
  });
  const canEdit = !!user && company?.user_id === user.id && currentAnalysis?.user_id === user.id;
  const readOnly = isLocked || !canEdit;

  const initializedForRef = useRef<string | null>(null);
  useEffect(() => {
    // Initialize the editor once per analysis. Later refetches (e.g. the one the
    // autosave triggers) must not clobber edits the user is still making.
    if (!analysisId || !currentAnalysis || !company || initializedForRef.current === analysisId) return;
    initializedForRef.current = analysisId;
    {
      setRating(currentAnalysis.rating as 'buy' | 'hold' | 'sell' | undefined);
      setNotes(currentAnalysis.summary_comment || '');
      setCurrentPrice((currentAnalysis as any).current_price?.toString() ?? '');
      setSharesOutstanding((currentAnalysis as any).shares_outstanding?.toString() ?? '');
      setPriceFxRate((currentAnalysis as any).price_fx_rate?.toString() || '1');
      setAnalysisName((currentAnalysis as any).name || '');
      setAnalysisImages(((currentAnalysis as any).images as string[]) || []);
      setEmployees((currentAnalysis as any).employees?.toString() || '');
      const defaultSections = { debt: true, images: true, employees: false };
      const loadedSections = (currentAnalysis as any).visible_sections || {};
      setAnalysisSections({ ...defaultSections, ...loadedSections });
      let legacySettings: unknown;
      try { legacySettings = JSON.parse(localStorage.getItem(`ss-settings-${analysisId}`) || '{}'); } catch { /* no usable local legacy settings */ }
      setSettings(calculationSettings(loadedSections.calculation_settings ?? legacySettings));
      setNapkinMode(loadedSections.napkin_mode === true);
      if (Array.isArray(loadedSections.napkin_assumptions)) {
        setNapkinAssumptions(loadedSections.napkin_assumptions);
      }
      // Load adjustments
      const savedAdjustments = (currentAnalysis as any).adjustments;
      if (Array.isArray(savedAdjustments)) {
        // Check if these are investment holdings (have 'name' key) or regular adjustments
        const isInvestmentType = (loadedSections.company_type ?? (company as any)?.company_type) === 'investment_company';
        if (isInvestmentType) {
          // Investment holdings stored in adjustments
          setInvestmentHoldings(savedAdjustments.filter((a: any) => a._type === 'investment_holding').map((a: any) => ({ ...a, _type: undefined })));
          // Extract nav discount
          const discountEntry = savedAdjustments.find((a: any) => a._type === 'nav_discount');
          if (discountEntry) setNavDiscount(String(discountEntry.value ?? ''));
          setAdjustments(savedAdjustments.filter((a: any) => a._type !== 'investment_holding' && a._type !== 'nav_discount'));
        } else {
          setAdjustments(savedAdjustments);
        }
      }
      // Load persisted projections
      const savedProjections = (currentAnalysis as any).projections;
      setCalculatedProjections([]);
      if (Array.isArray(savedProjections) && savedProjections.length > 0) {
        // Check if it's investment holdings data
        if (savedProjections[0]?.name !== undefined && savedProjections[0]?.id !== undefined) {
          setInvestmentHoldings(savedProjections as any);
        } else {
          setProjections(savedProjections);
        }
      }
      setIsLocked((currentAnalysis as any).locked === true);
      setEditorReady(true);
    }
  }, [currentAnalysis, company, analysisId]);

  const currentMOS = useMemo(() => {
    const year3Proj = calculatedProjections.find(p => p.quarter === undefined && p.year === analysisPeriod(currentAnalysis?.created_at).year + 3);
    return year3Proj?.mos ?? currentAnalysis?.margin_of_safety ?? undefined;
  }, [calculatedProjections, currentAnalysis?.created_at, currentAnalysis?.margin_of_safety]);

  const isInvestmentCompany = (analysisSections.company_type ?? (company as any)?.company_type) === 'investment_company';
  const reportingCurrency = analysisSections.reporting_currency ?? company?.reporting_currency ?? 'SEK';
  const tradingCurrency = analysisSections.trading_currency ?? company?.trading_currency ?? reportingCurrency;
  const comparisonCurrencyMatches = reportingCurrency === company?.reporting_currency;
  const projectionsWithValuations = projections.map(projection => {
    const calculated = calculatedProjections.find(row => row.year === projection.year && (row.quarter ?? undefined) === (projection.quarter ?? undefined));
    const base = { ...projection };
    delete base.mos;
    delete base.estimatedPrice;
    return calculated && typeof calculated.mos === 'number' && Number.isFinite(calculated.mos) &&
      typeof calculated.estimatedPrice === 'number' && Number.isFinite(calculated.estimatedPrice)
      ? { ...base, mos: calculated.mos, estimatedPrice: calculated.estimatedPrice }
      : base;
  });
  const savedProjections = isInvestmentCompany ? investmentHoldings : projectionsWithValuations;
  const editableState = JSON.stringify([rating, notes, savedProjections, currentPrice, sharesOutstanding, priceFxRate,
    analysisName, analysisImages, employees, analysisSections, adjustments, investmentHoldings,
    navDiscount, napkinMode, napkinAssumptions, settings]);
  const cleanStateRef = useRef<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async (_submittedState: string) => {
      if (!analysisId || readOnly || !editorReady) return;
      const { error } = await supabase
        .from('analyses')
        .update({
          rating: rating || null,
          summary_comment: notes,
          margin_of_safety: currentMOS ?? null,
          is_draft: !rating,
          projections: savedProjections,
          current_price: currentPrice ? parseFloat(currentPrice) : null,
          shares_outstanding: sharesOutstanding ? parseInt(sharesOutstanding) : null,
          price_fx_rate: parseFloat(priceFxRate) || 1,
          name: analysisName || null,
          images: analysisImages,
          employees: employees ? parseInt(employees) : null,
          visible_sections: { ...analysisSections, reporting_currency: reportingCurrency, trading_currency: tradingCurrency,
            calculation_settings: settings, napkin_mode: napkinMode, napkin_assumptions: napkinAssumptions },
          adjustments: isInvestmentCompany
            ? [...adjustments, ...(navDiscount ? [{ _type: 'nav_discount', value: parseFloat(navDiscount) }] : [])]
            : adjustments,
        } as any)
        .eq('id', analysisId);
      if (error) throw error;
    },
    onMutate: () => {
      if (readOnly) return;
      // Update cache synchronously so remounts see fresh data even before the network request completes
      queryClient.setQueryData(['analysis', analysisId], (old: any) => old ? {
        ...old,
        rating: rating || null,
        summary_comment: notes,
        margin_of_safety: currentMOS ?? null,
        is_draft: !rating,
        projections: savedProjections,
        current_price: currentPrice ? parseFloat(currentPrice) : null,
        shares_outstanding: sharesOutstanding ? parseInt(sharesOutstanding) : null,
        price_fx_rate: parseFloat(priceFxRate) || 1,
        name: analysisName || null,
        images: analysisImages,
        employees: employees ? parseInt(employees) : null,
        visible_sections: { ...analysisSections, reporting_currency: reportingCurrency, trading_currency: tradingCurrency,
          calculation_settings: settings, napkin_mode: napkinMode, napkin_assumptions: napkinAssumptions },
        adjustments: isInvestmentCompany
          ? [...adjustments, ...(navDiscount ? [{ _type: 'nav_discount', value: parseFloat(navDiscount) }] : [])]
          : adjustments,
      } : old);
    },
    onSuccess: (_data, submittedState) => {
      cleanStateRef.current = submittedState;
      queryClient.invalidateQueries({ queryKey: ['companies'] });
      queryClient.invalidateQueries({ queryKey: ['all-analyses', id] });
      queryClient.invalidateQueries({ queryKey: ['analysis', analysisId] });
      setLastSaved(new Date());
      setIsSaving(false);
    },
    onError: () => {
      toast.error(t.common.error);
      setIsSaving(false);
    },
  });

  const performSave = useCallback(() => {
    if (!user || !analysisId || readOnly || !editorReady || cleanStateRef.current === editableState) return;
    setIsSaving(true);
    saveMutation.mutate(editableState);
  }, [user, analysisId, readOnly, editorReady, editableState, saveMutation]);

  // Latest-value ref so a save that fires late never uses a stale closure.
  const performSaveRef = useRef(performSave);
  useEffect(() => { performSaveRef.current = performSave; }, [performSave]);

  // One stable debounced instance for the editor's whole lifetime, so flush()
  // on the way out always persists the most recent edit (a recreated instance
  // would leave the pending edit stranded on the previous one).
  const debouncedSave = useMemo(
    () => debounce(() => performSaveRef.current(), 1500),
    []
  );

  // Persist what the user has so far when leaving the editor: in-app back and
  // route changes (unmount), plus browser back / refresh / tab close. This is the
  // only cleanup touching the debounce, so nothing can cancel the flush first.
  useEffect(() => {
    const flush = () => debouncedSave.flush();
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
      debouncedSave.cancel();
    };
  }, [debouncedSave]);

  const toggleLock = async () => {
    if (!analysisId || !canEdit) return;
    const newLocked = !isLocked;
    const { error } = await supabase.from('analyses').update({ locked: newLocked } as any).eq('id', analysisId);
    if (error) { toast.error('Kunde inte uppdatera'); return; }
    setIsLocked(newLocked);
    queryClient.invalidateQueries({ queryKey: ['analysis', analysisId] });
    toast.success(newLocked ? 'Analysen är nu låst' : 'Analysen är nu upplåst');
  };

  useEffect(() => {
    if (!editorReady) return;
    if (cleanStateRef.current === null) {
      cleanStateRef.current = editableState;
      return;
    }
    if (canEdit && !readOnly && editableState !== cleanStateRef.current) debouncedSave();
    else debouncedSave.cancel();
  }, [canEdit, readOnly, editorReady, editableState, debouncedSave]);

  // Handle per-analysis financial import
  const handleAnalysisImport = async (data: ParsedFinancialData[], companyInfo?: ParsedCompanyInfo) => {
    if (!id || !user || !analysisId || readOnly) return;

    const yearly = data.filter(d => !d.quarter);
    const quarterly = data.filter(d => !!d.quarter);

    if (yearly.length > 0) {
      const incomeRows = yearly.map(d => ({
        company_id: id,
        analysis_id: analysisId,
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

      // Delete existing analysis-scoped data
      await supabase.from('income_statement').delete().eq('company_id', id).eq('analysis_id', analysisId);
      const { error } = await supabase.from('income_statement').insert(incomeRows as any);
      if (error) { console.error('[Import] Insert error:', error); toast.error('Failed to save income data'); return; }

      const balanceRows = yearly
        .filter(d => d.total_assets || d.total_equity || d.total_liabilities || d.cash_equivalents)
        .map(d => ({
          company_id: id,
          analysis_id: analysisId,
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
        await supabase.from('balance_sheet').delete().eq('company_id', id).eq('analysis_id', analysisId);
        await supabase.from('balance_sheet').insert(balanceRows as any);
      }
    }

    if (quarterly.length > 0) {
      const qRows = quarterly.map(d => ({
        company_id: id,
        analysis_id: analysisId,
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
      await supabase.from('quarterly_income_statement' as any).delete().eq('company_id', id).eq('analysis_id', analysisId);
      await supabase.from('quarterly_income_statement' as any).insert(qRows);
    }

    // An import in the analysis editor changes this analysis only.
    if (companyInfo) {
      setAnalysisSections(previous => ({ ...previous,
        ...(companyInfo.reportingCurrency ? { reporting_currency: companyInfo.reportingCurrency } : {}),
        ...(companyInfo.tradingCurrency ? { trading_currency: companyInfo.tradingCurrency } : {}),
      }));
      if (companyInfo.latestPrice) setCurrentPrice(String(companyInfo.latestPrice));
      if (companyInfo.sharesOutstanding) {
        setSharesOutstanding(String(companyInfo.sharesOutstanding));
      }
    }

    // Fallback: if sharesOutstanding not in companyInfo, check parsed data rows
    if (!companyInfo?.sharesOutstanding) {
      const sortedYearly = [...data.filter(d => !d.quarter)].sort((a, b) => b.fiscal_year - a.fiscal_year);
      const latestShares = sortedYearly.find(d => d.shares_outstanding)?.shares_outstanding;
      if (latestShares) {
        setSharesOutstanding(String(Math.round(latestShares)));
      }
    }

    queryClient.invalidateQueries({ queryKey: ['income_statement', id, analysisId] });
    queryClient.invalidateQueries({ queryKey: ['balance_sheet', id, analysisId] });
    queryClient.invalidateQueries({ queryKey: ['quarterly_income', id, analysisId] });
    toast.success(`Imported financial data for this analysis`);
  };

  if (isLoading || (!!currentAnalysis && (!editorReady || incomeLoading || balanceLoading || quartersLoading))) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  if (!analysisId || !currentAnalysis) {
    return (
      <MainLayout>
        <div className="text-center py-20">
          <p className="text-muted-foreground">Analysis not found</p>
          <Link to={`/company/${id}`} className="text-primary hover:underline">{t.common.back}</Link>
        </div>
      </MainLayout>
    );
  }

  if (incomeError || balanceError || quartersError || analysisSections.snapshot_complete === false) {
    return <MainLayout><p role="alert" className="py-20 text-center">{t.analysis.snapshotLoadFailed}</p></MainLayout>;
  }

  const priceNum = parseFloat(currentPrice) || 0;
  const sharesNum = parseInt(sharesOutstanding) || 0;
  const fxRateNum = parseFloat(priceFxRate) || 1;
  const priceForMultiples = priceNum / fxRateNum;

  const displayData = showQuarterly && quarterlyHistoricalData.length > 0 ? quarterlyHistoricalData : historicalData;

  // Reading the current editor values lets a question include the latest edit
  // without forcing an autosave or giving the assistant any write access.
  const draftNumber = (value: string, integer = false) => {
    const number = integer ? Number.parseInt(value, 10) : Number.parseFloat(value);
    return Number.isFinite(number) ? number : null;
  };
  const chatDraft: AnalysisChatDraft | undefined = !readOnly && initializedForRef.current === analysisId ? {
    name: analysisName,
    summary_comment: notes,
    rating: rating || null,
    current_price: draftNumber(currentPrice),
    shares_outstanding: draftNumber(sharesOutstanding, true),
    price_fx_rate: draftNumber(priceFxRate),
    employees: draftNumber(employees, true),
    projections: isInvestmentCompany ? investmentHoldings : projections,
    adjustments,
    investment_holdings: isInvestmentCompany ? investmentHoldings : [],
    nav_discount: draftNumber(navDiscount),
    napkin_mode: napkinMode,
    napkin_assumptions: napkinAssumptions,
  } : undefined;

  return (
    <MainLayout>
      <div className="space-y-6">
        <nav aria-label={copy.companyNavigation} className="flex flex-wrap items-center gap-1 border-b pb-4">
          <Link to={`/company/${id}?tab=overview`} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <LayoutDashboard className="h-4 w-4" />{t.company.overview}
          </Link>
          <Link to={`/company/${id}?tab=financials`} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <BarChart3 className="h-4 w-4" />{t.company.financials}
          </Link>
          <Link to={`/company/${id}?tab=analysis`} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <FileText className="h-4 w-4" />{copy.analysisHistory}
          </Link>
        </nav>
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{copy.analysisWorkspace}</p>
            <h1 className="sr-only">{analysisName || copy.untitledAnalysis}</h1>
            <div className="flex items-center gap-3">
              <Input
                aria-label={copy.analysisName}
                placeholder={copy.analysisNamePlaceholder}
                value={analysisName}
                readOnly={readOnly}
                onChange={(e) => setAnalysisName(e.target.value)}
                className="h-auto max-w-xl rounded-none border-0 border-b border-transparent bg-transparent px-0 py-1 text-2xl font-semibold tracking-tight shadow-none transition-colors hover:border-border focus-visible:border-primary focus-visible:ring-0 sm:text-3xl"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link to={`/company/${id}?tab=overview`} className="text-sm text-muted-foreground hover:text-primary">{company?.name}</Link>
              <span aria-hidden="true" className="h-4 border-l" />
              <RatingBadge rating={rating || null} size="lg" />
              {currentMOS !== undefined && <MOSBadge value={currentMOS} size="lg" />}
              {!readOnly && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                {isSaving ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{copy.saving}</> : lastSaved ? <><CheckCircle className="h-3.5 w-3.5 text-success" />{t.analysis.autosaved}</> : null}
              </span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:pt-6">
            {company && <ShareCompanyDialog companyId={company.id} companyName={company.name} ownerId={company.user_id} />}
            {!readOnly && !isInvestmentCompany && (
              <Button
                variant={napkinMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => setNapkinMode(m => !m)}
                className="gap-1.5"
                title={copy.napkinDescription}
              >
                <Calculator className="h-4 w-4" />
                {copy.napkin}
              </Button>
            )}
            {!readOnly && <FileImportDialog companyId={id!} onImportFinancials={handleAnalysisImport} onImportInsiders={async () => {}} />}
            {!readOnly && (
              <Button onClick={() => saveMutation.mutate(editableState)} disabled={saveMutation.isPending} className="gap-2">
                {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {t.analysis.saveAnalysis}
              </Button>
            )}
            {canEdit && <Button variant={isLocked ? "secondary" : "outline"} size="sm" onClick={toggleLock} className="gap-1.5">
              {isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
              {isLocked ? copy.locked : copy.lock}
            </Button>}
            {!readOnly && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button aria-label={copy.deleteAnalysis} variant="ghost" size="icon" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{copy.deleteAnalysisQuestion}</AlertDialogTitle>
                    <AlertDialogDescription>{copy.deleteAnalysisDescription}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t.common.cancel}</AlertDialogCancel>
                    <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => {
                      await supabase.from('income_statement').delete().eq('analysis_id', analysisId!);
                      await supabase.from('balance_sheet').delete().eq('analysis_id', analysisId!);
                      await supabase.from('analyses').delete().eq('id', analysisId!);
                      queryClient.invalidateQueries({ queryKey: ['all-analyses', id] });
                      toast.success('Analys borttagen');
                      navigate(`/company/${id}?tab=analysis`);
                    }}>{t.common.delete}</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>

        {(!incomeData?.length || !balanceData?.length || (showQuarterly && !quarterlyIncomeData?.length)
          || currentAnalysis.current_price == null || currentAnalysis.shares_outstanding == null) &&
          <p role="status" className="rounded-xl border border-warning/20 bg-warning/5 px-4 py-3 text-sm leading-relaxed text-muted-foreground">{t.analysis.missingOriginalData}</p>}
        {(!analysisSections.calculation_settings || !analysisSections.reporting_currency || !analysisSections.trading_currency) &&
          <p role="status" className="rounded-xl border bg-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">{t.analysis.legacyCalculationSettings}</p>}

        {isLocked && (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" />
            {copy.lockedDescription}
          </div>
        )}

        {!canEdit && <p className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground"><Lock className="h-4 w-4" />{t.sharing.sharedReadOnly}</p>}

        {/* Main Layout */}
        <div className="grid items-start gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
          {/* Left Sidebar */}
          <Collapsible open={setupOpen} onOpenChange={setSetupOpen} className="min-w-0">
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="group h-auto w-full justify-between bg-card px-4 py-3 xl:hidden">
                <span className="flex items-center gap-3 text-left"><Settings2 className="h-4 w-4 text-primary" /><span><span className="block">{copy.analysisSetup}</span><span className="block text-xs font-normal text-muted-foreground">{copy.analysisSetupDescription}</span></span></span>
                <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="mt-4 hidden space-y-5 data-[state=open]:block xl:mt-0 xl:block">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2"><Settings2 className="h-4 w-4 text-primary" />{copy.keyData}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="analysis-price" className="text-xs text-muted-foreground">Kurs ({tradingCurrency})</Label>
                  <Input id="analysis-price" disabled={readOnly} type="text" inputMode="decimal" placeholder="0.00" value={currentPrice} onChange={(e) => setCurrentPrice(e.target.value.replace(',', '.'))} className="font-mono" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="analysis-shares" className="text-xs text-muted-foreground">Antal aktier</Label>
                  <Input id="analysis-shares" disabled={readOnly} type="text" inputMode="numeric" value={sharesOutstanding} onChange={(e) => setSharesOutstanding(e.target.value.replace(',', '.'))} className="font-mono" />
                </div>
                {tradingCurrency !== reportingCurrency && (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">
                      Valutakurs (1 {reportingCurrency} = ? {tradingCurrency})
                    </Label>
                    <Input disabled={readOnly} type="text" inputMode="decimal" placeholder="1.00" value={priceFxRate} onChange={(e) => setPriceFxRate(e.target.value.replace(',', '.'))} className="font-mono" />
                    <p className="text-xs text-muted-foreground">Används för att omvandla kursen till rapporteringsvaluta vid multipel-beräkningar.</p>
                  </div>
                )}
                {priceNum > 0 && sharesNum > 0 && (
                  <div className="pt-2 border-t space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Börsvärde</span>
                      <span className="font-mono font-medium">{((priceNum * sharesNum) / 1e9).toFixed(2)} Mdr</span>
                    </div>
                    {(() => {
                      const latestIncome = incomeData?.[incomeData.length - 1] as any;
                      const latestBalance = balanceData?.[balanceData.length - 1] as any;
                      const marketCapMReporting = (priceForMultiples * sharesNum) / 1_000_000;
                      const ebit = latestIncome?.ebit;
                      const ebitda = latestIncome?.ebitda;
                      const netDebt = latestBalance ? ((latestBalance.long_term_debt ?? 0) + (latestBalance.short_term_debt ?? 0) - (latestBalance.cash_equivalents ?? 0)) : null;
                      const ev = netDebt !== null ? marketCapMReporting + netDebt : null;
                      return (
                        <>
                          {ev !== null && <div className="flex justify-between text-sm"><span className="text-muted-foreground">EV</span><span className="font-mono font-medium">{(ev / 1e3).toFixed(2)} Mdr</span></div>}
                          {ev !== null && ebit && ebit > 0 && <div className="flex justify-between text-sm"><span className="text-muted-foreground">EV/EBIT</span><span className="font-mono font-medium">{(ev / ebit).toFixed(1)}x</span></div>}
                          {ev !== null && ebitda && ebitda > 0 && <div className="flex justify-between text-sm"><span className="text-muted-foreground">EV/EBITDA</span><span className="font-mono font-medium">{(ev / ebitda).toFixed(1)}x</span></div>}
                          {netDebt !== null && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Nettoskuld</span><span className="font-mono font-medium">{netDebt.toFixed(0)} M{reportingCurrency}</span></div>}
                        </>
                      );
                    })()}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* NAV Discount for investment companies */}
            {isInvestmentCompany && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Substansrabatt</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Aktuell rabatt/premie (%)</Label>
                    <Input
                    disabled={readOnly}
                      type="text"
                      inputMode="decimal"
                      placeholder="T.ex. -15 för 15% rabatt"
                      value={navDiscount}
                      onChange={(e) => setNavDiscount(e.target.value.replace(',', '.'))}
                      className="font-mono"
                    />
                    <p className="text-xs text-muted-foreground">
                      Negativt = rabatt, positivt = premie. Beräknas som (aktiekurs − substansvärde) / substansvärde.
                    </p>
                  </div>
                  {navDiscount && (
                    <div className="pt-2 border-t">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Status</span>
                        <span className={`font-medium ${parseFloat(navDiscount) < 0 ? 'text-emerald-600 dark:text-emerald-400' : parseFloat(navDiscount) > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                          {parseFloat(navDiscount) < 0 ? `${Math.abs(parseFloat(navDiscount)).toFixed(1)}% rabatt` : parseFloat(navDiscount) > 0 ? `${parseFloat(navDiscount).toFixed(1)}% premie` : 'Handlas till substansvärde'}
                        </span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}


            <Card>
              <CardContent className="pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Visa kvartalsdata</Label>
                  <Switch checked={showQuarterly} onCheckedChange={setShowQuarterly} />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="compare-actuals" className="text-sm">{t.analysis.compareActuals}</Label>
                  <Switch id="compare-actuals" checked={compareActuals} onCheckedChange={setCompareActuals} />
                </div>
                {compareActuals && !comparisonCurrencyMatches && <p className="text-xs">{t.analysis.comparisonCurrencyMismatch}</p>}
                {compareActuals && comparisonCurrencyMatches && actualsLoading && <p className="text-xs">{t.common.loading}</p>}
                {compareActuals && actualsError && <p role="alert" className="text-xs">{t.common.error}</p>}
                <div className="border-t pt-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Rensa data</p>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button disabled={readOnly} variant="outline" size="sm" className="w-full gap-1 text-destructive hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />Rensa kvartalsdata
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Rensa kvartalsdata?</AlertDialogTitle>
                        <AlertDialogDescription>{t.analysis.quarterClearDescription}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Avbryt</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => {
                          if (readOnly || !analysisId) return;
                          await supabase.from('quarterly_income_statement' as any).delete().eq('company_id', id!).eq('analysis_id', analysisId);
                          await supabase.from('quarterly_balance_sheet' as any).delete().eq('company_id', id!).eq('analysis_id', analysisId);
                          queryClient.invalidateQueries({ queryKey: ['quarterly_income', id, analysisId] });
                          toast.success('Kvartalsdata rensad');
                        }}>Rensa</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button disabled={readOnly} variant="outline" size="sm" className="w-full gap-1 text-destructive hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />Rensa årsdata
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Rensa årsdata?</AlertDialogTitle>
                        <AlertDialogDescription>All årsdata (resultaträkning och balansräkning) för denna analys tas bort.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Avbryt</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={async () => {
                          if (!readOnly && analysisId) {
                            await supabase.from('income_statement').delete().eq('company_id', id!).eq('analysis_id', analysisId);
                            await supabase.from('balance_sheet').delete().eq('company_id', id!).eq('analysis_id', analysisId);
                          }
                          queryClient.invalidateQueries({ queryKey: ['income_statement', id, analysisId] });
                          queryClient.invalidateQueries({ queryKey: ['balance_sheet', id, analysisId] });
                          toast.success('Årsdata rensad');
                        }}>Rensa</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>

            {/* Section toggles */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2"><Settings2 className="h-4 w-4" />Sektioner</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  { key: 'debt', label: 'Skuldsättning' },
                  { key: 'employees', label: 'Anställda' },
                  { key: 'images', label: 'Bilder' },
                ].map(({ key, label }) => (
                  <div key={key} className="flex items-center justify-between">
                    <Label className="text-sm">{label}</Label>
                    <Switch
                      disabled={readOnly}
                      checked={analysisSections[key] ?? false}
                      onCheckedChange={() => setAnalysisSections(prev => ({ ...prev, [key]: !prev[key] }))}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Employees input */}
            {analysisSections.employees && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Anställda</CardTitle>
                </CardHeader>
                <CardContent>
                  <Input
                    disabled={readOnly}
                    type="text"
                    inputMode="numeric"
                    placeholder="Antal anställda"
                    value={employees}
                    onChange={(e) => setEmployees(e.target.value.replace(',', '.'))}
                    className="font-mono"
                  />
                </CardContent>
              </Card>
            )}
            </CollapsibleContent>
          </Collapsible>

          {/* Main Content */}
          <div className="min-w-0 space-y-6">
            {isInvestmentCompany ? (
              <>
                <InvestmentHoldings
                  holdings={investmentHoldings}
                  onHoldingsChange={setInvestmentHoldings}
                  readOnly={readOnly}
                  companyName={company?.name}
                />
                {/* Rating & Notes for investment company */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Betyg & Kommentar</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex gap-2">
                      {(['buy', 'hold', 'sell'] as const).map((r) => (
                        <Button
                          key={r}
                          disabled={readOnly}
                          variant={rating === r ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setRating(r)}
                          className={rating === r ? (r === 'buy' ? 'bg-emerald-600 hover:bg-emerald-700' : r === 'sell' ? 'bg-destructive hover:bg-destructive/90' : '') : ''}
                        >
                          {r === 'buy' ? 'Köp' : r === 'hold' ? 'Behåll' : 'Sälj'}
                        </Button>
                      ))}
                    </div>
                    <Textarea
                      readOnly={readOnly}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Övergripande kommentar om investmentbolaget..."
                      rows={4}
                    />
                  </CardContent>
                </Card>
              </>
            ) : napkinMode ? (
              <>
                <HistoricalDataTable
                  data={displayData}
                  currency={reportingCurrency}
                  sharesOutstanding={sharesNum}
                  currentPrice={priceNum}
                  priceFxRate={fxRateNum}
                  adjustments={adjustments}
                  forcedColumns={['revenue', 'growth', 'net_margin', 'eps', 'eps_growth']}
                  title="Historisk data – enkelt läge"
                  analysisId={analysisId}
                />
                <SpreadsheetAnalysis
                  readOnly={readOnly}
                  analysisDate={currentAnalysis?.created_at?.split('T')[0]}
                  currentPrice={priceNum}
                  sharesOutstanding={sharesNum}
                  priceFxRate={fxRateNum}
                  historicalData={historicalData.map(h => ({
                    year: h.fiscal_year,
                    revenue: h.revenue || 0,
                    netIncome: h.net_income || 0,
                    ebit: h.ebit ?? undefined,
                    ebitda: h.ebitda ?? undefined,
                    earningsPerShare: h.earnings_per_share ?? undefined,
                    netMargin: h.net_margin ?? undefined,
                    ebitMargin: h.operating_margin ?? undefined,
                    revenueGrowth: h.revenue_growth ?? undefined,
                    dividend: h.dividend ?? undefined,
                  }))}
                  projections={projections}
                  onProjectionsChange={handleProjectionsChange}
                  onCalculatedProjectionsChange={handleCalculatedProjectionsChange}
                  rating={rating}
                  onRatingChange={setRating}
                  notes={notes}
                  onNotesChange={setNotes}
                  currency={reportingCurrency}
                  tradingCurrency={tradingCurrency}
                  analysisId={analysisId}
                  calculationSettings={settings}
                  onCalculationSettingsChange={setSettings}
                  actualData={compareActuals && comparisonCurrencyMatches ? actualData : undefined}
                  showQuarterly={false}
                  napkinMode
                  onValuationContext={handleValuationContext}
                />
              </>
            ) : (
              <>
                <HistoricalDataTable
                  data={displayData}
                  currency={reportingCurrency}
                  sharesOutstanding={sharesNum}
                  currentPrice={priceNum}
                  priceFxRate={fxRateNum}
                  adjustments={adjustments}
                  analysisId={analysisId}
                />
                <AdjustmentsEditor
                  readOnly={readOnly}
                  adjustments={adjustments}
                  onAdjustmentsChange={setAdjustments}
                  currency={reportingCurrency}
                />
                <SpreadsheetAnalysis
                  readOnly={readOnly}
                  analysisDate={currentAnalysis?.created_at?.split('T')[0]}
                  currentPrice={priceNum}
                  sharesOutstanding={sharesNum}
                  priceFxRate={fxRateNum}
                  historicalData={historicalData.map(h => ({
                    year: h.fiscal_year,
                    revenue: h.revenue || 0,
                    netIncome: h.net_income || 0,
                    ebit: h.ebit ?? undefined,
                    ebitda: h.ebitda ?? undefined,
                    earningsPerShare: h.earnings_per_share ?? undefined,
                    netMargin: h.net_margin ?? undefined,
                    ebitMargin: h.operating_margin ?? undefined,
                    revenueGrowth: h.revenue_growth ?? undefined,
                    dividend: h.dividend ?? undefined,
                  }))}
                  quarterlyHistoricalData={quarterlyHistoricalData.map(h => ({
                    year: h.fiscal_year,
                    quarter: h.quarter || 1,
                    revenue: h.revenue || 0,
                    netIncome: h.net_income || 0,
                    ebit: h.ebit ?? undefined,
                    ebitda: h.ebitda ?? undefined,
                    earningsPerShare: h.earnings_per_share ?? undefined,
                    netMargin: h.net_margin ?? undefined,
                    ebitMargin: h.operating_margin ?? undefined,
                    ebitdaMargin: undefined,
                    dividend: h.dividend ?? undefined,
                  }))}
                  projections={projections}
                  onProjectionsChange={handleProjectionsChange}
                  onCalculatedProjectionsChange={handleCalculatedProjectionsChange}
                  rating={rating}
                  onRatingChange={setRating}
                  notes={notes}
                  onNotesChange={setNotes}
                  currency={reportingCurrency}
                  tradingCurrency={tradingCurrency}
                  calculationSettings={settings}
                  onCalculationSettingsChange={setSettings}
                  actualData={compareActuals && comparisonCurrencyMatches ? actualData : undefined}
                  showQuarterly={showQuarterly}
                  adjustments={adjustments}
                  analysisId={analysisId}
                  netDebt={(() => {
                    const latestBalance = balanceData?.[balanceData.length - 1] as any;
                    if (!latestBalance) return null;
                    return ((latestBalance.long_term_debt ?? 0) + (latestBalance.short_term_debt ?? 0) - (latestBalance.cash_equivalents ?? 0));
                  })()}
                  onValuationContext={handleValuationContext}
                />
                {analysisSections.debt && (
                  <DebtSection data={(balanceData || []).map((b: any) => ({
                    fiscal_year: b.fiscal_year,
                    long_term_debt: b.long_term_debt,
                    short_term_debt: b.short_term_debt,
                    cash_equivalents: b.cash_equivalents,
                    total_liabilities: b.total_liabilities,
                    shareholders_equity: b.shareholders_equity,
                    equity_ratio: b.equity_ratio,
                  }))} />
                )}
              </>
            )}
            <ReportAnalyzer
              companyId={id!}
              analysisId={analysisId!}
              companyName={company?.name}
              readOnly={readOnly}
            />
            {analysisSections.images && (
              <ImageUpload
                  readOnly={readOnly}
                images={analysisImages}
                onImagesChange={setAnalysisImages}
                title="Analysbilder"
                folder={`analysis/${analysisId}`}
              />
            )}
          </div>
        </div>
      </div>
      {id && company && <AnalysisChatBubble
        companyId={id}
        analysisId={analysisId}
        analysisName={analysisName || currentAnalysis.name || undefined}
        draft={chatDraft}
        getValuationContext={isInvestmentCompany ? undefined : getValuationContext}
      />}
    </MainLayout>
  );
}
