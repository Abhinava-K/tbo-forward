import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Lock,
  Search,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import type {
  ActionSignal,
  AllocationLineItem,
  AssetType,
  L2BRegime,
  OptimizationRequest,
  OptimizationResponse,
  VelocityTier,
} from '../types';
import { formatCurrency, formatInteger, VELOCITY_TIER_META } from '../utils/formatters';

interface DecisionRadarViewProps {
  data: OptimizationResponse;
  params: OptimizationRequest;
  lockedLots: Record<string, number>;
  selectedSkuId: string | null;
  onUpdateParams: (updater: (prev: OptimizationRequest) => OptimizationRequest) => void;
  onSelectSku: (skuId: string) => void;
  onToggleLock: (sku: AllocationLineItem) => void;
}

type SortKey =
  | 'opportunity_score'
  | 'capital_allocated'
  | 'expected_net_profit'
  | 'expected_roi_pct'
  | 'l2b_ratio'
  | 'days_to_departure';

type SignalFilter =
  | 'ALL'
  | 'COMMIT_PRE_BUY'
  | 'SUPPLIER_RATE_AUDIT'
  | 'DISTRESS_LIQUIDATION_ALERT';

type RegimeFilter = 'ALL' | L2BRegime | 'DISTRESS';

type VelocityFilter = 'ALL' | VelocityTier;

function toRegimeFilter(value: string): RegimeFilter {
  if (
    value === 'TRUE_SUPPLY_SHORTAGE' ||
    value === 'PRICE_FRICTION_MIRAGE' ||
    value === 'STABLE_CONVERSION' ||
    value === 'DISTRESS'
  ) {
    return value;
  }
  return 'ALL';
}

function toVelocityFilter(value: string): VelocityFilter {
  if (
    value === 'HOT_FAST_BURN' ||
    value === 'WARM_STEADY' ||
    value === 'SLOW_BATCH' ||
    value === 'COLD_DORMANT'
  ) {
    return value;
  }
  return 'ALL';
}

function toSignalFilter(value: string): SignalFilter {
  if (
    value === 'COMMIT_PRE_BUY' ||
    value === 'SUPPLIER_RATE_AUDIT' ||
    value === 'DISTRESS_LIQUIDATION_ALERT'
  ) {
    return value;
  }
  return 'ALL';
}

