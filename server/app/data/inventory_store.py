"""Seed inventory dataset, active store state, and hardened CSV import/export utilities."""

import csv
import io
import json
from pathlib import Path
import re
import threading
from typing import List

from app.schemas import AssetType, InventorySKU

DEFAULT_DATASET_NAME = "Q4-Q1 Winter Benchmark Suite"
MAX_CSV_BYTES = 2_000_000
MAX_CSV_SKUS = 500
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

REQUIRED_CSV_COLUMNS = {
    "sku_id",
    "name",
    "destination",
    "asset_type",
    "travel_window",
    "days_to_departure",
    "wholesale_cost",
    "current_market_price",
    "historical_bookings",
    "search_volume",
    "baseline_l2b",
    "was_sold_out",
    "post_sellout_searches",
    "cancellation_rate",
    "demand_std_dev",
    "physical_capacity",
    "min_lot_size",
    "price_elasticity",
}


def sanitize_filename(filename: str) -> str:
    """Strips directory segments and unsafe characters from user-supplied filenames."""
    base = filename.replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")
    return (cleaned or "custom_inventory.csv")[:80]


def _neutralize_csv_cell(value: object) -> object:
    """Prevents spreadsheet formula injection when exporting CSV cells."""
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return f"'{value}"
    return value


