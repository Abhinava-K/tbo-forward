"""Strict Pydantic v2 schemas and domain enums for TBO Forward."""

from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class AssetType(str, Enum):
    HOTEL = "HOTEL"
    FLIGHT = "FLIGHT"


class L2BRegime(str, Enum):
    SUPPLY_SHORTAGE = "TRUE_SUPPLY_SHORTAGE"    # High conv + stockouts -> Pre-buy
    PRICE_FRICTION = "PRICE_FRICTION_MIRAGE"    # High search + low conv -> Audit supplier rate
    STABLE_YIELD = "STABLE_CONVERSION"          # Normal baseline flow


class ActionSignal(str, Enum):
    BUY_NOW = "COMMIT_PRE_BUY"
    WAIT = "HOLD_MONITOR"
    NEGOTIATE = "SUPPLIER_RATE_AUDIT"
    SKIP = "UNPROFITABLE_RISK"
    LIQUIDATE = "DISTRESS_LIQUIDATION_ALERT"


class VelocityTier(str, Enum):
    HOT_FAST_BURN = "HOT_FAST_BURN"
    WARM_STEADY = "WARM_STEADY"
    SLOW_BATCH = "SLOW_BATCH"
    COLD_DORMANT = "COLD_DORMANT"


class SeasonRegime(str, Enum):
    AUTO = "AUTO"
    LOVE_SEASON_FEB = "LOVE_SEASON_FEB"
    FESTIVE_FAMILY = "FESTIVE_FAMILY"
    CORPORATE_EXPO = "CORPORATE_EXPO"
    SHOULDER_LEISURE = "SHOULDER_LEISURE"


class FeedbackVerdict(str, Enum):
    WORKED_PROFITABLE = "WORKED_PROFITABLE"
    PARTIAL_SLOWER = "PARTIAL_SLOWER"
    SPOILAGE_LOSS = "SPOILAGE_LOSS"
    OVERPRICED_MIRAGE = "OVERPRICED_MIRAGE"


class InventorySKU(BaseModel):
    sku_id: str
    name: str
    destination: str
    asset_type: AssetType
    travel_window: str
    days_to_departure: int = Field(ge=0)
    wholesale_cost: float = Field(gt=0)
    current_market_price: float = Field(gt=0)
    historical_bookings: int = Field(ge=0)
    search_volume: int = Field(ge=0)
    baseline_l2b: float = Field(ge=0)
    was_sold_out: bool
    post_sellout_searches: int = Field(ge=0)
    cancellation_rate: float = Field(ge=0.0, le=1.0)
    demand_std_dev: float = Field(ge=0.0)
    physical_capacity: int = Field(ge=0)
    min_lot_size: int = Field(ge=1)
    price_elasticity: float
    external_signal: str
    external_signal_category: str
    current_pacing_pct: float = Field(ge=0.0)
    wash_cutoff_days: int = Field(ge=0)
    wash_salvage_rate: float = Field(ge=0.0, le=1.0)
    correlated_sku_id: Optional[str] = None
    star_or_cabin: str = "4-Star"
    location_tag: str = "City Center"
    amenity_tags: List[str] = Field(default_factory=list)
    hotel_chain: str = "Independent"
    persona_fit: str = "Family & Leisure"


class OptimizationRequest(BaseModel):
    budget: float = Field(
        default=250000.0, ge=0.0, le=1e9, description="Total capital budget limit ($)"
    )
    risk_aversion: float = Field(
        default=0.5, ge=0.0, le=2.0, description="0=Aggressive, 1=Balanced, 2=Conservative"
    )
    max_destination_concentration: float = Field(
        default=0.40, ge=0.10, le=1.0, description="Max budget % allowed per destination"
    )
    max_period_concentration: float = Field(
        default=1.0, ge=0.10, le=1.0, description="Max budget % allowed per travel period"
    )
    cancellation_shock: float = Field(
        default=0.0, ge=0.0, le=0.50, description="Stress-test cancellation surge (0% to 50%)"
    )
    supplier_cost_shock: float = Field(
        default=0.0, ge=-0.25, le=0.30, description="Wholesale procurement cost shift (-25% to +30%)"
    )
    asset_filter: Optional[AssetType] = None
    travel_period_filter: Optional[str] = None
    locked_lots: Optional[Dict[str, int]] = None
    custom_markups: Optional[Dict[str, float]] = None
    enforce_min_lots: bool = True
    couple_corridors: bool = True
    season_override: SeasonRegime = SeasonRegime.AUTO


