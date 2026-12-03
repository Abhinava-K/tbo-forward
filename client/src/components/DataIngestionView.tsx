import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import { resetInventory, TEMPLATE_CSV_URL, uploadInventoryCsv } from '../api/tboApi';
import type { AllocationLineItem, OptimizationResponse } from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';

interface DataIngestionViewProps {
  data: OptimizationResponse;
  onDatasetChanged: () => void;
  onProceedToRadar: () => void;
}

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; label: string }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

const MAX_CLIENT_CSV_BYTES = 2_000_000;

function SignalBreakdown({ allocations }: { allocations: AllocationLineItem[] }) {
  const counts = {
    commit: allocations.filter((a) => a.action_signal === 'COMMIT_PRE_BUY').length,
    audit: allocations.filter((a) => a.action_signal === 'SUPPLIER_RATE_AUDIT').length,
    distress: allocations.filter((a) => a.action_signal === 'DISTRESS_LIQUIDATION_ALERT').length,
    hold: allocations.filter(
      (a) => a.action_signal === 'HOLD_MONITOR' || a.action_signal === 'UNPROFITABLE_RISK',
    ).length,
  };

  return (
    <div className="grid grid-cols-2 divide-x divide-[var(--border-main)] rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] sm:grid-cols-4">
      <div className="p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
          Commit Pre-Buy
        </p>
        <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-[var(--accent-text)] tabular-nums">
          {counts.commit}
        </p>
      </div>
      <div className="p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
          Rate Audit RFQs
        </p>
        <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-[var(--text-hero)] tabular-nums">
          {counts.audit}
        </p>
      </div>
      <div className="p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
          Distress Alerts
        </p>
        <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-[var(--danger-text)] tabular-nums">
          {counts.distress}
        </p>
      </div>
      <div className="p-4">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
          Hold / Filtered
        </p>
        <p className="mt-1.5 text-[28px] font-semibold tracking-[-0.03em] text-[var(--text-faint)] tabular-nums">
          {counts.hold}
        </p>
      </div>
    </div>
  );
}

