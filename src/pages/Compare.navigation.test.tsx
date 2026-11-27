import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import Compare from './Compare';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }) => children }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const query = { select: () => query, eq: () => query, order: async () => ({ data: table === 'fund_comparisons' ? [{ id: 'group', name: 'Global funds', custom_row_defs: [] }] : [], error: null }) };
  return query;
} } }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('comparison controls', () => {
  it('gives each responsive metric panel unique labels and shares its selection', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(<QueryClientProvider client={client}><LanguageProvider defaultLanguage="en"><MemoryRouter><Compare /></MemoryRouter></LanguageProvider></QueryClientProvider>);
    const controls = await screen.findAllByLabelText('Namn');
    expect(controls).toHaveLength(2);
    const ids = [...container.querySelectorAll('[role="checkbox"][id]')].map(element => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(screen.getByText('Choose metrics')).toBeInTheDocument();
    fireEvent.click(controls[0]);
    await waitFor(() => controls.forEach(control => expect(control).toHaveAttribute('aria-checked', 'false')));
    expect(JSON.parse(localStorage.getItem('compare_visible_rows')!)).not.toContain('name');
    expect(screen.getByRole('button', { name: 'Rename comparison' })).toBeInTheDocument();
  });
});
