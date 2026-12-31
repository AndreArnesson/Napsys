import { expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from '@/i18n/LanguageContext';
import { vi } from 'vitest';
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
import { HistoricalPortfolio, groupHoldings } from './HistoricalPortfolio';

it('combines rows, ranks by value and keeps small positions', () => {
  const result = groupHoldings([
    { company_name: 'Small', value_sek: 1, shares_count: 7 },
    { company_name: 'Large', value_sek: 800, shares_count: 2 },
    { company_name: ' large ', value_sek: 199, shares_count: 3 },
  ]);
  expect(result.map(r => [r.company_name, r.shares_count, r.weight])).toEqual([['Large', 5, 99.9], ['Small', 7, 0.1]]);
});

it('uses saved weights when valuations are incomplete', () => {
  const result = groupHoldings([{ company_name: 'A', weight_percent: 75 }, { company_name: 'B', value_sek: 10 }]);
  expect(result.map(r => r.weight)).toEqual([75, undefined]);
});

it('switches between broker and manual snapshots without mixing holdings', () => {
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  cache.setQueryData(['economy_snapshots', 'owner'], []);
  cache.setQueryData(['montrose', 'owner', 'portfolio-dates'], [
    { id: 'm:2026-02-01', date: '2026-02-01', name: 'Montrose' },
    { id: 'old', date: '2026-01-01', name: 'Old' },
  ]);
  cache.setQueryData(['montrose', 'owner', 'holdings', '2026-02-01'], {
    positions: [{ name: 'Current AB', quantity: 3, value: 100 }],
  });
  cache.setQueryData(['historical-holdings', 'owner', 'old'], [{ company_name: 'Old AB', shares_count: 7, value_sek: 900 }]);
  render(<QueryClientProvider client={cache}><LanguageProvider defaultLanguage="en"><HistoricalPortfolio userId="owner" /></LanguageProvider></QueryClientProvider>);
  expect(screen.getByText('Current AB')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'old' } });
  expect(screen.queryByText('Current AB')).toBeNull();
  expect(screen.getByText('Old AB')).toBeInTheDocument();
  expect(screen.getByText('7 units')).toBeInTheDocument();
});
