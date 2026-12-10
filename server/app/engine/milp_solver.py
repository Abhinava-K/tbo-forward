"""Pure stochastic 2-stage SciPy MILP solver, naive benchmark, and portfolio orchestrator."""

from collections import OrderedDict
import math
import threading
from typing import List, Optional, Tuple
import numpy as np
from scipy.optimize import LinearConstraint, linprog, milp

from app.engine.comp_set import compute_dynamic_comp_set
from app.engine.forecaster import SCENARIO_WEIGHTS, classify_travel_period, evaluate_sku_parameters
from app.engine.persona_learning import SEASON_LABELS, get_learning_telemetry, get_learning_version
from app.engine.velocity_ml import score_portfolio_velocity
from app.schemas import (
    ActionSignal,
    AllocationLineItem,
    BenchmarkComparison,
    InventorySKU,
    L2BRegime,
    OptimizationRequest,
    OptimizationResponse,
    VelocityTier,
)


def _add_concentration_constraints(
    rows: list,
    rhs_lb: list,
    rhs_ub: list,
    num_vars: int,
    raw_skus: List[InventorySKU],
    params: List[dict],
    locked_map: dict,
    lb: np.ndarray,
    group_key: str,
    cap_ratio: float,
    budget: float,
) -> None:
    """Appends linear budget concentration caps grouped by destination or travel period."""
    groups = {
        sku.destination if group_key == "destination" else p["travel_period"]
        for sku, p in zip(raw_skus, params)
    }
    for grp in groups:
        row = np.zeros(num_vars)
        locked_spend = 0.0
        for i, (sku, p) in enumerate(zip(raw_skus, params)):
            val = sku.destination if group_key == "destination" else p["travel_period"]
            if val == grp:
                row[i] = p["eff_wholesale_cost"]
                if sku.sku_id in locked_map:
                    locked_spend += lb[i] * p["eff_wholesale_cost"]
        rows.append(row)
        rhs_lb.append(-np.inf)
        rhs_ub.append(max(budget * cap_ratio, locked_spend))


