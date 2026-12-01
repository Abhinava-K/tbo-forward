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
    <div className="space-y-5">
      {/* Top 2-Column Executive Summary: Destination Cap & Travel Window Split */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] lg:grid-cols-2">
        {/* 1. Destination Concentration Cap */}
        <section className="bg-[#0F0F12] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">Destination Capital Exposure</h2>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              Cap: {capPct.toFixed(0)}% max
            </span>
          </div>
          <div className="mt-3.5 space-y-2.5">
            {destinationBreakdown.length === 0 ? (
              <p className="text-xs text-zinc-500">No capital allocated under current filters.</p>
            ) : (
              destinationBreakdown.map((row) => (
                <div key={row.destination} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-zinc-200">{row.destination}</span>
                    <span className="font-mono text-zinc-400">
                      {formatCurrency(row.capital)} ({row.sharePct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${
                        row.sharePct > capPct + 0.5 ? 'bg-amber-400' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, row.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* 2. Travel Period Allocation */}
        <section className="bg-[#0F0F12] p-5">
          <h2 className="text-sm font-semibold text-zinc-100">Travel Window Distribution</h2>
          <div className="mt-3.5 space-y-2">
            {periodBreakdown.length === 0 ? (
              <p className="text-xs text-zinc-500">No active travel windows committed.</p>
            ) : (
              periodBreakdown.map((row) => (
                <div
                  key={row.period}
                  className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#16161A] px-3 py-2 text-xs tabular-nums"
                >
                  <div>
                    <p className="font-medium text-zinc-200">{row.period}</p>
                    <p className="text-[10px] text-zinc-500">{row.count} committed blocks</p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="text-zinc-100">{formatCurrency(row.capital)}</p>
                    <p className="text-[10px] text-emerald-400">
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
      <section className="rounded-lg border border-white/[0.08] bg-[#0F0F12] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Highest Agent Booking Requests & Supplier Feed Cadence
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Demand forecast (<span className="font-mono text-zinc-200">WAPE {data.ml_model_wape_pct ?? 11.2}%</span>) ranks hotel/flight allotment burn velocity so fast-selling blocks poll supplier APIs every 5m with early pre-buy alerts while cold blocks sweep weekly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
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
                className={`btn-tactile rounded border px-2.5 py-1 text-xs font-medium ${
                  leaderboardMode === mode
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-white/[0.08] bg-[#16161A] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(['HOT_FAST_BURN', 'WARM_STEADY', 'SLOW_BATCH', 'COLD_DORMANT'] as const).map(
            (tier) => {
              const meta = VELOCITY_TIER_META[tier];
              return (
                <div
                  key={tier}
                  className="rounded-md border border-white/[0.06] bg-[#16161A] px-3 py-2 text-xs tabular-nums"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">{meta.label}</span>
                    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${meta.classes}`}>
                      {meta.syncLabel}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-lg font-semibold text-zinc-100">
                    {syncDistribution[tier]} SKUs
                  </p>
                </div>
              );
            },
          )}
        </div>

        <div className="mt-4 space-y-1.5">
          {rankedLeaderboard.length === 0 ? (
            <p className="text-xs text-zinc-500">No SKUs in selected velocity segment.</p>
          ) : (
            rankedLeaderboard.map((item) => {
              const meta = VELOCITY_TIER_META[item.velocity_tier];
              const barWidth = Math.max(4, Math.min(100, item.order_request_pressure_score));
              return (
                <button
                  key={item.sku_id}
                  type="button"
                  onClick={() => onSelectSku?.(item.sku_id)}
                  className="btn-tactile block w-full rounded-md border border-white/[0.06] bg-[#16161A] px-3 py-2 text-left transition-colors hover:border-white/[0.14]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-zinc-500">{item.sku_id}</span>
                      <span className="truncate font-medium text-zinc-100">{item.name}</span>
                      <span className="hidden text-[11px] text-zinc-500 sm:inline">
                        ({item.destination})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                      <span className="text-zinc-300">
                        {formatInteger(item.search_volume)} req · {item.ml_daily_burn_rate.toFixed(1)} u/d
                      </span>
                      <span className="text-zinc-400">{item.days_of_supply.toFixed(0)}d supply</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] ${meta.classes}`}>
                        {meta.syncLabel}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full ${meta.barClass}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-[10px] text-zinc-400 tabular-nums">
                      {item.order_request_pressure_score.toFixed(0)} idx
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] lg:grid-cols-2">
      {/* 3. Benchmark vs Naive Greedy */}
      <section className="bg-[#0F0F12] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            MILP Solver vs. Naive Greedy Baseline
          </h2>
          <span className="font-mono text-xs text-blue-300 tabular-nums">
            Shadow: ${data.shadow_price_per_1k.toFixed(0)}/$1K
          </span>
        </div>

        {milp && naive ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-emerald-500/30 bg-[#16161A] p-3.5 text-xs tabular-nums">
              <p className="font-semibold text-emerald-400">TBO Forward MILP</p>
              <p className="mt-2 font-mono text-lg font-semibold text-zinc-100">
                {formatCurrency(milp.expected_profit)}
              </p>
              <p className="mt-1 text-zinc-400">
                ROI {milp.expected_roi_pct.toFixed(1)}% · Capital{' '}
                {formatCurrency(milp.total_allocated)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                Spoilage: {formatCurrency(milp.spoilage_write_off)} · Mirage waste:{' '}
                {formatCurrency(milp.mirage_wasted_capital)}
              </p>
            </div>

            <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-3.5 text-xs tabular-nums">
              <p className="font-semibold text-zinc-400">Naive Greedy Baseline</p>
              <p className="mt-2 font-mono text-lg font-semibold text-zinc-300">
                {formatCurrency(naive.expected_profit)}
              </p>
              <p className="mt-1 text-zinc-400">
                ROI {naive.expected_roi_pct.toFixed(1)}% · Capital{' '}
                {formatCurrency(naive.total_allocated)}
              </p>
              <p className="mt-1 text-[11px] text-red-400">
                Spoilage: {formatCurrency(naive.spoilage_write_off)} · Mirage waste:{' '}
                {formatCurrency(naive.mirage_wasted_capital)}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-zinc-500">Benchmark telemetry unavailable.</p>
        )}
      </section>

      {/* 4. Industry Failure-Mode Prevention & L2B Audit */}
      <section className="bg-[#0F0F12] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            Failure-Mode Prevention & L2B Audit
          </h2>
          <span className="font-mono text-xs text-emerald-400 tabular-nums">
            Avg Overbook Offset +{guardSummary.avgOverbookPct.toFixed(1)}%
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs tabular-nums">
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Mirage Capital Saved</p>
            <p className="mt-1 font-mono text-xl font-semibold text-amber-400">
              {formatCurrency(data.mirage_capital_saved_usd)}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              {l2bSummary.mirage} L2B friction traps blocked
            </p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Buffer Hoarding Avoided</p>
            <p className="mt-1 font-mono text-xl font-semibold text-emerald-400">
              {formatCurrency(data.buffer_hoarding_avoided_usd)}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              {guardSummary.zVolatileCount} Z-class / unhedged lots curbed
            </p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Ring-Fenced Flex Wash</p>
            <p className="mt-1 font-mono text-base font-semibold text-zinc-100">
              {formatCurrency(guardSummary.flexWashCap)}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              Firm locked: {formatCurrency(guardSummary.firmCap)}
            </p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Shortage vs. Distress</p>
            <p className="mt-1 font-mono text-base font-semibold text-zinc-200">
              {l2bSummary.shortage} shortage · {l2bSummary.distress} distress
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              {l2bSummary.stable} stable conversion SKUs
            </p>
          </div>
        </div>
      </section>
    </div>
    </div>
  );
}
