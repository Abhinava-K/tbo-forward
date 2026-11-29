import type { AllocationLineItem } from '../types';
import { sanitizeCsvCell } from './formatters';

export function exportPurchaseOrdersCsv(
  allocations: AllocationLineItem[],
  lockedLots: Record<string, number>
): void {
  const committed = allocations.filter(a => a.recommended_units > 0);
  if (committed.length === 0) return;

  const headers = [
    'SKU ID',
    'Name',
    'Destination',
    'Asset Type',
    'Travel Period',
    'Travel Window',
    'Approval Status',
    'Purchase Timing',
    'Opportunity Score',
    'Min Lot Size',
    'Optimal Units',
    'Wholesale Cost ($)',
    'Discount vs Mkt (%)',
    'Total Capital ($)',
    'Rec. B2B Price ($)',
    'Markup %',
    'Expected Net Profit ($)',
    'Spoilage Risk ($)',
    'ROI %',
    'Optimal Lead Days',
    'Effective Wash Salvage %',
    'L2B Ratio',
    'L2B Regime',
    'Pacing Status',
    'Market Trigger',
    'Directive',
  ];

  const rows = committed.map(a =>
    [
      a.sku_id,
      a.name,
      a.destination,
      a.asset_type,
      a.travel_period,
      a.travel_window,
      a.sku_id in lockedLots ? 'APPROVED_LOCKED' : 'MODEL_RECOMMENDED',
      a.purchase_timing_label,
      a.opportunity_score.toFixed(1),
      a.min_lot_size,
      a.recommended_units,
      Math.round(a.wholesale_cost),
      a.wholesale_discount_pct.toFixed(1),
      Math.round(a.capital_allocated),
      Math.round(a.recommended_selling_price),
      a.recommended_markup_pct.toFixed(1),
      Math.round(a.expected_net_profit),
      Math.round(a.spoilage_risk_cost),
      a.expected_roi_pct.toFixed(1),
      a.optimal_buy_lead_days,
      Math.round(a.effective_wash_salvage_rate * 100),
      a.l2b_ratio.toFixed(1),
      a.l2b_regime,
      `${(a.current_pacing_pct * 100).toFixed(0)}%`,
      a.external_signal,
      a.action_signal,
    ].map(sanitizeCsvCell)
  );

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `TBO_Forward_Purchase_Orders_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
