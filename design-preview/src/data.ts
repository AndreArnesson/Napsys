export type CompanyType = 'stock' | 'investment' | 'fund';
export type Rating = 'buy' | 'hold' | 'watch';
export type Sector = 'sectorIndustrial' | 'sectorSoftware' | 'sectorInvestment' | 'sectorFund';

export interface Company {
  id: string;
  name: string;
  ticker: string;
  initials: string;
  type: CompanyType;
  sector: Sector;
  price: number;
  fairValue: number | null;
  eps: number;
  rating: Rating;
  complete: boolean;
  analysedAt: string | null;
  color: 'sage' | 'sand' | 'slate' | 'clay' | 'moss' | 'blue';
}

export const companies: Company[] = [
  { id: 'nordverk', name: 'Nordverk', ticker: 'NORD B', initials: 'N', type: 'stock', sector: 'sectorIndustrial', price: 186.4, fairValue: 253.88825, eps: 7.63, rating: 'buy', complete: false, analysedAt: '2026-11-12', color: 'sage' },
  { id: 'lund', name: 'Lund & Co', ticker: 'LUND B', initials: 'L', type: 'stock', sector: 'sectorIndustrial', price: 296.2, fairValue: 358, eps: 10.76, rating: 'hold', complete: true, analysedAt: '2026-11-10', color: 'sand' },
  { id: 'alva', name: 'Alva Systems', ticker: 'ALVA', initials: 'a', type: 'stock', sector: 'sectorSoftware', price: 142.8, fairValue: 196, eps: 5.89, rating: 'buy', complete: true, analysedAt: '2026-11-08', color: 'slate' },
  { id: 'viken', name: 'Viken Industrier', ticker: 'VIK B', initials: 'V', type: 'stock', sector: 'sectorIndustrial', price: 214.6, fairValue: 238, eps: 7.15, rating: 'watch', complete: true, analysedAt: '2026-11-05', color: 'clay' },
  { id: 'sund', name: 'Sund Investment', ticker: 'SUND B', initials: 'S', type: 'investment', sector: 'sectorInvestment', price: 287.5, fairValue: 340, eps: 10.22, rating: 'hold', complete: true, analysedAt: '2026-11-03', color: 'moss' },
  { id: 'norden', name: 'Norden Index', ticker: 'NORDEN', initials: 'ni', type: 'fund', sector: 'sectorFund', price: 164.2, fairValue: null, eps: 0, rating: 'watch', complete: false, analysedAt: null, color: 'blue' },
];

export interface Assumptions { growth: number; margin: number; multiple: number }
export const scenarios: Record<'bear' | 'base' | 'bull', Assumptions> = {
  bear: { growth: 5, margin: 16, multiple: 20 },
  base: { growth: 10, margin: 18.5, multiple: 25 },
  bull: { growth: 15, margin: 21, multiple: 30 },
};

export function modelValue(company: Company, assumptions: Assumptions, years = 3) {
  return company.eps * (1 + assumptions.growth / 100) ** years * (assumptions.margin / 18.5) * assumptions.multiple;
}

export function marginOfSafety(price: number, value: number | null) {
  return value && value > 0 ? ((value - price) / value) * 100 : null;
}

export const financials = [
  { year: '2021', revenue: 2760, ebit: 436, cashflow: 301 },
  { year: '2022', revenue: 3190, ebit: 536, cashflow: 378 },
  { year: '2023', revenue: 3620, ebit: 641, cashflow: 446 },
  { year: '2024', revenue: 4180, ebit: 757, cashflow: 531 },
  { year: '2025', revenue: 4800, ebit: 888, cashflow: 639 },
];