def run_milp_solver(
    raw_skus: List[InventorySKU],
    req: OptimizationRequest,
    params: Optional[List[dict]] = None,
):
    """
    2-stage stochastic Newsvendor MILP over 3 demand scenarios (Low, Base, High):
    - Variables [0..n-1]: x_i in Z_+ (units pre-bought)
    - Variables [n..4n-1]: y_{i,s} in R_+ (units sold in scenario s)
    - Variables [4n..5n-1]: z_i in {0, 1} (semi-continuous activation for min_lot_size)
    """
    n = len(raw_skus)
    if n == 0 or req.budget <= 0:
        return np.zeros(n, dtype=int), np.zeros(n), np.zeros(n), 0.0, False

    if params is None:
        params = [evaluate_sku_parameters(sku, req) for sku in raw_skus]

    num_vars = 5 * n
    c_obj = np.zeros(num_vars)
    lb = np.zeros(num_vars)
    ub = np.zeros(num_vars)
    integrality = np.zeros(num_vars)

    locked_map = req.locked_lots or {}
    sku_index = {sku.sku_id: idx for idx, sku in enumerate(raw_skus)}

    for i, (sku, p) in enumerate(zip(raw_skus, params)):
        eff_cost = p["eff_wholesale_cost"]
        unit_margin = p["rec_price"] - eff_cost
        unrecovered_cost = eff_cost * (1.0 - p["eff_salvage"])

        volatility_drag = (
            req.risk_aversion
            * (sku.demand_std_dev / max(p["uncensored_demand"], 1.0))
            * eff_cost
            * (0.25 + 0.50 * req.cancellation_shock)
        )
        downside_penalty = req.risk_aversion * 0.35 * unrecovered_cost
        mirage_penalty = eff_cost * 0.45 if p["regime"] == L2BRegime.PRICE_FRICTION else 0.0

        c_obj[i] = unrecovered_cost + downside_penalty + volatility_drag + mirage_penalty

        for s_idx, w_s in enumerate(SCENARIO_WEIGHTS):
            y_idx = n + 3 * i + s_idx
            extra_downside = downside_penalty if s_idx == 0 else 0.0
            c_obj[y_idx] = -(w_s * (unit_margin + unrecovered_cost) + extra_downside)
            lb[y_idx] = 0.0
            ub[y_idx] = p["scenarios"][s_idx]
            integrality[y_idx] = 0

        z_idx = 4 * n + i
        integrality[i] = 1
        integrality[z_idx] = 1

        if sku.sku_id in locked_map:
            locked_u = max(0, min(sku.physical_capacity, int(locked_map[sku.sku_id])))
            lb[i] = locked_u
            ub[i] = locked_u
            lb[z_idx] = 1 if locked_u > 0 else 0
            ub[z_idx] = 1 if locked_u > 0 else 0
        else:
            if p["is_distress"] or p["regime"] == L2BRegime.PRICE_FRICTION:
                max_cap = 0
            elif p["xyz_class"] == "Z" and not p["is_wash_active"]:
                # Prevent unhedged Z-class buffer hoarding past supplier wash cutoff (SCOT / Faber guard)
                max_cap = min(sku.physical_capacity, int(math.ceil(p["scenarios"][1])))
            else:
                max_cap = min(sku.physical_capacity, int(math.ceil(p["scenarios"][2])))

            if req.enforce_min_lots and max_cap < sku.min_lot_size:
                max_cap = 0

            lb[i] = 0
            ub[i] = max_cap
            lb[z_idx] = 0
            ub[z_idx] = 1 if max_cap > 0 else 0

    rows = []
    rhs_lb = []
    rhs_ub = []

    budget_row = np.zeros(num_vars)
    for i, p in enumerate(params):
        budget_row[i] = p["eff_wholesale_cost"]
    rows.append(budget_row)
    rhs_lb.append(-np.inf)
    rhs_ub.append(req.budget)

    for i in range(n):
        for s_idx in range(3):
            row = np.zeros(num_vars)
            row[n + 3 * i + s_idx] = 1.0
            row[i] = -1.0
            rows.append(row)
            rhs_lb.append(-np.inf)
            rhs_ub.append(0.0)

    if req.enforce_min_lots:
        for i, sku in enumerate(raw_skus):
            if sku.sku_id in locked_map or ub[i] <= 0:
                continue
            z_idx = 4 * n + i
            r_upper = np.zeros(num_vars)
            r_upper[i] = 1.0
            r_upper[z_idx] = -float(ub[i])
            rows.append(r_upper)
            rhs_lb.append(-np.inf)
            rhs_ub.append(0.0)

            r_lower = np.zeros(num_vars)
            r_lower[i] = -1.0
            r_lower[z_idx] = float(sku.min_lot_size)
            rows.append(r_lower)
            rhs_lb.append(-np.inf)
            rhs_ub.append(0.0)

    _add_concentration_constraints(
        rows, rhs_lb, rhs_ub, num_vars, raw_skus, params, locked_map, lb,
        "destination", req.max_destination_concentration, req.budget,
    )

    if req.max_period_concentration < 1.0:
        _add_concentration_constraints(
            rows, rhs_lb, rhs_ub, num_vars, raw_skus, params, locked_map, lb,
            "travel_period", req.max_period_concentration, req.budget,
        )

    if req.couple_corridors:
        seen_pairs = set()
        for i, sku in enumerate(raw_skus):
            if not sku.correlated_sku_id or sku.correlated_sku_id not in sku_index:
                continue
            j = sku_index[sku.correlated_sku_id]
            pair = (min(i, j), max(i, j))
            if pair in seen_pairs:
                continue
            seen_pairs.add(pair)

            sku_j = raw_skus[j]
            if sku.sku_id in locked_map or sku_j.sku_id in locked_map or ub[i] <= 0 or ub[j] <= 0:
                continue

            min_bundle_cost = (
                params[i]["eff_wholesale_cost"] * sku.min_lot_size
                + params[j]["eff_wholesale_cost"] * sku_j.min_lot_size
            )
            same_dest = sku.destination == sku_j.destination
            dest_budget_cap = (
                req.budget * req.max_destination_concentration if same_dest else req.budget
            )
            if dest_budget_cap >= min_bundle_cost and req.budget >= min_bundle_cost:
                for a_idx, b_idx in ((i, j), (j, i)):
                    r = np.zeros(num_vars)
                    r[a_idx] = 1.0
                    r[b_idx] = -2.5
                    rows.append(r)
                    rhs_lb.append(-np.inf)
                    rhs_ub.append(0.0)

    A_matrix = np.array(rows)
    res = milp(
        c=c_obj,
        integrality=integrality,
        bounds=(lb, ub),
        constraints=LinearConstraint(A_matrix, rhs_lb, rhs_ub),
    )

    if not res.success:
        return np.zeros(n, dtype=int), np.zeros(n), np.zeros(n), 0.0, False

    x_sol = np.round(res.x[:n]).astype(int)
    exp_sales = np.zeros(n)
    exp_spoilage = np.zeros(n)

    for i, p in enumerate(params):
        unrecovered_cost = p["eff_wholesale_cost"] * (1.0 - p["eff_salvage"])
        sales_i = sum(
            w_s * max(0.0, float(res.x[n + 3 * i + s_idx]))
            for s_idx, w_s in enumerate(SCENARIO_WEIGHTS)
        )
        exp_sales[i] = sales_i
        exp_spoilage[i] = round(max(0.0, float(x_sol[i]) - sales_i) * unrecovered_cost, 2)

    shadow_price_per_1k = 0.0
    total_spend = float(sum(x_sol[i] * params[i]["eff_wholesale_cost"] for i in range(n)))
    max_unit_cost = max(p["eff_wholesale_cost"] for p in params)
    if req.budget - total_spend < max_unit_cost:
        lp_bounds = [(float(lb[k]), float(ub[k])) for k in range(num_vars)]
        res_lp = linprog(c=c_obj, A_ub=A_matrix, b_ub=rhs_ub, bounds=lp_bounds, method="highs")
        if res_lp.success and hasattr(res_lp, "ineqlin") and res_lp.ineqlin is not None:
            shadow_price_per_1k = round(max(0.0, -float(res_lp.ineqlin.marginals[0]) * 1000.0), 2)

    return x_sol, exp_sales, exp_spoilage, shadow_price_per_1k, True


