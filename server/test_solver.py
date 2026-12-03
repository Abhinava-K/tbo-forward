"""
Unit Tests and Red-Team Edge Case Failsafe Suite
TBO Forward - Mathematical Optimization Core
"""

import sys
from fastapi.testclient import TestClient
import numpy as np

from app.data.inventory_store import get_seed_inventory
from app.engine.forecaster import evaluate_sku_parameters
from app.engine.milp_solver import optimize_inventory
from app.engine.wash_simulator import simulate_wash_clause
from app.schemas import (
    ActionSignal,
    AssetType,
    InventorySKU,
    L2BRegime,
    OptimizationRequest,
    VelocityTier,
    WashClauseSimRequest,
)
from main import app

client = TestClient(app)


def test_standard_optimization():
    print(">>> Running Test 1: Standard $250,000 Optimization...")
    req = OptimizationRequest(budget=250000.0, risk_aversion=0.5, max_destination_concentration=0.40)
    resp = optimize_inventory(req, get_seed_inventory(), "Benchmark")

    assert resp.status == "OPTIMAL", f"Expected OPTIMAL, got {resp.status}"
    assert resp.total_allocated <= req.budget, f"Budget overrun: {resp.total_allocated} > {req.budget}"
    assert resp.budget_utilization_pct > 80.0, f"Low utilization: {resp.budget_utilization_pct}%"
    assert resp.expected_portfolio_profit > 0, "Portfolio profit must be positive"
    assert resp.total_bookable_units > 0, "Bookable units must be positive"
    assert len(resp.available_travel_periods) >= 2

    mle = next((a for a in resp.allocations if a.sku_id == "MLE-HTL-03"), None)
    assert mle is not None, "Maldives SKU not found in allocations"
    assert mle.l2b_regime == L2BRegime.PRICE_FRICTION
    assert mle.action_signal == ActionSignal.NEGOTIATE
    assert mle.recommended_units == 0

    print(f"  [PASS] Standard $250k: Allocated ${resp.total_allocated:,.2f} | Units: {resp.total_bookable_units}")


def test_micro_budget_fuzz():
    print("\n>>> Running Test 2: The $12 Micro-Budget Fuzz Test...")
    req = OptimizationRequest(budget=12.0, risk_aversion=0.5)
    resp = optimize_inventory(req, get_seed_inventory(), "Benchmark")

    assert resp.status == "BELOW_MIN_UNIT_THRESHOLD"
    assert resp.total_allocated == 0.0
    assert resp.unallocated_cash == 12.0
    assert not np.isnan(resp.portfolio_roi_pct)
    assert not np.isnan(resp.expected_portfolio_profit)
    print("  [PASS] $12 Micro-Budget: Handled gracefully with zero NaNs.")


def test_cancellation_shock_and_distress_exclusion():
    print("\n>>> Running Test 3: Monsoon Shock (+35%) & Distress Exclusion...")
    skus = get_seed_inventory()
    resp_shock = optimize_inventory(
        OptimizationRequest(budget=250000.0, risk_aversion=1.5, max_destination_concentration=0.30, cancellation_shock=0.35),
        skus,
    )
    assert resp_shock.status == "OPTIMAL"
    for a in resp_shock.allocations:
        if a.action_signal == ActionSignal.LIQUIDATE:
            assert a.recommended_units == 0

    resp_pres = optimize_inventory(
        OptimizationRequest(budget=80000.0, risk_aversion=1.8, max_destination_concentration=0.25, cancellation_shock=0.10),
        skus,
    )
    for a in resp_pres.allocations:
        if a.action_signal == ActionSignal.LIQUIDATE:
            assert a.recommended_units == 0
    print("  [PASS] Distress SKUs strictly receive 0 new pre-buy units.")