def get_seed_inventory() -> List[InventorySKU]:
    """Returns the deterministic Q4-Q1 benchmark inventory across 7 destinations."""
    return [
        InventorySKU(
            sku_id="DXB-HTL-01",
            name="Atlantis The Palm - Deluxe Block",
            destination="Dubai",
            asset_type=AssetType.HOTEL,
            travel_window="2026-12-15 to 2026-12-30",
            days_to_departure=35,
            wholesale_cost=320.0,
            current_market_price=460.0,
            historical_bookings=180,
            search_volume=4500,
            baseline_l2b=25.0,
            was_sold_out=True,
            post_sellout_searches=2200,
            cancellation_rate=0.08,
            demand_std_dev=28.0,
            physical_capacity=300,
            min_lot_size=10,
            price_elasticity=-1.15,
            external_signal="NYE Gala & Dubai Shopping Festival Surge",
            external_signal_category="SEASONAL",
            current_pacing_pct=1.35,
            wash_cutoff_days=21,
            wash_salvage_rate=0.70,
            correlated_sku_id="DXB-FLT-02",
            star_or_cabin="5-Star Luxury",
            location_tag="Beachfront",
            amenity_tags=["Waterpark Access", "Half Board", "Private Beach"],
            hotel_chain="Kerzner / Atlantis",
            persona_fit="Family & Leisure",
        ),
        InventorySKU(
            sku_id="DXB-FLT-02",
            name="DEL-DXB Direct Charter Allotment",
            destination="Dubai",
            asset_type=AssetType.FLIGHT,
            travel_window="2026-12-18 to 2026-12-28",
            days_to_departure=38,
            wholesale_cost=210.0,
            current_market_price=295.0,
            historical_bookings=240,
            search_volume=7200,
            baseline_l2b=30.0,
            was_sold_out=True,
            post_sellout_searches=3600,
            cancellation_rate=0.04,
            demand_std_dev=35.0,
            physical_capacity=400,
            min_lot_size=20,
            price_elasticity=-1.35,
            external_signal="High Outbound Delhi Holiday Corridor Demand",
            external_signal_category="SEASONAL",
            current_pacing_pct=1.20,
            wash_cutoff_days=30,
            wash_salvage_rate=0.50,
            correlated_sku_id="DXB-HTL-01",
            star_or_cabin="Economy Charter",
            location_tag="Direct Nonstop",
            amenity_tags=["30kg Baggage", "Hot Meal", "Group Seat Lock"],
            hotel_chain="Emirates Charter",
            persona_fit="Family & Leisure",
        ),
        InventorySKU(
            sku_id="MLE-HTL-03",
            name="Sun Siyam Olhuveli Water Villa",
            destination="Maldives",
            asset_type=AssetType.HOTEL,
            travel_window="2027-01-05 to 2027-01-20",
            days_to_departure=56,
            wholesale_cost=580.0,
            current_market_price=640.0,
            historical_bookings=25,
            search_volume=68000,
            baseline_l2b=60.0,
            was_sold_out=False,
            post_sellout_searches=0,
            cancellation_rate=0.22,
            demand_std_dev=40.0,
            physical_capacity=120,
            min_lot_size=5,
            price_elasticity=-2.40,
            external_signal="Window-Shopping Honeymoon Inquiries (Unconverted)",
            external_signal_category="PRICE_FRICTION",
            current_pacing_pct=0.45,
            wash_cutoff_days=30,
            wash_salvage_rate=0.80,
            correlated_sku_id=None,
            star_or_cabin="5-Star Luxury",
            location_tag="Water Villa",
            amenity_tags=["All Inclusive", "Seaplane Transfer", "Private Pool"],
            hotel_chain="Sun Siyam Resorts",
            persona_fit="Couples & Honeymoon",
        ),
        InventorySKU(
            sku_id="SIN-HTL-04",
            name="Marina Bay Sands - Premier Tier",
            destination="Singapore",
            asset_type=AssetType.HOTEL,
            travel_window="2026-11-28 to 2026-12-10",
            days_to_departure=12,
            wholesale_cost=410.0,
            current_market_price=550.0,
            historical_bookings=150,
            search_volume=5250,
            baseline_l2b=35.0,
            was_sold_out=True,
            post_sellout_searches=1400,
            cancellation_rate=0.06,
            demand_std_dev=18.0,
            physical_capacity=220,
            min_lot_size=10,
            price_elasticity=-1.20,
            external_signal="FinTech Festival & Asia Business Expo Hub",
            external_signal_category="BUSINESS_EXPO",
            current_pacing_pct=0.88,
            wash_cutoff_days=14,
            wash_salvage_rate=0.60,
            correlated_sku_id=None,
            star_or_cabin="5-Star Luxury",
            location_tag="City Center",
            amenity_tags=["Infinity Pool", "Expo Shuttle", "Breakfast"],
            hotel_chain="Marina Bay Sands",
            persona_fit="Business & MICE",
        ),
        InventorySKU(
            sku_id="GOI-HTL-05",
            name="Taj Exotica Resort & Spa Suite",
            destination="Goa",
            asset_type=AssetType.HOTEL,
            travel_window="2026-12-20 to 2027-01-04",
            days_to_departure=40,
            wholesale_cost=190.0,
            current_market_price=280.0,
            historical_bookings=310,
            search_volume=6200,
            baseline_l2b=20.0,
            was_sold_out=True,
            post_sellout_searches=2800,
            cancellation_rate=0.14,
            demand_std_dev=45.0,
            physical_capacity=500,
            min_lot_size=15,
            price_elasticity=-1.30,
            external_signal="Sunburn Festival & Domestic Year-End Leisure",
            external_signal_category="ENTERTAINMENT",
            current_pacing_pct=1.40,
            wash_cutoff_days=21,
            wash_salvage_rate=0.75,
            correlated_sku_id=None,
            star_or_cabin="5-Star Luxury",
            location_tag="Beachfront",
            amenity_tags=["Spa Credit", "Festival Transfer", "Breakfast"],
            hotel_chain="Taj Hotels",
            persona_fit="Family & Leisure",
        ),
        InventorySKU(
            sku_id="BKK-FLT-06",
            name="BOM-BKK Morning Corridor Block",
            destination="Bangkok",
            asset_type=AssetType.FLIGHT,
            travel_window="2026-12-10 to 2026-12-24",
            days_to_departure=30,
            wholesale_cost=165.0,
            current_market_price=235.0,
            historical_bookings=290,
            search_volume=8700,
            baseline_l2b=30.0,
            was_sold_out=False,
            post_sellout_searches=0,
            cancellation_rate=0.09,
            demand_std_dev=30.0,
            physical_capacity=350,
            min_lot_size=25,
            price_elasticity=-1.50,
            external_signal="Winter Visa-Free Outbound Leisure Flow",
            external_signal_category="SEASONAL",
            current_pacing_pct=1.15,
            wash_cutoff_days=21,
            wash_salvage_rate=0.65,
            correlated_sku_id=None,
            star_or_cabin="Economy Direct",
            location_tag="Direct Nonstop",
            amenity_tags=["20kg Baggage", "Morning Slot", "Group Fare"],
            hotel_chain="IndiGo",
            persona_fit="Family & Leisure",
        ),
        InventorySKU(
            sku_id="LON-FLT-07",
            name="DEL-LHR Business Class Allotment",
            destination="London",
            asset_type=AssetType.FLIGHT,
            travel_window="2027-01-10 to 2027-01-25",
            days_to_departure=61,
            wholesale_cost=1150.0,
            current_market_price=1590.0,
            historical_bookings=65,
            search_volume=2600,
            baseline_l2b=40.0,
            was_sold_out=True,
            post_sellout_searches=800,
            cancellation_rate=0.05,
            demand_std_dev=12.0,
            physical_capacity=100,
            min_lot_size=5,
            price_elasticity=-0.95,
            external_signal="Post-Holiday Corporate & Student Travel Wave",
            external_signal_category="BUSINESS_EXPO",
            current_pacing_pct=1.05,
            wash_cutoff_days=45,
            wash_salvage_rate=0.70,
            correlated_sku_id=None,
            star_or_cabin="Business Class",
            location_tag="Direct Nonstop",
            amenity_tags=["Lie-Flat Seat", "Lounge Access", "40kg Baggage"],
            hotel_chain="British Airways",
            persona_fit="Business & MICE",
        ),
        InventorySKU(
            sku_id="DPS-HTL-08",
            name="Ayana Resort Uluwatu Ocean View",
            destination="Bali",
            asset_type=AssetType.HOTEL,
            travel_window="2026-12-05 to 2026-12-19",
            days_to_departure=14,
            wholesale_cost=240.0,
            current_market_price=330.0,
            historical_bookings=195,
            search_volume=6825,
            baseline_l2b=35.0,
            was_sold_out=False,
            post_sellout_searches=0,
            cancellation_rate=0.25,
            demand_std_dev=25.0,
            physical_capacity=260,
            min_lot_size=10,
            price_elasticity=-1.45,
            external_signal="Tropical Monsoon Weather Advisory",
            external_signal_category="WEATHER_RISK",
            current_pacing_pct=0.68,
            wash_cutoff_days=15,
            wash_salvage_rate=0.75,
            correlated_sku_id=None,
            star_or_cabin="5-Star Luxury",
            location_tag="Cliffside Resort",
            amenity_tags=["Ocean View", "Breakfast", "Late Checkout"],
            hotel_chain="Ayana Hospitality",
            persona_fit="Couples & Honeymoon",
        ),
    ]


