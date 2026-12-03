import type { VelocityTier } from '../types';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const VELOCITY_TIER_META: Record<
  VelocityTier,
  { label: string; syncLabel: string; classes: string; barClass: string }
> = {
  HOT_FAST_BURN: {
    label: 'Fast-Selling',
    syncLabel: '5m Feed',
    classes: 'border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] text-[var(--accent-text)]',
    barClass: 'bg-[var(--accent-solid)]',
  },
  WARM_STEADY: {
    label: 'Steady Pace',
    syncLabel: '60m Feed',
    classes: 'border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-body)]',
    barClass: 'bg-[var(--text-muted)]',
  },
  SLOW_BATCH: {
    label: 'Slow Mover',
    syncLabel: '24h Poll',
    classes: 'border-[var(--border-main)] bg-transparent text-[var(--text-muted)]',
    barClass: 'bg-[var(--text-faint)]',
  },
  COLD_DORMANT: {
    label: 'Cold / Mirage',
    syncLabel: '7d Sweep',
    classes: 'border-[var(--border-soft)] bg-transparent text-[var(--text-faint)]',
    barClass: 'bg-[var(--border-main)]',
  },
};

export const formatCurrency = (val: number): string => {
  const rounded = Math.round(val);
  return rounded < 0 ? `-$${Math.abs(rounded).toLocaleString()}` : `$${rounded.toLocaleString()}`;
};

export const formatInteger = (val: number): string => {
  return Math.round(val).toLocaleString();
};

export const sanitizeCsvCell = (value: string | number): string => {
  const str = String(value);
  const safe = FORMULA_PREFIX.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};
