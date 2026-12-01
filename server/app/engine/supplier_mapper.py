"""Domain mapper translating optimization results into Supplier Extranet & GDS payloads."""

from typing import List

from app.schemas import (
    ActionSignal,
    OptimizationResponse,
    SupplierDistressStopSale,
    SupplierFeedSchedule,
    SupplierIntegrationPayload,
    SupplierPurchaseOrderPayload,
    SupplierRateAuditRFQ,
)


def build_supplier_integration_payload(opt: OptimizationResponse) -> SupplierIntegrationPayload:
    """Builds structured PO, rate-audit RFQ, distress stop-sale, and supplier feed cadence directives."""
    pos: List[SupplierPurchaseOrderPayload] = []
    rfqs: List[SupplierRateAuditRFQ] = []
    stop_sales: List[SupplierDistressStopSale] = []
    feed_schedules: List[SupplierFeedSchedule] = []

    for item in opt.allocations:
        feed_schedules.append(
            SupplierFeedSchedule(
                sku_id=item.sku_id,
                supplier_block_name=item.name,
                destination=item.destination,
                velocity_tier=item.velocity_tier,
                polling_cadence=item.polling_cadence,
                polling_interval_minutes=item.polling_interval_minutes,
                ml_daily_burn_rate=item.ml_daily_burn_rate,
                days_of_supply=item.days_of_supply,
                order_request_pressure_score=item.order_request_pressure_score,
            )
        )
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

    feed_schedules.sort(
        key=lambda n: (n.polling_interval_minutes, -n.order_request_pressure_score)
    )

    return SupplierIntegrationPayload(
        generated_at_dataset=opt.dataset_name,
        total_committed_capital_usd=opt.total_allocated,
        total_bookable_units=opt.total_bookable_units,
        purchase_orders=pos,
        rate_audit_rfqs=rfqs,
        distress_stop_sales=stop_sales,
        supplier_feed_schedules=feed_schedules,
    )