export function DataIngestionView({
  data,
  onDatasetChanged,
  onProceedToRadar,
}: DataIngestionViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadState, setUploadState] = useState<UploadState>({ status: 'idle' });
  const [isDragging, setIsDragging] = useState(false);

  const handleProcessFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setUploadState({ status: 'error', message: 'Select a valid .csv file.' });
      return;
    }
    if (file.size > MAX_CLIENT_CSV_BYTES) {
      setUploadState({ status: 'error', message: 'CSV exceeds 2 MB safety limit.' });
      return;
    }

    setUploadState({ status: 'uploading', label: `Ingesting ${file.name}...` });
    try {
      const content = await file.text();
      const result = await uploadInventoryCsv(content, file.name);
      setUploadState({
        status: 'success',
        message: `Loaded ${result.count} SKUs from ${result.dataset_name}.`,
      });
      onDatasetChanged();
    } catch (err) {
      setUploadState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to parse CSV payload.',
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleProcessFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleProcessFile(file);
    }
  };

  const handleReset = async () => {
    setUploadState({ status: 'uploading', label: 'Restoring built-in benchmark dataset...' });
    try {
      const res = await resetInventory();
      setUploadState({
        status: 'success',
        message: `Restored ${res.count} SKUs (${res.dataset_name}).`,
      });
      onDatasetChanged();
    } catch (err) {
      setUploadState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Failed to reset dataset.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.03em] text-[var(--text-hero)] sm:text-2xl">
              Supplier Allotment Ingestion
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">
              Upload hotel room blocks or air charter seat allotments alongside historical bookings
              and L2B search telemetry. TBO Forward de-censors stockout bias via Tobit recovery
              before sizing allocations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={TEMPLATE_CSV_URL}
              download="tbo_forward_inventory_template.csv"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Template CSV</span>
            </a>
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={uploadState.status === 'uploading'}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Restore Demo Data</span>
            </button>
            <button
              type="button"
              onClick={onProceedToRadar}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)]"
            >
              <span>Open Decision Radar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 rounded-[6px] border border-dashed p-6 text-center transition-colors ${
            isDragging
              ? 'border-[var(--accent-solid)] bg-[var(--accent-pill-bg)]'
              : 'border-[var(--border-main)] bg-[var(--bg-subtle)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
            id="csv-upload-input"
          />
          <UploadCloud className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
          <p className="mt-2 text-sm font-medium text-[var(--text-hero)]">
            Drop supplier contract & demand CSV here
          </p>
          <p className="mt-1 text-xs text-[var(--text-faint)]">
            Supports up to 500 SKUs (2 MB max). Duplicate SKU IDs and malformed rows are rejected
            server-side.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadState.status === 'uploading'}
            className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-hero)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>Choose CSV File</span>
          </button>

          {uploadState.status === 'uploading' && (
            <p className="mt-3 text-xs text-[var(--text-muted)]" role="status">
              {uploadState.label}
            </p>
          )}
          {uploadState.status === 'success' && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)]"
              role="status"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{uploadState.message}</span>
            </p>
          )}
          {uploadState.status === 'error' && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--danger-text)]"
              role="alert"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{uploadState.message}</span>
            </p>
          )}
        </div>
      </div>

      <div className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
              Active Portfolio Census
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Dataset <span className="font-medium text-[var(--text-hero)]">{data.dataset_name}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              SKUs{' '}
              <strong className="text-[13.5px] font-semibold text-[var(--text-hero)]">
                {data.allocations.length}
              </strong>
            </span>
            <span>
              Searches{' '}
              <strong className="text-[13.5px] font-semibold text-[var(--text-hero)]">
                {formatInteger(data.total_search_volume)}
              </strong>
            </span>
            <span>
              Bookings{' '}
              <strong className="text-[13.5px] font-semibold text-[var(--text-hero)]">
                {formatInteger(data.total_historical_bookings)}
              </strong>
            </span>
            <span>
              Budget{' '}
              <strong className="text-[13.5px] font-semibold text-[var(--text-hero)]">
                {formatCurrency(data.input_budget)}
              </strong>
            </span>
          </div>
        </div>
        <SignalBreakdown allocations={data.allocations} />

        {/* Ingested Telemetry & External Catalysts Preview */}
        <div className="mt-6 border-t border-[var(--border-soft)] pt-5">
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-faint)]">
            Ingested Signals, Sold-Out Baselines & Market Catalysts
          </h3>
          <div className="overflow-x-auto rounded-[6px] border border-[var(--border-main)]">
            <table className="w-full border-collapse text-left tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-subtle)] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  <th className="px-4 py-2.5">Block / SKU</th>
                  <th className="px-3 py-2.5">Travel Window</th>
                  <th className="px-3 py-2.5 text-right">Bookings</th>
                  <th className="px-3 py-2.5 text-right">Searches</th>
                  <th className="px-3 py-2.5 text-right">L2B</th>
                  <th className="px-3 py-2.5 text-right">Lost Demand</th>
                  <th className="px-4 py-2.5">External Market Catalyst</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {data.allocations.map((item) => (
                  <tr key={item.sku_id} className="hover:bg-[var(--bg-subtle)]">
                    <td className="px-4 py-3">
                      <span className="block text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--text-hero)]">
                        {item.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[var(--text-faint)]">
                        <span className="font-mono uppercase">{item.sku_id}</span> · {item.destination} · {item.star_or_cabin}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12px] text-[var(--text-muted)]">{item.travel_window}</td>
                    <td className="px-3 py-3 text-right text-[12.5px] font-medium text-[var(--text-body)]">
                      {formatInteger(item.historical_bookings)}
                    </td>
                    <td className="px-3 py-3 text-right text-[14px] font-semibold text-[var(--text-hero)]">
                      {formatInteger(item.search_volume)}
                    </td>
                    <td className="px-3 py-3 text-right text-[12px] text-[var(--text-muted)]">
                      {item.l2b_ratio.toFixed(1)}x
                    </td>
                    <td
                      className={`px-3 py-3 text-right text-[13.5px] font-semibold ${
                        item.lost_demand_searches > 0 ? 'text-[var(--accent-text)]' : 'text-[var(--text-faint)]'
                      }`}
                    >
                      {item.lost_demand_searches > 0 ? `+${item.lost_demand_searches}` : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="block text-[12.5px] text-[var(--text-body)]">
                        {item.external_signal}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] uppercase tracking-[0.04em] text-[var(--text-faint)]">
                        {item.external_signal_category}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
