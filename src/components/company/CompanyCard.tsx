import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { montroseCopy } from '@/i18n/montrose';
import { RatingBadge } from './RatingBadge';
import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/i18n/LanguageContext';
import { TrendingUp, TrendingDown, Minus, Calendar, FileDown, Users, ChartNoAxesCombined, Target } from 'lucide-react';
import { dashboardExperience } from '@/i18n/dashboardExperience';
import { formatDistanceToNow } from 'date-fns';
import { sv, enUS } from 'date-fns/locale';

interface YearMOS {
  year: number;
  mos: number;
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
    created_at: string;
    projections?: any[] | null;
  } | null;
  priceChange?: number;
  isShared?: boolean;
  onlyImported?: boolean;
  portfolioWeight?: number;
}

export function CompanyCard({ company, analysis, priceChange, isShared, onlyImported, portfolioWeight }: CompanyCardProps) {
  const { t, language } = useLanguage();
  const copy = dashboardExperience[language];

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

  // Show only the current and next calendar year's calculated MOS from this analysis.
  const currentYear = new Date().getFullYear();
  const mosByYear = new Map<number, number>();
  if (analysis?.projections && Array.isArray(analysis.projections)) {
    for (const proj of analysis.projections) {
      if (
        (proj?.quarter === undefined || proj?.quarter === null) &&
        (proj?.year === currentYear || proj?.year === currentYear + 1) &&
        typeof proj?.mos === 'number' && Number.isFinite(proj.mos)
      ) {
        mosByYear.set(proj.year, proj.mos);
      }
    }
  }
  const displayedMOS: YearMOS[] = [currentYear, currentYear + 1]
    .flatMap(year => mosByYear.has(year) ? [{ year, mos: mosByYear.get(year)! }] : []);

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
        {!isShared && portfolioWeight != null && (
          <Badge variant="secondary" className="w-fit gap-2 bg-primary/10 text-primary">
            {montroseCopy[language].badge}
            <span className="tabular-nums">{portfolioWeight.toLocaleString(language, { style: 'percent', maximumFractionDigits: 2 })}</span>
          </Badge>
        )}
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
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-md border border-border/70 px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p className="text-xs">{copy.marginOfSafety}</p>
          </div>
          {displayedMOS.length === 0 ? (
            <p className="text-xs text-muted-foreground">{copy.mosUnavailable}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {displayedMOS.map(({ year, mos }) => (
                <div key={year} className="flex items-baseline gap-1.5">
                  <span className="text-[11px] text-muted-foreground">{year}</span>
                  <span className={`text-sm font-semibold tabular-nums ${getMOSColor(mos)}`}>
                    {mos >= 0 ? '+' : ''}{mos.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {!analysis ? (
          <div className="flex min-h-20 flex-1 items-center gap-2 rounded-lg border border-dashed bg-muted/20 px-4 py-5 text-sm text-muted-foreground">
            <ChartNoAxesCombined className="h-4 w-4 shrink-0" />{copy.noAnalysis}
          </div>
        ) : (
          <>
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
