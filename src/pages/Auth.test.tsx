import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/i18n/LanguageContext';
import Auth from './Auth';

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn(), google: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null, loading: false, signIn: mocks.signIn, signUp: mocks.signUp, signInWithGoogle: mocks.google }) }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  for (const action of [mocks.signIn, mocks.signUp, mocks.google]) action.mockResolvedValue({ error: null });
});
afterEach(cleanup);
const mount = () => render(<LanguageProvider defaultLanguage="en"><MemoryRouter><Auth /></MemoryRouter></LanguageProvider>);

describe('sign in experience', () => {
  it('preserves email login and Google sign in', async () => {
    mount();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'investor@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledWith('investor@example.com', 'password123'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await waitFor(() => expect(mocks.google).toHaveBeenCalledOnce());
  });

  it('shows signup context and retains confirmation validation', async () => {
    mount();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sign up' }), { button: 0, ctrlKey: false });
    expect(screen.getByRole('heading', { name: 'Give your ideas a home' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'investor@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'different123' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith('Passwords do not match');
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'password123' } });
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledWith('investor@example.com', 'password123'));
    expect(mocks.success).toHaveBeenCalledWith('Check your email to verify your account');
  });

  it('allows switching language before signing in and translates validation', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'SV' }));
    expect(screen.getByRole('heading', { name: 'Välkommen tillbaka' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('E-post'), { target: { value: 'invalid' } });
    fireEvent.submit(screen.getByLabelText('E-post').closest('form')!);
    expect(mocks.error).toHaveBeenCalledWith('Ange en giltig e-postadress');
    expect(mocks.signIn).not.toHaveBeenCalled();
  });
});
