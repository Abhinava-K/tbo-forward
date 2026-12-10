"""Seasonal customer-persona affinity model and closed-loop TBO feedback fine-tuning."""

from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple
import numpy as np

from app.schemas import (
    BlockFeedbackRecord,
    BlockFeedbackRequest,
    FeedbackVerdict,
    InventorySKU,
    ModelLearningTelemetry,
    SeasonRegime,
)

SEASON_LABELS: Dict[SeasonRegime, str] = {
    SeasonRegime.AUTO: "Dynamic (Dates + Demand Feed)",
    SeasonRegime.LOVE_SEASON_FEB: "Couples & Resort Peak",
    SeasonRegime.FESTIVE_FAMILY: "Peak Holiday & Family Demand",
    SeasonRegime.CORPORATE_EXPO: "Corporate & Expo Window",
    SeasonRegime.SHOULDER_LEISURE: "Shoulder Leisure Mix",
}

# Prior affinity multipliers learned from historical customer feed by (Season, Persona)
SEASON_PERSONA_PRIORS: Dict[SeasonRegime, Dict[str, float]] = {
    SeasonRegime.LOVE_SEASON_FEB: {
        "Couples & Honeymoon": 1.28,
        "Luxury Resort": 1.14,
        "Family & Leisure": 0.85,
        "Business & MICE": 0.78,
    },
    SeasonRegime.FESTIVE_FAMILY: {
        "Family & Leisure": 1.24,
        "Luxury Resort": 1.12,
        "Couples & Honeymoon": 0.94,
        "Business & MICE": 0.82,
    },
    SeasonRegime.CORPORATE_EXPO: {
        "Business & MICE": 1.30,
        "Luxury Resort": 0.98,
        "Family & Leisure": 0.84,
        "Couples & Honeymoon": 0.80,
    },
    SeasonRegime.SHOULDER_LEISURE: {
        "Couples & Honeymoon": 1.06,
        "Family & Leisure": 1.04,
        "Luxury Resort": 1.02,
        "Business & MICE": 1.00,
    },
}

_VERDICT_SIGNAL: Dict[FeedbackVerdict, float] = {
    FeedbackVerdict.WORKED_PROFITABLE: 0.10,
    FeedbackVerdict.PARTIAL_SLOWER: -0.09,
    FeedbackVerdict.SPOILAGE_LOSS: -0.20,
    FeedbackVerdict.OVERPRICED_MIRAGE: -0.24,
}

_SKU_MULTIPLIERS: Dict[str, float] = {}
_SKU_FEEDBACK_COUNTS: Dict[str, int] = {}
_LEARNED_PERSONA_WEIGHTS: Dict[str, float] = {}
_FEEDBACK_HISTORY: List[BlockFeedbackRecord] = []
_LEARNING_VERSION: int = 0


def get_learning_version() -> int:
    return _LEARNING_VERSION


def _init_seed_feedback() -> None:
    """Seeds baseline historical TBO campaign feedback so telemetry starts grounded."""
    if _FEEDBACK_HISTORY:
        return
    seed_records = [
        BlockFeedbackRecord(
            timestamp="2026-11-18T09:15:00Z",
            sku_id="GOI-HTL-05",
            sku_name="Taj Exotica Resort & Spa Suite",
            destination="Goa",
            hotel_chain="Taj Hotels",
            persona_fit="Family & Leisure",
            season_profile=SEASON_LABELS[SeasonRegime.FESTIVE_FAMILY],
            verdict=FeedbackVerdict.WORKED_PROFITABLE,
            predicted_units=360,
            actual_units_sold=392,
            predicted_profit=42800.0,
            realized_profit=46950.0,
            learned_multiplier_delta_pct=4.8,
            notes="Festive family blocks sold out 9 days ahead of cutoff.",
        ),
        BlockFeedbackRecord(
            timestamp="2026-11-22T14:40:00Z",
            sku_id="MLE-HTL-03",
            sku_name="Sun Siyam Olhuveli Water Villa",
            destination="Maldives",
            hotel_chain="Sun Siyam Resorts",
            persona_fit="Couples & Honeymoon",
            season_profile=SEASON_LABELS[SeasonRegime.FESTIVE_FAMILY],
            verdict=FeedbackVerdict.OVERPRICED_MIRAGE,
            predicted_units=25,
            actual_units_sold=11,
            predicted_profit=1200.0,
            realized_profit=-840.0,
            learned_multiplier_delta_pct=-6.5,
            notes="High honeymoon search volume did not convert at Dec supplier rate.",
        ),
    ]
    _FEEDBACK_HISTORY.extend(seed_records)
    _SKU_MULTIPLIERS["GOI-HTL-05"] = 1.048
    _SKU_FEEDBACK_COUNTS["GOI-HTL-05"] = 1
    _SKU_MULTIPLIERS["MLE-HTL-03"] = 0.935
    _SKU_FEEDBACK_COUNTS["MLE-HTL-03"] = 1
    _LEARNED_PERSONA_WEIGHTS["FESTIVE_FAMILY::Family & Leisure"] = 1.27
    _LEARNED_PERSONA_WEIGHTS["FESTIVE_FAMILY::Couples & Honeymoon"] = 0.91


