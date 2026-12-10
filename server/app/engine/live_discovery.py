"""Real-time web hotel discovery, quality-gated scoring & metadata extraction engine."""

from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import datetime, timezone
import gzip
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import queue
import re
import threading
import time
from typing import Callable, Dict, List, Optional, Tuple, TypeVar
import urllib.error
import urllib.parse
import urllib.request

from app.data.inventory_store import get_active_inventory
from app.engine.forecaster import evaluate_sku_parameters
from app.engine.persona_learning import (
    SEASON_LABELS,
    SEASON_PERSONA_PRIORS,
    get_learning_telemetry,
)
from app.engine.wash_simulator import _evaluate_newsvendor_contract
from app.schemas import (
    AssetType,
    InventorySKU,
    LiveDiscoveryResponse,
    LiveHotelCandidate,
    NearbyPoi,
    OptimizationRequest,
    PushHotelToDashboardRequest,
    SeasonRegime,
)

T = TypeVar("T")

_LODGING_NAME_RE = re.compile(
    r"\b(hotel|hotels|resort|resorts|hostel|motel|inn|guesthouse|guest house|homestay|lodge|suites|oyo|treebo|fabhotel|zostel)\b",
    re.IGNORECASE,
)
_LODGING_OSM_VALUES = {
    "hotel",
    "resort",
    "guest_house",
    "hostel",
    "motel",
    "chalet",
    "apartment",
    "alpine_hut",
}
_EATERY_RE = re.compile(
    r"\b(restaurant|restaurants|dhaba|cafe|coffee|bakery|sweets|mithai|tiffin|bhojanalaya|mess|biryani|kitchen|caterers|catering|fast food|tea stall|juice|pub|bistro|eatery|pure veg|non veg|udupi|snacks|ice cream|food court)\b",
    re.IGNORECASE,
)


def _is_lodging_poi(name: str, tags: Optional[Dict[str, str]] = None) -> bool:
    """Returns True when a candidate POI is actually a hotel/lodging rather than a landmark."""
    if tags:
        t_val = str(tags.get("tourism") or "").lower()
        o_val = str(tags.get("osm_value") or "").lower()
        if t_val in _LODGING_OSM_VALUES or o_val in _LODGING_OSM_VALUES:
            return True
    return bool(_LODGING_NAME_RE.search(name))

_USER_AGENT = "TBO-Forward-Discovery/1.1 (hackathon-procurement-desk)"
_OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# Thread-safe TTL + disk-backed SWR caches + singleflight request coalescing
_CACHE_LOCK = threading.Lock()
_GEOCODE_CACHE: Dict[str, Tuple[float, Tuple[float, float, str, str, float]]] = {}
_WEATHER_CACHE: Dict[str, Tuple[float, Tuple[str, Optional[float], Optional[int]]]] = {}
_DISCOVERY_CACHE: Dict[str, Tuple[float, LiveDiscoveryResponse]] = {}

_GEOCODE_TTL_SEC = 86400.0
_WEATHER_TTL_SEC = 1800.0
_DISCOVERY_TTL_SEC = 900.0
_DISCOVERY_STALE_TTL_SEC = 21600.0
_MAX_SMALL_CACHE = 256
_MAX_DISCOVERY_CACHE = 64
_MAX_DISK_DISCOVERY_CACHE = 32
_MAX_DISK_GEOCODE_CACHE = 128
_MAX_HTTP_BYTES = 4_000_000

_DISK_CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / ".discovery_cache.json"
_DISK_WRITE_LOCK = threading.Lock()
_DISK_LOADED = False


class _InflightSlot:
    def __init__(self) -> None:
        self.event = threading.Event()
        self.result: object = None
        self.exc: Optional[BaseException] = None


_INFLIGHT_LOCK = threading.Lock()
_INFLIGHT_SLOTS: Dict[Tuple[str, str], _InflightSlot] = {}
_BG_REFRESH_KEYS: set[str] = set()


def _singleflight_run(group: str, key: str, fn: Callable[[], T]) -> T:
    """Coalesces concurrent identical calls so upstream APIs receive 1 request instead of N."""
    slot_key = (group, key)
    is_leader = False
    with _INFLIGHT_LOCK:
        slot = _INFLIGHT_SLOTS.get(slot_key)
        if slot is None:
            slot = _InflightSlot()
            _INFLIGHT_SLOTS[slot_key] = slot
            is_leader = True

    if not is_leader:
        slot.event.wait(timeout=20.0)
        if slot.exc is not None:
            raise slot.exc
        return slot.result  # type: ignore[return-value]

    try:
        res = fn()
        slot.result = res
        return res
    except BaseException as exc:
        slot.exc = exc
        raise
    finally:
        slot.event.set()
        with _INFLIGHT_LOCK:
            if _INFLIGHT_SLOTS.get(slot_key) is slot:
                _INFLIGHT_SLOTS.pop(slot_key, None)


def _cache_put(cache: dict, key: str, value: object, max_size: int) -> None:
    cache[key] = (time.time(), value)
    if len(cache) > max_size:
        oldest_key = min(cache.keys(), key=lambda k: cache[k][0])
        cache.pop(oldest_key, None)


def _ensure_disk_cache_loaded() -> None:
    global _DISK_LOADED
    with _CACHE_LOCK:
        if _DISK_LOADED:
            return
        _DISK_LOADED = True
        if not _DISK_CACHE_PATH.exists():
            return
        try:
            raw = json.loads(_DISK_CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return

        now = time.time()
        for k, entry in (raw.get("geocode") or {}).items():
            try:
                ts = float(entry["ts"])
                if (now - ts) < _GEOCODE_TTL_SEC:
                    val = entry["val"]
                    _GEOCODE_CACHE[str(k)] = (
                        ts,
                        (float(val[0]), float(val[1]), str(val[2]), str(val[3]), float(val[4])),
                    )
            except Exception:
                continue

        for k, entry in (raw.get("discovery") or {}).items():
            try:
                ts = float(entry["ts"])
                if (now - ts) < _DISCOVERY_STALE_TTL_SEC:
                    resp = LiveDiscoveryResponse.model_validate(entry["val"])
                    _DISCOVERY_CACHE[str(k)] = (ts, resp)
            except Exception:
                continue


def _persist_disk_cache_async() -> None:
    def _write() -> None:
        with _DISK_WRITE_LOCK:
            with _CACHE_LOCK:
                now = time.time()
                geo_items = [
                    (k, ts, val)
                    for k, (ts, val) in _GEOCODE_CACHE.items()
                    if (now - ts) < _GEOCODE_TTL_SEC
                ]
                geo_items.sort(key=lambda item: item[1], reverse=True)
                geo_payload = {
                    k: {"ts": ts, "val": list(val)}
                    for k, ts, val in geo_items[:_MAX_DISK_GEOCODE_CACHE]
                }

                disc_items = [
                    (k, ts, resp)
                    for k, (ts, resp) in _DISCOVERY_CACHE.items()
                    if (now - ts) < _DISCOVERY_STALE_TTL_SEC
                ]
                disc_items.sort(key=lambda item: item[1], reverse=True)
                disc_payload = {
                    k: {"ts": ts, "val": resp.model_dump(mode="json")}
                    for k, ts, resp in disc_items[:_MAX_DISK_DISCOVERY_CACHE]
                }

            try:
                _DISK_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
                tmp_path = _DISK_CACHE_PATH.with_suffix(".tmp")
                tmp_path.write_text(
                    json.dumps({"geocode": geo_payload, "discovery": disc_payload}),
                    encoding="utf-8",
                )
                tmp_path.replace(_DISK_CACHE_PATH)
            except Exception:
                pass

    threading.Thread(target=_write, daemon=True).start()

_WMO_WEATHER_CODES: Dict[int, str] = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Morning Fog",
    48: "Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    61: "Light Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    71: "Light Snow",
    73: "Moderate Snow",
    75: "Heavy Snow",
    80: "Rain Showers",
    85: "Snow Showers",
    95: "Thunderstorm",
}

_SEASON_SPECIALTIES: Dict[SeasonRegime, List[str]] = {
    SeasonRegime.FESTIVE_FAMILY: [
        "Sunrise Viewpoints & Ridges",
        "Winter Trekking & Trailheads",
        "Heated Stays & On-Site Dining",
    ],
    SeasonRegime.LOVE_SEASON_FEB: [
        "Scenic Sunrise & Sunset Points",
        "Boutique Resorts & Spa Retreats",
        "Fine Dining & Coastal/Lake Views",
    ],
    SeasonRegime.CORPORATE_EXPO: [
        "Convention & Expo Hubs",
        "Airport & Rail Transit Access",
        "High-Speed Wi-Fi & Business Dining",
    ],
    SeasonRegime.SHOULDER_LEISURE: [
        "Temples, Heritage & Landmarks",
        "Nature Reserves & Walks",
        "Verified Comfort & Wi-Fi",
    ],
}

_SEASON_AMENITY_PREFS: Dict[SeasonRegime, set[str]] = {
    SeasonRegime.FESTIVE_FAMILY: {
        "Heating",
        "Fireplace",
        "Breakfast",
        "Restaurant",
        "Parking",
        "Spa",
        "Wi-Fi",
        "Scenic Grounds",
    },
    SeasonRegime.LOVE_SEASON_FEB: {
        "Spa",
        "Pool",
        "Restaurant",
        "Bar",
        "Sauna",
        "Breakfast",
        "Wi-Fi",
    },
    SeasonRegime.CORPORATE_EXPO: {
        "Wi-Fi",
        "Air Conditioning",
        "Parking",
        "Restaurant",
        "Fitness Center",
        "Wheelchair Access",
    },
    SeasonRegime.SHOULDER_LEISURE: {
        "Wi-Fi",
        "Breakfast",
        "Parking",
        "Restaurant",
        "Wheelchair Access",
    },
}


_POOL_LOCK = threading.Lock()
_HOST_POOLS: Dict[Tuple[str, str], "queue.LifoQueue[http.client.HTTPConnection]"] = {}