class AllocationLineItem(BaseModel):
    sku_id: str
    name: str
    destination: str
    asset_type: AssetType
    travel_window: str
    travel_period: str
    days_to_departure: int
    wholesale_cost: float
    current_market_price: float
    wholesale_discount_pct: float
    opportunity_score: float
    min_lot_size: int
    recommended_units: int
    capital_allocated: float
    recommended_selling_price: float
    recommended_markup_pct: float
    liquidation_break_even_price: float
    uncensored_demand: float
    historical_bookings: int
    search_volume: int
    lost_demand_searches: int
    trend_uplift_pct: float
    signal_uplift_pct: float
    forecast_trajectory: List[float]
    demand_p10: float = 0.0
    demand_p50: float = 0.0
    demand_p90: float = 0.0
    expected_net_profit: float
    expected_roi_pct: float
    spoilage_risk_cost: float
    l2b_ratio: float
    l2b_regime: L2BRegime
    optimal_buy_lead_days: int
    purchase_timing_status: str
    purchase_timing_label: str
    action_signal: ActionSignal
    external_signal: str
    external_signal_category: str
    current_pacing_pct: float
    wash_cutoff_days: int
    wash_salvage_rate: float
    effective_wash_salvage_rate: float
    is_wash_window_active: bool
    is_distress_risk: bool
    is_locked: bool = False
    correlated_sku_id: Optional[str] = None
    abc_xyz_class: str = "BY"
    rate_lock_days_left: int = 0
    overbook_buffer_pct: float = 0.0
    channel_ringfence_status: str = "RING_FENCED_FIRM"
    ml_daily_burn_rate: float = 0.0
    days_of_supply: float = 999.0
    ml_velocity_zscore: float = 0.0
    order_request_pressure_score: float = 0.0
    velocity_tier: VelocityTier = VelocityTier.WARM_STEADY
    polling_cadence: str = "PRIORITY_60M"
    polling_interval_minutes: int = 60
    star_or_cabin: str = "4-Star"
    location_tag: str = "City Center"
    amenity_tags: List[str] = Field(default_factory=list)
    hotel_chain: str = "Independent"
    persona_fit: str = "Family & Leisure"
    comp_set_market_avg: float = 0.0
    comp_set_wholesale_avg: float = 0.0
    agent_undercut_pct: float = 0.0
    hotel_chain: str = "Independent"
    persona_fit: str = "Family & Leisure"
    seasonal_persona_affinity: float = 1.0
    feedback_adjustment_pct: float = 0.0
    feedback_count: int = 0


class BenchmarkComparison(BaseModel):
    strategy: str
    total_allocated: float
    expected_profit: float
    expected_roi_pct: float
    spoilage_write_off: float
    mirage_wasted_capital: float


class OptimizationResponse(BaseModel):
    status: str
    input_budget: float
    total_allocated: float
    unallocated_cash: float
    budget_utilization_pct: float
    expected_portfolio_profit: float
    portfolio_roi_pct: float
    total_value_at_risk: float
    shadow_price_per_1k: float
    allocations: List[AllocationLineItem]
    backtest_alpha_pct: float
    total_search_volume: int
    total_historical_bookings: int
    total_bookable_units: int
    recovered_stockout_units: int
    available_travel_periods: List[str]
    dataset_name: str
    buffer_hoarding_avoided_usd: float = 0.0
    mirage_capital_saved_usd: float = 0.0
    ml_hot_sku_count: int = 0
    ml_model_r2: float = 0.0
    ml_model_wape_pct: float = 11.2
    benchmark: Optional[Dict[str, BenchmarkComparison]] = None
    active_season_profile: str = "Auto (Calendar + Signal)"
    feedback_total_count: int = 0
    feedback_hit_rate_pct: float = 0.0
    model_learning_status: str = "Prior + Historical Feed"


