import { Download, Moon, RefreshCw, Sun, Unlock } from 'lucide-react';

interface TopHeaderProps {
  isComputing: boolean;
  lockedCount: number;
  hasData: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUnlockAll: () => void;
  onExportCsv: () => void;
  onOpenSupplierModal: () => void;
}

export function TopHeader({
  isComputing,
  lockedCount,
  hasData,
  theme,
  onToggleTheme,
  onUnlockAll,
  onExportCsv,
  onOpenSupplierModal,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-main)] bg-[var(--bg-panel)] px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {isComputing && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)]"
          >
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>Solving</span>
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {lockedCount > 0 && (
          <button
            type="button"
            onClick={onUnlockAll}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-hero)] hover:bg-[var(--bg-hover)] tabular-nums"
          >
            <Unlock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>Unlock ({lockedCount})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSupplierModal}
          disabled={!hasData}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-fg)] transition-colors hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Executive POs</span>
        </button>
        <button
          type="button"
          onClick={onExportCsv}
          disabled={!hasData}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>CSV</span>
        </button>
      </div>
    </header>
  );
}
