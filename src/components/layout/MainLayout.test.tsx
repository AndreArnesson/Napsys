import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { LanguageProvider } from '@/i18n/LanguageContext';
import { MainLayout } from './MainLayout';

const state = vi.hoisted(() => ({ mobile: false }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => state.mobile }));
vi.mock('./Sidebar', () => ({ Sidebar: ({ onNavigate }: { onNavigate?: () => void }) => <button onClick={onNavigate}>Select a page</button> }));

function Location() {
  return <output aria-label="Current page">{useLocation().pathname}</output>;
}

function mount(entry = '/') {
  render(<LanguageProvider defaultLanguage="en"><MemoryRouter initialEntries={[entry]}>
    <MainLayout><Location /></MainLayout>
  </MemoryRouter></LanguageProvider>);
}

beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
beforeEach(() => { state.mobile = false; localStorage.clear(); });
afterEach(cleanup);

describe('workspace navigation flow', () => {
  it('opens quick navigation from the keyboard and navigates to a selected page', () => {
    mount();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByRole('combobox', { name: 'Go to a page' }), { target: { value: 'My Economy' } });
    fireEvent.click(dialog.getByRole('option', { name: 'My Economy' }));
    expect(screen.getByLabelText('Current page')).toHaveTextContent('/portfolio');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers a direct route from an analysis to its parent company', () => {
    mount('/company/example/analysis/research');
    expect(screen.getByRole('link', { name: /^Company$/ })).toHaveAttribute('href', '/company/example');
    expect(screen.getByText('Analysis', { exact: true })).toHaveAttribute('aria-current', 'page');
  });

  it('closes mobile navigation after selecting a page', () => {
    state.mobile = true;
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Select a page' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
