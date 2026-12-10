export type AssetType = 'HOTEL' | 'FLIGHT';

export type ActiveStep = 'data' | 'radar' | 'analytics' | 'discovery';

export type L2BRegime = 'TRUE_SUPPLY_SHORTAGE' | 'PRICE_FRICTION_MIRAGE' | 'STABLE_CONVERSION';

export type ActionSignal =
  | 'COMMIT_PRE_BUY'
  | 'HOLD_MONITOR'
  | 'SUPPLIER_RATE_AUDIT'
  | 'UNPROFITABLE_RISK'
  | 'DISTRESS_LIQUIDATION_ALERT';

export type VelocityTier =
  | 'HOT_FAST_BURN'
  | 'WARM_STEADY'
  | 'SLOW_BATCH'
  | 'COLD_DORMANT';

export type SeasonRegime =
  | 'AUTO'
  | 'LOVE_SEASON_FEB'
  | 'FESTIVE_FAMILY'
  | 'CORPORATE_EXPO'
  | 'SHOULDER_LEISURE';

export type FeedbackVerdict =
  | 'WORKED_PROFITABLE'
  | 'PARTIAL_SLOWER'
  | 'SPOILAGE_LOSS'
  | 'OVERPRICED_MIRAGE';

export type AsyncState<T> =
  | { status: 'idle'; previous?: T }
  | { status: 'loading'; previous?: T }
  | { status: 'error'; message: string; previous?: T }
  | { status: 'success'; data: T };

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
  demand_p10: number;
  demand_p50: number;
  demand_p90: number;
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
  abc_xyz_class: string;
  rate_lock_days_left: number;
  overbook_buffer_pct: number;
  channel_ringfence_status: string;
  ml_daily_burn_rate: number;
  days_of_supply: number;
  ml_velocity_zscore: number;
  order_request_pressure_score: number;
  velocity_tier: VelocityTier;
  polling_cadence: string;
  polling_interval_minutes: number;
  star_or_cabin: string;
  location_tag: string;
  amenity_tags: string[];
  comp_set_market_avg: number;
  comp_set_wholesale_avg: number;
  agent_undercut_pct: number;
  hotel_chain: string;
  persona_fit: string;
  seasonal_persona_affinity: number;
  feedback_adjustment_pct: number;
  feedback_count: number;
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
  buffer_hoarding_avoided_usd: number;
  mirage_capital_saved_usd: number;
  ml_hot_sku_count: number;
  ml_model_r2: number;
  ml_model_wape_pct: number;
  benchmark?: Record<string, BenchmarkComparison>;
  active_season_profile: string;
  feedback_total_count: number;
  feedback_hit_rate_pct: number;
  model_learning_status: string;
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
  season_override?: SeasonRegime;
}

export interface BlockFeedbackRequest {
  sku_id: string;
  verdict: FeedbackVerdict;
  actual_units_sold?: number;
  actual_sell_price?: number;
  season_regime?: SeasonRegime;
  notes?: string;
}

export interface BlockFeedbackRecord {
  timestamp: string;
  sku_id: string;
  sku_name: string;
  destination: string;
  hotel_chain: string;
  persona_fit: string;
  season_profile: string;
  verdict: FeedbackVerdict;
  predicted_units: number;
  actual_units_sold: number;
  predicted_profit: number;
  realized_profit: number;
  learned_multiplier_delta_pct: number;
  notes: string;
}

export interface ModelLearningTelemetry {
  total_feedback_count: number;
  hit_rate_pct: number;
  avg_realized_roi_pct: number;
  persona_season_weights: Record<string, number>;
  sku_multipliers: Record<string, number>;
  recent_feedback: BlockFeedbackRecord[];
}

export interface AuthUser {
  user_id: string;
  full_name: string;
  email: string;
  organization: string;
  role: string;
}

export interface AuthSessionResponse {
  token: string;
  expires_at: string;
  user: AuthUser;
}

export interface SignUpRequest {
  full_name: string;
  email: string;
  password: string;
  organization?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface WashClauseParams {
  contract_a_discount_pct: number;
  contract_b_discount_pct: number;
  contract_b_wash_refund_pct: number;
  contract_b_cutoff_days: number;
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
  supplier_feed_schedules: Array<{
    sku_id: string;
    supplier_block_name: string;
    destination: string;
    velocity_tier: VelocityTier;
    polling_cadence: string;
    polling_interval_minutes: number;
    ml_daily_burn_rate: number;
    days_of_supply: number;
    order_request_pressure_score: number;
  }>;
}

export interface NearbyPoi {
  name: string;
  category: string;
  distance_km: number;
  lat: number;
  lon: number;
}

export interface LiveHotelCandidate {
  candidate_id: string;
  name: string;
  locality: string;
  address: string;
  lat: number;
  lon: number;
  star_rating: string;
  hotel_chain: string;
  property_type: string;
  amenities: string[];
  extracted_highlights: string[];
  nearby_pois: NearbyPoi[];
  seasonal_fit_score: number;
  quality_score: number;
  metadata_confidence: string;
  review_signal_summary: string;
  contact_summary: string;
  recommended_persona: string;
  seasonal_reasoning: string;
  gist_metadata: Record<string, string>;
  suggested_wholesale_cost: number;
  suggested_market_price: number;
  suggested_min_lot: number;
  already_in_tbo_desk: boolean;
  source_url: string;
  positive_signals: string[];
  negative_signals: string[];
  recommended_block_units: number;
  recommended_sell_price: number;
  expected_net_profit: number;
  expected_roi_pct: number;
  demand_basis_label: string;
  is_profitable_at_estimate: boolean;
  estimated_travel_window: string;
  estimated_days_to_departure: number;
  estimated_historical_bookings: number;
  estimated_search_volume: number;
  estimated_physical_capacity: number;
  estimated_was_sold_out: boolean;
  estimated_post_sellout_searches: number;
  is_live_market_rate: boolean;
  market_rate_source: string;
}

export interface LiveDiscoveryResponse {
  locality: string;
  resolved_display_name: string;
  lat: number;
  lon: number;
  season_regime: string;
  season_label: string;
  season_specialties: string[];
  live_weather_summary: string;
  weather_advisory?: string | null;
  cache_hit?: boolean;
  filtered_low_quality_count?: number;
  learned_persona_priorities: Record<string, number>;
  unblocked_count: number;
  already_indexed_count: number;
  hotels: LiveHotelCandidate[];
  sources_used: string[];
}

export interface PushHotelToDashboardRequest {
  candidate_id: string;
  name: string;
  locality: string;
  star_rating: string;
  hotel_chain: string;
  location_tag: string;
  amenities: string[];
  persona_fit: string;
  custom_tags: string[];
  seasonal_reasoning: string;
  wholesale_cost: number;
  current_market_price: number;
  min_lot_size: number;
  travel_window?: string;
  days_to_departure?: number;
  historical_bookings?: number;
  search_volume?: number;
  physical_capacity?: number;
  was_sold_out?: boolean;
  post_sellout_searches?: number;
  room_category?: string;
  meal_plan?: string;
}

export interface PushHotelToDashboardResponse {
  status: string;
  sku: {
    sku_id: string;
    name: string;
    destination: string;
  };
  total_inventory_count: number;
}
