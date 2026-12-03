"""Demand forecasting, Tobit stockout uncensoring, L2B classification, pricing, and purchase timing."""

from datetime import datetime
import numpy as np

from app.engine.persona_learning import get_persona_affinity_and_feedback
from app.schemas import InventorySKU, L2BRegime, OptimizationRequest

SCENARIO_WEIGHTS = (0.20, 0.60, 0.20)  # Low, Base, High demand scenarios

SIGNAL_UPLIFT_MAP = {
    "ENTERTAINMENT": 0.10,
    "SEASONAL": 0.06,
    "BUSINESS_EXPO": 0.05,
    "VISA_CORRIDOR": 0.15,
    "FESTIVAL_MUHURAT": 0.12,
    "WEATHER_RISK": -0.18,
    "PRICE_FRICTION": 0.0,
}


def _classify_abc_xyz(
    uncensored_demand: float,
    unit_margin: float,
    net_base: float,
    sigma_net: float,
) -> tuple[str, str]:
    """Segments SKUs by margin contribution (A/B/C) and demand volatility CV (X/Y/Z)."""
    margin_potential = uncensored_demand * max(0.0, unit_margin)
    if margin_potential >= 20000.0:
        abc = "A"
    elif margin_potential >= 7000.0:
        abc = "B"
    else:
        abc = "C"

    cv = sigma_net / max(net_base, 1.0)
    if cv <= 0.18:
        xyz = "X"
    elif cv <= 0.35:
        xyz = "Y"
    else:
        xyz = "Z"
    return f"{abc}{xyz}", xyz


def classify_travel_period(travel_window: str) -> str:
    """Dynamically derives a clean month-year procurement period from any travel_window string."""
    start = travel_window.split(" to ")[0].strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y-%m"):
        try:
            dt = datetime.strptime(start[:10], fmt)
            return dt.strftime("%b %Y")
        except ValueError:
            continue
    return start[:7] if len(start) >= 7 else "Custom Window"


def _compute_purchase_timing(
    sku: InventorySKU,
    regime: L2BRegime,
    is_distress: bool,
    is_wash_active: bool,
    optimal_lead_days: int,
) -> tuple[str, str]:
    """Determines actionable pre-buy timing relative to lead time, rate-lock and wash cutoff."""
    if regime == L2BRegime.PRICE_FRICTION:
        return "HOLD_AUDIT", "Hold — Audit Supplier Rate"
    if is_distress:
        return "PAST_WASH_URGENT", f"Urgent — Liquidate ({sku.days_to_departure}d left)"
    if not is_wash_active:
        return "PAST_WASH_URGENT", f"Urgent — Past {sku.wash_cutoff_days}d Wash Cutoff"
    
    rate_lock_window = max(0, sku.days_to_departure - sku.wash_cutoff_days)
    if rate_lock_window > 0 and rate_lock_window <= 20:
        target_buy_within = max(1, rate_lock_window - 4)
        return "BUY_NOW_WINDOW", f"Buy within {target_buy_within}d (Before T-{sku.wash_cutoff_days}d Rate Hike)"
    if sku.days_to_departure <= optimal_lead_days + 7:
        return "BUY_NOW_WINDOW", f"Execute Now (T-{optimal_lead_days}d Window Open)"
    wait_days = max(1, min(sku.days_to_departure - optimal_lead_days, rate_lock_window))
    return "SCHEDULE_LATER", f"Buy in {wait_days}d (Target T-{optimal_lead_days}d)"