class WashClauseSimRequest(BaseModel):
    sku_id: str
    contract_a_discount_pct: float = Field(default=0.30, ge=0.0, le=0.90)
    contract_a_wash_refund_pct: float = Field(default=0.00, ge=0.0, le=1.0)
    contract_b_discount_pct: float = Field(default=0.22, ge=0.0, le=0.90)
    contract_b_wash_refund_pct: float = Field(default=0.75, ge=0.0, le=1.0)
    contract_b_cutoff_days: int = Field(default=15, ge=0, le=180)
    cancellation_shock: float = Field(default=0.0, ge=0.0, le=0.50)


class WashClauseSimResponse(BaseModel):
    sku_id: str
    name: str
    contract_a_optimal_units: int
    contract_a_net_profit: float
    contract_a_spoilage_risk: float
    contract_a_roi_pct: float
    contract_b_optimal_units: int
    contract_b_net_profit: float
    contract_b_spoilage_risk: float
    contract_b_roi_pct: float
    recommended_contract: str
    recommendation_reason: str


class CsvUploadRequest(BaseModel):
    csv_content: str
    filename: str = "custom_inventory.csv"


class SupplierPurchaseOrderPayload(BaseModel):
    sku_id: str
    supplier_block_name: str
    destination: str
    asset_type: AssetType
    travel_window: str
    committed_units: int
    min_lot_size: int
    agreed_net_rate: float
    total_commitment_usd: float
    recommended_b2b_sell_rate: float
    wash_cutoff_days: int
    effective_wash_salvage_pct: float
    execution_timing: str
    approval_state: str


class SupplierRateAuditRFQ(BaseModel):
    sku_id: str
    supplier_block_name: str
    destination: str
    current_net_rate: float
    target_net_rate: float
    observed_l2b_ratio: float
    reason: str


class SupplierDistressStopSale(BaseModel):
    sku_id: str
    supplier_block_name: str
    destination: str
    days_to_departure: int
    fire_sale_floor_rate: float
    pacing_pct: float


class SupplierFeedSchedule(BaseModel):
    sku_id: str
    supplier_block_name: str
    destination: str
    velocity_tier: VelocityTier
    polling_cadence: str
    polling_interval_minutes: int
    ml_daily_burn_rate: float
    days_of_supply: float
    order_request_pressure_score: float


class SupplierIntegrationPayload(BaseModel):
    generated_at_dataset: str
    total_committed_capital_usd: float
    total_bookable_units: int
    purchase_orders: List[SupplierPurchaseOrderPayload]
    rate_audit_rfqs: List[SupplierRateAuditRFQ]
    distress_stop_sales: List[SupplierDistressStopSale]
    supplier_feed_schedules: List[SupplierFeedSchedule] = []


class BlockFeedbackRequest(BaseModel):
    sku_id: str
    verdict: FeedbackVerdict
    actual_units_sold: Optional[int] = Field(default=None, ge=0)
    actual_sell_price: Optional[float] = Field(default=None, gt=0)
    season_regime: SeasonRegime = SeasonRegime.AUTO
    notes: str = ""


class BlockFeedbackRecord(BaseModel):
    timestamp: str
    sku_id: str
    sku_name: str
    destination: str
    hotel_chain: str
    persona_fit: str
    season_profile: str
    verdict: FeedbackVerdict
    predicted_units: int
    actual_units_sold: int
    predicted_profit: float
    realized_profit: float
    learned_multiplier_delta_pct: float
    notes: str = ""


class ModelLearningTelemetry(BaseModel):
    total_feedback_count: int
    hit_rate_pct: float
    avg_realized_roi_pct: float
    persona_season_weights: Dict[str, float]
    sku_multipliers: Dict[str, float]
    recent_feedback: List[BlockFeedbackRecord]


class SignUpRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    organization: str = Field(default="TBO Partner Desk", min_length=2, max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=1, max_length=128)


class AuthUser(BaseModel):
    user_id: str
    full_name: str
    email: str
    organization: str
    role: str = "PROCUREMENT_LEAD"


class AuthSessionResponse(BaseModel):
    token: str
    expires_at: str
    user: AuthUser


class NearbyPoi(BaseModel):
    name: str
    category: str
    distance_km: float = Field(ge=0.0)
    lat: float
    lon: float


