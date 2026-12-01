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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-3">
        <p className="text-[11px] font-medium text-zinc-400">Commit Pre-Buy</p>
        <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
          {counts.commit}
        </p>
      </div>
      <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-3">
        <p className="text-[11px] font-medium text-zinc-400">Rate Audit RFQs</p>
        <p className="mt-1 font-mono text-xl font-semibold text-amber-400 tabular-nums">
          {counts.audit}
        </p>
      </div>
      <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-3">
        <p className="text-[11px] font-medium text-zinc-400">Distress Alerts</p>
        <p className="mt-1 font-mono text-xl font-semibold text-red-400 tabular-nums">
          {counts.distress}
        </p>
      </div>
      <div className="rounded-md border border-white/[0.08] bg-[#16161A] p-3">
        <p className="text-[11px] font-medium text-zinc-400">Hold / Filtered</p>
        <p className="mt-1 font-mono text-xl font-semibold text-zinc-200 tabular-nums">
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
    setUploadState({ status: 'uploading', label: 'Restoring built-in 100-SKU dataset...' });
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
    <div className="space-y-5">
      <div className="rounded-lg border border-white/[0.08] bg-[#0F0F12] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-[-0.02em] text-zinc-100">
              Supplier Allotment & Search Telemetry Ingestion
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
              Upload hotel room blocks or air charter seat allotments alongside historical bookings
              and L2B search telemetry. TBO Forward de-censors stockout bias via Tobit recovery
              before sizing allocations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={TEMPLATE_CSV_URL}
              download="tbo_forward_inventory_template.csv"
              className="btn-tactile inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5 text-zinc-400" />
              <span>Template CSV</span>
            </a>
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={uploadState.status === 'uploading'}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />
              <span>Restore Demo Data</span>
            </button>
            <button
              type="button"
              onClick={onProceedToRadar}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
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
          className={`mt-5 rounded-md border border-dashed p-6 text-center transition-colors ${
            isDragging
              ? 'border-emerald-500/60 bg-emerald-500/5'
              : 'border-white/[0.14] bg-[#16161A]'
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
          <UploadCloud className="mx-auto h-7 w-7 text-zinc-400" />
          <p className="mt-2 text-sm font-medium text-zinc-200">
            Drop supplier contract & demand CSV here
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Supports up to 500 SKUs (2 MB max). Duplicate SKU IDs and malformed rows are rejected
            server-side.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadState.status === 'uploading'}
            className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] bg-[#0F0F12] px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            <span>Choose CSV File</span>
          </button>

          {uploadState.status === 'uploading' && (
            <p className="mt-3 text-xs text-zinc-400" role="status">
              {uploadState.label}
            </p>
          )}
          {uploadState.status === 'success' && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400"
              role="status"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{uploadState.message}</span>
            </p>
          )}
          {uploadState.status === 'error' && (
            <p
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-400"
              role="alert"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{uploadState.message}</span>
            </p>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-white/[0.08] bg-[#0F0F12] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Active Portfolio Census</h2>
            <p className="text-xs text-zinc-500">
              Dataset: <span className="text-zinc-300">{data.dataset_name}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 tabular-nums">
            <span>
              SKUs:{' '}
              <strong className="font-mono text-zinc-200">{data.allocations.length}</strong>
            </span>
            <span>
              Searches:{' '}
              <strong className="font-mono text-zinc-200">
                {formatInteger(data.total_search_volume)}
              </strong>
            </span>
            <span>
              Historical Bookings:{' '}
              <strong className="font-mono text-zinc-200">
                {formatInteger(data.total_historical_bookings)}
              </strong>
            </span>
            <span>
              Policy Budget:{' '}
              <strong className="font-mono text-zinc-200">
                {formatCurrency(data.input_budget)}
              </strong>
            </span>
          </div>
        </div>
        <SignalBreakdown allocations={data.allocations} />

        {/* Ingested Telemetry & External Catalysts Preview */}
        <div className="mt-6 border-t border-white/[0.06] pt-4">
          <h3 className="mb-2.5 text-xs font-semibold text-zinc-300">
            Ingested Signals, Sold-Out Baselines & Market Catalysts
          </h3>
          <div className="overflow-x-auto rounded-md border border-white/[0.08]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#16161A] text-[11px] font-medium text-zinc-400">
                  <th className="px-3 py-2">Block / SKU</th>
                  <th className="px-3 py-2">Travel Window</th>
                  <th className="px-3 py-2 text-right">Historical Bookings</th>
                  <th className="px-3 py-2 text-right">Search Traffic</th>
                  <th className="px-3 py-2 text-right">Observed L2B</th>
                  <th className="px-3 py-2 text-right">Lost Demand</th>
                  <th className="px-3 py-2">External Market Catalyst</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {data.allocations.map((item) => (
                  <tr key={item.sku_id} className="hover:bg-white/[0.02]">
                    <td className="px-3 py-2">
                      <span className="font-medium text-zinc-200">{item.name}</span>
                      <span className="block font-mono text-[10px] text-zinc-500">
                        {item.sku_id} · {item.destination} ({item.asset_type === 'FLIGHT' ? 'Flight' : 'Hotel'})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-zinc-400">{item.travel_window}</td>
                    <td className="px-3 py-2 text-right font-mono text-zinc-200">
                      {formatInteger(item.historical_bookings)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-zinc-200">
                      {formatInteger(item.search_volume)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-zinc-300">
                      {item.l2b_ratio.toFixed(1)}x
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-400">
                      {item.lost_demand_searches > 0 ? `+${item.lost_demand_searches} Tobit` : 'None'}
                    </td>
                    <td className="px-3 py-2 text-zinc-300">
                      <span className="text-zinc-200">{item.external_signal}</span>
                      <span className="block text-[10px] text-zinc-500">
                        Category: {item.external_signal_category}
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
