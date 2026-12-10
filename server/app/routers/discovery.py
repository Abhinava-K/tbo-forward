"""Live web hotel discovery & TBO dashboard onboarding endpoints."""

from typing import Optional
from fastapi import APIRouter, Header, HTTPException, Query

from app.data.inventory_store import append_inventory_sku
from app.engine.auth import validate_session_token
from app.engine.live_discovery import (
    build_sku_from_discovered_hotel,
    discover_live_hotels,
)
from app.schemas import (
    LiveDiscoveryResponse,
    PushHotelToDashboardRequest,
    PushHotelToDashboardResponse,
    SeasonRegime,
)

router = APIRouter(prefix="/api/v1/discovery", tags=["Live Hotel Discovery"])


@router.get("/hotels", response_model=LiveDiscoveryResponse)
def get_live_nearby_hotels(
    locality: str = Query(..., min_length=2, max_length=80, description="City or locality to search"),
    radius_km: Optional[float] = Query(None, ge=2.0, le=50.0, description="Optional search radius in km (defaults to city-wide)"),
    season: SeasonRegime = Query(SeasonRegime.AUTO, description="Season regime override"),
    travel_window: Optional[str] = Query(None, max_length=60, description="Check-in/out window"),
    days_to_departure: Optional[int] = Query(None, ge=1, le=365, description="Days until check-in"),
):
    clean_locality = locality.strip()
    if len(clean_locality) < 2:
        raise HTTPException(status_code=400, detail="Locality must be at least 2 non-space characters.")
    try:
        return discover_live_hotels(
            locality=clean_locality,
            radius_km=radius_km,
            season_override=season,
            travel_window=travel_window,
            days_to_departure=days_to_departure,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Live web hotel discovery failed for '{locality}': {exc}",
        ) from exc


@router.post("/push-to-dashboard", response_model=PushHotelToDashboardResponse)
def push_hotel_to_dashboard(
    payload: PushHotelToDashboardRequest,
    authorization: Optional[str] = Header(default=None),
):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required to add hotels to the desk.")
    token = authorization.split(" ", 1)[1].strip()
    if not token or validate_session_token(token) is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid. Please sign in again.")

    sku = build_sku_from_discovered_hotel(payload)
    try:
        saved_sku, total_count = append_inventory_sku(sku)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return PushHotelToDashboardResponse(
        status="PUSHED_TO_DASHBOARD",
        sku=saved_sku,
        total_inventory_count=total_count,
    )