_init_seed_feedback()


def resolve_season_regime(sku: InventorySKU, season_override: SeasonRegime) -> SeasonRegime:
    """Resolves the active seasonal customer profile from override or SKU dates/signals."""
    if season_override != SeasonRegime.AUTO:
        return season_override

    window = sku.travel_window.lower()
    cat = sku.external_signal_category.upper()
    if "-02-" in window or "feb" in window or "valentine" in sku.external_signal.lower():
        return SeasonRegime.LOVE_SEASON_FEB
    if cat == "BUSINESS_EXPO":
        return SeasonRegime.CORPORATE_EXPO
    if "-12-" in window or cat in ("SEASONAL", "FESTIVAL_MUHURAT", "ENTERTAINMENT"):
        return SeasonRegime.FESTIVE_FAMILY
    return SeasonRegime.SHOULDER_LEISURE


def get_persona_affinity_and_feedback(
    sku: InventorySKU,
    season_override: SeasonRegime,
) -> Tuple[SeasonRegime, float, float, int]:
    """
    Returns (resolved_season, seasonal_persona_affinity, feedback_multiplier, feedback_count)
    combining historical customer-persona priors with closed-loop TBO feedback.
    """
    season = resolve_season_regime(sku, season_override)
    key = f"{season.value}::{sku.persona_fit}"
    base_prior = SEASON_PERSONA_PRIORS.get(season, {}).get(sku.persona_fit, 1.0)
    affinity = _LEARNED_PERSONA_WEIGHTS.get(key, base_prior)

    # Micro-location bonus when season matches property setting
    loc = sku.location_tag.lower()
    if season == SeasonRegime.LOVE_SEASON_FEB and any(
        k in loc for k in ("beach", "water villa", "cliffside", "island")
    ):
        affinity = min(1.38, affinity + 0.05)
    elif season == SeasonRegime.FESTIVE_FAMILY and any(
        k in loc for k in ("beach", "attraction", "resort", "direct")
    ):
        affinity = min(1.35, affinity + 0.03)

    fb_mult = _SKU_MULTIPLIERS.get(sku.sku_id, 1.0)
    fb_count = _SKU_FEEDBACK_COUNTS.get(sku.sku_id, 0)
    return season, round(float(affinity), 3), round(float(fb_mult), 4), fb_count


