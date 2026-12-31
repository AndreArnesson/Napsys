vi.mock('@/components/economy/EconomySnapshotHistory', () => ({ ValueHistory: () => <p>Saved snapshots</p> }));
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import Portfolio from './Portfolio';

vi.mock('@/components/portfolio/MontrosePanel', () => ({ MontrosePanel: ({ compact }) => <p>{compact ? 'Current value' : 'Allocation'}</p> }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' }, loading: false }) }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }) => children }));
vi.mock('@/components/economy/EconomyOverview', () => ({ EconomyOverview: () => <p>Economy view</p> }));
vi.mock('@/components/portfolio/PortfolioOverview', () => ({ PortfolioOverview: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ select: () => ({ order: async () => ({ data: [{ id: 'research', name: 'Research portfolio', created_at: '2026-11-20T10:00:00Z' }], error: null }) }) }) } }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);
function Back() { const navigate = useNavigate(); return <button onClick={() => navigate(-1)}>Return to portfolios</button>; }
function mount(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><LanguageProvider defaultLanguage="en"><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/portfolio" element={<Portfolio />} /><Route path="/portfolio/:id" element={<Back />} />
  </Routes></MemoryRouter></LanguageProvider></QueryClientProvider>);
}

describe('portfolio navigation', () => {
  it('opens a linked portfolio without placing delete actions inside its link', async () => {
    mount('/portfolio?view=manual');
    const link = await screen.findByRole('link', { name: /Research portfolio/ });
    expect(link).toHaveAttribute('href', '/portfolio/research');
    expect(link.querySelector('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete Research portfolio' })).toBeInTheDocument();
    fireEvent.click(link);
    fireEvent.click(screen.getByRole('button', { name: 'Return to portfolios' }));
    expect(await screen.findByRole('link', { name: /Research portfolio/ })).toBeInTheDocument();
  });

  it('opens the full allocation separately', () => {
    mount('/portfolio?view=distribution');
    expect(screen.getByText('Allocation')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('shows Montrose as the default view', async () => {
    mount('/portfolio');
    expect(screen.getByText('Current value')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'History' }), { button: 0, ctrlKey: false });
    expect(screen.getByText('Saved snapshots')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Other accounts' }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByText('Manual portfolios'));
    expect(await screen.findByRole('link', { name: /Research portfolio/ })).toBeInTheDocument();
    expect(screen.queryByText('Economy view')).not.toBeInTheDocument();
  });
});
