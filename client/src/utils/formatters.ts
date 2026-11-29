import type { VelocityTier } from '../types';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export const VELOCITY_TIER_META: Record<
  VelocityTier,
  { label: string; syncLabel: string; classes: string; barClass: string }
> = {
  HOT_FAST_BURN: {
    label: 'Fast-Selling',
    syncLabel: '5m Feed',
    classes: 'border-red-500/35 bg-red-500/10 text-red-300',
    barClass: 'bg-red-500/80',
  },
  WARM_STEADY: {
    label: 'Steady Pace',
    syncLabel: '60m Feed',
    classes: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
    barClass: 'bg-emerald-500/80',
  },
  SLOW_BATCH: {
    label: 'Slow Mover',
    syncLabel: '24h Poll',
    classes: 'border-white/[0.1] bg-zinc-800/70 text-zinc-300',
    barClass: 'bg-zinc-500',
  },
  COLD_DORMANT: {
    label: 'Cold / Mirage',
    syncLabel: '7d Sweep',
    classes: 'border-white/[0.08] bg-zinc-900 text-zinc-500',
    barClass: 'bg-zinc-700',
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