const SIGNAL_STYLES: Record<ActionSignal, { label: string; classes: string }> = {
  COMMIT_PRE_BUY: {
    label: 'Commit Pre-Buy',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  SUPPLIER_RATE_AUDIT: {
    label: 'Rate Audit RFQ',
    classes: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  DISTRESS_LIQUIDATION_ALERT: {
    label: 'Distress Watch',
    classes: 'border-red-500/30 bg-red-500/10 text-red-300',
  },
  HOLD_MONITOR: {
    label: 'Hold / Monitor',
    classes: 'border-white/[0.1] bg-zinc-800/60 text-zinc-300',
  },
  UNPROFITABLE_RISK: {
    label: 'Risk Filtered',
    classes: 'border-white/[0.08] bg-zinc-900 text-zinc-500',
  },
};

export function DecisionRadarView({
  data,
  params,
  lockedLots,
  selectedSkuId,
  onUpdateParams,
  onSelectSku,
  onToggleLock,
}: DecisionRadarViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('ALL');
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilter>('ALL');
  const [destinationFilter, setDestinationFilter] = useState<string>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('capital_allocated');
  const [sortDesc, setSortDesc] = useState(true);
  const [showAdvancedPolicy, setShowAdvancedPolicy] = useState(false);

  const commitCount = useMemo(
    () => data.allocations.filter((a) => a.recommended_units > 0).length,
    [data.allocations],
  );
  const auditCount = useMemo(
    () => data.allocations.filter((a) => a.action_signal === 'SUPPLIER_RATE_AUDIT').length,
    [data.allocations],
  );

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = data.allocations.filter((item) => {
      if (signalFilter !== 'ALL' && item.action_signal !== signalFilter) {
        return false;
      }
      if (regimeFilter === 'DISTRESS' && !item.is_distress_risk) {
        return false;
      }
      if (
        regimeFilter !== 'ALL' &&
        regimeFilter !== 'DISTRESS' &&
        item.l2b_regime !== regimeFilter
      ) {
        return false;
      }
      if (destinationFilter !== 'ALL' && item.destination !== destinationFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.sku_id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.destination.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === bv) {
        return b.opportunity_score - a.opportunity_score;
      }
      return sortDesc ? bv - av : av - bv;
    });
  }, [data.allocations, searchQuery, signalFilter, regimeFilter, destinationFilter, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Deterministic Synthesis Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0F0F12] px-4 py-3 text-xs">
        <p className="text-zinc-300">
          Solver committed{' '}
          <strong className="font-mono text-zinc-100 tabular-nums">
            {formatCurrency(data.total_allocated)}
          </strong>{' '}
          across{' '}
          <strong className="font-mono text-emerald-400 tabular-nums">{commitCount} room/flight blocks</strong>;{' '}
          flagged{' '}
          <strong className="font-mono text-amber-300 tabular-nums">{auditCount} RFQs</strong>{' '}
          where L2B spikes reflect supplier rate friction rather than physical scarcity.
        </p>
        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
          Marginal yield: ${data.shadow_price_per_1k.toFixed(0)} / $1K
        </span>
      </div>

      {Object.keys(lockedLots).length > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-blue-500/30 bg-blue-500/10 px-4 py-2 text-xs text-blue-200">
          <Lock className="h-3.5 w-3.5 shrink-0 text-blue-400" />
          <span>
            <strong className="font-mono">{Object.keys(lockedLots).length}</strong> block(s) pinned — solver dynamically re-optimizes remaining working capital around your locked commitments.
          </span>
        </div>
      )}

      {/* Policy & Filter Toolbar */}
      <div className="rounded-lg border border-white/[0.08] bg-[#0F0F12] p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-400">
              Capital Budget (USD)
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={50000}
              max={2500000}
              step={25000}
              value={params.budget}
              onChange={(e) => {
                const raw = Number(e.target.value);
                if (Number.isFinite(raw)) {
                  onUpdateParams((prev) => ({
                    ...prev,
                    budget: Math.max(50000, Math.min(2500000, raw)),
                  }));
                }
              }}
              className="w-full rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 font-mono text-base text-zinc-100 tabular-nums focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span>Risk Aversion (CVaR)</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {params.risk_aversion.toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={params.risk_aversion}
              onChange={(e) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  risk_aversion: Number(e.target.value),
                }))
              }
              className="mt-2 w-full accent-emerald-500"
            />
          </label>

          <label className="space-y-1">
            <span className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span>Max Destination Cap</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {(params.max_destination_concentration * 100).toFixed(0)}%
              </span>
            </span>
            <input
              type="range"
              min={0.15}
              max={0.6}
              step={0.05}
              value={params.max_destination_concentration}
              onChange={(e) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  max_destination_concentration: Number(e.target.value),
                }))
              }
              className="mt-2 w-full accent-emerald-500"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-400">Travel Period</span>
            <select
              value={params.travel_period_filter ?? ''}
              onChange={(e) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  travel_period_filter: e.target.value ? e.target.value : null,
                }))
              }
              className="w-full rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            >
              <option value="">All Windows</option>
              {data.available_travel_periods.map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-medium text-zinc-400">Asset Class</span>
            <select
              value={params.asset_filter ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                const next: AssetType | null = v === 'HOTEL' || v === 'FLIGHT' ? v : null;
                onUpdateParams((prev) => ({ ...prev, asset_filter: next }));
              }}
              className="w-full rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            >
              <option value="">Hotels & Flights</option>
              <option value="HOTEL">Hotels Only</option>
              <option value="FLIGHT">Flights Only</option>
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, hotel, route..."
                aria-label="Search SKUs"
                className="w-52 rounded-md border border-white/[0.08] bg-[#16161A] py-1.5 pr-2.5 pl-8 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
              />
            </div>

            <label className="sr-only" htmlFor="signal-filter-select">
              Filter by action signal
            </label>
            <select
              id="signal-filter-select"
              value={signalFilter}
              onChange={(e) => setSignalFilter(toSignalFilter(e.target.value))}
              className="rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            >
              <option value="ALL">All Signals ({data.allocations.length})</option>
              <option value="COMMIT_PRE_BUY">Commit Pre-Buy</option>
              <option value="SUPPLIER_RATE_AUDIT">Rate Audit RFQ</option>
              <option value="DISTRESS_LIQUIDATION_ALERT">Distress Watch</option>
            </select>

            <label className="sr-only" htmlFor="regime-filter-select">
              Filter by Demand Regime
            </label>
            <select
              id="regime-filter-select"
              value={regimeFilter}
              onChange={(e) => setRegimeFilter(toRegimeFilter(e.target.value))}
              className="rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            >
              <option value="ALL">All Demand Regimes</option>
              <option value="TRUE_SUPPLY_SHORTAGE">Supply Shortage (Pre-Buy)</option>
              <option value="STABLE_CONVERSION">Steady Yield Flow</option>
              <option value="PRICE_FRICTION_MIRAGE">L2B Rate Friction (Audit)</option>
              <option value="DISTRESS">Distress / Wash Risk</option>
            </select>

            <label className="sr-only" htmlFor="dest-filter-select">
              Filter by Destination
            </label>
            <select
              id="dest-filter-select"
              value={destinationFilter}
              onChange={(e) => setDestinationFilter(e.target.value)}
              className="rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
            >
              <option value="ALL">All Destinations</option>
              <option value="Dubai">Dubai</option>
              <option value="Goa">Goa</option>
              <option value="London">London</option>
              <option value="Singapore">Singapore</option>
              <option value="Bangkok">Bangkok</option>
              <option value="Bali">Bali</option>
              <option value="Maldives">Maldives</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedPolicy((v) => !v)}
            className={`btn-tactile inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              params.cancellation_shock > 0 || params.supplier_cost_shock !== 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-white/[0.08] bg-[#16161A] text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {showAdvancedPolicy
                ? 'Hide Shocks'
                : params.cancellation_shock > 0
                ? `Shock Active (+${(params.cancellation_shock * 100).toFixed(0)}% Cancel)`
                : 'Shock & Lot Controls'}
            </span>
          </button>
        </div>

        {showAdvancedPolicy && (
          <div className="mt-3 grid grid-cols-1 gap-4 border-t border-white/[0.06] pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>Cancellation Shock</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  +{(params.cancellation_shock * 100).toFixed(0)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={0.35}
                step={0.05}
                value={params.cancellation_shock}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    cancellation_shock: Number(e.target.value),
                  }))
                }
                className="w-full accent-amber-500"
              />
            </label>

            <label className="space-y-1">
              <span className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>Supplier Cost Shock</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {params.supplier_cost_shock >= 0 ? '+' : ''}
                  {(params.supplier_cost_shock * 100).toFixed(0)}%
                </span>
              </span>
              <input
                type="range"
                min={-0.15}
                max={0.25}
                step={0.05}
                value={params.supplier_cost_shock}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    supplier_cost_shock: Number(e.target.value),
                  }))
                }
                className="w-full accent-amber-500"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={params.enforce_min_lots ?? true}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    enforce_min_lots: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-white/20 bg-[#16161A] accent-emerald-500"
              />
              <span>Enforce MOQ Lot Sizes</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={params.couple_corridors ?? true}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    couple_corridors: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-white/20 bg-[#16161A] accent-emerald-500"
              />
              <span>Couple Air-Hotel Corridors</span>
            </label>
          </div>
        )}
      </div>

      {/* Allocation Data Table */}
      <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#0F0F12]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#16161A] text-[11px] font-medium text-zinc-400">
                <th className="px-4 py-2.5">Room / Seat Allotment</th>
                <th className="px-3 py-2.5">Action & Timing</th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('days_to_departure')}
                    className="inline-flex items-center gap-1 hover:text-zinc-200"
                  >
                    <span>Lead</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('l2b_ratio')}
                    className="inline-flex items-center gap-1 hover:text-zinc-200"
                  >
                    <span>L2B</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">Units</th>
                <th className="px-3 py-2.5 text-right">B2B Sell Rate</th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('capital_allocated')}
                    className="inline-flex items-center gap-1 hover:text-zinc-200"
                  >
                    <span>Capital</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('expected_net_profit')}
                    className="inline-flex items-center gap-1 hover:text-zinc-200"
                  >
                    <span>Net Profit</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('expected_roi_pct')}
                    className="inline-flex items-center gap-1 hover:text-zinc-200"
                  >
                    <span>ROI</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right">Lock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-xs text-zinc-500">
                    No room or flight blocks match the active filters.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isLocked = row.sku_id in lockedLots;
                  const isSelected = selectedSkuId === row.sku_id;
                  const isCappedP50 =
                    row.action_signal === 'COMMIT_PRE_BUY' && row.rate_lock_days_left === 0;
                  const badge = isCappedP50
                    ? {
                        label: 'Commit (P50 Capped)',
                        classes: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
                      }
                    : SIGNAL_STYLES[row.action_signal];

                  return (
                    <tr
                      key={row.sku_id}
                      tabIndex={0}
                      onClick={() => onSelectSku(row.sku_id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSku(row.sku_id);
                        }
                      }}
                      className={`cursor-pointer transition-colors focus:bg-white/[0.05] focus:outline-none ${
                        isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-zinc-500">
                            {row.sku_id}
                          </span>
                          <span className="font-medium text-zinc-100">{row.name}</span>
                          {row.correlated_sku_id && (
                            <span className="rounded border border-blue-500/30 bg-blue-500/10 px-1 py-0.5 text-[9px] font-medium text-blue-300">
                              Coupled: {row.correlated_sku_id}
                            </span>
                          )}
                          {row.is_distress_risk && (
                            <span className="rounded border border-red-500/30 bg-red-500/10 px-1 py-0.5 text-[9px] font-medium text-red-300">
                              Held Stock: {row.historical_bookings}u
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
                          <span className="font-semibold text-zinc-300">
                            {row.destination}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-300">
                            {row.asset_type === 'FLIGHT' ? 'Flight Allotment' : 'Hotel Room Block'}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="font-mono text-emerald-400">
                            {row.ml_daily_burn_rate.toFixed(1)} {row.asset_type === 'FLIGHT' ? 'seats/day' : 'rooms/day'}
                          </span>
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {row.purchase_timing_label}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                        {row.days_to_departure}d
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                        {row.l2b_ratio.toFixed(1)}x
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-medium text-zinc-100 tabular-nums">
                        <div>
                          <span>{formatInteger(row.recommended_units)}</span>
                          <span className="block text-[10px] text-zinc-500">
                            {row.asset_type === 'FLIGHT' ? 'seats' : 'room-nights'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className="font-medium text-emerald-400">
                          {formatCurrency(row.recommended_selling_price)}
                        </span>
                        <span className="block text-[10px] text-zinc-500">
                          Buy {formatCurrency(row.wholesale_cost)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-200 tabular-nums">
                        {formatCurrency(row.capital_allocated)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-medium tabular-nums ${
                          row.expected_net_profit > 0 ? 'text-emerald-400' : 'text-zinc-500'
                        }`}
                      >
                        {formatCurrency(row.expected_net_profit)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-300 tabular-nums">
                        {row.expected_roi_pct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLock(row);
                          }}
                          aria-label={isLocked ? `Unlock ${row.sku_id}` : `Lock ${row.sku_id}`}
                          className={`btn-tactile inline-flex rounded border p-1 ${
                            isLocked
                              ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                              : 'border-white/[0.08] bg-[#16161A] text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {isLocked ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
