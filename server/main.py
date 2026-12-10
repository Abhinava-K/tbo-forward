"""
TBO FORWARD: FastAPI Application Entrypoint
Registers modular routers and CORS middleware.
"""

from pathlib import Path
import sys

_SERVER_DIR = str(Path(__file__).resolve().parent)
if _SERVER_DIR not in sys.path:
    sys.path.insert(0, _SERVER_DIR)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import auth, discovery, health, inventory, optimization

app = FastAPI(
    title="TBO Forward Optimization Core",
    description="Mathematical Inventory & Capital Allocation Suite for B2B Travel Distribution",
    version="1.4.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(inventory.router)
app.include_router(optimization.router)
app.include_router(discovery.router)
