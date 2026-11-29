import { useMemo } from 'react';
import type { OptimizationResponse } from '../types';
import { formatCurrency } from '../utils/formatters';

interface AnalyticsViewProps {
  data: OptimizationResponse;
  maxDestinationCap: number;
}

export function AnalyticsView({ data, maxDestinationCap }: AnalyticsViewProps) {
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

  const milp = data.benchmark?.tbo_meridian_milp;
  const naive = data.benchmark?.naive_greedy_baseline;
  const capPct = maxDestinationCap * 100;

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] lg:grid-cols-2">
      {/* 1. Destination Concentration Cap */}
      <section className="bg-[#0F0F12] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Destination Capital Exposure</h2>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            Cap: {capPct.toFixed(0)}% max
          </span>
        </div>
        <div className="mt-4 space-y-3">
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
        <div className="mt-4 space-y-2.5">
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

      {/* 4. L2B Regime & Distress Audit */}
      <section className="bg-[#0F0F12] p-5">
        <h2 className="text-sm font-semibold text-zinc-100">L2B Regime & Distress Audit</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs tabular-nums">
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">True Supply Shortage</p>
            <p className="mt-1 font-mono text-xl font-semibold text-emerald-400">
              {l2bSummary.shortage}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">High L2B + tight physical stock</p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Price Friction Mirage</p>
            <p className="mt-1 font-mono text-xl font-semibold text-amber-400">
              {l2bSummary.mirage}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">Routed to supplier rate RFQs</p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Stable Conversion</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-200">
              {l2bSummary.stable}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">Healthy organic pacing</p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="text-zinc-400">Distress Watchlist</p>
            <p className="mt-1 font-mono text-xl font-semibold text-red-400">
              {l2bSummary.distress}
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">Under-paced inside wash cutoff</p>
          </div>
        </div>
      </section>
    </div>
  );
}
