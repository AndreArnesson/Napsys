import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import CompanyDetail from './CompanyDetail';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'reader' } }) }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }) => children }));
vi.mock('@/components/company/BorsdataLink', () => ({ BorsdataLink: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => {
    const query = {
      select: () => query, eq: () => query, is: () => query,
      order: async () => ({ data: [], error: null }),
      single: async () => ({ data: {
        id: 'example', user_id: 'owner', name: 'Example company', ticker: 'EXAMPLE',
        reporting_currency: 'SEK', trading_currency: 'SEK', description: 'Company description',
        images: [],
      }, error: null }),
    };
    return query;
  },
} }));

afterEach(() => { cleanup(); localStorage.clear(); });

function Location() {
  const location = useLocation();
  return <output aria-label="Current location">{location.pathname}{location.search}</output>;
}

function mount(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider defaultLanguage="en">
    <MemoryRouter initialEntries={[entry]}>
      <Location />
      <Routes>
        <Route path="/company/:id" element={<CompanyDetail />} />
        <Route path="/" element={<h1>Company library</h1>} />
      </Routes>
    </MemoryRouter>
  </LanguageProvider></QueryClientProvider>);
}

it('opens the linked section and retains unrelated query parameters when switching sections', async () => {
  mount('/company/example?tab=analysis&companion=person');
  expect(await screen.findByRole('heading', { name: 'Example company' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Analysis' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Overview' }), { button: 0, ctrlKey: false });
  await waitFor(() => expect(screen.getByLabelText('Current location')).toHaveTextContent('/company/example?tab=overview&companion=person'));
  expect(screen.getByText('Company description')).toBeInTheDocument();
});

it('keeps the back action working after changing a section on a directly opened company', async () => {
  mount('/company/example?tab=analysis');
  await screen.findByRole('heading', { name: 'Example company' });
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Overview' }), { button: 0, ctrlKey: false });
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(await screen.findByRole('heading', { name: 'Company library' })).toBeInTheDocument();
});

it('falls back to the overview when a section in a saved link is unavailable', async () => {
  mount('/company/example?tab=unknown');
  await screen.findByRole('heading', { name: 'Example company' });
  expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText('Company description')).toBeInTheDocument();
});
