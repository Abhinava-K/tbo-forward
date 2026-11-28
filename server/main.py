"""
TBO MERIDIAN: FastAPI Application Entrypoint
Registers modular routers and CORS middleware; re-exports core symbols for test/CLI compatibility.
"""

from pathlib import Path
import sys

_SERVER_DIR = str(Path(__file__).resolve().parent)
if _SERVER_DIR not in sys.path:
    sys.path.insert(0, _SERVER_DIR)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.data.inventory_store import get_active_inventory, get_seed_inventory
from app.engine.forecaster import classify_travel_period, evaluate_sku_parameters
from app.engine.milp_solver import optimize_inventory, run_milp_solver, run_naive_greedy_baseline
from app.engine.wash_simulator import simulate_wash_clause
from app.routers import health, inventory, optimization
from app.schemas import (
    ActionSignal,
    AssetType,
    InventorySKU,
    L2BRegime,
    OptimizationRequest,
    OptimizationResponse,
    WashClauseSimRequest,
    WashClauseSimResponse,
)

app = FastAPI(
    title="TBO Meridian Optimization Core",
    description="Mathematical Inventory & Capital Allocation Suite for B2B Travel Distribution",
    version="1.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(inventory.router)
app.include_router(optimization.router)

__all__ = [
    "app",
    "ActionSignal",
    "AssetType",
    "InventorySKU",
    "L2BRegime",
    "OptimizationRequest",
    "OptimizationResponse",
    "WashClauseSimRequest",
    "WashClauseSimResponse",
    "classify_travel_period",
    "evaluate_sku_parameters",
    "get_active_inventory",
    "get_seed_inventory",
    "optimize_inventory",
    "run_milp_solver",
    "run_naive_greedy_baseline",
    "simulate_wash_clause",
]