class LiveHotelCandidate(BaseModel):
    candidate_id: str
    name: str
    locality: str
    address: str
    lat: float
    lon: float
    star_rating: str
    hotel_chain: str
    property_type: str
    amenities: List[str] = Field(default_factory=list)
    extracted_highlights: List[str] = Field(default_factory=list)
    nearby_pois: List[NearbyPoi] = Field(default_factory=list)
    seasonal_fit_score: float = Field(ge=0.0, le=100.0)
    quality_score: float = Field(ge=0.0, le=100.0)
    metadata_confidence: str = "Medium"
    review_signal_summary: str = ""
    contact_summary: str = ""
    recommended_persona: str
    seasonal_reasoning: str
    gist_metadata: Dict[str, str] = Field(default_factory=dict)
    suggested_wholesale_cost: float = Field(gt=0.0)
    suggested_market_price: float = Field(gt=0.0)
    suggested_min_lot: int = Field(ge=1)
    already_in_tbo_desk: bool = False
    source_url: str
    positive_signals: List[str] = Field(default_factory=list)
    negative_signals: List[str] = Field(default_factory=list)
    recommended_block_units: int = Field(default=0, ge=0)
    recommended_sell_price: float = Field(default=0.0, ge=0.0)
    expected_net_profit: float = 0.0
    expected_roi_pct: float = 0.0
    demand_basis_label: str = "Estimated from star tier & map signals"
    is_profitable_at_estimate: bool = True
    estimated_travel_window: str = "2026-12-18 to 2026-12-28"
    estimated_days_to_departure: int = 24
    estimated_historical_bookings: int = 40
    estimated_search_volume: int = 1400
    estimated_physical_capacity: int = 100
    estimated_was_sold_out: bool = False
    estimated_post_sellout_searches: int = 0
    is_live_market_rate: bool = False
    market_rate_source: str = "Tier Benchmark"


class LiveDiscoveryResponse(BaseModel):
    locality: str
    resolved_display_name: str
    lat: float
    lon: float
    season_regime: str
    season_label: str
    season_specialties: List[str] = Field(default_factory=list)
    live_weather_summary: str
    weather_advisory: Optional[str] = None
    cache_hit: bool = False
    filtered_low_quality_count: int = Field(default=0, ge=0)
    learned_persona_priorities: Dict[str, float] = Field(default_factory=dict)
    unblocked_count: int = Field(ge=0)
    already_indexed_count: int = Field(ge=0)
    hotels: List[LiveHotelCandidate] = Field(default_factory=list)
    sources_used: List[str] = Field(default_factory=list)


class PushHotelToDashboardRequest(BaseModel):
    candidate_id: str = Field(min_length=2, max_length=80)
    name: str = Field(min_length=2, max_length=160)
    locality: str = Field(min_length=2, max_length=80)
    star_rating: str = Field(default="4-Star", max_length=40)
    hotel_chain: str = Field(default="Independent", max_length=80)
    location_tag: str = Field(default="Locality Center", max_length=80)
    amenities: List[str] = Field(default_factory=list)
    persona_fit: str = Field(default="Family & Leisure", max_length=60)
    custom_tags: List[str] = Field(default_factory=list)
    seasonal_reasoning: str = Field(min_length=4, max_length=400)
    wholesale_cost: float = Field(gt=0.0, le=100000.0)
    current_market_price: float = Field(gt=0.0, le=150000.0)
    min_lot_size: int = Field(ge=1, le=500, default=8)
    travel_window: str = Field(default="2026-12-18 to 2026-12-28", max_length=60)
    days_to_departure: int = Field(ge=1, le=365, default=24)
    historical_bookings: Optional[int] = Field(default=None, ge=0, le=100000)
    search_volume: Optional[int] = Field(default=None, ge=0, le=5000000)
    physical_capacity: Optional[int] = Field(default=None, ge=1, le=10000)
    was_sold_out: Optional[bool] = None
    post_sellout_searches: Optional[int] = Field(default=None, ge=0, le=5000000)
    cancellation_rate: Optional[float] = Field(default=None, ge=0.0, le=0.95)
    room_category: str = Field(default="Standard Room", max_length=60)
    meal_plan: str = Field(default="Breakfast Included", max_length=60)


class PushHotelToDashboardResponse(BaseModel):
    status: str
    sku: InventorySKU
    total_inventory_count: int
