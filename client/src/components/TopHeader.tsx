import { Download, RefreshCw, Unlock } from 'lucide-react';
import type { ActiveStep, OptimizationRequest } from '../types';

interface TopHeaderProps {
  activeStep: ActiveStep;
  datasetName: string;
  isComputing: boolean;
  lockedCount: number;
  hasData: boolean;
  onUnlockAll: () => void;
  onApplyPreset: (preset: 'base' | 'surge' | 'stress') => void;
  onExportCsv: () => void;
  onOpenLineage: () => void;
  onOpenSupplierModal: () => void;
  params: OptimizationRequest;
}

const STEP_LABELS: Record<ActiveStep, string> = {
  data: 'Data & Signals Ingestion',
  radar: 'Decision Radar & Capital Allocation',
  analytics: 'Risk Analytics & Benchmarks',
};

function inferScenarioValue(params: OptimizationRequest): 'base' | 'surge' | 'stress' | 'custom' {
  if (
    params.budget === 500000 &&
    params.risk_aversion === 0.35 &&
    params.cancellation_shock === 0 &&
    params.supplier_cost_shock === 0
  ) {
    return 'base';
  }
  if (
    params.budget === 750000 &&
    params.risk_aversion === 0.25 &&
    params.cancellation_shock === 0 &&
    params.supplier_cost_shock === 0
  ) {
    return 'surge';
  }
  if (
    params.budget === 400000 &&
    params.risk_aversion === 0.55 &&
    params.cancellation_shock === 0.1 &&
    params.supplier_cost_shock === 0.05
  ) {
    return 'stress';
  }
  return 'custom';
}

export function TopHeader({
  activeStep,
  datasetName,
  isComputing,
  lockedCount,
  hasData,
  onUnlockAll,
  onApplyPreset,
  onExportCsv,
  onOpenLineage,
  onOpenSupplierModal,
  params,
}: TopHeaderProps) {
  const scenarioValue = inferScenarioValue(params);

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0F0F12] px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
            <span className="truncate">{STEP_LABELS[activeStep]}</span>
            <span className="text-zinc-700">/</span>
            <span className="hidden truncate text-zinc-500 sm:inline">{datasetName}</span>
          </div>
        </div>
        {isComputing && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
          >
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>Solving</span>
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenLineage}
          className="btn-tactile rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 md:hidden"
        >
          Sources
        </button>
        <button
          type="button"
          onClick={onOpenSupplierModal}
          className="btn-tactile rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 md:hidden"
        >
          API
        </button>

        {lockedCount > 0 && (
          <button
            type="button"
            onClick={onUnlockAll}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20 tabular-nums"
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>Unlock ({lockedCount})</span>
          </button>
        )}

        <label className="sr-only" htmlFor="scenario-preset-select">
          Scenario Preset
        </label>
        <select
          id="scenario-preset-select"
          value={scenarioValue}
          onChange={(e) => {
            const val = e.target.value;
            if (val === 'base' || val === 'surge' || val === 'stress') {
              onApplyPreset(val);
            }
          }}
          className="rounded-md border border-white/[0.08] bg-[#16161A] px-2.5 py-1.5 text-base font-medium text-zinc-200 focus:border-emerald-500/50 focus:outline-none sm:text-xs"
        >
          {scenarioValue === 'custom' && <option value="custom">Custom Policy</option>}
          <option value="base">Base Case ($500K)</option>
          <option value="surge">Demand Surge ($750K)</option>
          <option value="stress">Cancellation Stress (+10%)</option>
        </select>

        <button
          type="button"
          onClick={onOpenSupplierModal}
          disabled={!hasData}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Executive POs</span>
        </button>
        <button
          type="button"
          onClick={onExportCsv}
          disabled={!hasData}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#16161A] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>CSV</span>
        </button>
      </div>
    </header>
  );
}