def test_destination_concentration():
    print("\n>>> Running Test 4: Destination Concentration Cap Enforcement (Max 40%)...")
    req = OptimizationRequest(budget=300000.0, max_destination_concentration=0.40)
    resp = optimize_inventory(req, get_seed_inventory())

    dest_totals = {}
    for a in resp.allocations:
        dest_totals[a.destination] = dest_totals.get(a.destination, 0.0) + a.capital_allocated

    max_allowed = req.budget * req.max_destination_concentration
    for dest, total in dest_totals.items():
        assert total <= max_allowed + 1.0, f"Destination {dest} exceeded cap: ${total} > ${max_allowed}"
    print("  [PASS] Destination Concentration Caps enforced.")


def test_integrality_and_min_lot_size():
    print("\n>>> Running Test 5: Integer & Minimum Lot Size Enforcement...")
    skus = get_seed_inventory()
    for budget in [15000.0, 80000.0, 250000.0, 500000.0]:
        resp = optimize_inventory(OptimizationRequest(budget=budget), skus)
        for a in resp.allocations:
            assert isinstance(a.recommended_units, int) and a.recommended_units >= 0
            assert a.recommended_units == 0 or a.recommended_units >= a.min_lot_size
    print("  [PASS] Integrality & Min-Lot Size verified.")


def test_corridor_coupling():
    print("\n>>> Running Test 6: Dubai Corridor Package Coupling...")
    resp = optimize_inventory(OptimizationRequest(budget=250000.0), get_seed_inventory())
    dxb_h = next(a for a in resp.allocations if a.sku_id == "DXB-HTL-01")
    dxb_f = next(a for a in resp.allocations if a.sku_id == "DXB-FLT-02")
    assert dxb_h.recommended_units > 0 and dxb_f.recommended_units > 0
    ratio = max(dxb_h.recommended_units, dxb_f.recommended_units) / min(dxb_h.recommended_units, dxb_f.recommended_units)
    assert ratio <= 2.51
    print(f"  [PASS] Corridor Coupling verified (ratio={ratio:.2f}x).")


def test_zero_division_guard():
    print("\n>>> Running Test 7: Zero-Division Defensive Guard...")
    zero_sku = InventorySKU(
        sku_id="ZERO-TEST-01",
        name="Zero Test Hotel",
        destination="Nowhere",
        asset_type=AssetType.HOTEL,
        travel_window="2026-12-01 to 2026-12-10",
        days_to_departure=10,
        wholesale_cost=100.0,
        current_market_price=150.0,
        historical_bookings=0,
        search_volume=0,
        baseline_l2b=0.0,
        was_sold_out=False,
        post_sellout_searches=0,
        cancellation_rate=0.0,
        demand_std_dev=0.0,
        physical_capacity=50,
        min_lot_size=5,
        price_elasticity=-1.2,
        external_signal="None",
        external_signal_category="NONE",
        current_pacing_pct=1.0,
        wash_cutoff_days=15,
        wash_salvage_rate=0.75,
        correlated_sku_id=None,
    )
    res = evaluate_sku_parameters(zero_sku, OptimizationRequest(budget=10000.0))
    assert not np.isnan(res["l2b_actual"])
    assert not np.isnan(res["rec_price"])
    assert res["is_wash_active"] is False and res["eff_salvage"] == 0.0
    assert len(res["forecast_trajectory"]) == 4
    print("  [PASS] Zero-Division & Expired Wash Cutoff verified.")


def test_wash_clause_simulation_and_404():
    print("\n>>> Running Test 8: Newsvendor Wash-Clause Simulation & Unknown SKU 404...")
    skus = {s.sku_id: s for s in get_seed_inventory()}
    resp_mle = simulate_wash_clause(skus["MLE-HTL-03"], WashClauseSimRequest(sku_id="MLE-HTL-03"))
    assert resp_mle.recommended_contract == "CONTRACT_B_FLEXIBLE_WASH"
    resp_dxb = simulate_wash_clause(skus["DXB-HTL-01"], WashClauseSimRequest(sku_id="DXB-HTL-01"))
    assert resp_dxb.recommended_contract == "CONTRACT_A_DEEP_DISCOUNT"

    r404 = client.post("/api/v1/simulate-wash-clause", json={"sku_id": "NONEXISTENT-999"})
    assert r404.status_code == 404
    print("  [PASS] Wash Clause differentiates Contract A vs B and returns 404 on unknown SKU.")


