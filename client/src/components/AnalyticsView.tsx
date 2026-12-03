import { useMemo, useState } from 'react';
import type { OptimizationResponse, VelocityTier } from '../types';
import { formatCurrency, formatInteger, VELOCITY_TIER_META } from '../utils/formatters';

interface AnalyticsViewProps {
  data: OptimizationResponse;
  maxDestinationCap: number;
  onSelectSku?: (skuId: string) => void;
}

type LeaderboardMode = 'requests' | 'burnout' | 'cold';

export function AnalyticsView({
  data,
  maxDestinationCap,
  onSelectSku,
}: AnalyticsViewProps) {
  const [leaderboardMode, setLeaderboardMode] = useState<LeaderboardMode>('requests');

  const destinationBreakdown = useMemo(() => {
    const map = new Map<string, { capital: number; profit: number; units: number }>();
    for (const item of data.allocations) {
      if (item.capital_allocated <= 0) continue;
      const existing = map.get(item.destination) ?? { capital: 0, profit: 0, units: 0 };
      map.set(item.destination, {
        capital: existing.capital + item.capital_allocated,
        profit: existing.profit + item.expected_net_profit,
        units: existing.units + item.recommended_units,
      });
    }
    return [...map.entries()]
      .map(([destination, stats]) => ({
        destination,
        ...stats,
        sharePct: data.total_allocated > 0 ? (stats.capital / data.total_allocated) * 100 : 0,
      }))
      .sort((a, b) => b.capital - a.capital);
  }, [data.allocations, data.total_allocated]);

  const periodBreakdown = useMemo(() => {
    const map = new Map<string, { capital: number; profit: number; count: number }>();
    for (const item of data.allocations) {
      if (item.capital_allocated <= 0) continue;
      const existing = map.get(item.travel_period) ?? { capital: 0, profit: 0, count: 0 };
      map.set(item.travel_period, {
        capital: existing.capital + item.capital_allocated,
        profit: existing.profit + item.expected_net_profit,
        count: existing.count + 1,
      });
    }
    return [...map.entries()]
      .map(([period, stats]) => ({ period, ...stats }))
      .sort((a, b) => b.capital - a.capital);
  }, [data.allocations]);

  const l2bSummary = useMemo(() => {
    const counts = {
      shortage: 0,
      mirage: 0,
      stable: 0,
      distress: 0,
    };
    for (const item of data.allocations) {
      if (item.l2b_regime === 'TRUE_SUPPLY_SHORTAGE') counts.shortage += 1;
      else if (item.l2b_regime === 'PRICE_FRICTION_MIRAGE') counts.mirage += 1;
      else counts.stable += 1;
      if (item.is_distress_risk) counts.distress += 1;
    }
    return counts;
  }, [data.allocations]);

  const guardSummary = useMemo(() => {
    let flexWashCap = 0;
    let firmCap = 0;
    let zVolatileCount = 0;
    let avgOverbookSum = 0;
    let committedBlocks = 0;
    for (const item of data.allocations) {
      if (item.abc_xyz_class.endsWith('Z')) zVolatileCount += 1;
      if (item.capital_allocated > 0) {
        committedBlocks += 1;
        avgOverbookSum += item.overbook_buffer_pct;
        if (item.channel_ringfence_status === 'RING_FENCED_FLEX_WASH') {
          flexWashCap += item.capital_allocated;
        } else {
          firmCap += item.capital_allocated;
        }
      }
    }
    return {
      flexWashCap,
      firmCap,
      zVolatileCount,
      avgOverbookPct: committedBlocks > 0 ? avgOverbookSum / committedBlocks : 0,
    };
  }, [data.allocations]);

  const milp = data.benchmark?.tbo_meridian_milp;
  const naive = data.benchmark?.naive_greedy_baseline;
  const capPct = maxDestinationCap * 100;

  const syncDistribution = useMemo(() => {
    const counts: Record<VelocityTier, number> = {
      HOT_FAST_BURN: 0,
      WARM_STEADY: 0,
      SLOW_BATCH: 0,
      COLD_DORMANT: 0,
    };
    for (const item of data.allocations) {
      counts[item.velocity_tier] += 1;
    }
    return counts;
  }, [data.allocations]);

  const rankedLeaderboard = useMemo(() => {
    const base = [...data.allocations];
    if (leaderboardMode === 'burnout') {
      return base
        .filter((a) => a.velocity_tier !== 'COLD_DORMANT')
        .sort((a, b) => a.days_of_supply - b.days_of_supply)
        .slice(0, 8);
    }
    if (leaderboardMode === 'cold') {
      return base
        .filter(
          (a) => a.velocity_tier === 'COLD_DORMANT' || a.velocity_tier === 'SLOW_BATCH',
        )
        .sort((a, b) => a.ml_daily_burn_rate - b.ml_daily_burn_rate)
        .slice(0, 8);
    }
    return base
      .sort((a, b) => b.order_request_pressure_score - a.order_request_pressure_score)
      .slice(0, 8);
  }, [data.allocations, leaderboardMode]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.03em] text-[var(--text-hero)] sm:text-2xl">
          Portfolio Risk & Feed Analytics
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Destination concentration caps, travel window allocation, supplier feed cadence, and MILP benchmark alpha.
        </p>
      </div>

      {/* Top 2-Column Executive Summary */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border-main)] rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <section className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
              Destination Capital Exposure
            </h2>
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              Cap {capPct.toFixed(0)}% max
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {destinationBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--text-faint)]">No capital allocated under current filters.</p>
            ) : (
              destinationBreakdown.map((row) => (
                <div key={row.destination} className="space-y-1.5">
                  <div className="flex items-baseline justify-between tabular-nums">
                    <span className="text-[13.5px] font-medium text-[var(--text-body)]">
                      {row.destination}
                    </span>
                    <div className="text-right">
                      <span className="text-[14px] font-semibold text-[var(--text-hero)]">
                        {formatCurrency(row.capital)}
                      </span>
                      <span className="ml-2 text-[11px] text-[var(--text-faint)]">
                        {row.sharePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-[3px] w-full bg-[var(--border-main)]">
                    <div
                      className={`h-full ${
                        row.sharePct > capPct + 0.5 ? 'bg-[var(--warn-text)]' : 'bg-[var(--accent-solid)]'
                      }`}
                      style={{ width: `${Math.min(100, row.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="p-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
            Travel Window Distribution
          </h2>
          <div className="mt-4 divide-y divide-[var(--border-soft)] border-y border-[var(--border-soft)]">
            {periodBreakdown.length === 0 ? (
              <p className="py-3 text-xs text-[var(--text-faint)]">No active travel windows committed.</p>
            ) : (
              periodBreakdown.map((row) => (
                <div
                  key={row.period}
                  className="flex items-center justify-between py-2.5 tabular-nums"
                >
                  <div>
                    <p className="text-[13.5px] font-medium text-[var(--text-body)]">{row.period}</p>
                    <p className="text-[11px] text-[var(--text-faint)]">{row.count} committed blocks</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[14px] font-semibold text-[var(--text-hero)]">
                      {formatCurrency(row.capital)}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--accent-text)]">
                      +{formatCurrency(row.profit)} net
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Highest Agent Booking Requests & Adaptive Supplier Allotment Feed Chart */}
      <section className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-hero)]">
              Highest Agent Booking Requests & Supplier Feed Cadence
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Demand forecast (<span className="font-semibold text-[var(--text-hero)]">WAPE {data.ml_model_wape_pct ?? 11.2}%</span>) ranks hotel/flight allotment burn velocity so fast-selling blocks poll supplier APIs every 5m with early pre-buy alerts while cold blocks sweep weekly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-0.5">
            {(
              [
                ['requests', 'Top Agent Requests'],
                ['burnout', 'Fastest Sellout'],
                ['cold', 'Slow / Cold Allotments'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLeaderboardMode(mode)}
                className={`btn-tactile rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                  leaderboardMode === mode
                    ? 'bg-[var(--bg-hover)] text-[var(--text-hero)]'
                    : 'text-[var(--text-faint)] hover:text-[var(--text-hero)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 divide-x divide-y divide-[var(--border-soft)] rounded-[6px] border border-[var(--border-main)] sm:grid-cols-4 sm:divide-y-0">
          {(['HOT_FAST_BURN', 'WARM_STEADY', 'SLOW_BATCH', 'COLD_DORMANT'] as const).map(
            (tier) => {
              const meta = VELOCITY_TIER_META[tier];
              return (
                <div key={tier} className="bg-[var(--bg-subtle)] px-4 py-3 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                      {meta.label}
                    </span>
                    <span className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${meta.classes}`}>
                      {meta.syncLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[24px] font-semibold tracking-[-0.03em] text-[var(--text-hero)]">
                    {syncDistribution[tier]}
                    <span className="ml-1.5 text-xs font-normal text-[var(--text-faint)]">blocks</span>
                  </p>
                </div>
              );
            },
          )}
        </div>

        <div className="mt-4 divide-y divide-[var(--border-soft)] border-y border-[var(--border-main)]">
          {rankedLeaderboard.length === 0 ? (
            <p className="py-3 text-xs text-[var(--text-faint)]">No SKUs in selected velocity segment.</p>
          ) : (
            rankedLeaderboard.map((item) => {
              const meta = VELOCITY_TIER_META[item.velocity_tier];
              const barWidth = Math.max(4, Math.min(100, item.order_request_pressure_score));
              return (
                <button
                  key={item.sku_id}
                  type="button"
                  onClick={() => onSelectSku?.(item.sku_id)}
                  className="btn-tactile block w-full py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--text-hero)]">
                        {item.name}
                      </span>
                      <span className="font-mono text-[11px] uppercase text-[var(--text-faint)]">
                        {item.sku_id}
                      </span>
                      <span className="hidden text-[11px] text-[var(--text-faint)] sm:inline">
                        · {item.destination}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[11.5px] text-[var(--text-muted)]">
                        {formatInteger(item.search_volume)} req
                      </span>
                      <span className="text-[13.5px] font-semibold text-[var(--text-hero)]">
                        {item.ml_daily_burn_rate.toFixed(1)} u/day
                      </span>
                      <span className="text-[12px] text-[var(--text-muted)]">
                        {item.days_of_supply.toFixed(0)}d supply
                      </span>
                      <span className={`rounded-[4px] border px-1.5 py-0.5 text-[10.5px] font-medium ${meta.classes}`}>
                        {meta.syncLabel}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <div className="h-[3px] flex-1 bg-[var(--border-main)]">
                      <div
                        className={`h-full ${meta.barClass}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <span className="w-12 text-right text-[11px] text-[var(--text-faint)] tabular-nums">
                      {item.order_request_pressure_score.toFixed(0)} idx
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Bottom 2-Column Benchmark & Failure-Mode Scorecard */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border-main)] rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <section className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
              MILP Solver vs. Naive Greedy Baseline
            </h2>
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              Shadow ${data.shadow_price_per_1k.toFixed(0)}/$1K
            </span>
          </div>

          {milp && naive ? (
            <div className="mt-4 grid grid-cols-1 divide-y divide-[var(--border-soft)] rounded-[6px] border border-[var(--border-main)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="bg-[var(--bg-subtle)] p-4 tabular-nums">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-text)]">
                  TBO Forward MILP
                </p>
                <p className="mt-2 text-[24px] font-semibold tracking-[-0.03em] text-[var(--text-hero)]">
                  {formatCurrency(milp.expected_profit)}
                </p>
                <p className="mt-1 text-[12.5px] font-medium text-[var(--text-body)]">
                  {milp.expected_roi_pct.toFixed(1)}% ROI · {formatCurrency(milp.total_allocated)}
                </p>
                <p className="mt-1.5 text-[11px] text-[var(--text-faint)]">
                  Spoilage {formatCurrency(milp.spoilage_write_off)} · Mirage {formatCurrency(milp.mirage_wasted_capital)}
                </p>
              </div>

              <div className="p-4 tabular-nums">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Naive Greedy Baseline
                </p>
                <p className="mt-2 text-[24px] font-semibold tracking-[-0.03em] text-[var(--text-muted)]">
                  {formatCurrency(naive.expected_profit)}
                </p>
                <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
                  {naive.expected_roi_pct.toFixed(1)}% ROI · {formatCurrency(naive.total_allocated)}
                </p>
                <p className="mt-1.5 text-[11px] text-[var(--danger-text)]">
                  Spoilage {formatCurrency(naive.spoilage_write_off)} · Mirage {formatCurrency(naive.mirage_wasted_capital)}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[var(--text-faint)]">Benchmark telemetry unavailable.</p>
          )}
        </section>

        <section className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
              Failure-Mode Prevention & L2B Audit
            </h2>
            <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
              Overbook +{guardSummary.avgOverbookPct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 divide-x divide-y divide-[var(--border-soft)] rounded-[6px] border border-[var(--border-main)] tabular-nums">
            <div className="p-4">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Mirage Capital Saved
              </p>
              <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.03em] text-[var(--text-hero)]">
                {formatCurrency(data.mirage_capital_saved_usd)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                {l2bSummary.mirage} L2B traps blocked
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Buffer Hoarding Avoided
              </p>
              <p className="mt-1.5 text-[22px] font-semibold tracking-[-0.03em] text-[var(--accent-text)]">
                {formatCurrency(data.buffer_hoarding_avoided_usd)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                {guardSummary.zVolatileCount} volatile lots curbed
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Ring-Fenced Flex Wash
              </p>
              <p className="mt-1.5 text-[16px] font-semibold text-[var(--text-hero)]">
                {formatCurrency(guardSummary.flexWashCap)}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                Firm locked {formatCurrency(guardSummary.firmCap)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Shortage vs. Distress
              </p>
              <p className="mt-1.5 text-[16px] font-semibold text-[var(--text-hero)]">
                {l2bSummary.shortage} shortage · {l2bSummary.distress} distress
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                {l2bSummary.stable} stable flow SKUs
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
