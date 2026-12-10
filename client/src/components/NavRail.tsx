import type { ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  Compass,
  FileSpreadsheet,
} from 'lucide-react';
import type { ActiveStep } from '../types';

interface NavRailProps {
  activeStep: ActiveStep;
  totalBlocks: number;
  onSelectStep: (step: ActiveStep) => void;
}

interface NavItem {
  id: ActiveStep;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'data', label: 'Data & Signals', icon: FileSpreadsheet },
  { id: 'radar', label: 'Decision Radar', icon: Activity },
  { id: 'discovery', label: 'Hotel Discovery', icon: Compass },
  { id: 'analytics', label: 'Analytics & Export', icon: BarChart3 },
];

export function NavRail({
  activeStep,
  totalBlocks,
  onSelectStep,
}: NavRailProps) {
  return (
    <aside
      aria-label="Primary Workspace Navigation"
      className="flex w-full shrink-0 flex-col justify-between border-b border-[var(--border-main)] bg-[var(--bg-rail)] px-4 py-4 md:w-60 md:border-r md:border-b-0 md:px-4 md:py-5"
    >
      <div>
        <div className="mb-6 flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] text-[11px] font-semibold tracking-tight text-[var(--accent-text)]">
            TF
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold tracking-[-0.02em] text-[var(--text-hero)]">
              TBO Forward
            </p>
          </div>
        </div>

        <p className="mb-2 hidden px-2 text-[10.5px] font-medium text-[var(--text-faint)] md:block">
          Procurement Desk
        </p>

        <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-1 md:gap-1" aria-label="Workflow Stages">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeStep === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectStep(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`btn-tactile flex w-full items-center justify-between gap-2 rounded-[6px] border px-2.5 py-2 text-left transition-colors ${
                  isActive
                    ? 'border-[var(--border-main)] bg-[var(--bg-panel)] font-semibold text-[var(--text-hero)]'
                    : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-hero)]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-faint)]'}`}
                  />
                  <span className="truncate text-[13px]">{item.label}</span>
                </span>
                {item.id === 'radar' && totalBlocks > 0 && (
                  <span className="hidden text-[11px] font-medium text-[var(--text-faint)] tabular-nums md:inline">
                    {totalBlocks}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
