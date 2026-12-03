import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Link2,
  Lock,
  ShieldCheck,
  Sliders,
  Unlock,
  X,
} from 'lucide-react';
import { simulateWashClause, submitBlockFeedback } from '../api/tboApi';
import type {
  AllocationLineItem,
  AsyncState,
  FeedbackVerdict,
  ModelLearningTelemetry,
  SeasonRegime,
  WashClauseParams,
  WashClauseSimResponse,
} from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';

interface SkuInspectorDrawerProps {
  sku: AllocationLineItem;
  isLocked: boolean;
  customMarkup?: number;
  cancellationShock: number;
  seasonOverride: SeasonRegime;
  onClose: () => void;
  onToggleLock: (sku: AllocationLineItem) => void;
  onUpdateMarkup: (skuId: string, markup: number | undefined) => void;
  onFeedbackSubmitted: () => void;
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
  seasonOverride,
  onClose,
  onToggleLock,
  onUpdateMarkup,
  onFeedbackSubmitted,
}: SkuInspectorDrawerProps) {
  const [showContractSim, setShowContractSim] = useState(false);
  const [washParams, setWashParams] = useState<WashClauseParams>(DEFAULT_WASH_PARAMS);
  const [washState, setWashState] = useState<AsyncState<WashClauseSimResponse>>({
    status: 'idle',
  });
  const [fbVerdict, setFbVerdict] = useState<FeedbackVerdict>('WORKED_PROFITABLE');
  const [fbUnits, setFbUnits] = useState<string>('');
  const [fbStatus, setFbStatus] = useState<'idle' | 'submitting' | 'saved' | 'error'>('idle');
  const [fbTelemetry, setFbTelemetry] = useState<ModelLearningTelemetry | null>(null);

  useEffect(() => {
    setFbUnits('');
    setFbStatus('idle');
    setShowContractSim(false);
  }, [sku.sku_id]);

  useEffect(() => {
    if (!showContractSim) return;
    const controller = new AbortController();
    setWashState((prev) => ({
      status: 'loading',
      previous: prev.status === 'success' ? prev.data : prev.previous,
    }));

    simulateWashClause(
      {
        sku_id: sku.sku_id,
        contract_a_discount_pct: washParams.contract_a_discount_pct / 100,
        contract_a_wash_refund_pct: 0,
        contract_b_discount_pct: washParams.contract_b_discount_pct / 100,
        contract_b_wash_refund_pct: washParams.contract_b_wash_refund_pct / 100,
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
          message: err instanceof Error ? err.message : 'Contract comparison failed',
          previous: prev.status === 'success' ? prev.data : prev.previous,
        }));
      });

    return () => controller.abort();
  }, [showContractSim, sku.sku_id, washParams, cancellationShock]);

  const handleSubmitFeedback = async () => {
    setFbStatus('submitting');
    try {
      const parsedUnits = fbUnits.trim() !== '' ? Math.max(0, Math.round(Number(fbUnits))) : undefined;
      const telemetry = await submitBlockFeedback({
        sku_id: sku.sku_id,
        verdict: fbVerdict,
        actual_units_sold: Number.isFinite(parsedUnits) ? parsedUnits : undefined,
        season_regime: seasonOverride,
      });
      setFbTelemetry(telemetry);
      setFbStatus('saved');
      onFeedbackSubmitted();
    } catch {
      setFbStatus('error');
    }
  };

  const washResult =
    washState.status === 'success' ? washState.data : washState.previous;
  const maxForecast = Math.max(...sku.forecast_trajectory, 1);
  const effectiveMarkup = customMarkup ?? sku.recommended_markup_pct;
  const unitLabel = sku.asset_type === 'FLIGHT' ? 'seats' : 'room-nights';
  const savingsVsMarket = Math.max(0, sku.current_market_price - sku.recommended_selling_price);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sku-drawer-title"
      onClick={onClose}
    >
      <div
        className="drawer-enter overscroll-contain flex h-full w-full max-w-lg flex-col border-l border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-hero)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-main)] bg-[var(--bg-rail)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[4px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[10.5px] font-medium uppercase text-[var(--text-body)]">
                {sku.sku_id}
              </span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {sku.destination} · {sku.travel_window}
              </span>
            </div>
            <h2
              id="sku-drawer-title"
              className="mt-1.5 truncate text-lg font-semibold tracking-[-0.025em] text-[var(--text-hero)]"
            >
              {sku.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector drawer"
            className="btn-tactile rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-1.5 text-[var(--text-muted)] hover:text-[var(--text-hero)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Recommended Block & Lock */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-4">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Recommended Block
              </p>
              <div className="mt-1 flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-semibold tracking-[-0.03em] text-[var(--text-hero)]">
                  {formatInteger(sku.recommended_units)}{' '}
                  <span className="text-sm font-normal text-[var(--text-muted)]">{unitLabel}</span>
                </span>
                <span className="text-sm font-semibold text-[var(--accent-text)]">
                  {formatCurrency(sku.capital_allocated)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-faint)]">
                Est. profit {formatCurrency(sku.expected_net_profit)} ({sku.expected_roi_pct.toFixed(1)}% ROI) · Min order{' '}
                {sku.min_lot_size}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleLock(sku)}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-xs font-semibold ${
                isLocked
                  ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                  : 'border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-hero)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              <span>{isLocked ? 'Unlock Lot' : 'Lock Lot'}</span>
            </button>
          </div>

          {sku.correlated_sku_id && (
            <div className="flex items-start gap-2.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-body)]">
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
              <span>
                Paired with <strong className="font-mono text-[var(--text-hero)]">{sku.correlated_sku_id}</strong> so
                flight seats and hotel rooms stay balanced.
              </span>
            </div>
          )}

          {/* 2. Pricing & Agent Undercut */}
          <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--text-hero)]">
                Pricing & Agent Discount
              </h3>
              <span className="text-[11px] font-medium text-[var(--accent-text)]">
                {sku.agent_undercut_pct.toFixed(1)}% below market avg
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-[4px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-hero)]">
                {sku.hotel_chain}
              </span>
              <span className="rounded-[4px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10.5px] text-[var(--text-body)]">
                {sku.star_or_cabin}
              </span>
              <span className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)]">
                {sku.location_tag}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                <p className="text-[10px] text-[var(--text-faint)]">Market Price</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--text-hero)]">
                  {formatCurrency(sku.current_market_price)}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">
                  Similar avg {formatCurrency(sku.comp_set_market_avg)}
                </p>
              </div>
              <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                <p className="text-[10px] text-[var(--text-faint)]">TBO Buy Cost</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--text-body)]">
                  {formatCurrency(sku.wholesale_cost)}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">
                  Discount {sku.wholesale_discount_pct.toFixed(0)}%
                </p>
              </div>
              <div className="rounded-[4px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] p-2.5">
                <p className="text-[10px] font-medium text-[var(--accent-text)]">Sell to Agents</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--accent-text)]">
                  {formatCurrency(sku.recommended_selling_price)}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--accent-text)]">
                  Save {formatCurrency(savingsVsMarket)}
                </p>
              </div>
            </div>

            <div className="mt-3.5 border-t border-[var(--border-soft)] pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted)]">
                  <Sliders className="h-3.5 w-3.5 text-[var(--text-faint)]" />
                  <span>Adjust Agent Markup</span>
                </span>
                <span className="font-semibold text-[var(--text-hero)] tabular-nums">
                  {effectiveMarkup.toFixed(1)}% · Sell {formatCurrency(sku.recommended_selling_price)}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={65}
                step={1}
                value={effectiveMarkup}
                onChange={(e) => onUpdateMarkup(sku.sku_id, Number(e.target.value))}
                className="mt-2.5 w-full"
              />
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-faint)] tabular-nums">
                <span>Break-even floor: {formatCurrency(sku.liquidation_break_even_price)}</span>
                {customMarkup !== undefined && (
                  <button
                    type="button"
                    onClick={() => onUpdateMarkup(sku.sku_id, undefined)}
                    className="font-medium text-[var(--accent-text)] hover:underline"
                  >
                    Reset to default
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3. Demand & Booking Pace */}
          <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--text-hero)]">
                Demand & Booking Pace
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                {sku.days_to_departure}d to travel · Refund cutoff {sku.wash_cutoff_days}d
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                <p className="text-[10px] text-[var(--text-faint)]">Booking Speed</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--text-hero)]">
                  {sku.ml_daily_burn_rate.toFixed(1)} / day
                </p>
              </div>
              <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                <p className="text-[10px] text-[var(--text-faint)]">Expected Demand</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--accent-text)]">
                  {formatInteger(sku.uncensored_demand)}
                </p>
              </div>
              <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                <p className="text-[10px] text-[var(--text-faint)]">Safe Range</p>
                <p className="mt-0.5 text-[14px] font-semibold text-[var(--text-body)]">
                  {formatInteger(sku.demand_p10)}–{formatInteger(sku.demand_p90)}
                </p>
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
              Driver: <span className="text-[var(--text-hero)]">{sku.external_signal}</span>
            </p>

            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              {sku.forecast_trajectory.map((val, idx) => {
                const heightPct = Math.max(18, Math.round((val / maxForecast) * 100));
                return (
                  <div key={`w-${idx + 1}`} className="space-y-1">
                    <span className="block text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                      {formatInteger(val)}
                    </span>
                    <div className="flex h-10 items-end justify-center rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-1">
                      <div
                        className="w-full rounded-[2px] bg-[var(--accent-solid)]"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="block text-[9.5px] text-[var(--text-faint)]">W{idx + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. TBO Outcome Feedback & Model Fine-Tuning */}
          <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--text-hero)]">
                Did This Block Work? (Model Feedback)
              </p>
              <span className="font-mono text-[10.5px] text-[var(--accent-text)] tabular-nums">
                Season Fit {sku.seasonal_persona_affinity.toFixed(2)}x · Shift{' '}
                {sku.feedback_adjustment_pct >= 0 ? '+' : ''}
                {sku.feedback_adjustment_pct.toFixed(1)}%
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Customer type: <strong className="text-[var(--text-body)]">{sku.persona_fit}</strong>. Log actual results
              to fine-tune future recommendations.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {(
                [
                  ['WORKED_PROFITABLE', 'Worked · Profitable'],
                  ['PARTIAL_SLOWER', 'Slower Than Expected'],
                  ['SPOILAGE_LOSS', 'Unsold Spoilage'],
                  ['OVERPRICED_MIRAGE', 'Overpriced Rate'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFbVerdict(val)}
                  className={`rounded-[6px] border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                    fbVerdict === val
                      ? 'border-[var(--accent-solid)] bg-[var(--accent-pill-bg)] text-[var(--accent-text)]'
                      : 'border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-body)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={fbUnits}
                onChange={(e) => setFbUnits(e.target.value)}
                placeholder={`Actual sold (est. ${sku.recommended_units})`}
                className="min-w-[160px] flex-1 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none"
              />
              <button
                type="button"
                disabled={fbStatus === 'submitting'}
                onClick={handleSubmitFeedback}
                className="btn-tactile rounded-[6px] bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-medium text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)] disabled:opacity-50"
              >
                {fbStatus === 'submitting' ? 'Updating...' : 'Submit & Retrain'}
              </button>
            </div>

            {fbStatus === 'saved' && fbTelemetry && (
              <p className="mt-2 text-[11px] text-[var(--accent-text)]">
                Model updated ({fbTelemetry.total_feedback_count} outcomes ·{' '}
                {fbTelemetry.hit_rate_pct.toFixed(1)}% hit rate). Allocation refreshed.
              </p>
            )}
            {fbStatus === 'error' && (
              <p className="mt-2 text-[11px] text-[var(--danger-text)]">
                Could not save feedback. Ensure backend is running.
              </p>
            )}
          </div>

          {/* 5. Optional Collapsible Refundable Contract Check */}
          <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setShowContractSim((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-[var(--text-body)] hover:text-[var(--text-hero)]"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>Compare Firm vs. Refundable Supplier Contract</span>
              </span>
              {showContractSim ? (
                <ChevronUp className="h-4 w-4 text-[var(--text-faint)]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[var(--text-faint)]" />
              )}
            </button>

            {showContractSim && (
              <div className="space-y-3 border-t border-[var(--border-soft)] p-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="block text-[10px] text-[var(--text-muted)]">Firm Contract Discount (%)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={80}
                      value={washParams.contract_a_discount_pct}
                      onChange={(e) =>
                        setWashParams((p) => ({
                          ...p,
                          contract_a_discount_pct: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] text-[var(--text-muted)]">Flex Contract Discount (%)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={80}
                      value={washParams.contract_b_discount_pct}
                      onChange={(e) =>
                        setWashParams((p) => ({
                          ...p,
                          contract_b_discount_pct: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] text-[var(--text-muted)]">Refund on Unsold (%)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={washParams.contract_b_wash_refund_pct}
                      onChange={(e) =>
                        setWashParams((p) => ({
                          ...p,
                          contract_b_wash_refund_pct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[10px] text-[var(--text-muted)]">Refund Cutoff (Days Before)</span>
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
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none"
                    />
                  </label>
                </div>

                {washState.status === 'error' && (
                  <p className="text-xs text-[var(--danger-text)]">{washState.message}</p>
                )}

                {washResult && (
                  <div className="space-y-2 border-t border-[var(--border-soft)] pt-3">
                    <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                      <div className="rounded-[4px] border border-[var(--border-soft)] bg-[var(--bg-panel)] p-2.5">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Firm Contract</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--text-hero)]">
                          {formatCurrency(washResult.contract_a_net_profit)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--text-faint)]">
                          {washResult.contract_a_optimal_units}u · Unsold risk{' '}
                          {formatCurrency(washResult.contract_a_spoilage_risk)}
                        </p>
                      </div>
                      <div className="rounded-[4px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] p-2.5">
                        <p className="text-[10px] font-medium text-[var(--accent-text)]">Refundable Contract</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--text-hero)]">
                          {formatCurrency(washResult.contract_b_net_profit)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--accent-text)]">
                          {washResult.contract_b_optimal_units}u · Unsold risk{' '}
                          {formatCurrency(washResult.contract_b_spoilage_risk)}
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--text-body)]">
                      <strong className="text-[var(--accent-text)]">{washResult.recommended_contract}:</strong>{' '}
                      {washResult.recommendation_reason}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
