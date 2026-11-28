export type AssetType = 'HOTEL' | 'FLIGHT';

export type L2BRegime = 'TRUE_SUPPLY_SHORTAGE' | 'PRICE_FRICTION_MIRAGE' | 'STABLE_CONVERSION';

export type ActionSignal =
  | 'COMMIT_PRE_BUY'
  | 'HOLD_MONITOR'
  | 'SUPPLIER_RATE_AUDIT'
  | 'UNPROFITABLE_RISK'
  | 'DISTRESS_LIQUIDATION_ALERT';

export interface InventorySKU {
  sku_id: string;
  name: string;
  destination: string;
  asset_type: AssetType;
  travel_window: string;
  days_to_departure: number;
  wholesale_cost: number;
  current_market_price: number;
  historical_bookings: number;
  search_volume: number;
  baseline_l2b: number;
  was_sold_out: boolean;
  post_sellout_searches: number;
  cancellation_rate: number;
  demand_std_dev: number;
  physical_capacity: number;
  min_lot_size: number;
  price_elasticity: number;
  external_signal: string;
  external_signal_category: string;
  current_pacing_pct: number;
  wash_cutoff_days: number;
  wash_salvage_rate: number;
  correlated_sku_id?: string | null;
}

export interface AllocationLineItem {
  sku_id: string;
  name: string;
  destination: string;
  asset_type: AssetType;
  travel_window: string;
  travel_period: string;
  days_to_departure: number;
  wholesale_cost: number;
  current_market_price: number;
  wholesale_discount_pct: number;
  opportunity_score: number;
  min_lot_size: number;
  recommended_units: number;
  capital_allocated: number;
  recommended_selling_price: number;
  recommended_markup_pct: number;
  liquidation_break_even_price: number;
  uncensored_demand: number;
  historical_bookings: number;
  search_volume: number;
  lost_demand_searches: number;
  trend_uplift_pct: number;
  signal_uplift_pct: number;
  forecast_trajectory: number[];
  expected_net_profit: number;
  expected_roi_pct: number;
  spoilage_risk_cost: number;
  l2b_ratio: number;
  l2b_regime: L2BRegime;
  optimal_buy_lead_days: number;
  purchase_timing_status: string;
  purchase_timing_label: string;
  action_signal: ActionSignal;
  external_signal: string;
  external_signal_category: string;
  current_pacing_pct: number;
  wash_cutoff_days: number;
  wash_salvage_rate: number;
  effective_wash_salvage_rate: number;
  is_wash_window_active: boolean;
  is_distress_risk: boolean;
  is_locked: boolean;
  correlated_sku_id?: string | null;
}

export interface BenchmarkComparison {
  strategy: string;
  total_allocated: number;
  expected_profit: number;
  expected_roi_pct: number;
  spoilage_write_off: number;
  mirage_wasted_capital: number;
}

export interface OptimizationResponse {
  status: string;
  input_budget: number;
  total_allocated: number;
  unallocated_cash: number;
  budget_utilization_pct: number;
  expected_portfolio_profit: number;
  portfolio_roi_pct: number;
  total_value_at_risk: number;
  shadow_price_per_1k: number;
  allocations: AllocationLineItem[];
  backtest_alpha_pct: number;
  total_search_volume: number;
  total_historical_bookings: number;
  total_bookable_units: number;
  recovered_stockout_units: number;
  available_travel_periods: string[];
  dataset_name: string;
  benchmark?: Record<string, BenchmarkComparison>;
}

export interface OptimizationRequest {
  budget: number;
  risk_aversion: number;
  max_destination_concentration: number;
  max_period_concentration?: number;
  cancellation_shock: number;
  supplier_cost_shock: number;
  asset_filter?: AssetType | null;
  travel_period_filter?: string | null;
  locked_lots?: Record<string, number>;
  custom_markups?: Record<string, number>;
  enforce_min_lots?: boolean;
  couple_corridors?: boolean;
}

export interface WashClauseSimRequest {
  sku_id: string;
  contract_a_discount_pct: number;
  contract_a_wash_refund_pct: number;
  contract_b_discount_pct: number;
  contract_b_wash_refund_pct: number;
  contract_b_cutoff_days: number;
  cancellation_shock?: number;
}

export interface WashClauseSimResponse {
  sku_id: string;
  name: string;
  contract_a_optimal_units: number;
  contract_a_net_profit: number;
  contract_a_spoilage_risk: number;
  contract_a_roi_pct: number;
  contract_b_optimal_units: number;
  contract_b_net_profit: number;
  contract_b_spoilage_risk: number;
  contract_b_roi_pct: number;
  recommended_contract: string;
  recommendation_reason: string;
}

export interface SupplierIntegrationPayload {
  generated_at_dataset: string;
  total_committed_capital_usd: number;
  total_bookable_units: number;
  purchase_orders: Array<{
    sku_id: string;
    supplier_block_name: string;
    destination: string;
    asset_type: AssetType;
    travel_window: string;
    committed_units: number;
    min_lot_size: number;
    agreed_net_rate: number;
    total_commitment_usd: number;
    recommended_b2b_sell_rate: number;
    wash_cutoff_days: number;
    effective_wash_salvage_pct: number;
    execution_timing: string;
    approval_state: string;
  }>;
  rate_audit_rfqs: Array<{
    sku_id: string;
    supplier_block_name: string;
    destination: string;
    current_net_rate: number;
    target_net_rate: number;
    observed_l2b_ratio: number;
    reason: string;
  }>;
  distress_stop_sales: Array<{
    sku_id: string;
    supplier_block_name: string;
    destination: string;
    days_to_departure: number;
    fire_sale_floor_rate: number;
    pacing_pct: number;
  }>;
}
