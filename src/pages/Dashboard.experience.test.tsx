import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import Dashboard from './Dashboard';

const mocks = vi.hoisted(() => ({ companies: [] as Record<string, unknown>[] }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }) => children }));
vi.mock('@/components/watchlist/WatchlistSection', () => ({ WatchlistSection: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => {
    let shared = false;
    const query = {
      select: () => query, eq: () => query, order: () => query, limit: () => query,
      neq: () => { shared = true; return query; },
      then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
        Promise.resolve({ data: table === 'companies' && !shared ? mocks.companies : [], error: null }).then(resolve, reject),
    };
    return query;
  },
} }));

beforeEach(() => {
  localStorage.clear();
  const year = new Date().getFullYear();
  mocks.companies = [{
    id: 'investor', name: 'Investor B', ticker: 'INVE B', current_price: 300,
    trading_currency: 'SEK', company_type: 'investment_company', updated_at: new Date().toISOString(),
    analyses: [{ id: 'analysis', rating: 'buy', margin_of_safety: 25, created_at: new Date().toISOString(), current_price: 300,
      projections: [{ year: year + 1, mos: 20, estimatedPrice: 375 }, { year: year + 2, mos: 25, estimatedPrice: 400 }] }],
  }];
});
afterEach(cleanup);

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider defaultLanguage="en"><MemoryRouter><Dashboard /></MemoryRouter></LanguageProvider></QueryClientProvider>);
}

describe('dashboard research flow', () => {
  it('distinguishes a filtered library from an empty library and restores companies when filters are cleared', async () => {
    renderDashboard();
    await screen.findByRole('link', { name: 'Open company: Investor B' });
    const library = within(screen.getByRole('region', { name: /My Companies/i }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search by company or ticker' }), { target: { value: 'missing' } });
    expect(library.getByText('No companies match your filters')).toBeInTheDocument();
    expect(library.queryByRole('button', { name: 'Add Company' })).not.toBeInTheDocument();
    fireEvent.click(library.getByRole('button', { name: 'Clear filters' }));
    expect(library.getByRole('link', { name: 'Open company: Investor B' })).toHaveAttribute('href', '/company/investor');
    expect(screen.getByRole('textbox', { name: 'Search by company or ticker' })).toHaveValue('');
  });

  it('expands valuation years independently of the company navigation link', async () => {
    renderDashboard();
    await screen.findByRole('link', { name: 'Open company: Investor B' });
    const expand = screen.getByRole('button', { name: 'Show all years' });
    expect(expand.closest('a')).toBeNull();
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expand);
    expect(screen.getByRole('button', { name: 'Hide years' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Parentheses show the margin of safety from the current price.')).toBeInTheDocument();
  });
});