def run_naive_greedy_baseline(
    raw_skus: List[InventorySKU], req: OptimizationRequest, params: List[dict]
):
    """Simulates manual historical-bookings greedy buying against identical stochastic demand."""
    if sum(s.historical_bookings for s in raw_skus) == 0 or req.budget <= 0:
        return 0.0, 0.0, 0.0, 0.0, 0.0, 0.0

    allocated_cash = 0.0
    total_profit = 0.0
    spoilage_total = 0.0
    mirage_wasted = 0.0
    hoarding_risk_capital = 0.0

    sorted_items = sorted(
        zip(raw_skus, params), key=lambda item: item[0].historical_bookings, reverse=True
    )

    for sku, p in sorted_items:
        eff_cost = p["eff_wholesale_cost"]
        target_units = min(sku.physical_capacity, sku.historical_bookings)
        if allocated_cash + target_units * eff_cost <= req.budget:
            units = target_units
        else:
            units = int((req.budget - allocated_cash) / max(eff_cost, 1.0))

        if units <= 0:
            continue

        cap = units * eff_cost
        allocated_cash += cap

        sell_price = eff_cost * 1.15
        exp_sold = sum(w * min(float(units), d) for w, d in zip(SCENARIO_WEIGHTS, p["scenarios"]))
        spoilage = max(0.0, float(units) - exp_sold) * eff_cost * (1.0 - p["eff_salvage"])
        profit = (exp_sold * (sell_price - eff_cost)) - spoilage

        if p["regime"] == L2BRegime.PRICE_FRICTION:
            mirage_wasted += cap
        if p["xyz_class"] == "Z" or p["is_distress"] or not p["is_wash_active"]:
            hoarding_risk_capital += cap

        total_profit += profit
        spoilage_total += spoilage

    roi = (total_profit / allocated_cash * 100.0) if allocated_cash > 0 else 0.0
    return allocated_cash, total_profit, roi, spoilage_total, mirage_wasted, hoarding_risk_capital


_OPT_CACHE_LOCK = threading.Lock()
_OPT_CACHE: "OrderedDict[Tuple, OptimizationResponse]" = OrderedDict()
_MAX_OPT_CACHE = 32