_DISCOVERED_STORE_PATH = Path(__file__).resolve().parent / ".discovered_skus.json"
_INVENTORY_LOCK = threading.Lock()
_ACTIVE_INVENTORY: List[InventorySKU] = get_seed_inventory()
_ACTIVE_DATASET_NAME: str = DEFAULT_DATASET_NAME


def _load_persisted_discovered_skus() -> None:
    if not _DISCOVERED_STORE_PATH.exists():
        return
    try:
        raw = json.loads(_DISCOVERED_STORE_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, list):
            for item in reversed(raw):
                if isinstance(item, dict):
                    sku = InventorySKU(**item)
                    _ACTIVE_INVENTORY[:] = [s for s in _ACTIVE_INVENTORY if s.sku_id != sku.sku_id]
                    _ACTIVE_INVENTORY.insert(0, sku)
    except Exception:
        pass


def _save_persisted_discovered_skus(skus: List[InventorySKU]) -> None:
    try:
        tmp = _DISCOVERED_STORE_PATH.with_suffix(".tmp")
        tmp.write_text(
            json.dumps([s.model_dump(mode="json") for s in skus], indent=2),
            encoding="utf-8",
        )
        tmp.replace(_DISCOVERED_STORE_PATH)
    except Exception:
        pass


with _INVENTORY_LOCK:
    _load_persisted_discovered_skus()


def get_active_inventory() -> List[InventorySKU]:
    with _INVENTORY_LOCK:
        return list(_ACTIVE_INVENTORY)


def get_active_dataset_name() -> str:
    return _ACTIVE_DATASET_NAME


def set_active_inventory(skus: List[InventorySKU], dataset_name: str) -> None:
    global _ACTIVE_INVENTORY, _ACTIVE_DATASET_NAME
    with _INVENTORY_LOCK:
        _ACTIVE_INVENTORY = list(skus)
        _ACTIVE_DATASET_NAME = sanitize_filename(dataset_name) if dataset_name != DEFAULT_DATASET_NAME else dataset_name
        if _DISCOVERED_STORE_PATH.exists():
            try:
                _DISCOVERED_STORE_PATH.unlink()
            except Exception:
                pass


def reset_active_inventory() -> tuple[int, str]:
    set_active_inventory(get_seed_inventory(), DEFAULT_DATASET_NAME)
    return len(_ACTIVE_INVENTORY), _ACTIVE_DATASET_NAME