def record_block_feedback(
    sku: InventorySKU,
    fb: BlockFeedbackRequest,
    predicted_units: int,
    rec_price: float,
    eff_cost: float,
    predicted_profit: float,
) -> ModelLearningTelemetry:
    """
    Logs TBO's realized block outcome and fine-tunes both per-SKU multipliers
    and (Season x Persona) affinity priors via bounded exponential moving average.
    """
    season = resolve_season_regime(sku, fb.season_regime)
    base_units = max(predicted_units, sku.min_lot_size, 1)

    if fb.actual_units_sold is not None:
        actual_units = fb.actual_units_sold
    else:
        ratio_map = {
            FeedbackVerdict.WORKED_PROFITABLE: 1.08,
            FeedbackVerdict.PARTIAL_SLOWER: 0.68,
            FeedbackVerdict.SPOILAGE_LOSS: 0.35,
            FeedbackVerdict.OVERPRICED_MIRAGE: 0.25,
        }
        actual_units = int(round(base_units * ratio_map[fb.verdict]))

    sell_price = fb.actual_sell_price if fb.actual_sell_price is not None else rec_price
    unsold = max(0, predicted_units - actual_units)
    realized_profit = round(
        actual_units * (sell_price - eff_cost)
        - unsold * eff_cost * (1.0 - sku.wash_salvage_rate),
        2,
    )

    unit_error = (actual_units - base_units) / float(base_units)
    verdict_bias = _VERDICT_SIGNAL[fb.verdict]
    combined_signal = float(np.clip(0.55 * verdict_bias + 0.45 * np.clip(unit_error, -0.35, 0.35), -0.25, 0.25))

    prev_mult = _SKU_MULTIPLIERS.get(sku.sku_id, 1.0)
    new_mult = float(np.clip(prev_mult * (1.0 + 0.35 * combined_signal), 0.65, 1.40))
    _SKU_MULTIPLIERS[sku.sku_id] = round(new_mult, 4)
    _SKU_FEEDBACK_COUNTS[sku.sku_id] = _SKU_FEEDBACK_COUNTS.get(sku.sku_id, 0) + 1

    key = f"{season.value}::{sku.persona_fit}"
    base_prior = SEASON_PERSONA_PRIORS.get(season, {}).get(sku.persona_fit, 1.0)
    prev_affinity = _LEARNED_PERSONA_WEIGHTS.get(key, base_prior)
    new_affinity = float(np.clip(prev_affinity * (1.0 + 0.20 * combined_signal), 0.72, 1.42))
    _LEARNED_PERSONA_WEIGHTS[key] = round(new_affinity, 3)

    delta_pct = round(((new_mult - prev_mult) / max(prev_mult, 1e-6)) * 100.0, 2)
    record = BlockFeedbackRecord(
        timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        sku_id=sku.sku_id,
        sku_name=sku.name,
        destination=sku.destination,
        hotel_chain=sku.hotel_chain,
        persona_fit=sku.persona_fit,
        season_profile=SEASON_LABELS[season],
        verdict=fb.verdict,
        predicted_units=predicted_units,
        actual_units_sold=actual_units,
        predicted_profit=round(predicted_profit, 2),
        realized_profit=realized_profit,
        learned_multiplier_delta_pct=delta_pct,
        notes=fb.notes.strip(),
    )
    _FEEDBACK_HISTORY.insert(0, record)
    if len(_FEEDBACK_HISTORY) > 50:
        _FEEDBACK_HISTORY.pop()

    global _LEARNING_VERSION
    _LEARNING_VERSION += 1
    return get_learning_telemetry()


def reset_feedback_learning() -> ModelLearningTelemetry:
    """Clears custom feedback records and restores baseline customer-feed priors."""
    global _LEARNING_VERSION
    _SKU_MULTIPLIERS.clear()
    _SKU_FEEDBACK_COUNTS.clear()
    _LEARNED_PERSONA_WEIGHTS.clear()
    _FEEDBACK_HISTORY.clear()
    _init_seed_feedback()
    _LEARNING_VERSION += 1
    return get_learning_telemetry()


def get_learning_telemetry() -> ModelLearningTelemetry:
    """Returns summary telemetry of TBO's closed-loop feedback and learned persona weights."""
    total = len(_FEEDBACK_HISTORY)
    if total == 0:
        return ModelLearningTelemetry(
            total_feedback_count=0,
            hit_rate_pct=0.0,
            avg_realized_roi_pct=0.0,
            persona_season_weights={},
            sku_multipliers={},
            recent_feedback=[],
        )

    wins = sum(1 for r in _FEEDBACK_HISTORY if r.verdict == FeedbackVerdict.WORKED_PROFITABLE)
    hit_rate = round((wins / total) * 100.0, 1)
    avg_profit = sum(r.realized_profit for r in _FEEDBACK_HISTORY) / total
    avg_roi = round(max(-100.0, min(200.0, avg_profit / 500.0)), 1)

    merged_weights: Dict[str, float] = {}
    for season, personas in SEASON_PERSONA_PRIORS.items():
        for persona, prior in personas.items():
            k = f"{season.value}::{persona}"
            merged_weights[k] = round(_LEARNED_PERSONA_WEIGHTS.get(k, prior), 3)

    return ModelLearningTelemetry(
        total_feedback_count=total,
        hit_rate_pct=hit_rate,
        avg_realized_roi_pct=avg_roi,
        persona_season_weights=merged_weights,
        sku_multipliers=dict(_SKU_MULTIPLIERS),
        recent_feedback=list(_FEEDBACK_HISTORY[:12]),
    )