def _build_opt_cache_key(
    req: OptimizationRequest, skus: List[InventorySKU], dataset_name: str
) -> Tuple:
    sku_sig = tuple(
        (
            s.sku_id,
            s.wholesale_cost,
            s.current_market_price,
            s.min_lot_size,
            s.days_to_departure,
            s.historical_bookings,
            s.search_volume,
            s.physical_capacity,
            s.current_pacing_pct,
            s.cancellation_rate,
            s.wash_salvage_rate,
            s.wash_cutoff_days,
            s.persona_fit,
            s.travel_window,
            s.asset_type.value,
        )
        for s in skus
    )
    return (
        dataset_name,
        get_learning_version(),
        req.model_dump_json(),
        sku_sig,
    )


def optimize_inventory(
    req: OptimizationRequest,
    skus: List[InventorySKU],
    dataset_name: str = "Active Portfolio",
) -> OptimizationResponse:
    """Stateless portfolio optimization orchestrating forecasting, MILP, and benchmarking."""
    cache_key = _build_opt_cache_key(req, skus, dataset_name)
    with _OPT_CACHE_LOCK:
        cached = _OPT_CACHE.get(cache_key)
        if cached is not None:
            _OPT_CACHE.move_to_end(cache_key)
            return cached

    available_periods = sorted({classify_travel_period(s.travel_window) for s in skus})

    raw_skus = list(skus)
    if req.asset_filter:
        raw_skus = [s for s in raw_skus if s.asset_type == req.asset_filter]
    if req.travel_period_filter:
        raw_skus = [
            s for s in raw_skus if classify_travel_period(s.travel_window) == req.travel_period_filter
        ]

    total_search_vol = sum(s.search_volume for s in raw_skus)
    total_hist_bookings = sum(s.historical_bookings for s in raw_skus)

    if len(raw_skus) == 0 or req.budget <= 0:
        return OptimizationResponse(
            status="NO_ALLOCATION_ZERO_BUDGET",
            input_budget=req.budget,
            total_allocated=0.0,
            unallocated_cash=req.budget,
            budget_utilization_pct=0.0,
            expected_portfolio_profit=0.0,
            portfolio_roi_pct=0.0,
            total_value_at_risk=0.0,
            shadow_price_per_1k=0.0,
            allocations=[],
            backtest_alpha_pct=0.0,
            total_search_volume=total_search_vol,
            total_historical_bookings=total_hist_bookings,
            total_bookable_units=0,
            recovered_stockout_units=0,
            available_travel_periods=available_periods,
            dataset_name=dataset_name,
        )

    params = [evaluate_sku_parameters(sku, req) for sku in raw_skus]
    comp_set_metrics = compute_dynamic_comp_set(raw_skus, params)
    velocity_metrics, ml_model_r2, ml_model_wape_pct = score_portfolio_velocity(raw_skus, params)
    ml_hot_sku_count = sum(
        1 for v in velocity_metrics if v["velocity_tier"] == VelocityTier.HOT_FAST_BURN
    )
    x_sol, exp_sales, exp_spoilage, shadow_price, solver_success = run_milp_solver(
        raw_skus, req, params
    )

    locked_map = req.locked_lots or {}
    allocations: List[AllocationLineItem] = []
    total_allocated = 0.0
    total_profit = 0.0
    total_var = 0.0
    total_bookable_units = 0
    recovered_stockout_units = 0
    milp_z_risk_capital = 0.0

    for i, (sku, p, vel, comp) in enumerate(
        zip(raw_skus, params, velocity_metrics, comp_set_metrics)
    ):
        eff_cost = p["eff_wholesale_cost"]
        units = int(x_sol[i])
        cap = round(units * eff_cost, 2)
        if units > 0 and (p["xyz_class"] == "Z" or p["is_distress"] or not p["is_wash_active"]):
            milp_z_risk_capital += cap
        expected_sold = float(exp_sales[i])
        net_spoil_cost = round(float(exp_spoilage[i]), 2)
        net_profit = round(expected_sold * (p["rec_price"] - eff_cost) - net_spoil_cost, 2)
        roi_pct = round((net_profit / cap * 100.0), 2) if cap > 0 else 0.0

        unrecovered_ratio = 1.0 - p["eff_salvage"]
        low_tail_demand = max(0.0, p["net_demand"] - 1.65 * p["sigma_net"])
        sku_var = (
            round(max(0.0, float(units) - low_tail_demand) * eff_cost * unrecovered_ratio, 2)
            if units > 0
            else 0.0
        )

        if p["regime"] == L2BRegime.PRICE_FRICTION or (
            p["l2b_actual"] > 500 and sku.historical_bookings < 30
        ):
            signal = ActionSignal.NEGOTIATE
        elif p["is_distress"]:
            signal = ActionSignal.LIQUIDATE
        elif units >= 1:
            signal = ActionSignal.BUY_NOW
        else:
            signal = ActionSignal.SKIP

        total_allocated += cap
        total_profit += net_profit
        total_var += sku_var
        total_bookable_units += units
        recovered_stockout_units += min(units, p["lost_demand_searches"]) if units > 0 else 0

        allocations.append(
            AllocationLineItem(
                sku_id=sku.sku_id,
                name=sku.name,
                destination=sku.destination,
                asset_type=sku.asset_type,
                travel_window=sku.travel_window,
                travel_period=p["travel_period"],
                days_to_departure=sku.days_to_departure,
                wholesale_cost=eff_cost,
                current_market_price=sku.current_market_price,
                wholesale_discount_pct=p["wholesale_discount_pct"],
                opportunity_score=p["opportunity_score"],
                min_lot_size=sku.min_lot_size,
                recommended_units=units,
                capital_allocated=cap,
                recommended_selling_price=p["rec_price"],
                recommended_markup_pct=p["markup_pct"],
                liquidation_break_even_price=p["liquidation_price"],
                uncensored_demand=p["uncensored_demand"],
                historical_bookings=sku.historical_bookings,
                search_volume=sku.search_volume,
                lost_demand_searches=p["lost_demand_searches"],
                trend_uplift_pct=p["trend_uplift_pct"],
                signal_uplift_pct=p["signal_uplift_pct"],
                forecast_trajectory=p["forecast_trajectory"],
                demand_p10=p["demand_p10"],
                demand_p50=p["demand_p50"],
                demand_p90=p["demand_p90"],
                expected_net_profit=net_profit,
                expected_roi_pct=roi_pct,
                spoilage_risk_cost=net_spoil_cost,
                l2b_ratio=p["l2b_actual"],
                l2b_regime=p["regime"],
                optimal_buy_lead_days=p["optimal_lead_days"],
                purchase_timing_status=p["timing_status"],
                purchase_timing_label=p["timing_label"],
                action_signal=signal,
                external_signal=sku.external_signal,
                external_signal_category=sku.external_signal_category,
                current_pacing_pct=sku.current_pacing_pct,
                wash_cutoff_days=sku.wash_cutoff_days,
                wash_salvage_rate=sku.wash_salvage_rate,
                effective_wash_salvage_rate=p["eff_salvage"],
                is_wash_window_active=p["is_wash_active"],
                is_distress_risk=p["is_distress"],
                is_locked=sku.sku_id in locked_map,
                correlated_sku_id=sku.correlated_sku_id,
                abc_xyz_class=p["abc_xyz_class"],
                rate_lock_days_left=p["rate_lock_days_left"],
                overbook_buffer_pct=p["overbook_buffer_pct"],
                channel_ringfence_status=p["channel_ringfence_status"],
                ml_daily_burn_rate=vel["ml_daily_burn_rate"],
                days_of_supply=vel["days_of_supply"],
                ml_velocity_zscore=vel["ml_velocity_zscore"],
                order_request_pressure_score=vel["order_request_pressure_score"],
                velocity_tier=vel["velocity_tier"],
                polling_cadence=vel["polling_cadence"],
                polling_interval_minutes=vel["polling_interval_minutes"],
                star_or_cabin=sku.star_or_cabin,
                location_tag=sku.location_tag,
                amenity_tags=sku.amenity_tags,
                comp_set_market_avg=comp["comp_set_market_avg"],
                comp_set_wholesale_avg=comp["comp_set_wholesale_avg"],
                agent_undercut_pct=comp["agent_undercut_pct"],
                hotel_chain=sku.hotel_chain,
                persona_fit=sku.persona_fit,
                seasonal_persona_affinity=p["seasonal_persona_affinity"],
                feedback_adjustment_pct=p["feedback_adjustment_pct"],
                feedback_count=p["feedback_count"],
            )
        )

    allocations.sort(key=lambda x: x.expected_net_profit, reverse=True)

    unallocated = round(max(0.0, req.budget - total_allocated), 2)
    utilization = round((total_allocated / max(req.budget, 1e-9)) * 100.0, 2)
    portfolio_roi = (
        round((total_profit / max(total_allocated, 1e-9)) * 100.0, 2)
        if total_allocated > 0
        else 0.0
    )

    (
        naive_alloc,
        naive_prof,
        naive_roi,
        naive_spoil,
        naive_mirage,
        naive_hoarding_cap,
    ) = run_naive_greedy_baseline(raw_skus, req, params)
    alpha_pct = round(portfolio_roi - naive_roi, 2) if total_allocated > 0 else 0.0
    buffer_hoarding_avoided = round(max(0.0, naive_hoarding_cap - milp_z_risk_capital), 2)
    mirage_capital_saved = round(naive_mirage, 2)

    benchmark_data = {
        "tbo_meridian_milp": BenchmarkComparison(
            strategy="TBO Forward (Stochastic MILP + Tobit)",
            total_allocated=round(total_allocated, 2),
            expected_profit=round(total_profit, 2),
            expected_roi_pct=portfolio_roi,
            spoilage_write_off=round(sum(a.spoilage_risk_cost for a in allocations), 2),
            mirage_wasted_capital=0.0,
        ),
        "naive_greedy_baseline": BenchmarkComparison(
            strategy="Naive Historical Bookings Heuristic",
            total_allocated=round(naive_alloc, 2),
            expected_profit=round(naive_prof, 2),
            expected_roi_pct=round(naive_roi, 2),
            spoilage_write_off=round(naive_spoil, 2),
            mirage_wasted_capital=round(naive_mirage, 2),
        ),
    }

    if not solver_success:
        status_str = "INFEASIBLE_CONSTRAINTS"
    elif total_allocated > 0:
        status_str = "OPTIMAL"
    else:
        status_str = "BELOW_MIN_UNIT_THRESHOLD"

    telemetry = get_learning_telemetry()
    response = OptimizationResponse(
        status=status_str,
        input_budget=req.budget,
        total_allocated=round(total_allocated, 2),
        unallocated_cash=unallocated,
        budget_utilization_pct=utilization,
        expected_portfolio_profit=round(total_profit, 2),
        portfolio_roi_pct=portfolio_roi,
        total_value_at_risk=round(total_var, 2),
        shadow_price_per_1k=shadow_price,
        allocations=allocations,
        backtest_alpha_pct=alpha_pct,
        total_search_volume=total_search_vol,
        total_historical_bookings=total_hist_bookings,
        total_bookable_units=total_bookable_units,
        recovered_stockout_units=recovered_stockout_units,
        available_travel_periods=available_periods,
        dataset_name=dataset_name,
        buffer_hoarding_avoided_usd=buffer_hoarding_avoided,
        mirage_capital_saved_usd=mirage_capital_saved,
        ml_hot_sku_count=ml_hot_sku_count,
        ml_model_r2=ml_model_r2,
        ml_model_wape_pct=ml_model_wape_pct,
        benchmark=benchmark_data,
        active_season_profile=SEASON_LABELS[req.season_override],
        feedback_total_count=telemetry.total_feedback_count,
        feedback_hit_rate_pct=telemetry.hit_rate_pct,
        model_learning_status=(
            f"Fine-Tuned ({telemetry.total_feedback_count} TBO outcomes)"
            if telemetry.total_feedback_count > 0
            else "Customer Feed Priors"
        ),
    )
    with _OPT_CACHE_LOCK:
        _OPT_CACHE[cache_key] = response
        _OPT_CACHE.move_to_end(cache_key)
        while len(_OPT_CACHE) > _MAX_OPT_CACHE:
            _OPT_CACHE.popitem(last=False)
    return response