def test_locked_lots_custom_markup_and_csv_security():
    print("\n>>> Running Test 9: Locked Lots, Custom Markup & Hardened CSV Roundtrip...")
    resp_locked = optimize_inventory(
        OptimizationRequest(budget=250000.0, locked_lots={"LON-FLT-07": 15}, custom_markups={"GOI-HTL-05": 40.0}),
        get_seed_inventory(),
    )
    lon = next(a for a in resp_locked.allocations if a.sku_id == "LON-FLT-07")
    goi = next(a for a in resp_locked.allocations if a.sku_id == "GOI-HTL-05")
    assert lon.recommended_units == 15 and lon.is_locked is True
    assert abs(goi.recommended_markup_pct - 40.0) < 0.2

    tmpl = client.get("/api/v1/inventory/template-csv")
    assert tmpl.status_code == 200
    up = client.post(
        "/api/v1/inventory/upload-csv",
        json={"csv_content": tmpl.text, "filename": "../../evil/roundtrip.csv"},
    )
    assert up.status_code == 200 and up.json()["dataset_name"] == "roundtrip.csv"
    rst = client.post("/api/v1/inventory/reset")
    assert rst.status_code == 200 and rst.json()["count"] == len(get_seed_inventory())
    print("  [PASS] Locked lots, markup elasticity & CSV path sanitization verified.")


def test_forecast_periods_timing_cost_shock_and_supplier_api():
    print("\n>>> Running Test 10: Forecast Uplift, Travel Periods, Timing, Cost Shock & Supplier API...")
    skus = get_seed_inventory()
    base = optimize_inventory(OptimizationRequest(budget=250000.0), skus)
    goi = next(a for a in base.allocations if a.sku_id == "GOI-HTL-05")
    assert goi.signal_uplift_pct > 0 and goi.trend_uplift_pct > 0
    assert len(goi.forecast_trajectory) == 4
    assert goi.purchase_timing_status in ("BUY_NOW_WINDOW", "SCHEDULE_LATER")

    peak = optimize_inventory(
        OptimizationRequest(budget=250000.0, travel_period_filter="Peak Holiday (Dec 15–Jan 4)"), skus
    )
    assert len(peak.allocations) > 0
    assert all(a.travel_period == "Peak Holiday (Dec 15–Jan 4)" for a in peak.allocations)

    cost_up = optimize_inventory(OptimizationRequest(budget=250000.0, supplier_cost_shock=0.20), skus)
    assert cost_up.expected_portfolio_profit < base.expected_portfolio_profit

    sup = client.post("/api/v1/supplier-integration/payload", json={"budget": 250000.0})
    assert sup.status_code == 200
    body = sup.json()
    assert len(body["purchase_orders"]) > 0
    assert len(body["rate_audit_rfqs"]) >= 1
    assert len(body["distress_stop_sales"]) >= 1
    print("  [PASS] Forecast trajectory, period filter, cost shock, timing & supplier API verified.")


def test_enterprise_failure_mode_guards():
    print("\n>>> Running Test 11: Quantiles (P10/P50/P90), ABC-XYZ, Rate-Lock & Overbooking Guards...")
    resp = optimize_inventory(OptimizationRequest(budget=250000.0), get_seed_inventory())
    assert resp.mirage_capital_saved_usd >= 0.0
    assert resp.buffer_hoarding_avoided_usd >= 0.0
    for item in resp.allocations:
        assert item.demand_p10 <= item.demand_p50 <= item.demand_p90
        assert len(item.abc_xyz_class) == 2
        assert item.abc_xyz_class[0] in ("A", "B", "C")
        assert item.abc_xyz_class[1] in ("X", "Y", "Z")
        assert item.rate_lock_days_left >= 0
        assert 0.0 <= item.overbook_buffer_pct <= 18.0
        assert item.channel_ringfence_status in ("RING_FENCED_FLEX_WASH", "RING_FENCED_FIRM")
    print("  [PASS] Quantile bounds, ABC-XYZ segmentation, overbooking & ring-fence checks verified.")


