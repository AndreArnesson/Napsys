interface QuoteChart {
  meta?: { regularMarketPrice?: unknown; regularMarketTime?: unknown; chartPreviousClose?: unknown; previousClose?: unknown };
  timestamp?: unknown[];
  indicators?: { quote?: { close?: unknown[] }[] };
}

interface PricePoint { price: number; asOf: number }

function isPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function selectQuote(chart: QuoteChart, now = Date.now() / 1000) {
  const oldest = now - 7 * 86400;
  const validTime = (time: unknown): time is number => isPositive(time) && time >= oldest && time <= now + 60;
  const closes = chart.indicators?.quote?.[0]?.close ?? [];
  const bars = new Map<number, PricePoint>();
  (chart.timestamp ?? []).forEach((asOf, i) => {
    const price = closes[i];
    if (validTime(asOf) && isPositive(price)) bars.set(asOf, { price, asOf });
  });
  const [last, previous] = [...bars.values()].sort((a, b) => b.asOf - a.asOf);
  const { regularMarketPrice, regularMarketTime, chartPreviousClose, previousClose } = chart.meta ?? {};
  if (isPositive(regularMarketPrice) && validTime(regularMarketTime) && (!last || regularMarketTime >= last.asOf)) {
    const prior = chartPreviousClose ?? previousClose;
    return { price: regularMarketPrice, asOf: regularMarketTime, priceKind: "market", previousClose: isPositive(prior) ? prior : null };
  }
  if (!last) return null;
  return { ...last, priceKind: "daily_bar", previousClose: previous?.price ?? null };
}
