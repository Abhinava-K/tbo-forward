"""Thin FastAPI router translating HTTP requests into pure domain engine calls."""

from fastapi import APIRouter, HTTPException

from app.data.inventory_store import get_active_dataset_name, get_active_inventory
from app.engine.forecaster import evaluate_sku_parameters
from app.engine.milp_solver import optimize_inventory
from app.engine.persona_learning import (
    get_learning_telemetry,
    record_block_feedback,
    reset_feedback_learning,
)
from app.engine.supplier_mapper import build_supplier_integration_payload
from app.engine.wash_simulator import simulate_wash_clause
from app.schemas import (
    BlockFeedbackRequest,
    ModelLearningTelemetry,
    OptimizationRequest,
    OptimizationResponse,
    SupplierIntegrationPayload,
    WashClauseSimRequest,
    WashClauseSimResponse,
)

router = APIRouter(prefix="/api/v1", tags=["Optimization"])


@router.post("/optimize", response_model=OptimizationResponse)
def optimize_inventory_endpoint(req: OptimizationRequest):
    return optimize_inventory(req, get_active_inventory(), get_active_dataset_name())


@router.post("/simulate-wash-clause", response_model=WashClauseSimResponse)
def simulate_wash_clause_endpoint(req: WashClauseSimRequest):
    skus = {s.sku_id: s for s in get_active_inventory()}
    sku = skus.get(req.sku_id)
    if sku is None:
        raise HTTPException(
            status_code=404, detail=f"SKU '{req.sku_id}' not found in active inventory."
        )
    return simulate_wash_clause(sku, req)


@router.post("/supplier-integration/payload", response_model=SupplierIntegrationPayload)
def generate_supplier_integration_payload(req: OptimizationRequest):
    opt = optimize_inventory(req, get_active_inventory(), get_active_dataset_name())
    return build_supplier_integration_payload(opt)


@router.get("/learning-telemetry", response_model=ModelLearningTelemetry)
def get_learning_telemetry_endpoint():
    return get_learning_telemetry()


@router.post("/feedback", response_model=ModelLearningTelemetry)
def submit_block_feedback_endpoint(fb: BlockFeedbackRequest):
    inventory = get_active_inventory()
    sku = next((s for s in inventory if s.sku_id == fb.sku_id), None)
    if sku is None:
        raise HTTPException(
            status_code=404, detail=f"SKU '{fb.sku_id}' not found in active inventory."
        )
    req = OptimizationRequest(season_override=fb.season_regime)
    opt = optimize_inventory(req, inventory, get_active_dataset_name())
    line = next((a for a in opt.allocations if a.sku_id == fb.sku_id), None)
    params = evaluate_sku_parameters(sku, req)
    predicted_units = line.recommended_units if line else 0
    rec_price = line.recommended_selling_price if line else params["rec_price"]
    predicted_profit = line.expected_net_profit if line else 0.0
    return record_block_feedback(
        sku=sku,
        fb=fb,
        predicted_units=predicted_units,
        rec_price=rec_price,
        eff_cost=params["eff_wholesale_cost"],
        predicted_profit=predicted_profit,
    )


@router.post("/feedback/reset", response_model=ModelLearningTelemetry)
def reset_block_feedback_endpoint():
    return reset_feedback_learning()
