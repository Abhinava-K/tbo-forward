import { useMemo, useState } from 'react';
import {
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
} from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { DelayedTooltip } from './DelayedTooltip';

interface DecisionRadarViewProps {
  data: OptimizationResponse;
  params: OptimizationRequest;
  lockedLots: Record<string, number>;
  selectedSkuId: string | null;
  onUpdateParams: (updater: (prev: OptimizationRequest) => OptimizationRequest) => void;
  onSelectSku: (skuId: string) => void;
  onToggleLock: (sku: AllocationLineItem) => void;
}

type SignalFilter =
  | 'ALL'
  | 'COMMIT_PRE_BUY'
  | 'SUPPLIER_RATE_AUDIT'
  | 'DISTRESS_LIQUIDATION_ALERT';

type RegimeFilter = 'ALL' | L2BRegime | 'DISTRESS';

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

const SIGNAL_STYLES: Record<
  ActionSignal,
  { label: string; pillClass: string; dotClass: string; tooltip: string }
> = {
  COMMIT_PRE_BUY: {
    label: 'Commit Pre-Buy',
    pillClass: 'border-transparent bg-transparent px-0 text-[var(--accent-text)]',
    dotClass: 'bg-[var(--accent-text)]',
    tooltip: 'High-confidence demand shortage. Lock wholesale allotment now before market rates jump.',
  },
  SUPPLIER_RATE_AUDIT: {
    label: 'Rate Audit RFQ',
    pillClass: 'border-transparent bg-transparent px-0 text-[var(--warn-text)]',
    dotClass: 'bg-[var(--warn-text)]',
    tooltip: 'High searches with weak bookings (price friction). Request a 15% supplier discount instead of buying.',
  },
  DISTRESS_LIQUIDATION_ALERT: {
    label: 'Distress Watch',
    pillClass: 'border-transparent bg-transparent px-0 text-[var(--danger-text)]',
    dotClass: 'bg-[var(--danger-text)]',
    tooltip: 'Slow pacing near departure or weather risk. Do not buy more; clear held stock above break-even floor.',
  },
  HOLD_MONITOR: {
    label: 'Hold / Monitor',
    pillClass: 'border-transparent bg-transparent px-0 text-[var(--text-muted)]',
    dotClass: 'bg-[var(--text-faint)]',
    tooltip: 'Demand is neutral or below lot threshold. Keep watching supplier pacing.',
  },
  UNPROFITABLE_RISK: {
    label: 'Risk Filtered',
    pillClass: 'border-transparent bg-transparent px-0 text-[var(--text-faint)]',
    dotClass: 'bg-[var(--text-faint)]',
    tooltip: 'Excluded by CVaR risk aversion or negative expected post-spoilage margin.',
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
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [chainFilter, setChainFilter] = useState<string>('ALL');
  const [personaFilter, setPersonaFilter] = useState<string>('ALL');
  const [showAdvancedPolicy, setShowAdvancedPolicy] = useState(false);

  const uniqueChains = useMemo(
    () => Array.from(new Set(data.allocations.map((a) => a.hotel_chain))).sort(),
    [data.allocations],
  );
  const uniquePersonas = useMemo(
    () => Array.from(new Set(data.allocations.map((a) => a.persona_fit))).sort(),
    [data.allocations],
  );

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
      if (chainFilter !== 'ALL' && item.hotel_chain !== chainFilter) {
        return false;
      }
      if (personaFilter !== 'ALL' && item.persona_fit !== personaFilter) {
        return false;
      }
      if (tagFilter !== 'ALL') {
        const hay = `${item.star_or_cabin} ${item.location_tag} ${item.amenity_tags.join(' ')}`.toLowerCase();
        if (!hay.includes(tagFilter.toLowerCase())) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.sku_id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.destination.toLowerCase().includes(q) ||
        item.hotel_chain.toLowerCase().includes(q) ||
        item.persona_fit.toLowerCase().includes(q) ||
        item.star_or_cabin.toLowerCase().includes(q) ||
        item.location_tag.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => b.capital_allocated - a.capital_allocated);
  }, [
    data.allocations,
    searchQuery,
    signalFilter,
    regimeFilter,
    destinationFilter,
    chainFilter,
    personaFilter,
    tagFilter,
  ]);

  const boardColumns = useMemo(() => {
    const ready: AllocationLineItem[] = [];
    const review: AllocationLineItem[] = [];
    const pinned: AllocationLineItem[] = [];

    for (const row of visibleRows) {
      if (row.sku_id in lockedLots) {
        pinned.push(row);
      } else if (
        row.action_signal === 'COMMIT_PRE_BUY' &&
        row.rate_lock_days_left > 0
      ) {
        ready.push(row);
      } else {
        review.push(row);
      }
    }
    return { ready, review, pinned };
  }, [visibleRows, lockedLots]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.03em] text-[var(--text-hero)] sm:text-2xl">
            Allocation Decision Radar
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {formatCurrency(data.total_allocated)} committed across{' '}
            <span className="font-medium text-[var(--text-hero)]">{commitCount} blocks</span> ·{' '}
            <span className="font-medium text-[var(--text-hero)]">{auditCount} rate-audit RFQs</span> · Marginal yield{' '}
            <span className="font-medium text-[var(--text-hero)]">${data.shadow_price_per_1k.toFixed(0)}/$1K</span>
          </p>
        </div>

        {Object.keys(lockedLots).length > 0 && (
          <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-body)]">
            <Lock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="tabular-nums">
              {Object.keys(lockedLots).length} pinned
            </span>
          </div>
        )}
      </div>

      {/* Policy & Filter Controls */}
      <div className="space-y-3 border-b border-[var(--border-main)] pb-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1.5">
            <DelayedTooltip
              align="left"
              content="Maximum total working capital TBO can commit across all pre-bought hotel and flight blocks."
            >
              <span className="block cursor-help text-[11px] font-medium text-[var(--text-muted)]">
                Capital Budget (USD)
              </span>
            </DelayedTooltip>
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
              className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base font-medium text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
            />
          </label>

          <label className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[var(--text-muted)]">Travel Period</span>
            <select
              value={params.travel_period_filter ?? ''}
              onChange={(e) =>
                onUpdateParams((prev) => ({
                  ...prev,
                  travel_period_filter: e.target.value ? e.target.value : null,
                }))
              }
              className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
            >
              <option value="">All Windows</option>
              {data.available_travel_periods.map((period) => (
                <option key={period} value={period}>
                  {period}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[var(--text-muted)]">Asset Class</span>
            <select
              value={params.asset_filter ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                const next: AssetType | null = v === 'HOTEL' || v === 'FLIGHT' ? v : null;
                onUpdateParams((prev) => ({ ...prev, asset_filter: next }));
              }}
              className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
            >
              <option value="">Hotels & Flights</option>
              <option value="HOTEL">Hotels Only</option>
              <option value="FLIGHT">Flights Only</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SKU, hotel, route..."
                aria-label="Search SKUs"
                className="w-52 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] py-1.5 pr-2.5 pl-8 text-base text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
              />
            </div>

            <label className="sr-only" htmlFor="signal-filter-select">
              Filter by action signal
            </label>
            <select
              id="signal-filter-select"
              value={signalFilter}
              onChange={(e) => setSignalFilter(toSignalFilter(e.target.value))}
              className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
            >
              <option value="ALL">All Signals ({data.allocations.length})</option>
              <option value="COMMIT_PRE_BUY">Commit Pre-Buy</option>
              <option value="SUPPLIER_RATE_AUDIT">Rate Audit RFQ</option>
              <option value="DISTRESS_LIQUIDATION_ALERT">Distress Watch</option>
            </select>

            <label className="sr-only" htmlFor="dest-filter-select">
              Filter by Destination
            </label>
            <select
              id="dest-filter-select"
              value={destinationFilter}
              onChange={(e) => setDestinationFilter(e.target.value)}
              className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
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

            <label className="sr-only" htmlFor="persona-filter-select">
              Filter by Customer Persona
            </label>
            <select
              id="persona-filter-select"
              value={personaFilter}
              onChange={(e) => setPersonaFilter(e.target.value)}
              className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
            >
              <option value="ALL">All Personas</option>
              {uniquePersonas.map((persona) => (
                <option key={persona} value={persona}>
                  {persona}
                </option>
              ))}
            </select>
          </div>

          <DelayedTooltip
            align="right"
            content="Expand risk aversion, destination caps, chain/tier filters, and cancellation or wholesale cost stress tests."
          >
            <button
              type="button"
              onClick={() => setShowAdvancedPolicy((v) => !v)}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-xs font-medium ${
                params.cancellation_shock > 0 ||
                params.supplier_cost_shock !== 0 ||
                regimeFilter !== 'ALL' ||
                chainFilter !== 'ALL' ||
                tagFilter !== 'ALL'
                  ? 'border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]'
                  : 'border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-body)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {showAdvancedPolicy ? 'Hide Policy & Filters' : 'Policy & More Filters'}
              </span>
            </button>
          </DelayedTooltip>
        </div>

        {showAdvancedPolicy && (
          <div className="space-y-3 border-t border-[var(--border-soft)] pt-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Demand Regime
                </span>
                <select
                  id="regime-filter-select"
                  value={regimeFilter}
                  onChange={(e) => setRegimeFilter(toRegimeFilter(e.target.value))}
                  className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                >
                  <option value="ALL">All Demand Regimes</option>
                  <option value="TRUE_SUPPLY_SHORTAGE">Supply Shortage (Pre-Buy)</option>
                  <option value="STABLE_CONVERSION">Steady Yield Flow</option>
                  <option value="PRICE_FRICTION_MIRAGE">L2B Rate Friction (Audit)</option>
                  <option value="DISTRESS">Distress / Wash Risk</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Hotel Chain / Carrier
                </span>
                <select
                  id="chain-filter-select"
                  value={chainFilter}
                  onChange={(e) => setChainFilter(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                >
                  <option value="ALL">All Chains / Carriers</option>
                  {uniqueChains.map((chain) => (
                    <option key={chain} value={chain}>
                      {chain}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Tiers & Tags
                </span>
                <select
                  id="tag-filter-select"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-base text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none sm:text-xs"
                >
                  <option value="ALL">All Tiers & Tags</option>
                  <option value="5-Star">5-Star Luxury</option>
                  <option value="Beachfront">Beachfront</option>
                  <option value="Business">Business Class</option>
                  <option value="Direct Nonstop">Direct Nonstop</option>
                  <option value="Breakfast">Breakfast Incl.</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                  <span>Risk Aversion (CVaR)</span>
                  <span className="font-semibold text-[var(--text-hero)] tabular-nums">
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
                  className="mt-2.5 w-full"
                />
              </label>

              <label className="space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                  <span>Max Destination Cap</span>
                  <span className="font-semibold text-[var(--text-hero)] tabular-nums">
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
                  className="mt-2.5 w-full"
                />
              </label>
            <label className="space-y-1">
              <span className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                <span>Cancellation Shock</span>
                <span className="font-semibold text-[var(--text-hero)] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="space-y-1">
              <span className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                <span>Supplier Cost Shock</span>
                <span className="font-semibold text-[var(--text-hero)] tabular-nums">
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
                className="w-full"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-[var(--text-body)]">
              <input
                type="checkbox"
                checked={params.enforce_min_lots ?? true}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    enforce_min_lots: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-[var(--border-main)] accent-[var(--accent-solid)]"
              />
              <span>Enforce MOQ Lot Sizes</span>
            </label>

            <label className="flex items-center gap-2 text-xs text-[var(--text-body)]">
              <input
                type="checkbox"
                checked={params.couple_corridors ?? true}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    couple_corridors: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-[var(--border-main)] accent-[var(--accent-solid)]"
              />
              <span>Couple Air-Hotel Corridors</span>
            </label>
            </div>
          </div>
        )}
      </div>

      {/* 3-Column Board View */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(
            [
              {
                key: 'ready',
                title: 'Ready to commit',
                dotClass: 'bg-[var(--accent-text)]',
                items: boardColumns.ready,
                emptyText: 'No unlocked pre-buy blocks match filters.',
              },
              {
                key: 'review',
                title: 'Needs review / audit',
                dotClass: 'bg-[var(--danger-text)]',
                items: boardColumns.review,
                emptyText: 'No rate audits or capped blocks pending.',
              },
              {
                key: 'pinned',
                title: 'Locked for PO dispatch',
                dotClass: 'bg-[var(--text-hero)]',
                items: boardColumns.pinned,
                emptyText: 'Pin any allotment to stage it here.',
              },
            ] as const
          ).map((col) => (
            <div
              key={col.key}
              className="flex flex-col rounded-[10px] border border-[var(--border-main)] bg-[var(--bg-rail)] p-3"
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-[2px] ${col.dotClass}`} />
                  <h2 className="text-[12.5px] font-semibold text-[var(--text-hero)]">
                    {col.title}
                  </h2>
                </div>
                <span className="text-xs font-medium text-[var(--text-faint)] tabular-nums">
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {col.items.length === 0 ? (
                  <div className="rounded-[8px] border border-dashed border-[var(--border-main)] bg-[var(--bg-panel)] p-4 text-center text-xs text-[var(--text-faint)]">
                    {col.emptyText}
                  </div>
                ) : (
                  col.items.map((row) => {
                    const isLocked = row.sku_id in lockedLots;
                    const isSelected = selectedSkuId === row.sku_id;
                    const badge = SIGNAL_STYLES[row.action_signal];

                    return (
                      <div
                        key={row.sku_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectSku(row.sku_id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectSku(row.sku_id);
                          }
                        }}
                        className={`btn-tactile cursor-pointer rounded-[8px] border p-3.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[var(--accent-solid)] bg-[var(--bg-hover)]'
                            : 'border-[var(--border-main)] bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--text-hero)]">
                              {row.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                              {row.destination} · {row.star_or_cabin}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleLock(row);
                            }}
                            aria-label={isLocked ? `Unlock ${row.sku_id}` : `Lock ${row.sku_id}`}
                            className={`rounded-[6px] border p-1 ${
                              isLocked
                                ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                                : 'border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-faint)] hover:text-[var(--text-hero)]'
                            }`}
                          >
                            {isLocked ? (
                              <Lock className="h-3 w-3" />
                            ) : (
                              <Unlock className="h-3 w-3" />
                            )}
                          </button>
                        </div>

                        <div className="mt-3 flex items-baseline justify-between gap-2 tabular-nums">
                          <div>
                            <span className="text-[14px] font-semibold text-[var(--text-hero)]">
                              {formatInteger(row.recommended_units)}{' '}
                              <span className="text-[11px] font-normal text-[var(--text-faint)]">
                                {row.asset_type === 'FLIGHT' ? 'seats' : 'rooms'}
                              </span>
                            </span>
                            <span className="ml-2 text-[11.5px] font-medium text-[var(--accent-text)]">
                              Quote {formatCurrency(row.recommended_selling_price)} (-{row.agent_undercut_pct.toFixed(0)}%)
                            </span>
                          </div>
                          <span className="text-[13px] font-semibold text-[var(--text-hero)]">
                            {formatCurrency(row.expected_net_profit)}
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-1.5 py-0.5 text-[10.5px] font-medium ${badge.pillClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-[2px] ${badge.dotClass}`} />
                            <span>{badge.label}</span>
                          </span>
                          <span className="font-mono text-[10.5px] uppercase text-[var(--text-faint)]">
                            {row.sku_id}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
