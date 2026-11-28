"""Optimization, Wash-Clause simulation, and Supplier Integration payload endpoints."""

from typing import List
from fastapi import APIRouter

from app.engine.milp_solver import optimize_inventory
from app.engine.wash_simulator import simulate_wash_clause
from app.schemas import (
    ActionSignal,
    OptimizationRequest,
    OptimizationResponse,
    SupplierDistressStopSale,
    SupplierIntegrationPayload,
    SupplierPurchaseOrderPayload,
    SupplierRateAuditRFQ,
    WashClauseSimRequest,
    WashClauseSimResponse,
)

router = APIRouter(prefix="/api/v1", tags=["Optimization"])


@router.post("/optimize", response_model=OptimizationResponse)
def optimize_inventory_endpoint(req: OptimizationRequest):
    return optimize_inventory(req)


@router.post("/simulate-wash-clause", response_model=WashClauseSimResponse)
def simulate_wash_clause_endpoint(req: WashClauseSimRequest):
    return simulate_wash_clause(req)


@router.post("/supplier-integration/payload", response_model=SupplierIntegrationPayload)
def generate_supplier_integration_payload(req: OptimizationRequest):
    """Generates GDS / Hotel Extranet POs, Rate Audit RFQs, and Distress Stop-Sales."""
    opt = optimize_inventory(req)
    pos: List[SupplierPurchaseOrderPayload] = []
    rfqs: List[SupplierRateAuditRFQ] = []
    stop_sales: List[SupplierDistressStopSale] = []

    for item in opt.allocations:
        if item.recommended_units > 0:
            pos.append(
                SupplierPurchaseOrderPayload(
                    sku_id=item.sku_id,
                    supplier_block_name=item.name,
                    destination=item.destination,
                    asset_type=item.asset_type,
                    travel_window=item.travel_window,
                    committed_units=item.recommended_units,
                    min_lot_size=item.min_lot_size,
                    agreed_net_rate=item.wholesale_cost,
                    total_commitment_usd=item.capital_allocated,
                    recommended_b2b_sell_rate=item.recommended_selling_price,
                    wash_cutoff_days=item.wash_cutoff_days,
                    effective_wash_salvage_pct=round(item.effective_wash_salvage_rate * 100.0, 1),
                    execution_timing=item.purchase_timing_label,
                    approval_state="APPROVED_LOCKED" if item.is_locked else "RECOMMENDED_PO",
                )
            )
        if item.action_signal == ActionSignal.NEGOTIATE:
            rfqs.append(
                SupplierRateAuditRFQ(
                    sku_id=item.sku_id,
                    supplier_block_name=item.name,
                    destination=item.destination,
                    current_net_rate=item.wholesale_cost,
                    target_net_rate=round(item.wholesale_cost * 0.85, 2),
                    observed_l2b_ratio=item.l2b_ratio,
                    reason="High search traffic with low conversion; request 15% net wholesale reduction before pre-buy.",
                )
            )
        if item.action_signal == ActionSignal.LIQUIDATE:
            stop_sales.append(
                SupplierDistressStopSale(
                    sku_id=item.sku_id,
                    supplier_block_name=item.name,
                    destination=item.destination,
                    days_to_departure=item.days_to_departure,
                    fire_sale_floor_rate=item.liquidation_break_even_price,
                    pacing_pct=round(item.current_pacing_pct * 100.0, 1),
                )
            )

    return SupplierIntegrationPayload(
        generated_at_dataset=opt.dataset_name,
        total_committed_capital_usd=opt.total_allocated,
        total_bookable_units=opt.total_bookable_units,
        purchase_orders=pos,
        rate_audit_rfqs=rfqs,
        distress_stop_sales=stop_sales,
    )
