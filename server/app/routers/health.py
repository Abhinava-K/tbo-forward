"""Health check endpoint."""

from fastapi import APIRouter

from app.data.inventory_store import get_active_dataset_name, get_active_inventory

router = APIRouter(prefix="/api/v1", tags=["Health"])


@router.get("/health")
def health_check():
    return {
        "status": "HEALTHY",
        "service": "TBO Meridian Optimization Core",
        "engine": "Demand Forecast + Stochastic 2-Stage SciPy MILP + Supplier Integration",
        "version": "1.3.0",
        "active_skus": len(get_active_inventory()),
        "dataset_name": get_active_dataset_name(),
    }
