import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { loginUser, signupUser } from '../api/tboApi';
import type { AuthSessionResponse } from '../types';
import { navigateTo, ROUTES } from '../utils/router';

interface AuthPageProps {
  mode: 'login' | 'signup';
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onAuthSuccess: (session: AuthSessionResponse) => void;
}

export function AuthPage({
  mode,
  theme,
  onToggleTheme,
  onAuthSuccess,
}: AuthPageProps) {
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('TBO Partner Desk');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSignup = mode === 'signup';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setErrorMsg('Please enter a valid work email address.');
      return;
    }
    if (isSignup) {
      if (fullName.trim().length < 2) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setErrorMsg('Password must be at least 8 characters and include a letter and a number.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const session = isSignup
        ? await signupUser({
            full_name: fullName.trim(),
            email: trimmedEmail,
            password,
            organization: organization.trim() || 'TBO Partner Desk',
          })
        : await loginUser({ email: trimmedEmail, password });
      onAuthSuccess(session);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoAccount = () => {
    setEmail('ops@tboforward.com');
    setPassword('TboForward#2026');
    setErrorMsg(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-hero)]">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-panel)] px-5 py-3.5 sm:px-8">
        <a
          href={ROUTES.home}
          onClick={(e) => {
            e.preventDefault();
            navigateTo(ROUTES.home);
          }}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-hero)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </a>

        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-[5px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] text-[10px] font-semibold text-[var(--accent-text)]">
            TF
          </div>
          <span className="text-xs font-semibold tracking-[-0.02em] text-[var(--text-hero)]">
            TBO Forward
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      {/* Main Auth Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-[10px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-6 sm:p-8">
          <div className="space-y-1.5">
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--accent-text)]">
              {isSignup ? 'Create Workspace Access' : 'Procurement Desk Sign In'}
            </p>
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[var(--text-hero)]">
              {isSignup ? 'Start using TBO Forward' : 'Welcome back'}
            </h1>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {isSignup
                ? 'Create an authenticated account to access the allotment radar, pricing engine, and PO dispatch.'
                : 'Sign in with your TBO work credentials to open the procurement desk.'}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-[6px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2.5 text-xs text-[var(--danger-text)]"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {isSignup && (
              <>
                <label className="block space-y-1.5">
                  <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                    Full Name
                  </span>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Mehta"
                    className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 py-2 text-base text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                    Organization / Desk
                  </span>
                  <input
                    type="text"
                    autoComplete="organization"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="TBO Global Procurement"
                    className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 py-2 text-base text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                  />
                </label>
              </>
            )}

            <label className="block space-y-1.5">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Work Email
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@tboforward.com"
                className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 py-2 text-base text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                Password
              </span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignup ? 'Min 8 chars, letter + number' : 'Enter your password'}
                  className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] py-2 pr-10 pl-3 text-base text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--text-faint)] hover:text-[var(--text-hero)]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile w-full rounded-[6px] bg-[var(--accent-solid)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-solid-fg)] transition-colors hover:bg-[var(--accent-solid-hover)] disabled:opacity-50"
            >
              {submitting
                ? isSignup
                  ? 'Creating account...'
                  : 'Verifying session...'
                : isSignup
                ? 'Create Account & Open Dashboard'
                : 'Sign In to Dashboard'}
            </button>
          </form>

          {!isSignup && (
            <div className="mt-4 rounded-[6px] border border-[var(--border-soft)] bg-[var(--bg-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] text-[var(--text-muted)]">
                  <span className="block font-medium text-[var(--text-hero)]">Demo Credentials</span>
                  <span className="font-mono text-[10.5px]">ops@tboforward.com · TboForward#2026</span>
                </div>
                <button
                  type="button"
                  onClick={fillDemoAccount}
                  className="btn-tactile rounded-[5px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-hero)] hover:bg-[var(--bg-hover)]"
                >
                  Autofill
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-soft)] pt-4 text-xs text-[var(--text-muted)]">
            <span>{isSignup ? 'Already have an account?' : 'Need a TBO Forward account?'}</span>
            <a
              href={isSignup ? ROUTES.login : ROUTES.signup}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(isSignup ? ROUTES.login : ROUTES.signup);
              }}
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              {isSignup ? 'Sign in' : 'Create account'}
            </a>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--text-faint)]">
            <span>Backup route:</span>
            <a
              href={isSignup ? ROUTES.signupBackup : ROUTES.loginBackup}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(isSignup ? ROUTES.signupBackup : ROUTES.loginBackup);
              }}
              className="font-mono hover:text-[var(--text-hero)] hover:underline"
            >
              {isSignup ? ROUTES.signupBackup : ROUTES.loginBackup}
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