def _get_host_pool(scheme: str, netloc: str) -> "queue.LifoQueue[http.client.HTTPConnection]":
    key = (scheme, netloc)
    with _POOL_LOCK:
        pool = _HOST_POOLS.get(key)
        if pool is None:
            pool = queue.LifoQueue(maxsize=6)
            _HOST_POOLS[key] = pool
        return pool


def _pooled_http_json(
    method: str,
    url: str,
    body_bytes: Optional[bytes] = None,
    extra_headers: Optional[Dict[str, str]] = None,
    timeout: float = 10.0,
) -> object:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in ("https", "http") or not parsed.netloc:
        raise ValueError(f"Unsupported URL: {url}")

    path = parsed.path or "/"
    if parsed.query:
        path = f"{path}?{parsed.query}"

    headers = {
        "User-Agent": _USER_AGENT,
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
        "Connection": "keep-alive",
    }
    if extra_headers:
        headers.update(extra_headers)

    pool = _get_host_pool(parsed.scheme, parsed.netloc)

    for attempt in range(2):
        conn: Optional[http.client.HTTPConnection] = None
        reused = False
        try:
            try:
                conn = pool.get_nowait()
                conn.timeout = timeout
                if conn.sock is not None:
                    conn.sock.settimeout(timeout)
                reused = True
            except queue.Empty:
                if parsed.scheme == "https":
                    conn = http.client.HTTPSConnection(parsed.netloc, timeout=timeout)
                else:
                    conn = http.client.HTTPConnection(parsed.netloc, timeout=timeout)

            conn.request(method, path, body=body_bytes, headers=headers)
            resp = conn.getresponse()
            raw = resp.read(_MAX_HTTP_BYTES + 1)
            if len(raw) > _MAX_HTTP_BYTES:
                conn.close()
                raise RuntimeError("Upstream response exceeded 4 MB safety limit.")

            status = resp.status
            will_close = resp.will_close or "close" in (resp.getheader("Connection") or "").lower()
            encoding = (resp.getheader("Content-Encoding") or "").lower()

            if will_close:
                conn.close()
            else:
                try:
                    pool.put_nowait(conn)
                except queue.Full:
                    conn.close()
            conn = None

            if status >= 400:
                raise RuntimeError(f"HTTP {status} from {parsed.netloc}")

            if "gzip" in encoding:
                raw = gzip.decompress(raw)
            return json.loads(raw.decode("utf-8"))
        except (http.client.HTTPException, ConnectionResetError, BrokenPipeError, EOFError, OSError):
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
            if reused and attempt == 0:
                continue
            raise
        except Exception:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
            raise

    raise RuntimeError(f"Request failed for {parsed.netloc}")


def _http_get_json(url: str, timeout: float = 10.0) -> object:
    return _pooled_http_json("GET", url, timeout=timeout)


def _http_post_form_json(url: str, data: Dict[str, str], timeout: float = 16.0) -> object:
    encoded = urllib.parse.urlencode(data).encode("utf-8")
    return _pooled_http_json(
        "POST",
        url,
        body_bytes=encoded,
        extra_headers={"Content-Type": "application/x-www-form-urlencoded; charset=utf-8"},
        timeout=timeout,
    )


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * (math.sin(d_lon / 2.0) ** 2)
    )
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def _resolve_active_season(season_override: SeasonRegime) -> SeasonRegime:
    if season_override != SeasonRegime.AUTO:
        return season_override
    month = datetime.now(timezone.utc).month
    if month == 2:
        return SeasonRegime.LOVE_SEASON_FEB
    if month in (11, 12, 1):
        return SeasonRegime.FESTIVE_FAMILY
    if month in (3, 9, 10):
        return SeasonRegime.CORPORATE_EXPO
    return SeasonRegime.SHOULDER_LEISURE


def _bbox_radius_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    diag = _haversine_km(lat1, lon1, lat2, lon2)
    return round(max(18.0, min(35.0, diag * 0.65)), 1)


def _geocode_locality(locality: str) -> Tuple[float, float, str, str, float]:
    clean = locality.strip()
    if not clean:
        raise ValueError("Locality cannot be empty.")

    _ensure_disk_cache_loaded()
    cache_key = clean.lower()
    now = time.time()
    with _CACHE_LOCK:
        cached = _GEOCODE_CACHE.get(cache_key)
        if cached and (now - cached[0]) < _GEOCODE_TTL_SEC:
            return cached[1]

    def _resolve() -> Tuple[float, float, str, str, float]:
        now_inner = time.time()
        with _CACHE_LOCK:
            cached_inner = _GEOCODE_CACHE.get(cache_key)
            if cached_inner and (now_inner - cached_inner[0]) < _GEOCODE_TTL_SEC:
                return cached_inner[1]

        result: Optional[Tuple[float, float, str, str, float]] = None

        try:
            photon_url = f"https://photon.komoot.io/api/?q={urllib.parse.quote(clean)}&limit=1"
            payload = _http_get_json(photon_url, timeout=5.5)
            if isinstance(payload, dict):
                features = payload.get("features") or []
                if features:
                    feat = features[0]
                    coords = feat.get("geometry", {}).get("coordinates", [])
                    props = feat.get("properties", {})
                    if len(coords) >= 2:
                        lon, lat = float(coords[0]), float(coords[1])
                        parts = [
                            props.get("name"),
                            props.get("state"),
                            props.get("country"),
                        ]
                        display = ", ".join(str(p) for p in parts if p) or clean
                        ext = props.get("extent")
                        city_radius = 24.0
                        if isinstance(ext, list) and len(ext) == 4:
                            try:
                                city_radius = _bbox_radius_km(float(ext[3]), float(ext[0]), float(ext[1]), float(ext[2]))
                            except Exception:
                                city_radius = 24.0
                        result = (lat, lon, display, "Photon Geocoder (OSM)", city_radius)
        except Exception:
            pass

        if result is None:
            try:
                nom_url = (
                    "https://nominatim.openstreetmap.org/search?"
                    f"q={urllib.parse.quote(clean)}&format=json&limit=1"
                )
                payload = _http_get_json(nom_url, timeout=6.5)
                if isinstance(payload, list) and payload:
                    first = payload[0]
                    bbox = first.get("boundingbox")
                    city_radius = 24.0
                    if isinstance(bbox, list) and len(bbox) == 4:
                        try:
                            city_radius = _bbox_radius_km(float(bbox[0]), float(bbox[2]), float(bbox[1]), float(bbox[3]))
                        except Exception:
                            city_radius = 24.0
                    result = (
                        float(first["lat"]),
                        float(first["lon"]),
                        str(first.get("display_name") or clean),
                        "Nominatim (OSM)",
                        city_radius,
                    )
            except Exception as exc:
                raise RuntimeError(
                    f"Unable to geocode locality '{clean}' from live web services: {exc}"
                ) from exc

        if result is None:
            raise ValueError(f"Locality '{clean}' could not be resolved to coordinates.")

        with _CACHE_LOCK:
            _cache_put(_GEOCODE_CACHE, cache_key, result, _MAX_SMALL_CACHE)
        _persist_disk_cache_async()
        return result

    return _singleflight_run("geocode", cache_key, _resolve)


def _fetch_live_weather(lat: float, lon: float) -> Tuple[str, Optional[float], Optional[int]]:
    key = f"{lat:.2f},{lon:.2f}"
    now = time.time()
    with _CACHE_LOCK:
        cached = _WEATHER_CACHE.get(key)
        if cached and (now - cached[0]) < _WEATHER_TTL_SEC:
            return cached[1]

    def _load() -> Tuple[str, Optional[float], Optional[int]]:
        result: Tuple[str, Optional[float], Optional[int]] = ("Live weather unavailable", None, None)
        try:
            url = (
                "https://api.open-meteo.com/v1/forecast?"
                f"latitude={lat:.4f}&longitude={lon:.4f}&current=temperature_2m,weather_code"
            )
            data = _http_get_json(url, timeout=4.5)
            if isinstance(data, dict):
                current = data.get("current") or {}
                temp = current.get("temperature_2m")
                code = current.get("weather_code")
                if temp is not None:
                    code_int = int(code) if code is not None else -1
                    desc = _WMO_WEATHER_CODES.get(code_int, "Live Conditions")
                    result = (f"{float(temp):.1f}°C · {desc}", float(temp), code_int)
        except Exception:
            pass

        with _CACHE_LOCK:
            _cache_put(_WEATHER_CACHE, key, result, _MAX_SMALL_CACHE)
        return result

    return _singleflight_run("weather", key, _load)


def _build_weather_advisory(temp_c: Optional[float], weather_code: Optional[int], season: SeasonRegime) -> Optional[str]:
    if weather_code is None and temp_c is None:
        return None
    if weather_code in (71, 73, 75, 85, 95):
        return "Active snow/storm conditions detected via Open-Meteo: prioritize heated properties & tighter wash cutoffs (10–14d) for road-access protection."
    if weather_code in (45, 48, 63, 65):
        return "Fog or heavy rain advisory active: prioritize properties with on-site dining, backup power/heating, and flexible cancellation."
    if season == SeasonRegime.FESTIVE_FAMILY and temp_c is not None and temp_c <= 8.0:
        return f"Cold winter corridor ({temp_c:.1f}°C): prioritize stays with verified heating/fireplace and early breakfast for sunrise & trek departures."
    return None


