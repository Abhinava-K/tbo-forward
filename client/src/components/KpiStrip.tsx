import {
  AlertTriangle,
  DollarSign,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { OptimizationResponse } from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';

interface KpiStripProps {
  data: OptimizationResponse;
}

export function KpiStrip({ data }: KpiStripProps) {
  const distressCount = data.allocations.filter((a) => a.is_distress_risk).length;
  const benchmarkMilp = data.benchmark?.tbo_meridian_milp;
  const benchmarkNaive = data.benchmark?.naive_greedy_baseline;
  const hasBenchmarkAlpha =
    benchmarkMilp !== undefined &&
    benchmarkNaive !== undefined &&
    benchmarkNaive.expected_profit > 0;
  const profitLift = hasBenchmarkAlpha
    ? benchmarkMilp.expected_profit - benchmarkNaive.expected_profit
    : 0;

  return (
    <section
      aria-label="Portfolio Key Metrics"
      className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="bg-[#0F0F12] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Committed Capital</span>
          <DollarSign className="h-3.5 w-3.5 text-zinc-500" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
            {formatCurrency(data.total_allocated)}
          </span>
          <span className="font-mono text-xs font-medium text-emerald-400 tabular-nums">
            {data.budget_utilization_pct.toFixed(1)}% deployed
          </span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, data.budget_utilization_pct))}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">
          Cash reserve: {formatCurrency(data.unallocated_cash)}
        </p>
      </div>

      <div className="bg-[#0F0F12] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Expected Net Profit</span>
          <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-emerald-400 tabular-nums">
            {formatCurrency(data.expected_portfolio_profit)}
          </span>
          <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-xs font-medium text-emerald-300 tabular-nums">
            {data.portfolio_roi_pct.toFixed(1)}% ROI
          </span>
        </div>
        <p className="mt-3 text-[11px] text-zinc-400 tabular-nums">
          {profitLift > 0
            ? `+${formatCurrency(profitLift)} over greedy baseline`
            : `Shadow price: $${data.shadow_price_per_1k.toFixed(0)} per $1K`}
        </p>
      </div>

      <div className="bg-[#0F0F12] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Unsold Spoilage VaR</span>
          <AlertTriangle
            className={`h-3.5 w-3.5 ${distressCount > 0 ? 'text-amber-400' : 'text-zinc-500'}`}
          />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
            {formatCurrency(data.total_value_at_risk)}
          </span>
          <span
            className={`font-mono text-xs font-medium tabular-nums ${
              distressCount > 0 ? 'text-amber-400' : 'text-zinc-400'
            }`}
          >
            {distressCount} distress {distressCount === 1 ? 'lot' : 'lots'}
          </span>
        </div>
        <p className="mt-3 text-[11px] text-zinc-500">
          CVaR-adjusted unsold write-off exposure
        </p>
      </div>

      <div className="bg-[#0F0F12] p-4">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
          <span>Recovered Demand</span>
          <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
            +{formatInteger(data.recovered_stockout_units)} units
          </span>
          <span className="font-mono text-xs font-medium text-blue-300 tabular-nums">
            +{data.backtest_alpha_pct.toFixed(1)}% alpha
          </span>
        </div>
        <p className="mt-3 text-[11px] text-zinc-500 tabular-nums">
          {formatInteger(data.total_bookable_units)} bookable units across portfolio
        </p>
      </div>
    </section>
  );
}
