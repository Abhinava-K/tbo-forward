import { useEffect, useRef, useState } from 'react';
import { Check, Copy, FileCode2, Send, X } from 'lucide-react';
import type { AsyncState, SupplierIntegrationPayload } from '../types';
import { formatCurrency, formatInteger } from '../utils/formatters';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supplier-modal-title"
      onClick={onClose}
    >
      <div
        className="overscroll-contain flex max-h-[88vh] w-full max-w-4xl flex-col rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] text-[var(--text-hero)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-main)] bg-[var(--bg-rail)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-[var(--accent-text)]" />
            <h2 id="supplier-modal-title" className="text-sm font-semibold tracking-[-0.015em]">
              Supplier Purchase Orders & Dispatch
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('executive')}
                className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors ${
                  activeTab === 'executive'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-hero)]'
                }`}
              >
                Executive POs
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('json')}
                className={`rounded-[4px] px-2.5 py-1 font-medium transition-colors ${
                  activeTab === 'json'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-hero)]'
                }`}
              >
                Raw GDS / Extranet JSON
              </button>
            </div>
            {payload && activeTab === 'json' && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--text-hero)] hover:bg-[var(--bg-hover)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="btn-tactile rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-1 text-[var(--text-muted)] hover:text-[var(--text-hero)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {state.status === 'loading' && (
            <p className="py-8 text-center text-[var(--text-muted)]">
              Generating supplier purchase order dispatch...
            </p>
          )}
          {state.status === 'error' && (
            <p className="py-4 text-[var(--danger-text)]">{state.message}</p>
          )}
          {payload && (
            <div className="space-y-4">
              {/* Clean 3-column summary strip */}
              <div className="grid grid-cols-1 divide-y divide-[var(--border-main)] border-y border-[var(--border-main)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="px-4 py-3 first:pl-1">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    Committed Orders
                  </p>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-[22px] font-semibold leading-none text-[var(--text-hero)]">
                      {payload.purchase_orders.length}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {formatInteger(payload.total_bookable_units)} units
                    </span>
                  </div>
                </div>
                <div className="px-4 py-3">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    Rate-Audit RFQs
                  </p>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-[22px] font-semibold leading-none text-[var(--warn-text)]">
                      {payload.rate_audit_rfqs.length}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Negotiate before buy
                    </span>
                  </div>
                </div>
                <div className="px-4 py-3 last:pr-1">
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)]">
                    Total Capital
                  </p>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-[22px] font-semibold leading-none text-[var(--accent-text)]">
                      {formatCurrency(payload.total_committed_capital_usd)}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Approved spend
                    </span>
                  </div>
                </div>
              </div>

              {activeTab === 'executive' ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-[6px] border border-[var(--border-main)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-main)] bg-[var(--bg-subtle)] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-faint)]">
                          <th className="px-4 py-2.5">Hotel / Flight Block</th>
                          <th className="px-3 py-2.5">City</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Units</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">TBO Buy</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Agent Sell</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Refund Cutoff</th>
                          <th className="px-4 py-2.5 text-right whitespace-nowrap">Total Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-soft)]">
                        {payload.purchase_orders.map((po) => (
                          <tr key={po.sku_id} className="hover:bg-[var(--bg-subtle)]">
                            <td className="px-4 py-2.5">
                              <span className="block font-medium text-[var(--text-hero)]">
                                {po.supplier_block_name}
                              </span>
                              <span className="block font-mono text-[10px] text-[var(--text-faint)]">
                                {po.sku_id}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-muted)] whitespace-nowrap">
                              {po.destination}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--text-hero)] whitespace-nowrap tabular-nums">
                              {formatInteger(po.committed_units)}{' '}
                              <span className="font-sans text-[10.5px] font-normal text-[var(--text-faint)]">
                                {po.asset_type === 'FLIGHT' ? 'seats' : 'rooms'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                              {formatCurrency(po.agreed_net_rate)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--accent-text)] whitespace-nowrap tabular-nums">
                              {formatCurrency(po.recommended_b2b_sell_rate)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                              T-{po.wash_cutoff_days}d
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--text-hero)] whitespace-nowrap tabular-nums">
                              {formatCurrency(po.total_commitment_usd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {payload.rate_audit_rfqs.length > 0 && (
                    <div className="rounded-[6px] border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3">
                      <p className="text-[11px] font-semibold text-[var(--warn-text)]">
                        Rate-Audit RFQs ({payload.rate_audit_rfqs.length})
                      </p>
                      <div className="mt-1 space-y-1">
                        {payload.rate_audit_rfqs.map((rfq) => (
                          <p key={rfq.sku_id} className="text-[11px] text-[var(--text-body)]">
                            <strong>{rfq.supplier_block_name} ({rfq.destination}):</strong> High look-to-book (
                            {rfq.observed_l2b_ratio.toFixed(0)}x). Request target net rate{' '}
                            <span className="font-mono font-medium text-[var(--text-hero)]">
                              {formatCurrency(rfq.target_net_rate)}
                            </span>{' '}
                            (down from {formatCurrency(rfq.current_net_rate)}).
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-soft)] pt-3">
                    <p className="text-[11px] text-[var(--text-faint)]">
                      Approved allotments dispatch directly to hotel extranets & airline GDS connections.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDispatched(true);
                        setTimeout(() => setDispatched(false), 2500);
                      }}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)]"
                    >
                      {dispatched ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                      <span>{dispatched ? 'Dispatched to Extranets!' : 'Approve & Send to Suppliers'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <pre className="max-h-96 overflow-auto rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-hero)]">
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
