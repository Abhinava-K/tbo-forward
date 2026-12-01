import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Lock,
  ShieldCheck,
  Sliders,
  Unlock,
  X,
} from 'lucide-react';
import { simulateWashClause } from '../api/tboApi';
import type {
  AllocationLineItem,
  AsyncState,
  WashClauseParams,
  WashClauseSimResponse,
} from '../types';
import { formatCurrency, formatInteger, VELOCITY_TIER_META } from '../utils/formatters';

interface SkuInspectorDrawerProps {
  sku: AllocationLineItem;
  isLocked: boolean;
  customMarkup?: number;
  cancellationShock: number;
  onClose: () => void;
  onToggleLock: (sku: AllocationLineItem) => void;
  onUpdateMarkup: (skuId: string, markup: number | undefined) => void;
}

const DEFAULT_WASH_PARAMS: WashClauseParams = {
  contract_a_discount_pct: 32,
  contract_b_discount_pct: 20,
  contract_b_wash_refund_pct: 90,
  contract_b_cutoff_days: 14,
};

export function SkuInspectorDrawer({
  sku,
  isLocked,
  customMarkup,
  cancellationShock,
  onClose,
  onToggleLock,
  onUpdateMarkup,
}: SkuInspectorDrawerProps) {
  const [washParams, setWashParams] = useState<WashClauseParams>(DEFAULT_WASH_PARAMS);
  const [washState, setWashState] = useState<AsyncState<WashClauseSimResponse>>({
    status: 'idle',
  });

  useEffect(() => {
    const controller = new AbortController();
    setWashState((prev) => ({
      status: 'loading',
      previous: prev.status === 'success' ? prev.data : prev.previous,
    }));

    simulateWashClause(
      {
        sku_id: sku.sku_id,
        contract_a_discount_pct: washParams.contract_a_discount_pct,
        contract_a_wash_refund_pct: 0,
        contract_b_discount_pct: washParams.contract_b_discount_pct,
        contract_b_wash_refund_pct: washParams.contract_b_wash_refund_pct,
        contract_b_cutoff_days: washParams.contract_b_cutoff_days,
        cancellation_shock: cancellationShock,
      },
      controller.signal,
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setWashState({ status: 'success', data: res });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setWashState((prev) => ({
          status: 'error',
          message: err instanceof Error ? err.message : 'Wash simulation failed',
          previous: prev.status === 'success' ? prev.data : prev.previous,
        }));
      });

    return () => controller.abort();
  }, [sku.sku_id, washParams, cancellationShock]);

  const washResult =
    washState.status === 'success' ? washState.data : washState.previous;
  const maxForecast = Math.max(...sku.forecast_trajectory, 1);
  const effectiveMarkup = customMarkup ?? sku.recommended_markup_pct;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sku-drawer-title"
      onClick={onClose}
    >
      <div
        className="drawer-enter overscroll-contain flex h-full w-full max-w-xl flex-col border-l border-white/[0.08] bg-[#0F0F12] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-white/[0.1] bg-[#16161A] px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-300">
                {sku.sku_id}
              </span>
              <span className="text-[11px] font-medium text-zinc-400">
                {sku.asset_type} · {sku.destination} · {sku.travel_window}
              </span>
            </div>
            <h2
              id="sku-drawer-title"
              className="mt-1.5 truncate text-base font-semibold tracking-[-0.02em] text-zinc-100"
            >
              {sku.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector drawer"
            className="btn-tactile rounded-md border border-white/[0.08] bg-[#16161A] p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Action Summary & Lock Control */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/[0.08] bg-[#16161A] p-3.5">
            <div>
              <p className="text-[11px] font-medium text-zinc-400">MILP Commitment</p>
              <div className="mt-0.5 flex items-baseline gap-2.5 tabular-nums">
                <span className="font-mono text-xl font-semibold text-zinc-100">
                  {formatInteger(sku.recommended_units)} units
                </span>
                <span className="font-mono text-xs text-emerald-400">
                  {formatCurrency(sku.capital_allocated)}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {sku.purchase_timing_label} · Min lot {sku.min_lot_size}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleLock(sku)}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                isLocked
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25'
                  : 'border-white/[0.12] bg-[#0F0F12] text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              <span>{isLocked ? 'Unlock Lot' : 'Lock Current Lot'}</span>
            </button>
          </div>

          {sku.correlated_sku_id && (
            <div className="flex items-start gap-2.5 rounded-md border border-blue-500/25 bg-blue-500/5 px-3.5 py-2.5 text-xs text-blue-200">
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
              <span>
                Corridor-coupled with{' '}
                <strong className="font-mono">{sku.correlated_sku_id}</strong>. Air-seat and
                destination hotel exposure are jointly balanced.
              </span>
            </div>
          )}

          {/* Booking Velocity & Supplier Feed Cadence */}
          <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-200">
                Booking Velocity & Supplier Feed Cadence
              </h3>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${VELOCITY_TIER_META[sku.velocity_tier].classes}`}
              >
                {VELOCITY_TIER_META[sku.velocity_tier].label} ·{' '}
                {VELOCITY_TIER_META[sku.velocity_tier].syncLabel}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Room/Seat Burn</p>
                <p className="mt-0.5 font-mono font-semibold text-zinc-100">
                  {sku.ml_daily_burn_rate.toFixed(1)} u/day
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Allotment Runway</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                  {sku.days_of_supply.toFixed(1)}d
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Agent Demand Idx</p>
                <p className="mt-0.5 font-mono font-semibold text-blue-300">
                  {sku.order_request_pressure_score.toFixed(0)} / 100
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-400 tabular-nums">
              Supplier Allotment API polled every{' '}
              <strong className="font-mono text-zinc-200">{sku.polling_interval_minutes}m</strong>{' '}
              ({sku.polling_cadence}) · Velocity z-score {sku.ml_velocity_zscore >= 0 ? '+' : ''}
              {sku.ml_velocity_zscore.toFixed(2)}.
            </p>
          </div>

          {/* Tobit Demand De-Censoring & L2B */}
          <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200">
                Tobit Demand Recovery & L2B Regime
              </h3>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                L2B {sku.l2b_ratio.toFixed(1)}x ({sku.l2b_regime.replace(/_/g, ' ')})
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Observed Bookings</p>
                <p className="mt-0.5 font-mono font-semibold text-zinc-200">
                  {formatInteger(sku.historical_bookings)}
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Uncensored Mean</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                  {sku.uncensored_demand.toFixed(0)}
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                <p className="text-[10px] text-zinc-500">Trend + Signal</p>
                <p className="mt-0.5 font-mono font-semibold text-blue-300">
                  +{(sku.trend_uplift_pct + sku.signal_uplift_pct).toFixed(1)}%
                </p>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-zinc-400">
              Catalyst: <span className="text-zinc-200">{sku.external_signal}</span> (
              {sku.external_signal_category})
            </p>
          </div>

          {/* Probabilistic Quantiles & 4-Week Demand Trajectory */}
          <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200">
                Quantile Demand Curve (P10 / P50 / P90)
              </h3>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                {sku.abc_xyz_class} · OB +{sku.overbook_buffer_pct.toFixed(1)}%
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2">
                <p className="text-[10px] text-zinc-500">P10 Tail Floor</p>
                <p className="mt-0.5 font-mono font-semibold text-amber-300">
                  {sku.demand_p10.toFixed(0)}u
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2">
                <p className="text-[10px] text-zinc-500">P50 Net Median</p>
                <p className="mt-0.5 font-mono font-semibold text-zinc-100">
                  {sku.demand_p50.toFixed(0)}u
                </p>
              </div>
              <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2">
                <p className="text-[10px] text-zinc-500">P90 Upside Cap</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                  {sku.demand_p90.toFixed(0)}u
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3 text-[11px] tabular-nums">
              <div className="text-zinc-400">
                Rate-Lock Cutoff:{' '}
                <strong
                  className={
                    sku.rate_lock_days_left > 0 ? 'text-emerald-400' : 'text-amber-300'
                  }
                >
                  {sku.rate_lock_days_left > 0
                    ? `${sku.rate_lock_days_left}d window left`
                    : 'Past wash cutoff (P50 capped)'}
                </strong>
              </div>
              <div className="text-right text-zinc-400">
                Channel:{' '}
                <strong className="text-zinc-200">
                  {sku.channel_ringfence_status === 'RING_FENCED_FLEX_WASH'
                    ? 'Ring-Fenced Flex'
                    : 'Ring-Fenced Firm'}
                </strong>
              </div>
            </div>

            <div className="mt-3">
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                4-Week Booking Pickup Trajectory (W1–W4)
              </p>
              <div className="mt-2 flex h-24 items-end gap-3">
                {sku.forecast_trajectory.map((val, idx) => {
                  const heightPct = Math.max(8, (val / maxForecast) * 100);
                  return (
                    <div key={idx} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                        {val.toFixed(0)}
                      </span>
                      <div className="flex h-14 w-full items-end rounded bg-[#0F0F12] p-1">
                        <div
                          className="w-full rounded-sm bg-emerald-500/80 transition-all duration-300"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-medium text-zinc-500">W{idx + 1}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dynamic Pricing & Distress Break-Even */}
          <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-3.5 w-3.5 text-zinc-400" />
                <h3 className="text-xs font-semibold text-zinc-200">
                  Elasticity Markup & Distress Floor
                </h3>
              </div>
              {customMarkup !== undefined && (
                <button
                  type="button"
                  onClick={() => onUpdateMarkup(sku.sku_id, undefined)}
                  className="text-[11px] font-medium text-blue-400 hover:underline"
                >
                  Reset Auto
                </button>
              )}
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="markup-slider" className="text-zinc-400">
                  B2B Target Markup
                </label>
                <span className="font-mono font-semibold text-zinc-100">
                  {effectiveMarkup.toFixed(1)}% · Sell {formatCurrency(sku.recommended_selling_price)}
                </span>
              </div>
              <input
                id="markup-slider"
                type="range"
                min={8}
                max={45}
                step={0.5}
                value={effectiveMarkup}
                onChange={(e) => onUpdateMarkup(sku.sku_id, Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                <span>Net Wholesale: {formatCurrency(sku.wholesale_cost)}</span>
                <span className="text-amber-300" title="Minimum breakeven liquidation rate including 2% GDS & settlement overhead">
                  Distress Floor: {formatCurrency(sku.liquidation_break_even_price)} (incl. 2% fee)
                </span>
              </div>
            </div>

            {sku.is_distress_risk && (
              <div className="mt-3 flex items-start gap-2 rounded border border-red-500/30 bg-red-500/10 p-2.5 text-[11px] text-red-200 tabular-nums">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                <span>
                  {sku.days_to_departure}d to departure with {sku.current_pacing_pct.toFixed(0)}%
                  pacing. Fire-sale stop-loss floor active.
                </span>
              </div>
            )}
          </div>

          {/* Interactive Newsvendor Wash-Clause Simulator */}
          <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <h3 className="text-xs font-semibold text-zinc-200">
                  Newsvendor Wash-Clause Simulator
                </h3>
              </div>
              {washState.status === 'loading' && (
                <span className="text-[10px] text-zinc-400">Simulating...</span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">
                  Contract A Firm Discount (%)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  value={washParams.contract_a_discount_pct}
                  onChange={(e) =>
                    setWashParams((p) => ({
                      ...p,
                      contract_a_discount_pct: Math.min(60, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full rounded border border-white/[0.08] bg-[#0F0F12] px-2.5 py-1.5 font-mono text-base text-zinc-100 tabular-nums focus:border-emerald-500/50 focus:outline-none sm:text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">
                  Contract B Flex Discount (%)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  value={washParams.contract_b_discount_pct}
                  onChange={(e) =>
                    setWashParams((p) => ({
                      ...p,
                      contract_b_discount_pct: Math.min(60, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full rounded border border-white/[0.08] bg-[#0F0F12] px-2.5 py-1.5 font-mono text-base text-zinc-100 tabular-nums focus:border-emerald-500/50 focus:outline-none sm:text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">
                  Contract B Wash Refund (%)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={washParams.contract_b_wash_refund_pct}
                  onChange={(e) =>
                    setWashParams((p) => ({
                      ...p,
                      contract_b_wash_refund_pct: Math.min(
                        100,
                        Math.max(0, Number(e.target.value) || 0),
                      ),
                    }))
                  }
                  className="w-full rounded border border-white/[0.08] bg-[#0F0F12] px-2.5 py-1.5 font-mono text-base text-zinc-100 tabular-nums focus:border-emerald-500/50 focus:outline-none sm:text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] text-zinc-400">Wash Cutoff (Days Out)</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={90}
                  value={washParams.contract_b_cutoff_days}
                  onChange={(e) =>
                    setWashParams((p) => ({
                      ...p,
                      contract_b_cutoff_days: Math.min(90, Math.max(1, Number(e.target.value) || 1)),
                    }))
                  }
                  className="w-full rounded border border-white/[0.08] bg-[#0F0F12] px-2.5 py-1.5 font-mono text-base text-zinc-100 tabular-nums focus:border-emerald-500/50 focus:outline-none sm:text-xs"
                />
              </label>
            </div>

            {washState.status === 'error' && (
              <p className="mt-2 text-xs text-red-400">{washState.message}</p>
            )}

            {washResult && (
              <div className="mt-3 space-y-2.5 border-t border-white/[0.06] pt-3">
                <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="rounded border border-white/[0.06] bg-[#0F0F12] p-2.5">
                    <p className="text-[10px] font-medium text-zinc-400">Contract A (Firm)</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {formatCurrency(washResult.contract_a_net_profit)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">
                      {washResult.contract_a_optimal_units}u · Spoilage{' '}
                      {formatCurrency(washResult.contract_a_spoilage_risk)}
                    </p>
                  </div>
                  <div className="rounded border border-emerald-500/25 bg-[#0F0F12] p-2.5">
                    <p className="text-[10px] font-medium text-emerald-400">Contract B (Wash)</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                      {formatCurrency(washResult.contract_b_net_profit)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">
                      {washResult.contract_b_optimal_units}u · Spoilage{' '}
                      {formatCurrency(washResult.contract_b_spoilage_risk)}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-300">
                  <strong className="text-emerald-400">{washResult.recommended_contract}:</strong>{' '}
                  {washResult.recommendation_reason}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
