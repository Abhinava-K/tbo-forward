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

  const utilizationPct = Math.max(0, Math.min(100, data.budget_utilization_pct));

  return (
    <section
      aria-label="Portfolio Key Metrics"
      className="grid grid-cols-1 divide-y divide-[var(--border-main)] border-y border-[var(--border-main)] bg-transparent sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
    >
      <div className="px-4 py-4 first:pl-1">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
          Committed Capital
        </p>
        <div className="mt-2.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-hero)]">
            {formatCurrency(data.total_allocated)}
          </span>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            {data.budget_utilization_pct.toFixed(1)}% used
          </span>
        </div>
        <div className="mt-3 h-[2px] w-full overflow-hidden bg-[var(--border-main)]">
          <div
            className="h-full bg-[var(--accent-solid)] transition-all duration-300"
            style={{ width: `${utilizationPct}%` }}
          />
        </div>
        <p className="mt-2.5 text-[11px] text-[var(--text-faint)] tabular-nums">
          Cash reserve {formatCurrency(data.unallocated_cash)}
        </p>
      </div>

      <div className="px-5 py-4">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
          Expected Net Profit
        </p>
        <div className="mt-2.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-[var(--accent-text)]">
            {formatCurrency(data.expected_portfolio_profit)}
          </span>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            {data.portfolio_roi_pct.toFixed(1)}% ROI
          </span>
        </div>
        <p className="mt-3.5 text-[11px] text-[var(--text-faint)] tabular-nums">
          {profitLift > 0
            ? `+${formatCurrency(profitLift)} over greedy baseline`
            : `Shadow yield $${data.shadow_price_per_1k.toFixed(0)}/$1K`}
        </p>
      </div>

      <div className="px-5 py-4">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
          Unsold Spoilage VaR
        </p>
        <div className="mt-2.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-hero)]">
            {formatCurrency(data.total_value_at_risk)}
          </span>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            {distressCount} {distressCount === 1 ? 'distress lot' : 'distress lots'}
          </span>
        </div>
        <p className="mt-3.5 text-[11px] text-[var(--text-faint)]">
          CVaR-adjusted unsold write-off exposure
        </p>
      </div>

      <div className="px-5 py-4 last:pr-1">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
          Recovered Demand
        </p>
        <div className="mt-2.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-hero)]">
            +{formatInteger(data.recovered_stockout_units)}
          </span>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            +{data.backtest_alpha_pct.toFixed(1)}% alpha
          </span>
        </div>
        <p className="mt-3.5 text-[11px] text-[var(--text-faint)] tabular-nums">
          {formatInteger(data.total_bookable_units)} bookable units total
        </p>
      </div>
    </section>
  );
}