def _build_overpass_query(lat: float, lon: float, radius_m: int, poi_radius_m: int, season: SeasonRegime) -> str:
    # Always include core tourist landmarks (temples, beaches, attractions, viewpoints, peaks)
    # so metadata extraction reflects real surroundings rather than hardcoded assumptions.
    shared_pois = f"""
  node["tourism"~"viewpoint|attraction|museum"]["name"](around:{poi_radius_m},{lat},{lon});
  node["amenity"~"place_of_worship|theatre|arts_centre"]["name"](around:{poi_radius_m},{lat},{lon});
  node["natural"~"beach|peak"]["name"](around:{poi_radius_m},{lat},{lon});
  way["natural"="beach"]["name"](around:{poi_radius_m},{lat},{lon});
  node["historic"~"monument|fort|palace|temple|castle"]["name"](around:{poi_radius_m},{lat},{lon});
  node["leisure"~"park|garden"]["name"](around:{poi_radius_m},{lat},{lon});
  node["railway"="station"]["name"](around:{poi_radius_m},{lat},{lon});
  node["shop"="mall"]["name"](around:{poi_radius_m},{lat},{lon});"""

    if season == SeasonRegime.CORPORATE_EXPO:
        season_pois = f"""
  node["amenity"="conference_centre"]["name"](around:{poi_radius_m},{lat},{lon});
  way["amenity"="conference_centre"]["name"](around:{poi_radius_m},{lat},{lon});
  node["railway"="station"]["name"](around:{poi_radius_m},{lat},{lon});
  node["aeroway"="aerodrome"]["name"](around:{poi_radius_m},{lat},{lon});"""
    elif season == SeasonRegime.LOVE_SEASON_FEB:
        season_pois = f"""
  node["leisure"="garden"]["name"](around:{poi_radius_m},{lat},{lon});
  way["leisure"="nature_reserve"]["name"](around:{poi_radius_m},{lat},{lon});"""
    else:
        season_pois = f"""
  way["route"="hiking"]["name"](around:{poi_radius_m},{lat},{lon});
  relation["route"="hiking"]["name"](around:{poi_radius_m},{lat},{lon});
  node["waterway"="waterfall"]["name"](around:{poi_radius_m},{lat},{lon});
  node["tourism"="camp_site"]["name"](around:{poi_radius_m},{lat},{lon});
  node["leisure"="nature_reserve"]["name"](around:{poi_radius_m},{lat},{lon});"""

    return f"""[out:json][timeout:10];
(
  node["tourism"~"hotel|resort|guest_house|hostel|motel|chalet|alpine_hut"]["name"](around:{radius_m},{lat},{lon});
  way["tourism"~"hotel|resort|guest_house|hostel|motel|chalet|alpine_hut"]["name"](around:{radius_m},{lat},{lon});
  {shared_pois}
  {season_pois}
);
out center 240;"""


def _classify_poi(tags: Dict[str, str]) -> str:
    name_low = str(tags.get("name", "")).lower()
    if tags.get("amenity") == "place_of_worship" or "temple" in name_low or "mandir" in name_low or "shrine" in name_low:
        return "Temple & Spiritual Site"
    if tags.get("natural") == "beach" or "beach" in name_low:
        return "Beachfront"
    if "sunrise" in name_low or "sunset" in name_low or tags.get("tourism") == "viewpoint":
        return "Sunrise / Scenic Viewpoint"
    if tags.get("natural") == "peak" or tags.get("route") == "hiking" or "trek" in name_low or "trail" in name_low:
        return "Trekking & Peak"
    if tags.get("waterway") == "waterfall":
        return "Waterfall & Nature"
    if tags.get("tourism") == "camp_site":
        return "Basecamp & Trail"
    if tags.get("amenity") == "conference_centre":
        return "Expo & Convention Hub"
    if tags.get("railway") == "station" or tags.get("aeroway") == "aerodrome":
        return "Transit Hub"
    if tags.get("historic") or tags.get("tourism") in ("attraction", "museum"):
        return "Tourist Attraction"
    return "Local Landmark"


def _extract_amenities(tags: Dict[str, str], prop_type: str) -> List[str]:
    amenities: List[str] = []
    if tags.get("internet_access") in ("wlan", "yes", "wifi") or tags.get("wifi") == "yes":
        amenities.append("Wi-Fi")
    if tags.get("restaurant") == "yes" or tags.get("cuisine"):
        amenities.append("Restaurant")
    if tags.get("breakfast") == "yes":
        amenities.append("Breakfast")
    if tags.get("parking") in ("yes", "private", "free", "surface", "underground"):
        amenities.append("Parking")
    if tags.get("swimming_pool") == "yes" or tags.get("leisure") == "swimming_pool":
        amenities.append("Pool")
    if tags.get("spa") == "yes" or tags.get("sauna") == "yes":
        amenities.append("Spa")
    if tags.get("air_conditioning") == "yes":
        amenities.append("Air Conditioning")
    if tags.get("heating") == "yes" or tags.get("fireplace") == "yes":
        amenities.append("Heating")
    if tags.get("bar") == "yes":
        amenities.append("Bar")
    if tags.get("wheelchair") in ("yes", "limited"):
        amenities.append("Wheelchair Access")
    if tags.get("fitness_centre") == "yes":
        amenities.append("Fitness Center")
    if tags.get("balcony") == "yes" or tags.get("view"):
        amenities.append("Scenic View")
    if prop_type in ("Resort", "Chalet", "Alpine Lodge") and "Scenic View" not in amenities:
        amenities.append("Scenic Grounds")
    return amenities[:8]


