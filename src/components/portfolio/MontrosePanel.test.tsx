import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import { MontrosePanel } from './MontrosePanel';
import Dashboard from '@/pages/Dashboard';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }) => children }));
vi.mock('@/components/watchlist/WatchlistSection', () => ({ WatchlistSection: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
afterEach(cleanup);

function mount(panel = false) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const snapshot = { synced_at: '2026-01-03T18:00:00Z', snapshot_date: '2026-01-03' };
  const companies = [{ id: 'owned', name: 'Sample AB' }, { id: 'other', name: 'Other AB' }];
  cache.setQueryData(['companies', 'owner'], companies);
  cache.setQueryData(['shared-companies', 'owner'], [{ id: 'shared', name: 'Shared AB' }]);
  cache.setQueryData(['price-fetch-errors', 'owner'], []);
  cache.setQueryData(['montrose', 'owner', 'settings'], { history: [snapshot], companies, status: 'active' });
  cache.setQueryData(['montrose', 'owner', 'holdings', ''], {
    snapshot, total: 400, weights: new Map([['owned', 0.25]]), unmatched: 1, links: new Map([[7, 'owned']]),
    positions: [
      { id: 7, name: 'Sample AB', ticker: 'SAMP', currency: 'SEK', quantity: 5, value: 100 },
      { id: 8, name: 'Fund', ticker: 'FUND', currency: 'EUR', quantity: 2, value: 300 },
    ],
  });
  render(<QueryClientProvider client={cache}><LanguageProvider defaultLanguage="en"><MemoryRouter>
    {panel ? <MontrosePanel userId="owner" /> : <Dashboard />}
  </MemoryRouter></LanguageProvider></QueryClientProvider>);
}

it('shows weights only for linked owner cards and switches ownership filters', () => {
  mount();
  expect(screen.getAllByText('25%')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Owned' }));
  expect(screen.getByText('Sample AB')).toBeInTheDocument();
  expect(screen.queryByText('Shared AB')).toBeNull();
  expect(screen.queryByText('Other AB')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Not owned' }));
  expect(screen.getByText('Other AB')).toBeInTheDocument();
  expect(screen.queryByText('Sample AB')).toBeNull();
});

it('opens the private snapshot, identifies linked companies and filters to unmatched holdings', () => {
  mount(true);
  expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled();
  expect(screen.getByText('Fund')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Link company' }));
  expect(screen.getByRole('link', { name: 'Sample AB' })).toHaveAttribute('href', '/company/owned');
  expect(screen.getByLabelText('Link company Sample AB')).toHaveValue('owned');
  fireEvent.click(screen.getByLabelText('Show unlinked only'));
  expect(screen.queryByLabelText('Link company Sample AB')).toBeNull();
  expect(screen.getByLabelText('Link company Fund')).toHaveValue('');
});

it('separates missing analysis from unlinked instruments', () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: /Owned without my analysis 1/ }));
  expect(screen.getAllByText('Sample AB')).toHaveLength(2);
  expect(screen.queryByText('Fund')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Unlinked 1/ }));
  expect(screen.getByText('Fund')).toBeInTheDocument();
});