def append_inventory_sku(sku: InventorySKU) -> tuple[InventorySKU, int]:
    """Appends or updates a single InventorySKU in the active desk store and persists it."""
    global _ACTIVE_INVENTORY
    seed_ids = {s.sku_id for s in get_seed_inventory()}
    with _INVENTORY_LOCK:
        is_update = any(item.sku_id == sku.sku_id for item in _ACTIVE_INVENTORY)
        if not is_update and len(_ACTIVE_INVENTORY) >= MAX_CSV_SKUS:
            raise ValueError(f"Active inventory reached maximum limit of {MAX_CSV_SKUS} SKUs.")
        updated = [item for item in _ACTIVE_INVENTORY if item.sku_id != sku.sku_id]
        updated.insert(0, sku)
        _ACTIVE_INVENTORY = updated
        custom_only = [item for item in _ACTIVE_INVENTORY if item.sku_id not in seed_ids]
        _save_persisted_discovered_skus(custom_only)
        return sku, len(_ACTIVE_INVENTORY)


def build_template_csv() -> str:
    """Serializes the seed inventory schema into a downloadable CSV template."""
    output = io.StringIO()
    fields = list(InventorySKU.model_fields.keys())
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for sku in get_seed_inventory():
        dumped = sku.model_dump()
        dumped["amenity_tags"] = "; ".join(sku.amenity_tags)
        row = {k: _neutralize_csv_cell(v) for k, v in dumped.items()}
        row["asset_type"] = sku.asset_type.value
        writer.writerow(row)
    return output.getvalue()


def parse_inventory_csv(csv_content: str) -> List[InventorySKU]:
    """Parses and validates uploaded CSV text into InventorySKU models with size/row bounds."""
    if not csv_content.strip():
        raise ValueError("Uploaded CSV content is empty.")
    if len(csv_content.encode("utf-8")) > MAX_CSV_BYTES:
        raise ValueError("Uploaded CSV exceeds 2 MB limit.")

    reader = csv.DictReader(io.StringIO(csv_content.strip()))
    if not reader.fieldnames:
        raise ValueError("Invalid CSV header.")

    missing = REQUIRED_CSV_COLUMNS - {f.strip() for f in reader.fieldnames}
    if missing:
        raise ValueError(f"CSV missing required columns: {', '.join(sorted(missing))}")

    parsed: List[InventorySKU] = []
    seen_ids: set[str] = set()
    for idx, raw_row in enumerate(reader, start=2):
        if len(parsed) >= MAX_CSV_SKUS:
            raise ValueError(f"CSV exceeds maximum supported limit of {MAX_CSV_SKUS} SKUs.")
        row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
        try:
            sku_id = row["sku_id"]
            if sku_id in seen_ids:
                raise ValueError(f"Duplicate sku_id '{sku_id}'.")
            seen_ids.add(sku_id)
            sold_out_val = str(row.get("was_sold_out", "false")).lower() in ("true", "1", "yes")
            parsed.append(
                InventorySKU(
                    sku_id=sku_id,
                    name=row["name"],
                    destination=row["destination"],
                    asset_type=AssetType(row["asset_type"].upper()),
                    travel_window=row["travel_window"],
                    days_to_departure=int(float(row["days_to_departure"])),
                    wholesale_cost=float(row["wholesale_cost"]),
                    current_market_price=float(row["current_market_price"]),
                    historical_bookings=int(float(row["historical_bookings"])),
                    search_volume=int(float(row["search_volume"])),
                    baseline_l2b=float(row["baseline_l2b"]),
                    was_sold_out=sold_out_val,
                    post_sellout_searches=int(float(row["post_sellout_searches"])),
                    cancellation_rate=float(row["cancellation_rate"]),
                    demand_std_dev=float(row["demand_std_dev"]),
                    physical_capacity=int(float(row["physical_capacity"])),
                    min_lot_size=max(1, int(float(row["min_lot_size"]))),
                    price_elasticity=float(row["price_elasticity"]),
                    external_signal=row.get("external_signal") or "Custom Market Telemetry",
                    external_signal_category=row.get("external_signal_category") or "SEASONAL",
                    current_pacing_pct=float(row.get("current_pacing_pct") or 1.0),
                    wash_cutoff_days=int(float(row.get("wash_cutoff_days") or 14)),
                    wash_salvage_rate=float(row.get("wash_salvage_rate") or 0.5),
                    correlated_sku_id=row.get("correlated_sku_id") or None,
                    star_or_cabin=row.get("star_or_cabin") or ("Economy Direct" if row["asset_type"].upper() == "FLIGHT" else "4-Star"),
                    location_tag=row.get("location_tag") or ("Direct Nonstop" if row["asset_type"].upper() == "FLIGHT" else "City Center"),
                    amenity_tags=[
                        t.strip()
                        for t in str(row.get("amenity_tags") or "").replace("|", ";").split(";")
                        if t.strip()
                    ],
                )
            )
        except Exception as exc:
            raise ValueError(f"Row {idx} invalid: {exc}") from exc

    if not parsed:
        raise ValueError("CSV contained zero data rows.")

    return parsed
