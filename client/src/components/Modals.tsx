import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Database, FileCode2, X } from 'lucide-react';
import type { AsyncState, SupplierIntegrationPayload } from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';

interface DataLineageModalProps {
  datasetName: string;
  skuCount: number;
  onClose: () => void;
}

export function DataLineageModal({ datasetName, skuCount, onClose }: DataLineageModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lineage-modal-title"
      onClick={onClose}
    >
      <div
        className="overscroll-contain w-full max-w-lg rounded-lg border border-white/[0.08] bg-[#0F0F12] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <h2 id="lineage-modal-title" className="text-sm font-semibold">
              Data Lineage & Solver Guarantees
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close data sources dialog"
            className="btn-tactile rounded border border-white/[0.08] bg-[#16161A] p-1 text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 p-5 text-xs leading-relaxed text-zinc-300">
          <p>
            Active Dataset: <strong className="text-zinc-100">{datasetName}</strong> ({skuCount}{' '}
            SKUs loaded in memory).
          </p>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="font-semibold text-zinc-100">1. Tobit Demand De-Censoring</p>
            <p className="mt-1 text-zinc-400">
              Recovers stockout-censored bookings by combining search intent, conversion baseline,
              and seasonal trend multipliers without inflating mirage spikes.
            </p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="font-semibold text-zinc-100">2. Mixed-Integer Capital Allocation</p>
            <p className="mt-1 text-zinc-400">
              Optimizes unit commitments subject to working-capital limits, destination
              concentration caps, travel window caps, supplier MOQs, and CVaR spoilage penalties.
            </p>
          </div>
          <div className="rounded-md border border-white/[0.06] bg-[#16161A] p-3">
            <p className="font-semibold text-zinc-100">3. Deterministic Benchmark Baseline</p>
            <p className="mt-1 text-zinc-400">
              Every solve computes a naive greedy baseline side-by-side so capital alpha and
              avoided spoilage are auditable per run.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SupplierPayloadModalProps {
  state: AsyncState<SupplierIntegrationPayload>;
  onClose: () => void;
}

export function SupplierPayloadModal({ state, onClose }: SupplierPayloadModalProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const payload = state.status === 'success' ? state.data : undefined;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context; ignore silently
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supplier-modal-title"
      onClick={onClose}
    >
      <div
        className="overscroll-contain flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-white/[0.08] bg-[#0F0F12] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-blue-400" />
            <h2 id="supplier-modal-title" className="text-sm font-semibold">
              Supplier Integration JSON Dispatch
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {payload && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-tactile inline-flex items-center gap-1.5 rounded border border-white/[0.08] bg-[#16161A] px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy JSON'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close supplier payload dialog"
              className="btn-tactile rounded border border-white/[0.08] bg-[#16161A] p-1 text-zinc-400 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {state.status === 'loading' && (
            <p className="text-zinc-400">Generating supplier purchase order dispatch...</p>
          )}
          {state.status === 'error' && (
            <p className="text-red-400">{state.message}</p>
          )}
          {payload && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                <div className="rounded border border-white/[0.06] bg-[#16161A] p-2.5">
                  <p className="text-[10px] text-zinc-500">Purchase Orders</p>
                  <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                    {payload.purchase_orders.length} ({formatInteger(payload.total_bookable_units)}u)
                  </p>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#16161A] p-2.5">
                  <p className="text-[10px] text-zinc-500">Rate Audit RFQs</p>
                  <p className="mt-0.5 font-mono font-semibold text-amber-400">
                    {payload.rate_audit_rfqs.length}
                  </p>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#16161A] p-2.5">
                  <p className="text-[10px] text-zinc-500">Committed Capital</p>
                  <p className="mt-0.5 font-mono font-semibold text-zinc-100">
                    {formatCurrency(payload.total_committed_capital_usd)}
                  </p>
                </div>
              </div>

              <pre className="max-h-96 overflow-auto rounded-md border border-white/[0.06] bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {JSON.stringify(payload, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
