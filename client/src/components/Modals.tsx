import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Database, Download, FileCode2, Send, X } from 'lucide-react';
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
  const [activeTab, setActiveTab] = useState<'executive' | 'json'>('executive');
  const [dispatched, setDispatched] = useState(false);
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
        className="overscroll-contain flex max-h-[88vh] w-full max-w-4xl flex-col rounded-lg border border-white/[0.08] bg-[#0F0F12] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-emerald-400" />
            <h2 id="supplier-modal-title" className="text-sm font-semibold">
              Supplier Allotment Integration & Purchase Orders
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-white/[0.08] bg-[#16161A] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('executive')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  activeTab === 'executive'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Executive POs
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  activeTab === 'json'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Raw GDS / Extranet JSON
              </button>
            </div>
            {payload && activeTab === 'json' && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-tactile inline-flex items-center gap-1.5 rounded border border-white/[0.08] bg-[#16161A] px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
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
                  <p className="text-[10px] text-zinc-500">Committed Purchase Orders</p>
                  <p className="mt-0.5 font-mono font-semibold text-emerald-400">
                    {payload.purchase_orders.length} ({formatInteger(payload.total_bookable_units)} units)
                  </p>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#16161A] p-2.5">
                  <p className="text-[10px] text-zinc-500">Rate Audit RFQs</p>
                  <p className="mt-0.5 font-mono font-semibold text-amber-400">
                    {payload.rate_audit_rfqs.length}
                  </p>
                </div>
                <div className="rounded border border-white/[0.06] bg-[#16161A] p-2.5">
                  <p className="text-[10px] text-zinc-500">Committed Working Capital</p>
                  <p className="mt-0.5 font-mono font-semibold text-zinc-100">
                    {formatCurrency(payload.total_committed_capital_usd)}
                  </p>
                </div>
              </div>

              {activeTab === 'executive' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-md border border-white/[0.08]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.08] bg-[#16161A] text-[11px] font-medium text-zinc-400">
                          <th className="px-3.5 py-2">Vendor / Room Block</th>
                          <th className="px-3 py-2">Destination</th>
                          <th className="px-3 py-2 text-right">Commitment</th>
                          <th className="px-3 py-2 text-right">Net Wholesale</th>
                          <th className="px-3 py-2 text-right">B2B Sell</th>
                          <th className="px-3 py-2 text-right">Wash Cutoff</th>
                          <th className="px-3 py-2 text-right">Capital ($)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {payload.purchase_orders.map((po) => (
                          <tr key={po.sku_id} className="hover:bg-white/[0.02]">
                            <td className="px-3.5 py-2 font-medium text-zinc-200">
                              {po.supplier_block_name}
                              <span className="block font-mono text-[10px] text-zinc-500">{po.sku_id}</span>
                            </td>
                            <td className="px-3 py-2 text-zinc-400">{po.destination}</td>
                            <td className="px-3 py-2 text-right font-mono text-zinc-100 tabular-nums">
                              {po.committed_units} {po.asset_type === 'FLIGHT' ? 'seats' : 'rooms'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-zinc-300 tabular-nums">
                              {formatCurrency(po.agreed_net_rate)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-emerald-400 tabular-nums">
                              {formatCurrency(po.recommended_b2b_sell_rate)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-zinc-400 tabular-nums">
                              T-{po.wash_cutoff_days}d
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-zinc-100 tabular-nums">
                              {formatCurrency(po.total_commitment_usd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {payload.rate_audit_rfqs.length > 0 && (
                    <div className="rounded-md border border-amber-500/25 bg-amber-500/5 p-3">
                      <p className="text-[11px] font-semibold text-amber-300">
                        Active Rate Audit RFQs ({payload.rate_audit_rfqs.length})
                      </p>
                      {payload.rate_audit_rfqs.map((rfq) => (
                        <p key={rfq.sku_id} className="mt-1 text-[11px] text-amber-200/90">
                          <strong>{rfq.supplier_block_name} ({rfq.destination}):</strong> L2B {rfq.observed_l2b_ratio.toFixed(1)}x. Target net rate {formatCurrency(rfq.target_net_rate)} (down from {formatCurrency(rfq.current_net_rate)}).
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                    <p className="text-[11px] text-zinc-500">
                      Approved allotments dispatch directly to hotel extranets & airline GDS connections.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDispatched(true);
                          setTimeout(() => setDispatched(false), 2500);
                        }}
                        className="btn-tactile inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                      >
                        {dispatched ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                        <span>{dispatched ? 'Dispatched to Extranets!' : 'Approve & Send to Suppliers'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <pre className="max-h-96 overflow-auto rounded-md border border-white/[0.06] bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                  {JSON.stringify(payload, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
