"""Newsvendor Critical Fractile Wash-Clause Contract Simulator."""

from fastapi import HTTPException
import numpy as np
from scipy.stats import norm

from app.data.inventory_store import get_active_inventory
from app.engine.forecaster import evaluate_sku_parameters
from app.schemas import (
    InventorySKU,
    L2BRegime,
    OptimizationRequest,
    WashClauseSimRequest,
    WashClauseSimResponse,
)


def _evaluate_newsvendor_contract(
    sku: InventorySKU,
    mu: float,
    sigma: float,
    discount_pct: float,
    wash_refund_pct: float,
    eff_wholesale_cost: float,
) -> tuple[int, float, float, float]:
    """Computes optimal Q* = F^-1((p - c) / (p - s)) and expected profit over a 41-point Normal grid."""
    retail = sku.current_market_price
    sell_price = max(eff_wholesale_cost * 1.05, retail * 0.95)
    cost = retail * (1.0 - discount_pct)
    salvage = cost * wash_refund_pct

    denom = max(sell_price - salvage, 1e-6)
    cf = float(np.clip((sell_price - cost) / denom, 0.02, 0.98))

    sigma_eff = max(sigma, 1.0)
    q_star = mu + float(norm.ppf(cf)) * sigma_eff
    units = int(np.clip(round(q_star), sku.min_lot_size, sku.physical_capacity))
    if mu < sku.min_lot_size * 0.5:
        units = 0

    if units == 0:
        return 0, 0.0, 0.0, 0.0

    z_grid = np.linspace(-2.5, 2.5, 41)
    weights = norm.pdf(z_grid)
    weights = weights / np.sum(weights)
    d_grid = np.maximum(0.0, mu + z_grid * sigma_eff)

    exp_sold = float(np.sum(weights * np.minimum(units, d_grid)))
    exp_unsold = max(0.0, float(units) - exp_sold)
    spoilage = exp_unsold * max(0.0, cost - salvage)
    profit = exp_sold * (sell_price - cost) - spoilage
    cap = units * cost
    roi = (profit / cap * 100.0) if cap > 0 else 0.0
    return units, round(profit, 2), round(spoilage, 2), round(roi, 2)


def simulate_wash_clause(req: WashClauseSimRequest) -> WashClauseSimResponse:
    """Compares Contract A (deep discount, no wash) vs Contract B (moderate discount, flexible wash)."""
    skus = {s.sku_id: s for s in get_active_inventory()}
    if req.sku_id not in skus:
        raise HTTPException(
            status_code=404, detail=f"SKU '{req.sku_id}' not found in active inventory."
        )
    sku = skus[req.sku_id]

    p = evaluate_sku_parameters(sku, OptimizationRequest(cancellation_shock=req.cancellation_shock))
    mu = p["net_demand"]
    uncertainty_mult = (
        1.35 if sku.current_pacing_pct < 0.80 or p["regime"] == L2BRegime.PRICE_FRICTION else 1.0
    )
    sigma = max(p["sigma_net"] * uncertainty_mult, mu * 0.15)

    units_a, profit_a, spoil_a, roi_a = _evaluate_newsvendor_contract(
        sku, mu, sigma, req.contract_a_discount_pct, req.contract_a_wash_refund_pct, p["eff_wholesale_cost"]
    )

    effective_b_refund = (
        req.contract_b_wash_refund_pct if sku.days_to_departure > req.contract_b_cutoff_days else 0.0
    )
    units_b, profit_b, spoil_b, roi_b = _evaluate_newsvendor_contract(
        sku, mu, sigma, req.contract_b_discount_pct, effective_b_refund, p["eff_wholesale_cost"]
    )

    if profit_b >= profit_a:
        rec = "CONTRACT_B_FLEXIBLE_WASH"
        reason = (
            f"Contract B yields ${profit_b - profit_a:,.2f} higher risk-adjusted profit "
            f"({units_b} optimal units vs {units_a}). "
            f"The {effective_b_refund*100:.0f}% wash refund cuts expected spoilage by ${max(0.0, spoil_a - spoil_b):,.2f}."
        )
    else:
        rec = "CONTRACT_A_DEEP_DISCOUNT"
        reason = (
            f"Contract A yields ${profit_a - profit_b:,.2f} more net profit ({units_a} optimal units vs {units_b}) "
            f"because strong demand stability makes the {req.contract_a_discount_pct*100:.0f}% wholesale discount "
            f"outweigh the wash insurance premium."
        )

    return WashClauseSimResponse(
        sku_id=sku.sku_id,
        name=sku.name,
        contract_a_optimal_units=units_a,
        contract_a_net_profit=profit_a,
        contract_a_spoilage_risk=spoil_a,
        contract_a_roi_pct=roi_a,
        contract_b_optimal_units=units_b,
        contract_b_net_profit=profit_b,
        contract_b_spoilage_risk=spoil_b,
        contract_b_roi_pct=roi_b,
        recommended_contract=rec,
        recommendation_reason=reason,
    )
