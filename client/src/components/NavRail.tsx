import type { ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Database,
  FileCode2,
  FileSpreadsheet,
} from 'lucide-react';
import type { ActiveStep } from '../types';

interface NavRailProps {
  activeStep: ActiveStep;
  datasetName: string;
  lockedCount: number;
  onSelectStep: (step: ActiveStep) => void;
  onOpenLineage: () => void;
  onOpenSupplierModal: () => void;
}

interface NavItem {
  id: ActiveStep;
  label: string;
  subtitle: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'data', label: 'Data & Signals', subtitle: 'CSV Ingestion', icon: FileSpreadsheet },
  { id: 'radar', label: 'Decision Radar', subtitle: 'MILP Workspace', icon: Activity },
  { id: 'analytics', label: 'Analytics & Export', subtitle: 'Risk & Benchmarks', icon: BarChart3 },
];

export function NavRail({
  activeStep,
  datasetName,
  lockedCount,
  onSelectStep,
  onOpenLineage,
  onOpenSupplierModal,
}: NavRailProps) {
  return (
    <aside
      aria-label="Primary Workspace Navigation"
      className="flex w-full shrink-0 flex-col justify-between border-b border-white/[0.08] bg-[#0F0F12] px-4 py-4 md:w-60 md:border-r md:border-b-0 md:px-4 md:py-5"
    >
      <div>
        <div className="mb-6 flex items-center gap-3 px-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold tracking-tight text-emerald-400">
            TF
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-[-0.02em] text-zinc-100">
              TBO Forward
            </p>
            <p className="truncate text-[11px] font-medium text-zinc-500" title={datasetName}>
              {datasetName}
            </p>
          </div>
        </div>

        <nav className="grid grid-cols-3 gap-1.5 md:grid-cols-1 md:gap-1" aria-label="Workflow Stages">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectStep(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`btn-tactile flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors ${
                  isActive
                    ? 'border-white/[0.12] bg-[#16161A] text-zinc-100'
                    : 'border-transparent text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-zinc-500'}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{item.label}</span>
                  <span className="hidden truncate text-[10px] text-zinc-500 md:block">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 hidden border-t border-white/[0.06] pt-4 md:block">
          <p className="mb-1.5 px-2.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Integrations
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={onOpenLineage}
              className="btn-tactile flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.03] hover:text-zinc-200"
            >
              <Database className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span>Data Sources</span>
            </button>
            <button
              type="button"
              onClick={onOpenSupplierModal}
              className="btn-tactile flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.03] hover:text-zinc-200"
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <span>Supplier API</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom-left workspace utility & integration quick links on mobile */}
      <div className="mt-4 hidden border-t border-white/[0.08] pt-3 md:block">
        <div className="flex items-center justify-between rounded-md border border-white/[0.06] bg-[#16161A] px-2.5 py-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border border-white/[0.1] bg-zinc-800 text-[11px] font-semibold text-zinc-200">
              VP
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-200">TBO Yield & Procurement</p>
              <p className="flex items-center gap-1 text-[10px] text-zinc-500 tabular-nums">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                {lockedCount > 0 ? `${lockedCount} lots locked` : 'MILP + Tobit Live'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
