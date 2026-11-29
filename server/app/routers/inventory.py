"""Inventory ingestion, template export, and reset endpoints."""

from typing import List
from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse

from app.data.inventory_store import (
    MAX_CSV_SKUS,
    build_template_csv,
    get_active_inventory,
    parse_inventory_csv,
    reset_active_inventory,
    sanitize_filename,
    set_active_inventory,
)
from app.schemas import CsvUploadRequest, InventorySKU

router = APIRouter(prefix="/api/v1/inventory", tags=["Inventory"])


@router.get("", response_model=List[InventorySKU])
def get_inventory():
    return get_active_inventory()


@router.get("/template-csv")
def get_inventory_template_csv():
    return PlainTextResponse(
        content=build_template_csv(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=tbo_forward_inventory_template.csv"},
    )


@router.post("/upload-csv")
def upload_inventory_csv(payload: CsvUploadRequest):
    try:
        parsed = parse_inventory_csv(payload.csv_content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    safe_name = sanitize_filename(payload.filename)
    set_active_inventory(parsed, safe_name)
    return {"status": "UPLOADED", "count": len(parsed), "dataset_name": safe_name}


@router.post("/import")
def import_inventory_json(skus: List[InventorySKU], dataset_name: str = "Custom API Import"):
    if not skus:
        raise HTTPException(status_code=400, detail="Inventory list cannot be empty.")
    if len(skus) > MAX_CSV_SKUS:
        raise HTTPException(status_code=400, detail=f"Inventory exceeds {MAX_CSV_SKUS} SKU limit.")
    safe_name = sanitize_filename(dataset_name)
    set_active_inventory(skus, safe_name)
    return {"status": "IMPORTED", "count": len(skus), "dataset_name": safe_name}


@router.post("/reset")
def reset_inventory():
    count, dataset_name = reset_active_inventory()
    return {"status": "RESET", "count": count, "dataset_name": dataset_name}
