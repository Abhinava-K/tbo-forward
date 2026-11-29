"""Thin FastAPI router translating HTTP requests into pure domain engine calls."""

from fastapi import APIRouter, HTTPException

from app.data.inventory_store import get_active_dataset_name, get_active_inventory
from app.engine.milp_solver import optimize_inventory
from app.engine.supplier_mapper import build_supplier_integration_payload
from app.engine.wash_simulator import simulate_wash_clause
from app.schemas import (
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