def _normalize_name(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


_BRAND_TIERS: List[Tuple[Tuple[str, ...], str, float]] = [
    (("four seasons", "ritz-carlton", "ritz carlton", "st. regis", "st regis", "oberoi", "leela", "taj mahal", "taj exotica", "taj lake", "jw marriott", "park hyatt", "grand hyatt", "hyatt regency", "conrad", "sofitel", "fairmont", "shangri-la", "shangri la", "westin", "w hotel", "itc ", "marriott", "sheraton", "hilton", "trident"), "", 5.0),
    (("hyatt place", "hyatt centric", "hyatt", "courtyard", "doubletree", "novotel", "radisson", "crowne plaza", "holiday inn", "vivanta", "mercure", "aloft", "four points", "lemon tree premier", "ramada", "fortune", "pride", "club mahindra", "sterling"), "", 4.0),
    (("ibis", "ginger", "lemon tree", "treebo", "fabhotel", "sarovar", "keys", "red fox", "hampton", "fairfield", "oyo", "zostel"), "", 3.0),
]


def _infer_brand_and_stars(name: str, tags: Dict[str, str]) -> Tuple[Optional[float], str]:
    """Parses explicit OSM star tags or infers tier & chain from known hospitality brands."""
    explicit_chain = str(tags.get("brand") or tags.get("operator") or "").strip()
    raw_stars = str(tags.get("stars") or "").strip()
    star_num: Optional[float] = None
    if raw_stars:
        digits = re.findall(r"\d+(?:\.\d+)?", raw_stars)
        if digits:
            star_num = float(digits[0])

    hay = f" {name.lower()} {explicit_chain.lower()} "
    inferred_chain = explicit_chain or "Independent"
    for keywords, _, tier_stars in _BRAND_TIERS:
        for kw in keywords:
            if kw in hay:
                if star_num is None:
                    star_num = tier_stars
                if inferred_chain == "Independent":
                    inferred_chain = kw.strip().title()
                break
        if star_num is not None and inferred_chain != "Independent":
            break

    return star_num, inferred_chain


def _format_star_rating(star_num: Optional[float], prop_type: str) -> str:
    if star_num is not None:
        if star_num >= 5:
            return "5-Star Luxury"
        if star_num >= 4:
            return "4-Star"
        if star_num >= 3:
            return "3-Star"
        return f"{int(star_num)}-Star"
    if prop_type == "Resort":
        return "4-Star Resort"
    if prop_type == "Hostel":
        return "Budget Hostel"
    if prop_type in ("Chalet", "Alpine Lodge", "Boutique Stay"):
        return prop_type
    return "Standard Hotel"


def _estimate_rates(
    star_rating: str,
    season: SeasonRegime,
    prop_type: str = "Hotel",
    hotel_chain: str = "Independent",
    amenity_count: int = 0,
) -> Tuple[float, float, int]:
    base_market = 86.0
    if "5-Star" in star_rating:
        base_market = 275.0
    elif "4-Star" in star_rating:
        base_market = 165.0
    elif "3-Star" in star_rating:
        base_market = 78.0
    elif "1-Star" in star_rating or "2-Star" in star_rating or prop_type == "Hostel":
        base_market = 42.0
    elif prop_type == "Boutique Stay":
        base_market = 82.0
    elif prop_type in ("Chalet", "Alpine Lodge"):
        base_market = 110.0

    if hotel_chain != "Independent":
        base_market *= 1.08
    base_market += min(28.0, amenity_count * 4.5)

    if season == SeasonRegime.FESTIVE_FAMILY:
        base_market *= 1.12
    elif season == SeasonRegime.CORPORATE_EXPO:
        base_market *= 1.08

    wholesale = round(base_market * 0.72, 2)
    market = round(base_market, 2)
    min_lot = 6 if "5-Star" in star_rating else (12 if base_market < 60 else 10)
    return wholesale, market, min_lot


def _fetch_live_hotel_rates_if_configured(
    locality: str,
    travel_window: str,
) -> Dict[str, float]:
    """Fetches live current-day nightly rates via SerpApi Google Hotels when SERPAPI_KEY is configured."""
    api_key = (os.environ.get("SERPAPI_KEY") or os.environ.get("TBO_SERPAPI_KEY") or "").strip()
    if not api_key:
        return {}
    parts = [p.strip() for p in travel_window.split(" to ")]
    check_in = parts[0][:10] if parts else ""
    check_out = parts[1][:10] if len(parts) > 1 else ""
    if not check_in or not check_out:
        return {}
    try:
        url = (
            "https://serpapi.com/search.json?"
            + urllib.parse.urlencode({
                "engine": "google_hotels",
                "q": f"hotels in {locality}",
                "check_in_date": check_in,
                "check_out_date": check_out,
                "currency": "USD",
                "hl": "en",
                "api_key": api_key,
            })
        )
        payload = _http_get_json(url, timeout=7.0)
        rates: Dict[str, float] = {}
        if isinstance(payload, dict):
            for prop in payload.get("properties") or []:
                pname = _normalize_name(str(prop.get("name") or ""))
                rate_obj = prop.get("rate_per_night") or {}
                extracted = rate_obj.get("extracted_lowest") or rate_obj.get("lowest")
                if isinstance(extracted, str):
                    digits = re.findall(r"\d+(?:\.\d+)?", extracted.replace(",", ""))
                    extracted = float(digits[0]) if digits else None
                if pname and isinstance(extracted, (int, float)) and extracted > 10:
                    rates[pname] = float(extracted)
        return rates
    except Exception:
        return {}


def _fetch_overpass_elements(lat: float, lon: float, radius_km: float, season: SeasonRegime) -> Tuple[List[dict], str]:
    radius_m = int(max(2.0, min(radius_km, 30.0)) * 1000)
    poi_radius_m = int(max(radius_km + 4.0, 15.0) * 1000)
    query = _build_overpass_query(lat, lon, radius_m, poi_radius_m, season)

    def _query_mirror(endpoint: str) -> Tuple[List[dict], str]:
        res = _http_post_form_json(endpoint, {"data": query}, timeout=4.5)
        if isinstance(res, dict) and isinstance(res.get("elements"), list):
            host = endpoint.split("//")[1].split("/")[0]
            return res["elements"], f"OpenStreetMap Overpass ({host})"
        raise RuntimeError(f"Empty Overpass payload from {endpoint}")

    pool = ThreadPoolExecutor(max_workers=len(_OVERPASS_ENDPOINTS))
    try:
        pending = {pool.submit(_query_mirror, ep) for ep in _OVERPASS_ENDPOINTS}
        last_err: Optional[Exception] = None
        while pending:
            done, pending = wait(pending, return_when=FIRST_COMPLETED)
            for fut in done:
                try:
                    return fut.result()
                except Exception as exc:
                    last_err = exc
        raise RuntimeError(f"Overpass endpoints unreachable: {last_err}")
    finally:
        pool.shutdown(wait=False)


def _fetch_wikipedia_notable_places(lat: float, lon: float, locality: str = "") -> List[Tuple[str, str, float, float]]:
    """Fetches notable local landmarks/attractions from Wikipedia GeoSearch."""
    places: List[Tuple[str, str, float, float]] = []
    loc_norm = _normalize_name(locality)
    try:
        url = (
            "https://en.wikipedia.org/w/api.php?"
            f"action=query&list=geosearch&gscoord={lat:.4f}|{lon:.4f}"
            "&gsradius=15000&gslimit=35&format=json"
        )
        payload = _http_get_json(url, timeout=6.0)
        if isinstance(payload, dict):
            geo_list = (payload.get("query") or {}).get("geosearch") or []
            for item in geo_list:
                title = str(item.get("title") or "").strip()
                p_lat = item.get("lat")
                p_lon = item.get("lon")
                if not title or p_lat is None or p_lon is None:
                    continue
                t_norm = _normalize_name(title)
                if loc_norm and (t_norm == loc_norm or t_norm.startswith(f"{loc_norm} district") or t_norm.startswith(f"{loc_norm} city")):
                    continue
                if _is_lodging_poi(title) or _EATERY_RE.search(title):
                    continue
                low = title.lower()
                if "temple" in low or "mandir" in low or "church" in low or "mosque" in low:
                    cat = "Temple & Spiritual Site"
                elif "beach" in low:
                    cat = "Beachfront"
                elif "peak" in low or "pass" in low or "trek" in low or "valley" in low:
                    cat = "Trekking & Peak"
                elif "waterfall" in low or "falls" in low:
                    cat = "Waterfall & Nature"
                else:
                    cat = "Notable Landmark"
                places.append((title, cat, float(p_lat), float(p_lon)))
    except Exception:
        pass
    return places


def _fetch_nominatim_hotels_fallback(locality: str, lat: float, lon: float) -> Tuple[List[dict], str]:
    """Tertiary live web fallback using Nominatim hotel search if Overpass & Photon time out."""
    elements: List[dict] = []
    q = urllib.parse.quote(f"hotel in {locality}")
    url = f"https://nominatim.openstreetmap.org/search?q={q}&format=json&limit=20&extratags=1"
    payload = _http_get_json(url, timeout=10.0)
    if isinstance(payload, list):
        for item in payload:
            name = str(item.get("name") or "").strip()
            if not name:
                display = str(item.get("display_name") or "")
                name = display.split(",")[0].strip()
            h_lat = item.get("lat")
            h_lon = item.get("lon")
            if not name or h_lat is None or h_lon is None:
                continue
            extratags = item.get("extratags") if isinstance(item.get("extratags"), dict) else {}
            osm_type = str(item.get("osm_type") or "node")
            osm_id = item.get("osm_id") or len(elements)
            tags = {k: str(v) for k, v in extratags.items() if v is not None}
            tags["name"] = name
            tags.setdefault("tourism", "hotel")
            tags.setdefault("addr:city", locality)
            elements.append({
                "type": osm_type,
                "id": osm_id,
                "lat": float(h_lat),
                "lon": float(h_lon),
                "tags": tags,
            })
    return elements, "Nominatim Live Search (OSM)"


def _fetch_photon_hotels(locality: str, lat: float, lon: float) -> List[dict]:
    """Fetches candidate lodging elements from Photon OSM search."""
    elements: List[dict] = []
    try:
        hotel_q = urllib.parse.quote(f"hotel {locality}")
        hotel_res = _http_get_json(
            f"https://photon.komoot.io/api/?q={hotel_q}&lat={lat:.4f}&lon={lon:.4f}&limit=45",
            timeout=5.5,
        )
        if isinstance(hotel_res, dict):
            for idx, feat in enumerate(hotel_res.get("features") or []):
                props = feat.get("properties") or {}
                coords = (feat.get("geometry") or {}).get("coordinates") or []
                name = str(props.get("name") or "").strip()
                if not name or len(coords) < 2:
                    continue
                osm_key = str(props.get("osm_key") or "").lower()
                osm_val = str(props.get("osm_value") or "").lower()
                if osm_key in ("highway", "place", "boundary", "railway", "shop", "leisure", "landuse", "natural"):
                    continue
                if osm_key == "amenity":
                    continue
                if osm_key != "tourism" and _EATERY_RE.search(name):
                    continue
                if osm_key == "tourism" and osm_val not in _LODGING_OSM_VALUES:
                    continue
                tourism_tag = osm_val if osm_val in _LODGING_OSM_VALUES else "hotel"
                raw_osm_type = str(props.get("osm_type") or "").upper()
                mapped_osm_type = {"N": "node", "W": "way", "R": "relation"}.get(raw_osm_type, "node")
                elements.append({
                    "type": mapped_osm_type,
                    "id": props.get("osm_id") or f"ph-h-{idx}",
                    "lat": float(coords[1]),
                    "lon": float(coords[0]),
                    "tags": {
                        "name": name,
                        "tourism": tourism_tag,
                        "addr:street": str(props.get("street") or ""),
                        "addr:city": str(props.get("city") or locality),
                    },
                })
    except Exception:
        pass
    return elements


def _fetch_photon_pois(locality: str, lat: float, lon: float, season: SeasonRegime) -> List[dict]:
    """Fetches notable local attractions/landmarks from Photon OSM search."""
    elements: List[dict] = []
    try:
        poi_term = "temple park viewpoint" if season in (SeasonRegime.FESTIVE_FAMILY, SeasonRegime.LOVE_SEASON_FEB) else "park temple station museum"
        poi_q = urllib.parse.quote(f"{poi_term} {locality}")
        poi_res = _http_get_json(
            f"https://photon.komoot.io/api/?q={poi_q}&lat={lat:.4f}&lon={lon:.4f}&limit=35",
            timeout=5.0,
        )
        loc_norm = _normalize_name(locality)
        if isinstance(poi_res, dict):
            for idx, feat in enumerate(poi_res.get("features") or []):
                props = feat.get("properties") or {}
                coords = (feat.get("geometry") or {}).get("coordinates") or []
                name = str(props.get("name") or "").strip()
                if not name or len(coords) < 2:
                    continue
                if loc_norm and _normalize_name(name) == loc_norm:
                    continue
                if _is_lodging_poi(name, {"osm_value": str(props.get("osm_value") or "")}) or _EATERY_RE.search(name):
                    continue
                elements.append({
                    "type": "node",
                    "id": f"ph-p-{idx}",
                    "lat": float(coords[1]),
                    "lon": float(coords[0]),
                    "tags": {
                        "name": str(name),
                        "tourism": "viewpoint",
                    },
                })
    except Exception:
        pass
    return elements


def _fetch_photon_fallback(locality: str, lat: float, lon: float, season: SeasonRegime) -> Tuple[List[dict], str]:
    """Secondary live web fallback running Photon hotel & POI lookups concurrently."""
    pool = ThreadPoolExecutor(max_workers=2)
    try:
        hotels_fut = pool.submit(_fetch_photon_hotels, locality, lat, lon)
        pois_fut = pool.submit(_fetch_photon_pois, locality, lat, lon, season)
        elements = hotels_fut.result()
        source_label = "Photon Live Search (OSM)"
        if not elements:
            try:
                nom_elems, nom_src = _fetch_nominatim_hotels_fallback(locality, lat, lon)
                if nom_elems:
                    elements = nom_elems
                    source_label = nom_src
            except Exception:
                pass
        if not elements:
            raise RuntimeError(f"Live map providers timed out or returned no hotels for '{locality}'. Please retry.")
        elements.extend(pois_fut.result())
        return elements, source_label
    finally:
        pool.shutdown(wait=False)


def _deduplicate_hotels(raw_hotels: List[dict]) -> List[dict]:
    """Deduplicates hotels by normalized name OR close coordinate proximity (< 80m), merging tags."""
    deduped: List[dict] = []
    for h in raw_hotels:
        norm = _normalize_name(h["name"])
        if not norm:
            continue
        matched: Optional[dict] = None
        for existing in deduped:
            ex_norm = _normalize_name(existing["name"])
            dist = _haversine_km(h["lat"], h["lon"], existing["lat"], existing["lon"])
            if norm == ex_norm or (dist < 0.08 and (norm in ex_norm or ex_norm in norm)):
                matched = existing
                break
        if matched is not None:
            merged_tags = dict(matched["tags"])
            for k, v in h["tags"].items():
                if v and not merged_tags.get(k):
                    merged_tags[k] = v
            matched["tags"] = merged_tags
        else:
            deduped.append(h)
    return deduped


def _evaluate_quality_and_highlights(
    tags: Dict[str, str],
    prop_type: str,
    star_num: Optional[float],
    amenities: List[str],
    top_pois: List[NearbyPoi],
    address: str,
) -> Tuple[float, str, str, str, List[str], bool]:
    """
    Computes quality_score, metadata_confidence, review_signal_summary, contact_summary,
    extracted_highlights (strictly from live tags & POIs), and whether the hotel fails the quality gate.
    """
    has_website = bool(str(tags.get("website") or tags.get("contact:website") or "").strip())
    has_phone = bool(str(tags.get("phone") or tags.get("contact:phone") or "").strip())
    has_brand = bool(str(tags.get("brand") or tags.get("operator") or "").strip())
    has_wiki = bool(tags.get("wikipedia") or tags.get("wikidata"))
    rooms_raw = str(tags.get("rooms") or "").strip()
    rooms_count = int(rooms_raw) if rooms_raw.isdigit() else None

    # Quality gate: reject explicitly low-rated (1-2 star) or bare unverified nodes with zero amenities & zero contact
    is_explicit_low_star = star_num is not None and star_num < 3.0
    is_bare_unverified = (
        star_num is None
        and not has_website
        and not has_phone
        and not has_brand
        and len(amenities) == 0
    )
    fails_gate = is_explicit_low_star or is_bare_unverified

    # Quality score (0..100)
    score = 32.0
    if star_num is not None:
        score += min(32.0, star_num * 6.4)
    elif prop_type == "Resort":
        score += 20.0
    elif prop_type in ("Chalet", "Alpine Lodge"):
        score += 16.0
    else:
        score += 8.0

    if has_brand:
        score += 8.0
    if has_wiki:
        score += 8.0
    if has_website:
        score += 7.0
    if has_phone:
        score += 4.0
    if address:
        score += 3.0
    if rooms_count and rooms_count >= 15:
        score += 5.0
    score += min(14.0, len(amenities) * 2.2)
    if is_explicit_low_star:
        score -= 22.0

    quality_score = round(max(10.0, min(99.0, score)), 1)

    # Metadata confidence
    verifiable_signals = sum([star_num is not None, has_website, has_phone, has_brand, bool(address), len(amenities) >= 3])
    if verifiable_signals >= 4:
        confidence = "High"
    elif verifiable_signals >= 2:
        confidence = "Medium"
    else:
        confidence = "Basic"

    # Grounded review / reputation signal summary (zero fabricated scores)
    rep_parts: List[str] = []
    if star_num is not None:
        rep_parts.append(f"{star_num:g}-Star OSM Classified")
    if has_brand:
        rep_parts.append(f"Chain/Operator: {tags.get('brand') or tags.get('operator')}")
    if has_wiki:
        rep_parts.append("Wikipedia/Wikidata Verified")
    if rooms_count:
        rep_parts.append(f"{rooms_count} Rooms Listed")
    if not rep_parts:
        rep_parts.append(f"{len(amenities)} Verified Amenities · {confidence} Metadata")
    review_summary = " · ".join(rep_parts)

    # Contact summary
    contact_parts: List[str] = []
    if has_website:
        contact_parts.append("Website")
    if has_phone:
        contact_parts.append("Phone")
    if address:
        contact_parts.append("Street Address")
    contact_summary = ", ".join(contact_parts) if contact_parts else "OSM Coordinates Only"

    # Dynamic Metadata-Extracted Feature Highlights (never hardcoded!)
    highlights: List[str] = []

    # 1. Food & Dining from live OSM tags
    cuisine = str(tags.get("cuisine") or "").replace(";", ", ").strip()
    if tags.get("restaurant") == "yes" and cuisine:
        highlights.append(f"On-site Dining ({cuisine.title()})")
    elif tags.get("restaurant") == "yes":
        highlights.append("On-site Restaurant")
    elif tags.get("breakfast") == "yes":
        highlights.append("Breakfast Available")
    if tags.get("bar") == "yes":
        highlights.append("Bar & Lounge")

    # 2. Stay Comfort & Facilities from live OSM tags
    if "Spa" in amenities and "Pool" in amenities:
        highlights.append("Spa & Pool Facilities")
    elif "Spa" in amenities:
        highlights.append("On-site Spa / Wellness")
    elif "Pool" in amenities:
        highlights.append("Swimming Pool")
    if "Heating" in amenities:
        highlights.append("Heated Stay / Fireplace")
    if "Parking" in amenities and "Wi-Fi" in amenities:
        highlights.append("Parking & Wi-Fi")

    # 3. Nearby Real Attractions / Beaches / Temples / Sunrise / Trekking from live POIs
    for poi in top_pois:
        if poi.category == "Beachfront":
            highlights.append(f"{poi.distance_km:.1f} km to {poi.name} (Beach)")
        elif poi.category == "Temple & Spiritual Site":
            highlights.append(f"{poi.distance_km:.1f} km to {poi.name} (Temple)")
        elif poi.category in ("Sunrise / Scenic Viewpoint", "Trekking & Peak", "Waterfall & Nature"):
            highlights.append(f"{poi.distance_km:.1f} km to {poi.name} ({poi.category.split('/')[0].strip()})")
        else:
            highlights.append(f"{poi.distance_km:.1f} km to {poi.name}")

    # Deduplicate while preserving order
    unique_highlights = list(dict.fromkeys(highlights))[:6]
    return quality_score, confidence, review_summary, contact_summary, unique_highlights, fails_gate


def _build_pros_and_cons(
    tags: Dict[str, str],
    star_num: Optional[float],
    star_rating: str,
    hotel_chain: str,
    amenities: List[str],
    top_pois: List[NearbyPoi],
    weather_advisory: Optional[str],
    temp_c: Optional[float],
    season: SeasonRegime,
    wholesale: float,
    market: float,
) -> Tuple[List[str], List[str]]:
    """Builds grounded positive strengths and booking watchouts/risks from live property & weather signals."""
    pros: List[str] = []
    cons: List[str] = []

    has_website = bool(str(tags.get("website") or tags.get("contact:website") or "").strip())
    has_phone = bool(str(tags.get("phone") or tags.get("contact:phone") or "").strip())
    rooms_raw = str(tags.get("rooms") or "").strip()

    if amenities:
        pros.append(f"Confirmed amenities: {', '.join(amenities[:5])}")
    if star_num is not None and star_num >= 4.0:
        pros.append(f"{star_rating} classification")
    if hotel_chain != "Independent":
        pros.append(f"Chain/operator backed ({hotel_chain})")
    if rooms_raw.isdigit():
        pros.append(f"{rooms_raw} rooms registered on property")
    if top_pois:
        p = top_pois[0]
        dist_txt = f"{int(max(10, round(p.distance_km * 1000 / 10) * 10))} m" if p.distance_km < 0.1 else f"{p.distance_km:.1f} km"
        pros.append(f"{dist_txt} straight-line from {p.name} ({p.category})")
    discount_pct = round(((market - wholesale) / max(market, 1.0)) * 100.0)
    if discount_pct >= 20:
        pros.append(f"~{discount_pct}% wholesale margin spread below retail")

    if star_num is None:
        cons.append("Star rating unverified — confirm tier & room photos before booking")
    if not has_website and not has_phone:
        cons.append("No direct phone or website listed — verify hotel desk contact")
    if not amenities:
        cons.append("Amenities unverified — confirm Wi-Fi, AC & dining with hotel")
    elif "Restaurant" not in amenities and "Breakfast" not in amenities:
        cons.append("No on-site dining or breakfast listed")
    if season == SeasonRegime.FESTIVE_FAMILY and temp_c is not None and temp_c <= 10.0 and "Heating" not in amenities:
        cons.append(f"Cold weather ({temp_c:.0f}°C) with no heating tag listed")
    if hotel_chain == "Independent":
        cons.append("Independent hotel — confirm cancellation & release dates manually")
    if weather_advisory:
        cons.append("Weather advisory active — negotiate flexible cancellation before cutoff")

    return pros[:4], cons[:4]


def _refresh_tbo_desk_status(resp: LiveDiscoveryResponse) -> LiveDiscoveryResponse:
    """Recomputes TBO desk membership against current active inventory even on cache hits."""
    active_names = {_normalize_name(sku.name) for sku in get_active_inventory()}
    refreshed_hotels: List[LiveHotelCandidate] = []
    for h in resp.hotels:
        norm_name = _normalize_name(h.name)
        in_desk = any(
            norm_name == existing or (len(norm_name) > 6 and norm_name in existing)
            for existing in active_names
        )
        updated_gist = dict(h.gist_metadata)
        updated_gist["TBO Status"] = "Already in Desk" if in_desk else "Unblocked / New to TBO"
        refreshed_hotels.append(
            h.model_copy(
                update={
                    "already_in_tbo_desk": in_desk,
                    "gist_metadata": updated_gist,
                }
            )
        )
    unblocked = sum(1 for c in refreshed_hotels if not c.already_in_tbo_desk)
    return resp.model_copy(
        update={
            "cache_hit": True,
            "hotels": refreshed_hotels,
            "unblocked_count": unblocked,
            "already_indexed_count": len(refreshed_hotels) - unblocked,
        }
    )


def _derive_travel_window(
    travel_window: Optional[str],
    days_to_departure: Optional[int],
) -> Tuple[str, int]:
    """Resolves the seasonal allotment window from user input or current-season baseline."""
    from datetime import timedelta

    clean_window = (travel_window or "").strip()
    if not clean_window:
        today = datetime.now(timezone.utc).date()
        start_dt = today + timedelta(days=14)
        end_dt = start_dt + timedelta(days=14)
        return f"{start_dt.isoformat()} to {end_dt.isoformat()}", 14

    if days_to_departure is not None and days_to_departure >= 1:
        return clean_window, int(days_to_departure)
    start_str = clean_window.split(" to ")[0].strip()[:10]
    try:
        start_dt = datetime.strptime(start_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        delta_days = (start_dt.date() - datetime.now(timezone.utc).date()).days
        return clean_window, max(3, min(180, delta_days))
    except ValueError:
        return clean_window, 14


def _estimate_property_demand(
    tags: Dict[str, str],
    prop_type: str,
    star_num: Optional[float],
    quality_score: float,
    seasonal_fit: float,
    amenities: List[str],
    weather_advisory: Optional[str],
) -> dict:
    """Derives differentiated baseline demand & capacity per property from OSM/seasonal signals."""
    rooms_raw = str(tags.get("rooms") or "").strip()
    if rooms_raw.isdigit() and int(rooms_raw) >= 5:
        capacity = min(500, int(rooms_raw))
        cap_basis = f"{capacity} registered rooms"
    elif prop_type == "Resort" or (star_num is not None and star_num >= 5):
        capacity = 180
        cap_basis = "Resort / 5-Star tier capacity"
    elif star_num is not None and star_num >= 4:
        capacity = 120
        cap_basis = "4-Star tier capacity"
    elif prop_type in ("Boutique Stay", "Chalet", "Alpine Lodge"):
        capacity = 45
        cap_basis = f"{prop_type} tier capacity"
    else:
        capacity = 85
        cap_basis = "Standard hotel capacity"

    fit_factor = max(0.55, min(1.35, seasonal_fit / 72.0))
    qual_factor = max(0.65, min(1.25, quality_score / 65.0))
    hist_bookings = max(12, min(int(capacity * 0.78), int(round(capacity * 0.42 * fit_factor * qual_factor))))

    was_sold_out = seasonal_fit >= 70.0 and quality_score >= 55.0
    l2b_mult = 26.0 + max(0.0, (100.0 - quality_score) * 0.15)
    search_vol = max(400, int(round(hist_bookings * l2b_mult)))
    post_sellout = int(round(search_vol * 0.30)) if was_sold_out else 0

    base_cancel = 0.06 if (star_num is not None and star_num >= 4) else 0.10
    if weather_advisory:
        base_cancel += 0.04
    if len(amenities) == 0:
        base_cancel += 0.02

    pacing = round(min(1.35, max(0.75, 0.85 + 0.35 * (seasonal_fit / 90.0))), 2)
    std_dev = round(max(6.0, hist_bookings * (0.24 if star_num is None else 0.18)), 1)

    return {
        "historical_bookings": hist_bookings,
        "search_volume": search_vol,
        "physical_capacity": capacity,
        "was_sold_out": was_sold_out,
        "post_sellout_searches": post_sellout,
        "cancellation_rate": round(min(0.30, base_cancel), 2),
        "demand_std_dev": std_dev,
        "pacing": pacing,
        "demand_basis_label": f"Est. baseline ({cap_basis}, {seasonal_fit:.0f}% season match)",
    }


def _trigger_background_refresh(
    locality: str,
    radius_km: Optional[float],
    season_override: SeasonRegime,
    travel_window: Optional[str],
    days_to_departure: Optional[int],
    cache_key: str,
) -> None:
    with _INFLIGHT_LOCK:
        if cache_key in _BG_REFRESH_KEYS:
            return
        _BG_REFRESH_KEYS.add(cache_key)

    def _run() -> None:
        try:
            _execute_live_discovery(
                locality=locality,
                radius_km=radius_km,
                season_override=season_override,
                travel_window=travel_window,
                days_to_departure=days_to_departure,
                cache_key=cache_key,
            )
        except Exception:
            pass
        finally:
            with _INFLIGHT_LOCK:
                _BG_REFRESH_KEYS.discard(cache_key)

    threading.Thread(target=_run, daemon=True).start()


def _execute_live_discovery(
    locality: str,
    radius_km: Optional[float],
    season_override: SeasonRegime,
    travel_window: Optional[str],
    days_to_departure: Optional[int],
    cache_key: str,
) -> LiveDiscoveryResponse:
    lat, lon, display_name, geocode_source, city_radius_km = _geocode_locality(locality)
    effective_radius = float(radius_km) if radius_km is not None else city_radius_km
    season = _resolve_active_season(season_override)
    resolved_window, resolved_dtd = _derive_travel_window(travel_window, days_to_departure)

    pool = ThreadPoolExecutor(max_workers=6)
    try:
        weather_fut = pool.submit(_fetch_live_weather, lat, lon)
        wiki_fut = pool.submit(_fetch_wikipedia_notable_places, lat, lon, locality)
        rates_fut = pool.submit(_fetch_live_hotel_rates_if_configured, locality, resolved_window)
        overpass_fut = pool.submit(_fetch_overpass_elements, lat, lon, effective_radius, season)
        photon_h_fut = pool.submit(_fetch_photon_hotels, locality, lat, lon)
        photon_p_fut = pool.submit(_fetch_photon_pois, locality, lat, lon, season)

        overpass_elems: List[dict] = []
        overpass_src = ""
        photon_hotels: List[dict] = []

        # Race Overpass mirrors against Photon hotel search; hedge slow Overpass when Photon already delivered hotels
        wait([overpass_fut, photon_h_fut], timeout=5.5, return_when=FIRST_COMPLETED)

        if photon_h_fut.done():
            try:
                photon_hotels = photon_h_fut.result()
            except Exception:
                photon_hotels = []

        if overpass_fut.done():
            try:
                overpass_elems, overpass_src = overpass_fut.result()
            except Exception:
                pass
        else:
            hedge_wait = 1.4 if len(photon_hotels) >= 8 else 4.5
            wait([overpass_fut], timeout=hedge_wait)
            if overpass_fut.done():
                try:
                    overpass_elems, overpass_src = overpass_fut.result()
                except Exception:
                    pass

        if not photon_h_fut.done():
            grace = 0.35 if len(overpass_elems) >= 12 else 3.5
            wait([photon_h_fut], timeout=grace)
        if photon_h_fut.done() and not photon_hotels:
            try:
                photon_hotels = photon_h_fut.result()
            except Exception:
                photon_hotels = []

        elements: List[dict] = []
        source_parts: List[str] = []
        if overpass_elems:
            elements.extend(overpass_elems)
            source_parts.append(overpass_src)
        if photon_hotels:
            elements.extend(photon_hotels)
            source_parts.append("Photon Live Search (OSM)")

        has_lodging = any(
            str((e.get("tags") or {}).get("tourism") or "") in _LODGING_OSM_VALUES
            for e in elements
        )
        if not has_lodging:
            nom_elems, nom_src = _fetch_nominatim_hotels_fallback(locality, lat, lon)
            if not nom_elems:
                raise RuntimeError(f"Live map providers timed out or returned no hotels for '{locality}'. Please retry.")
            elements.extend(nom_elems)
            source_parts.append(nom_src)

        primary_source = " + ".join(source_parts) if source_parts else "Live Web Search"

        # Wait briefly for concurrent weather/wiki/POI enrichments without letting a hanging host stall results
        wait([weather_fut, wiki_fut, photon_p_fut, rates_fut], timeout=2.5)
        weather_summary, temp_c, weather_code = (
            weather_fut.result() if weather_fut.done() else ("Live weather unavailable", None, None)
        )
        wiki_places = wiki_fut.result() if wiki_fut.done() else []
        live_rates_map = rates_fut.result() if rates_fut.done() else {}
        if photon_p_fut.done():
            try:
                elements.extend(photon_p_fut.result())
            except Exception:
                pass
    finally:
        pool.shutdown(wait=False)

    sources_used = [geocode_source, primary_source]
    if weather_summary != "Live weather unavailable":
        sources_used.append("Open-Meteo Live Weather")
    if wiki_places:
        sources_used.append("Wikipedia GeoSearch")

    weather_advisory = _build_weather_advisory(temp_c, weather_code, season)

    hotels_raw: List[dict] = []
    pois_raw: List[Tuple[str, str, float, float]] = list(wiki_places)

    for el in elements:
        tags = el.get("tags") or {}
        name = str(tags.get("name") or "").strip()
        if not name:
            continue
        el_lat = el.get("lat") if el.get("lat") is not None else (el.get("center") or {}).get("lat")
        el_lon = el.get("lon") if el.get("lon") is not None else (el.get("center") or {}).get("lon")
        if el_lat is None or el_lon is None:
            continue
        f_lat, f_lon = float(el_lat), float(el_lon)

        tourism_val = str(tags.get("tourism") or "")
        if tourism_val in _LODGING_OSM_VALUES:
            if tags.get("amenity") in ("restaurant", "cafe", "fast_food", "food_court", "bar", "pub"):
                continue
            if _EATERY_RE.search(name) and tourism_val == "hotel" and not tags.get("stars") and not tags.get("rooms"):
                continue
            hotels_raw.append({
                "id": f"{el.get('type', 'node')}-{el.get('id')}",
                "name": name,
                "lat": f_lat,
                "lon": f_lon,
                "tags": tags,
                "tourism": tourism_val,
            })
        else:
            pois_raw.append((name, _classify_poi(tags), f_lat, f_lon))

    hotels_deduped = _deduplicate_hotels(hotels_raw)
    known_hotel_norms = {_normalize_name(item["name"]) for item in hotels_deduped if _normalize_name(item["name"])}

    # Pre-normalize & deduplicate POIs once outside the hotel loop instead of repeating O(H*P) regex work
    clean_pois: List[Tuple[str, str, str, float, float]] = []
    seen_global_pois: set[str] = set()
    for p_name, p_cat, p_lat, p_lon in pois_raw:
        p_norm = _normalize_name(p_name)
        if not p_norm or p_norm in seen_global_pois:
            continue
        if _is_lodging_poi(p_name) or p_norm in known_hotel_norms:
            continue
        seen_global_pois.add(p_norm)
        clean_pois.append((p_name, p_norm, p_cat, p_lat, p_lon))

    max_poi_dist = max(effective_radius + 6.0, 18.0)
    lat_deg_tol = max_poi_dist / 110.574
    lon_deg_tol = max_poi_dist / (111.320 * max(0.2, math.cos(math.radians(lat))))

    telemetry = get_learning_telemetry()
    base_priors = SEASON_PERSONA_PRIORS.get(season, {})
    learned_priorities: Dict[str, float] = {}
    for persona, prior_val in base_priors.items():
        key = f"{season.value}::{persona}"
        learned_priorities[persona] = round(telemetry.persona_season_weights.get(key, prior_val), 3)

    active_inventory = get_active_inventory()
    active_names = {_normalize_name(sku.name) for sku in active_inventory}
    dest_norm = _normalize_name(locality)
    dest_stockouts = [
        sku for sku in active_inventory
        if dest_norm in _normalize_name(sku.destination) and sku.was_sold_out
    ]
    unmet_amenities: set[str] = set()
    for sku in dest_stockouts:
        for am in sku.amenity_tags:
            unmet_amenities.add(am)

    season_amenity_prefs = _SEASON_AMENITY_PREFS.get(season, set())
    opt_req = OptimizationRequest(season_override=season)
    clean_loc_str = locality.strip()
    prop_type_map = {
        "hotel": "Hotel",
        "resort": "Resort",
        "guest_house": "Boutique Stay",
        "hostel": "Hostel",
        "motel": "Hotel",
        "apartment": "Boutique Stay",
        "chalet": "Chalet",
        "alpine_hut": "Alpine Lodge",
    }

    scored_rows: List[Tuple[bool, float, dict]] = []
    filtered_low_quality_count = 0
    primary_poi_counts: Dict[str, int] = {}

    # Phase 1: Lightweight scoring & top-80 selection before instantiating heavy SKU/SciPy Newsvendor models
    for h in hotels_deduped:
        tags: Dict[str, str] = h["tags"]
        prop_type = prop_type_map.get(h["tourism"], "Hotel")

        amenities = _extract_amenities(tags, prop_type)
        star_num, hotel_chain = _infer_brand_and_stars(h["name"], tags)
        star_rating = _format_star_rating(star_num, prop_type)

        addr_parts = [
            tags.get("addr:housenumber"),
            tags.get("addr:street"),
            tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
            tags.get("addr:city") or clean_loc_str,
        ]
        address = ", ".join(str(p).strip() for p in addr_parts if p and str(p).strip())

        h_lat = h["lat"]
        h_lon = h["lon"]
        norm_hotel_name = _normalize_name(h["name"])
        poi_distances: List[NearbyPoi] = []
        for p_name, p_norm, p_cat, p_lat, p_lon in clean_pois:
            if abs(p_lat - h_lat) > lat_deg_tol or abs(p_lon - h_lon) > lon_deg_tol:
                continue
            if p_norm == norm_hotel_name or (len(p_norm) > 4 and (p_norm in norm_hotel_name or norm_hotel_name in p_norm)):
                continue
            dist = _haversine_km(h_lat, h_lon, p_lat, p_lon)
            if dist <= max_poi_dist:
                poi_distances.append(
                    NearbyPoi(
                        name=p_name,
                        category=p_cat,
                        distance_km=round(dist, 2),
                        lat=p_lat,
                        lon=p_lon,
                    )
                )
        poi_distances.sort(key=lambda p: p.distance_km)
        if len(poi_distances) > 1:
            first_key = _normalize_name(poi_distances[0].name)
            if primary_poi_counts.get(first_key, 0) >= 2:
                alt = next(
                    (
                        cand
                        for cand in poi_distances[1:6]
                        if primary_poi_counts.get(_normalize_name(cand.name), 0) < 2
                        and cand.distance_km <= poi_distances[0].distance_km + 1.5
                    ),
                    None,
                )
                if alt is not None:
                    poi_distances.remove(alt)
                    poi_distances.insert(0, alt)
        if poi_distances:
            top_key = _normalize_name(poi_distances[0].name)
            primary_poi_counts[top_key] = primary_poi_counts.get(top_key, 0) + 1
        top_pois = poi_distances[:4]

        (
            quality_score,
            metadata_confidence,
            review_summary,
            contact_summary,
            extracted_highlights,
            fails_gate,
        ) = _evaluate_quality_and_highlights(
            tags=tags,
            prop_type=prop_type,
            star_num=star_num,
            amenities=amenities,
            top_pois=top_pois,
            address=address,
        )

        amenity_set = set(amenities)
        amenity_hits = len(amenity_set & season_amenity_prefs)
        unmet_hits = len(amenity_set & unmet_amenities)
        poi_score = 0.0
        if top_pois:
            nearest_km = top_pois[0].distance_km
            poi_score = max(0.0, 32.0 - nearest_km * 2.4) + min(12.0, len(top_pois) * 3.0)

        if season == SeasonRegime.CORPORATE_EXPO:
            rec_persona = "Business & MICE"
        elif season == SeasonRegime.LOVE_SEASON_FEB:
            rec_persona = "Couples & Honeymoon" if prop_type in ("Resort", "Boutique Stay") else "Luxury Resort"
        elif any(p.category in ("Sunrise / Scenic Viewpoint", "Trekking & Peak", "Basecamp & Trail") for p in top_pois):
            rec_persona = "Family & Leisure" if "Resort" in prop_type else "Trekking & Sunrise"
        else:
            rec_persona = "Family & Leisure"

        persona_weight = learned_priorities.get(rec_persona, 1.12)
        seasonal_fit = min(
            98.5,
            round(32.0 + poi_score + amenity_hits * 4.5 + unmet_hits * 3.0 + (persona_weight - 0.8) * 16.0, 1),
        )

        already_in_desk = any(
            norm_hotel_name == existing or (len(norm_hotel_name) > 6 and norm_hotel_name in existing)
            for existing in active_names
        )

        composite_score = 0.45 * quality_score + 0.35 * seasonal_fit + (10.0 if not already_in_desk else 0.0)
        if fails_gate:
            filtered_low_quality_count += 1

        scored_rows.append((
            already_in_desk,
            -composite_score,
            {
                "h": h,
                "tags": tags,
                "prop_type": prop_type,
                "amenities": amenities,
                "star_num": star_num,
                "hotel_chain": hotel_chain,
                "star_rating": star_rating,
                "address": address,
                "norm_hotel_name": norm_hotel_name,
                "top_pois": top_pois,
                "quality_score": quality_score,
                "metadata_confidence": metadata_confidence,
                "review_summary": review_summary,
                "contact_summary": contact_summary,
                "extracted_highlights": extracted_highlights,
                "rec_persona": rec_persona,
                "seasonal_fit": seasonal_fit,
                "already_in_desk": already_in_desk,
            },
        ))

    scored_rows.sort(key=lambda item: (item[0], item[1]))
    top_rows = scored_rows[:80]

    # Phase 2: Build rich economic projections & Newsvendor sizing only for top <= 80 candidates
    temp_note = f" at {temp_c:.1f}°C" if temp_c is not None else ""
    if season == SeasonRegime.FESTIVE_FAMILY:
        trend_note = f"Winter demand favors verified stays near sunrise & trekking hubs{temp_note}"
    elif season == SeasonRegime.LOVE_SEASON_FEB:
        trend_note = "Couples & resort demand favors scenic stays, spa wellness & dining"
    elif season == SeasonRegime.CORPORATE_EXPO:
        trend_note = "Expo window favors transit-linked business hotels with Wi-Fi & dining"
    else:
        trend_note = "Shoulder leisure travelers prioritize verified comfort & nearby landmarks"

    candidates: List[LiveHotelCandidate] = []
    for _, _, row in top_rows:
        h = row["h"]
        tags = row["tags"]
        prop_type = row["prop_type"]
        amenities = row["amenities"]
        star_num = row["star_num"]
        hotel_chain = row["hotel_chain"]
        star_rating = row["star_rating"]
        top_pois = row["top_pois"]
        quality_score = row["quality_score"]
        seasonal_fit = row["seasonal_fit"]
        rec_persona = row["rec_persona"]
        norm_h_name = row["norm_hotel_name"]
        already_in_desk = row["already_in_desk"]
        extracted_highlights = row["extracted_highlights"]

        poi_phrase = (
            f"{top_pois[0].distance_km:.1f} km to {top_pois[0].name} ({top_pois[0].category})"
            if top_pois
            else f"Located in {clean_loc_str} corridor"
        )
        highlight_preview = "; ".join(extracted_highlights[:3]) if extracted_highlights else "Verified OSM property"
        reasoning = f"{trend_note}. {poi_phrase}. Metadata highlights: {highlight_preview}."

        wholesale, market, min_lot = _estimate_rates(
            star_rating,
            season,
            prop_type=prop_type,
            hotel_chain=hotel_chain,
            amenity_count=len(amenities),
        )
        matched_live_rate = live_rates_map.get(norm_h_name)
        if matched_live_rate is None and norm_h_name:
            for r_name, r_val in live_rates_map.items():
                if len(r_name) > 5 and (r_name in norm_h_name or norm_h_name in r_name):
                    matched_live_rate = r_val
                    break
        is_live_rate = matched_live_rate is not None
        if matched_live_rate is not None:
            market = round(float(matched_live_rate), 2)
            wholesale = round(market * 0.72, 2)
        rate_source = "Live Google Hotels" if is_live_rate else "Tier Benchmark"
        demand_est = _estimate_property_demand(
            tags=tags,
            prop_type=prop_type,
            star_num=star_num,
            quality_score=quality_score,
            seasonal_fit=seasonal_fit,
            amenities=amenities,
            weather_advisory=weather_advisory,
        )

        positive_signals, negative_signals = _build_pros_and_cons(
            tags=tags,
            star_num=star_num,
            star_rating=star_rating,
            hotel_chain=hotel_chain,
            amenities=amenities,
            top_pois=top_pois,
            weather_advisory=weather_advisory,
            temp_c=temp_c,
            season=season,
            wholesale=wholesale,
            market=market,
        )

        osm_id = str(h["id"])
        candidate_sku = build_sku_from_discovered_hotel(
            PushHotelToDashboardRequest(
                candidate_id=osm_id,
                name=h["name"],
                locality=clean_loc_str,
                star_rating=star_rating,
                hotel_chain=hotel_chain,
                location_tag=f"Near {top_pois[0].name}" if top_pois else clean_loc_str,
                amenities=amenities,
                persona_fit=rec_persona,
                custom_tags=[],
                seasonal_reasoning=reasoning,
                wholesale_cost=wholesale,
                current_market_price=market,
                min_lot_size=min_lot,
                travel_window=resolved_window,
                days_to_departure=resolved_dtd,
                historical_bookings=demand_est["historical_bookings"],
                search_volume=demand_est["search_volume"],
                physical_capacity=demand_est["physical_capacity"],
                was_sold_out=demand_est["was_sold_out"],
                post_sellout_searches=demand_est["post_sellout_searches"],
                cancellation_rate=demand_est["cancellation_rate"],
            )
        )
        eval_params = evaluate_sku_parameters(candidate_sku, opt_req)
        discount_ratio = max(0.05, min(0.85, (market - wholesale) / max(market, 1.0)))
        rec_block_units, rec_net_profit, _, rec_roi_pct = _evaluate_newsvendor_contract(
            sku=candidate_sku,
            mu=eval_params["net_demand"],
            sigma=max(eval_params["sigma_net"], eval_params["net_demand"] * 0.15),
            discount_pct=discount_ratio,
            wash_refund_pct=candidate_sku.wash_salvage_rate,
            eff_wholesale_cost=eval_params["eff_wholesale_cost"],
        )
        source_url = f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote(h['name'] + ', ' + locality)}"

        gist = {
            "Property": f"{prop_type} · {star_rating}",
            "Quality": f"{quality_score:.0f}/100 ({row['metadata_confidence']})",
            "Nearest Spot": f"{top_pois[0].name} ({top_pois[0].distance_km:.1f} km)" if top_pois else clean_loc_str,
            "TBO Status": "Already in Desk" if already_in_desk else "Unblocked / New to TBO",
        }

        candidates.append(
            LiveHotelCandidate(
                candidate_id=osm_id,
                name=h["name"],
                locality=clean_loc_str,
                address=row["address"],
                lat=round(h["lat"], 6),
                lon=round(h["lon"], 6),
                star_rating=star_rating,
                hotel_chain=hotel_chain,
                property_type=prop_type,
                amenities=amenities,
                extracted_highlights=extracted_highlights,
                nearby_pois=top_pois,
                seasonal_fit_score=seasonal_fit,
                quality_score=quality_score,
                metadata_confidence=row["metadata_confidence"],
                review_signal_summary=row["review_summary"],
                contact_summary=row["contact_summary"],
                recommended_persona=rec_persona,
                seasonal_reasoning=reasoning,
                gist_metadata=gist,
                suggested_wholesale_cost=wholesale,
                suggested_market_price=market,
                suggested_min_lot=min_lot,
                already_in_tbo_desk=already_in_desk,
                source_url=source_url,
                positive_signals=positive_signals,
                negative_signals=negative_signals,
                recommended_block_units=rec_block_units,
                recommended_sell_price=round(float(eval_params["rec_price"]), 2),
                expected_net_profit=rec_net_profit,
                expected_roi_pct=rec_roi_pct,
                demand_basis_label=demand_est["demand_basis_label"],
                is_profitable_at_estimate=wholesale < (market * 0.94) and rec_net_profit > 0,
                estimated_travel_window=resolved_window,
                estimated_days_to_departure=resolved_dtd,
                estimated_historical_bookings=demand_est["historical_bookings"],
                estimated_search_volume=demand_est["search_volume"],
                estimated_physical_capacity=demand_est["physical_capacity"],
                estimated_was_sold_out=demand_est["was_sold_out"],
                estimated_post_sellout_searches=demand_est["post_sellout_searches"],
                is_live_market_rate=is_live_rate,
                market_rate_source=rate_source,
            )
        )

    unblocked_count = sum(1 for c in candidates if not c.already_in_tbo_desk)
    already_count = len(candidates) - unblocked_count

    response = LiveDiscoveryResponse(
        locality=clean_loc_str,
        resolved_display_name=display_name,
        lat=round(lat, 5),
        lon=round(lon, 5),
        season_regime=season.value,
        season_label=SEASON_LABELS.get(season, season.value),
        season_specialties=_SEASON_SPECIALTIES.get(season, []),
        live_weather_summary=weather_summary,
        weather_advisory=weather_advisory,
        cache_hit=False,
        filtered_low_quality_count=filtered_low_quality_count,
        learned_persona_priorities=learned_priorities,
        unblocked_count=unblocked_count,
        already_indexed_count=already_count,
        hotels=candidates,
        sources_used=sources_used,
    )

    if candidates:
        with _CACHE_LOCK:
            _cache_put(_DISCOVERY_CACHE, cache_key, response, _MAX_DISCOVERY_CACHE)
        _persist_disk_cache_async()

    return response


def discover_live_hotels(
    locality: str,
    radius_km: Optional[float] = None,
    season_override: SeasonRegime = SeasonRegime.AUTO,
    travel_window: Optional[str] = None,
    days_to_departure: Optional[int] = None,
) -> LiveDiscoveryResponse:
    """
    Fetches real live hotels & nearby POIs concurrently across the target city, applies a multi-factor
    quality gate (stars, amenities, verifiability), extracts dynamic feature highlights, and
    ranks by seasonal persona affinity + quality.
    """
    clean_locality = locality.strip()
    if not clean_locality:
        raise ValueError("Locality cannot be empty.")

    _ensure_disk_cache_loaded()
    season = _resolve_active_season(season_override)
    resolved_window, resolved_dtd = _derive_travel_window(travel_window, days_to_departure)
    radius_tag = f"{float(radius_km):.1f}" if radius_km is not None else "city"
    cache_key = f"{clean_locality.lower()}:{radius_tag}:{season.value}:{resolved_window}:{resolved_dtd}"

    now = time.time()
    with _CACHE_LOCK:
        cached_resp = _DISCOVERY_CACHE.get(cache_key)
        if cached_resp:
            age = now - cached_resp[0]
            if age < _DISCOVERY_TTL_SEC:
                return _refresh_tbo_desk_status(cached_resp[1])
            if age < _DISCOVERY_STALE_TTL_SEC:
                _trigger_background_refresh(
                    clean_locality, radius_km, season_override, travel_window, days_to_departure, cache_key
                )
                return _refresh_tbo_desk_status(cached_resp[1])

    return _singleflight_run(
        "disc",
        cache_key,
        lambda: _execute_live_discovery(
            locality=clean_locality,
            radius_km=radius_km,
            season_override=season_override,
            travel_window=travel_window,
            days_to_departure=days_to_departure,
            cache_key=cache_key,
        ),
    )


def build_sku_from_discovered_hotel(req: PushHotelToDashboardRequest) -> InventorySKU:
    """Converts a tagged live-discovered hotel into a full InventorySKU for the MILP solver."""
    clean_loc = re.sub(r"[^A-Z0-9]+", "", req.locality.upper())[:4] or "LIVE"
    id_hash = hashlib.sha1(f"{req.candidate_id}:{req.name.strip().lower()}".encode("utf-8")).hexdigest()[:5].upper()
    sku_id = f"{clean_loc}-NEW-{id_hash}"

    room_label = req.room_category.strip()
    meal_label = req.meal_plan.strip()
    combined_amenities = list(dict.fromkeys([*req.amenities, meal_label, *req.custom_tags]))[:10]
    mapped_persona = (
        "Family & Leisure"
        if req.persona_fit == "Trekking & Sunrise"
        else req.persona_fit
    )

    hist_bookings = req.historical_bookings if req.historical_bookings is not None else 42
    search_vol = req.search_volume if req.search_volume is not None else max(400, hist_bookings * 28)
    phys_cap = req.physical_capacity if req.physical_capacity is not None else 90
    was_sold_out = req.was_sold_out if req.was_sold_out is not None else False
    post_sellout = req.post_sellout_searches if req.post_sellout_searches is not None else (int(search_vol * 0.25) if was_sold_out else 0)
    cancel_rate = req.cancellation_rate if req.cancellation_rate is not None else 0.08

    display_name = req.name.strip()
    if room_label and room_label != "Standard Room":
        display_name = f"{display_name} ({room_label})"
    signal_note = f"{room_label} · {meal_label} — {req.seasonal_reasoning}".strip()[:180]

    return InventorySKU(
        sku_id=sku_id,
        name=display_name,
        destination=req.locality.strip(),
        asset_type=AssetType.HOTEL,
        travel_window=req.travel_window,
        days_to_departure=req.days_to_departure,
        wholesale_cost=round(req.wholesale_cost, 2),
        current_market_price=round(req.current_market_price, 2),
        historical_bookings=hist_bookings,
        search_volume=search_vol,
        baseline_l2b=24.0,
        was_sold_out=was_sold_out,
        post_sellout_searches=post_sellout,
        cancellation_rate=cancel_rate,
        demand_std_dev=round(max(6.0, hist_bookings * 0.20), 1),
        physical_capacity=phys_cap,
        min_lot_size=req.min_lot_size,
        price_elasticity=-1.2,
        external_signal=signal_note,
        external_signal_category="SEASONAL",
        current_pacing_pct=1.14 if was_sold_out else 0.96,
        wash_cutoff_days=12,
        wash_salvage_rate=0.72,
        correlated_sku_id=None,
        star_or_cabin=req.star_rating,
        location_tag=req.location_tag,
        amenity_tags=combined_amenities,
        hotel_chain=req.hotel_chain,
        persona_fit=mapped_persona,
    )