def evaluate_sku_parameters(sku: InventorySKU, req: OptimizationRequest) -> dict:
    """
    Evaluates demand forecast (bookings + Tobit uncensoring + trend + external signal),
    L2B regime, supplier procurement favorability, purchase timing, and 3-scenario demand.
    """
    l2b_actual = sku.search_volume / max(sku.historical_bookings, 1)
    lost_demand_searches = (
        int(sku.post_sellout_searches / max(sku.baseline_l2b, 1.0)) if sku.was_sold_out else 0
    )

    if sku.was_sold_out and sku.post_sellout_searches > 0:
        regime = L2BRegime.SUPPLY_SHORTAGE
    elif l2b_actual > (max(sku.baseline_l2b, 1.0) * 3.0) and not sku.was_sold_out:
        regime = L2BRegime.PRICE_FRICTION
    else:
        regime = L2BRegime.STABLE_YIELD

    if regime == L2BRegime.PRICE_FRICTION:
        trend_uplift = 0.0
        signal_uplift = 0.0
        uncensored_demand = float(sku.historical_bookings)
        _, persona_affinity, fb_mult, fb_count = get_persona_affinity_and_feedback(
            sku, req.season_override
        )
    else:
        trend_uplift = float(np.clip((sku.current_pacing_pct - 1.0) * 0.25, -0.20, 0.20))
        signal_uplift = SIGNAL_UPLIFT_MAP.get(sku.external_signal_category.upper(), 0.0)
        _, persona_affinity, fb_mult, fb_count = get_persona_affinity_and_feedback(
            sku, req.season_override
        )
        base_plus_tobit = float(sku.historical_bookings + lost_demand_searches)
        if regime == L2BRegime.STABLE_YIELD and not sku.was_sold_out:
            base_plus_tobit *= 1.02
        uncensored_demand = (
            base_plus_tobit
            * max(0.5, 1.0 + trend_uplift + signal_uplift)
            * persona_affinity
            * fb_mult
        )

    h = float(sku.historical_bookings)
    forecast_trajectory = [
        round(h * 0.72, 1),
        round(h * 0.86, 1),
        round(h, 1),
        round(uncensored_demand, 1),
    ]

    eff_wholesale_cost = round(max(1.0, sku.wholesale_cost * (1.0 + req.supplier_cost_shock)), 2)
    wholesale_discount_pct = round(
        ((sku.current_market_price - eff_wholesale_cost) / max(sku.current_market_price, 1e-6)) * 100.0,
        1,
    )

    clamped_elasticity = min(sku.price_elasticity, -1.05)
    base_markup_factor = 1.0 / (1.0 + (1.0 / clamped_elasticity))

    if sku.current_pacing_pct > 1.20:
        pacing_multiplier = 1.08
    elif sku.current_pacing_pct < 0.80:
        pacing_multiplier = 0.94
    else:
        pacing_multiplier = 1.00

    optimal_price = eff_wholesale_cost * base_markup_factor * pacing_multiplier
    # TBO Travel Economics: Undercut supplier retail price while preserving thin flight spreads
    # (8%-18%) and strong wholesale hotel margins (>=18%, strictly below retail market rate).
    if sku.asset_type.value == "FLIGHT":
        upper = min(eff_wholesale_cost * 1.18, sku.current_market_price * 0.96)
        lower = min(upper, eff_wholesale_cost * 1.08)
        clamped_price = float(np.clip(optimal_price, lower, upper))
    else:
        upper = max(eff_wholesale_cost * 1.06, sku.current_market_price * 0.94)
        lower = min(upper, eff_wholesale_cost * 1.18)
        clamped_price = float(np.clip(optimal_price, lower, upper))
    if regime == L2BRegime.PRICE_FRICTION:
        clamped_price = max(eff_wholesale_cost * 1.06, sku.current_market_price * 0.92)

    rec_price = clamped_price
    if req.custom_markups and sku.sku_id in req.custom_markups:
        custom_pct = max(1.0, min(80.0, float(req.custom_markups[sku.sku_id])))
        max_undercut_price = max(eff_wholesale_cost * 1.03, sku.current_market_price * 0.98)
        rec_price = min(eff_wholesale_cost * (1.0 + custom_pct / 100.0), max_undercut_price)
        price_ratio = rec_price / max(clamped_price, 1.0)
        demand_multiplier = float(np.clip(price_ratio ** clamped_elasticity, 0.15, 1.85))
        uncensored_demand = uncensored_demand * demand_multiplier

    eff_cancel = min(0.95, sku.cancellation_rate + req.cancellation_shock)
    net_base = uncensored_demand * (1.0 - eff_cancel)
    sigma_net = sku.demand_std_dev * (1.0 - eff_cancel) * (1.0 + 0.50 * req.cancellation_shock)

    scenarios = (
        max(0.0, net_base - 1.28 * sigma_net),
        max(0.0, net_base),
        max(0.0, net_base + 1.28 * sigma_net),
    )
    expected_demand_mean = sum(w * d for w, d in zip(SCENARIO_WEIGHTS, scenarios))

    is_wash_active = sku.days_to_departure > sku.wash_cutoff_days
    eff_salvage = sku.wash_salvage_rate if is_wash_active else 0.0
    liquidation_break_even = round(eff_wholesale_cost * 1.02, 2)

    is_distress = (
        (sku.days_to_departure <= sku.wash_cutoff_days and sku.current_pacing_pct < 0.75)
        or (
            sku.current_pacing_pct < 0.75
            and (req.cancellation_shock > 0.15 or sku.external_signal_category == "WEATHER_RISK")
        )
    )

    optimal_lead_days = int(np.clip(45 - (sku.demand_std_dev * 0.4) - (eff_cancel * 50), 7, 60))
    timing_status, timing_label = _compute_purchase_timing(
        sku, regime, is_distress, is_wash_active, optimal_lead_days
    )

    if regime == L2BRegime.PRICE_FRICTION or is_distress:
        opp_score = round(max(5.0, min(35.0, wholesale_discount_pct * 0.8)), 1)
    else:
        raw_score = (
            min(40.0, max(0.0, wholesale_discount_pct * 1.1))
            + min(30.0, sku.current_pacing_pct * 20.0)
            + (15.0 if sku.was_sold_out else 5.0)
            + (15.0 * (1.0 - eff_cancel))
        )
        opp_score = round(float(np.clip(raw_score, 0.0, 99.0)), 1)

    markup_pct = round(((rec_price - eff_wholesale_cost) / eff_wholesale_cost) * 100.0, 1)
    abc_xyz_class, xyz_class = _classify_abc_xyz(
        uncensored_demand, rec_price - eff_wholesale_cost, net_base, sigma_net
    )
    rate_lock_days_left = max(0, sku.days_to_departure - sku.wash_cutoff_days)
    cv = sigma_net / max(net_base, 1.0)
    overbook_buffer_pct = (
        0.0
        if (regime == L2BRegime.PRICE_FRICTION or is_distress)
        else round(float(np.clip(eff_cancel * 100.0 * (1.0 - min(0.75, cv)), 0.0, 18.0)), 1)
    )
    channel_ringfence_status = (
        "RING_FENCED_FLEX_WASH" if (is_wash_active and eff_salvage > 0) else "RING_FENCED_FIRM"
    )

    return {
        "travel_period": classify_travel_period(sku.travel_window),
        "eff_wholesale_cost": eff_wholesale_cost,
        "wholesale_discount_pct": wholesale_discount_pct,
        "opportunity_score": opp_score,
        "l2b_actual": round(l2b_actual, 1),
        "regime": regime,
        "uncensored_demand": round(uncensored_demand, 1),
        "net_demand": expected_demand_mean,
        "scenarios": scenarios,
        "demand_p10": round(scenarios[0], 1),
        "demand_p50": round(scenarios[1], 1),
        "demand_p90": round(scenarios[2], 1),
        "sigma_net": sigma_net,
        "rec_price": round(float(rec_price), 2),
        "markup_pct": markup_pct,
        "liquidation_price": liquidation_break_even,
        "is_distress": is_distress,
        "is_wash_active": is_wash_active,
        "eff_salvage": eff_salvage,
        "eff_cancel": eff_cancel,
        "optimal_lead_days": optimal_lead_days,
        "timing_status": timing_status,
        "timing_label": timing_label,
        "lost_demand_searches": lost_demand_searches,
        "trend_uplift_pct": round(trend_uplift * 100.0, 1),
        "signal_uplift_pct": round(signal_uplift * 100.0, 1),
        "forecast_trajectory": forecast_trajectory,
        "abc_xyz_class": abc_xyz_class,
        "xyz_class": xyz_class,
        "rate_lock_days_left": rate_lock_days_left,
        "overbook_buffer_pct": overbook_buffer_pct,
        "channel_ringfence_status": channel_ringfence_status,
        "seasonal_persona_affinity": persona_affinity,
        "feedback_adjustment_pct": round((fb_mult - 1.0) * 100.0, 1),
        "feedback_count": fb_count,
    }
