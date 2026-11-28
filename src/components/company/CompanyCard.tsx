import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MOSBadge } from './MOSBadge';
import { RatingBadge } from './RatingBadge';
import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/i18n/LanguageContext';
import { TrendingUp, TrendingDown, Minus, Calendar, FileDown, ChevronDown, ChevronUp, Users, ChartNoAxesCombined } from 'lucide-react';
import { dashboardExperience } from '@/i18n/dashboardExperience';
import { formatDistanceToNow } from 'date-fns';
import { sv, enUS } from 'date-fns/locale';

interface YearMOS {
  year: number;
  mos: number;
  estimatedPrice?: number;
}

interface CompanyCardProps {
  company: {
    id: string;
    name: string;
    ticker: string | null;
    current_price: number | null;
    updated_at: string;
    trading_currency?: string | null;
  };
  analysis?: {
    rating: 'buy' | 'hold' | 'sell' | null;
    margin_of_safety: number | null;
    created_at: string;
    projections?: any[] | null;
    analysis_price?: number | null;
  } | null;
  priceChange?: number;
  isShared?: boolean;
  onlyImported?: boolean;
}

export function CompanyCard({ company, analysis, priceChange, isShared, onlyImported }: CompanyCardProps) {
  const { t, language } = useLanguage();
  const copy = dashboardExperience[language];
  const [showDetails, setShowDetails] = useState(false);

  const locale = language === 'sv' ? sv : enUS;
  const lastAnalysisDate = analysis?.created_at 
    ? formatDistanceToNow(new Date(analysis.created_at), { addSuffix: true, locale })
    : null;

  const PriceIcon = priceChange && priceChange > 0 
    ? TrendingUp 
    : priceChange && priceChange < 0 
    ? TrendingDown 
    : Minus;

  const priceColor = priceChange && priceChange > 0
    ? 'text-success'
    : priceChange && priceChange < 0
    ? 'text-destructive'
    : 'text-muted-foreground';

  // Extract per-year MOS from projections
  const yearlyMOS: YearMOS[] = [];
  const currentYear = new Date().getFullYear();
  if (analysis?.projections && Array.isArray(analysis.projections)) {
    for (const proj of analysis.projections) {
      if (proj?.year && proj?.mos !== undefined && proj?.mos !== null && proj.year >= currentYear) {
        yearlyMOS.push({ 
          year: proj.year, 
          mos: proj.mos,
          estimatedPrice: proj.estimatedPrice,
        });
      }
    }
    yearlyMOS.sort((a, b) => a.year - b.year);
  }

  // Calculate MOS from current price for each year
  const currentPriceMOS: YearMOS[] = [];
  if (company.current_price && analysis?.analysis_price && yearlyMOS.length > 0) {
    for (const ym of yearlyMOS) {
      if (ym.estimatedPrice) {
        const mosFromCurrentPrice = ((ym.estimatedPrice - company.current_price) / ym.estimatedPrice) * 100;
        currentPriceMOS.push({ year: ym.year, mos: mosFromCurrentPrice });
      }
    }
  }

  // Primary MOS to show (the one saved as margin_of_safety, typically year+3)
  const primaryMOS = yearlyMOS.length > 0 ? yearlyMOS[yearlyMOS.length - 1] : null;
  const primaryCurrentPriceMOS = currentPriceMOS.length > 0 ? currentPriceMOS[currentPriceMOS.length - 1] : null;

  const getMOSColor = (value: number) => {
    if (value >= 20) return 'text-success';
    if (value >= -10) return 'text-amber-700 dark:text-amber-400';
    return 'text-destructive';
  };

  return (
    <Card className="relative flex h-full flex-col transition-[border-color,box-shadow] duration-200 hover:border-primary/30 hover:shadow-md focus-within:border-primary/50">
      <CardHeader className="pb-5">
        <div className="flex min-w-0 items-center gap-3 pr-12">
          <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/10 bg-primary/5 text-sm font-semibold tracking-tight text-primary">
            {company.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <CardTitle className="text-base font-semibold leading-snug">
              <Link to={`/company/${company.id}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring" aria-label={`${copy.openCompany}: ${company.name}`}>
                {company.name}
              </Link>
            </CardTitle>
            <p className="mt-1 text-xs font-medium tracking-wide text-muted-foreground">{company.ticker || '—'}</p>
          </div>
        </div>
        {(onlyImported || isShared) && (
          <div className="flex flex-wrap gap-2 pt-2">
            {onlyImported && <Badge variant="secondary" className="gap-1 text-xs font-normal"><FileDown className="h-3 w-3" />{copy.imported}</Badge>}
            {isShared && <Badge variant="secondary" className="gap-1 text-xs font-normal"><Users className="h-3 w-3" />{copy.sharedCompany}</Badge>}
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{copy.currentPrice}</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {company.current_price != null ? company.current_price.toLocaleString(language === 'sv' ? 'sv-SE' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
              {company.current_price != null && <span className="ml-1.5 text-xs font-medium text-muted-foreground">{company.trading_currency || 'SEK'}</span>}
            </p>
          </div>
          {analysis?.rating ? <RatingBadge rating={analysis.rating} /> : <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">{copy.noAnalysis}</span>}
        </div>
        {!analysis ? (
          <div className="flex min-h-20 flex-1 items-center gap-2 rounded-lg border border-dashed bg-muted/20 px-4 py-5 text-sm text-muted-foreground">
            <ChartNoAxesCombined className="h-4 w-4 shrink-0" />{copy.noAnalysis}
          </div>
        ) : (
          <>

          {/* MOS from analysis price */}
          {primaryMOS && (
            <div className="space-y-2 rounded-lg border border-primary/10 bg-primary/[0.025] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  {copy.marginOfSafety} <span className="text-xs">{primaryMOS.year}</span>
                </span>
                <span className={`text-xl font-semibold tabular-nums ${getMOSColor(primaryMOS.mos)}`}>
                  {primaryMOS.mos >= 0 ? '+' : ''}{primaryMOS.mos.toFixed(0)}%
                </span>
              </div>

              {/* MOS from today's price */}
              {primaryCurrentPriceMOS && Math.abs(primaryCurrentPriceMOS.mos - primaryMOS.mos) > 0.5 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {copy.fromCurrentPrice}
                  </span>
                  <span className={`text-xs font-semibold ${getMOSColor(primaryCurrentPriceMOS.mos)}`}>
                    {primaryCurrentPriceMOS.mos >= 0 ? '+' : ''}{primaryCurrentPriceMOS.mos.toFixed(0)}%
                  </span>
                </div>
              )}

              {/* Expandable details for other years */}
              {yearlyMOS.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-expanded={showDetails}
                    onClick={() => setShowDetails(!showDetails)}
                    className="relative z-10 flex min-h-8 w-full items-center justify-center gap-1 rounded-md border-t border-primary/10 pt-2 text-xs text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showDetails ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    {showDetails ? copy.hideYears : copy.allYears}
                  </button>
                  {showDetails && (
                    <div className="space-y-1 pt-1 border-t border-border/50">
                      {yearlyMOS.map((ym) => {
                        const cpMos = currentPriceMOS.find(c => c.year === ym.year);
                        return (
                          <div key={ym.year} className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">{ym.year}</span>
                            <div className="flex items-center gap-2">
                              <span className={`font-medium ${getMOSColor(ym.mos)}`}>
                                {ym.mos >= 0 ? '+' : ''}{ym.mos.toFixed(0)}%
                              </span>
                              {cpMos && Math.abs(cpMos.mos - ym.mos) > 0.5 && (
                                <span className={`${getMOSColor(cpMos.mos)} opacity-60`}>
                                  ({cpMos.mos >= 0 ? '+' : ''}{cpMos.mos.toFixed(0)}%)
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                        {copy.currentPriceNote}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Fallback: show simple MOS if no projections but has margin_of_safety */}
          {!primaryMOS && analysis?.margin_of_safety !== null && analysis?.margin_of_safety !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{copy.marginOfSafety}</span>
              <MOSBadge value={analysis.margin_of_safety} size="sm" showLabel={true} />
            </div>
          )}

          {/* Price change since analysis */}
          {priceChange !== undefined && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {copy.sinceAnalysis}
              </span>
              <div className={`flex items-center gap-1 ${priceColor}`}>
                <PriceIcon className="h-3 w-3" />
                <span className="text-sm font-medium tabular-nums">
                  {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          {/* Last analysis */}
          {lastAnalysisDate && (
            <div className="mt-auto flex items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
              <Calendar className="h-3 w-3" />
              <span>{t.dashboard.lastAnalysis}: {lastAnalysisDate}</span>
            </div>
          )}
          </>
          )}
      </CardContent>
    </Card>
  );
}