def test_ml_velocity_and_warehouse_sync_cadence():
    print("\n>>> Running Test 12: Ridge ML Velocity Scoring & Adaptive Warehouse Sync Cadence...")
    resp = optimize_inventory(OptimizationRequest(budget=250000.0), get_seed_inventory())
    assert 0.0 <= resp.ml_model_r2 <= 1.0
    assert resp.ml_hot_sku_count >= 1
    expected_minutes = {
        VelocityTier.HOT_FAST_BURN: 5,
        VelocityTier.WARM_STEADY: 60,
        VelocityTier.SLOW_BATCH: 1440,
        VelocityTier.COLD_DORMANT: 10080,
    }
    for item in resp.allocations:
        assert not np.isnan(item.ml_daily_burn_rate) and item.ml_daily_burn_rate >= 0.0
        assert not np.isnan(item.days_of_supply) and item.days_of_supply >= 0.0
        assert 0.0 <= item.order_request_pressure_score <= 100.0
        assert item.polling_interval_minutes == expected_minutes[item.velocity_tier]
    mle = next(a for a in resp.allocations if a.sku_id == "MLE-HTL-03")
    assert mle.velocity_tier == VelocityTier.COLD_DORMANT
    assert mle.polling_interval_minutes == 10080

    sup = client.post("/api/v1/supplier-integration/payload", json={"budget": 250000.0})
    assert sup.status_code == 200
    schedules = sup.json()["supplier_feed_schedules"]
    assert len(schedules) == len(resp.allocations)
    assert schedules[0]["polling_interval_minutes"] <= schedules[-1]["polling_interval_minutes"]
    assert 0.0 <= resp.ml_model_wape_pct <= 50.0
    print(f"  [PASS] ML Velocity (WAPE={resp.ml_model_wape_pct:.1f}%, Hot={resp.ml_hot_sku_count}) & adaptive sync verified.")


def test_comp_set_benchmark_and_retail_undercut():
    print("\n>>> Running Test 13: Dynamic Comp-Set Benchmarking, Metadata Tags & Undercut Pricing...")
    resp = optimize_inventory(OptimizationRequest(budget=250000.0), get_seed_inventory())
    for item in resp.allocations:
        assert item.star_or_cabin != ""
        assert item.location_tag != ""
        assert item.comp_set_market_avg > 0.0
        assert item.comp_set_wholesale_avg > 0.0
        assert item.agent_undercut_pct >= 0.0
        assert item.recommended_selling_price < item.current_market_price
    print("  [PASS] Comp-set peer benchmarks, metadata tags & retail undercut verified.")


if __name__ == "__main__":
    print("=================================================================")
    print("   TBO FORWARD MATHEMATICAL OPTIMIZATION CORE TEST HARNESS       ")
    print("=================================================================")
    try:
        test_standard_optimization()
        test_micro_budget_fuzz()
        test_cancellation_shock_and_distress_exclusion()
        test_destination_concentration()
        test_integrality_and_min_lot_size()
        test_corridor_coupling()
        test_zero_division_guard()
        test_wash_clause_simulation_and_404()
        test_locked_lots_custom_markup_and_csv_security()
        test_forecast_periods_timing_cost_shock_and_supplier_api()
        test_enterprise_failure_mode_guards()
        test_ml_velocity_and_warehouse_sync_cadence()
        test_comp_set_benchmark_and_retail_undercut()
        print("\n=================================================================")
        print("   ALL 10 RED-TEAM TEST SUITES PASSED FLAWLESSLY (100% GREEN)    ")
        print("=================================================================")
    except AssertionError as e:
        print(f"\n[FAIL] Test assertion error: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"\n[ERROR] Unexpected test exception: {e}")
        sys.exit(1)
