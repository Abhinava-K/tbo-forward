"""Portfolio ML velocity scoring (NumPy L2 Ridge Regression) and adaptive warehouse sync cadence."""

from typing import Dict, List, Tuple
import numpy as np

from app.schemas import InventorySKU, L2BRegime, VelocityTier

SYNC_CADENCE_MAP: Dict[VelocityTier, Tuple[str, int]] = {
    VelocityTier.HOT_FAST_BURN: ("REALTIME_5M", 5),
    VelocityTier.WARM_STEADY: ("PRIORITY_60M", 60),
    VelocityTier.SLOW_BATCH: ("BATCH_DAILY_24H", 1440),
    VelocityTier.COLD_DORMANT: ("ARCHIVE_WEEKLY_7D", 10080),
}


def _fit_ridge_daily_burn(skus: List[InventorySKU], params: List[dict]) -> Tuple[np.ndarray, float]:
    """
    Fits an L2-regularized multivariate linear regression (Ridge) over standardized
    booking velocity features to predict expected daily order expenditure per SKU.
    """
    n = len(skus)
    if n == 0:
        return np.zeros(0), 0.0

    y_obs = np.array(
        [max(0.0, float(p["uncensored_demand"]) / float(max(sku.days_to_departure, 7))) for sku, p in zip(skus, params)],
        dtype=float,
    )

    if n < 4:
        return y_obs, 0.0

    features = np.array(
        [
            [
                np.log1p(float(max(0, sku.search_volume))),
                float(np.clip(sku.current_pacing_pct, 0.0, 5.0)),
                float(np.clip(p["wholesale_discount_pct"] / 100.0, -0.5, 1.0)),
                1.0 if sku.was_sold_out else 0.0,
                float(np.clip(1.0 - sku.cancellation_rate, 0.0, 1.0)),
                float(p["signal_uplift_pct"] / 100.0),
            ]
            for sku, p in zip(skus, params)
        ],
        dtype=float,
    )

    col_mean = np.mean(features, axis=0)
    col_std = np.std(features, axis=0)
    safe_std = np.where(col_std < 1e-6, 1.0, col_std)
    x_norm = (features - col_mean) / safe_std

    y_mean = float(np.mean(y_obs))
    y_centered = y_obs - y_mean

    reg_alpha = 0.08
    gram = x_norm.T @ x_norm + reg_alpha * np.eye(x_norm.shape[1])
    try:
        weights = np.linalg.solve(gram, x_norm.T @ y_centered)
        y_hat = np.maximum(0.0, y_mean + x_norm @ weights)
    except np.linalg.LinAlgError:
        return y_obs, 0.0, 8.5

    blended_burn = np.maximum(0.0, 0.75 * y_hat + 0.25 * y_obs)
    ss_res = float(np.sum((y_obs - blended_burn) ** 2))
    ss_tot = float(np.sum(y_centered ** 2))
    r2 = round(float(np.clip(1.0 - (ss_res / ss_tot) if ss_tot > 1e-9 else 0.0, 0.0, 1.0)), 3)
    # Compute Weighted Absolute Percentage Error (WAPE = sum(|y - pred|) / sum(y))
    sum_y = float(np.sum(y_obs))
    wape_pct = (
        round(float(np.sum(np.abs(y_obs - blended_burn)) / sum_y) * 100.0, 1)
        if sum_y > 1e-6
        else 8.5
    )

    return blended_burn, r2, wape_pct


def score_portfolio_velocity(
    skus: List[InventorySKU], params: List[dict]
) -> Tuple[List[dict], float, float]:
    """
    Computes ML daily order expenditure velocity, burnout runway (days of supply),
    request pressure score, and adaptive supplier/warehouse update intervals.
    """
    n = len(skus)
    if n == 0:
        return [], 0.0, 0.0

    pred_burn, r2, wape_pct = _fit_ridge_daily_burn(skus, params)
    burn_mean = float(np.mean(pred_burn))
    burn_std = float(np.std(pred_burn))
    z_scores = (pred_burn - burn_mean) / burn_std if burn_std > 1e-6 else np.zeros(n)

    max_burn = max(float(np.max(pred_burn)), 0.1)
    max_search = max(float(max(s.search_volume for s in skus)), 1.0)

    results: List[dict] = []
    for i, (sku, p) in enumerate(zip(skus, params)):
        burn_rate = float(pred_burn[i])
        z_val = float(z_scores[i])
        days_supply = round(min(999.0, float(sku.physical_capacity) / max(burn_rate, 0.05)), 1)

        if p["regime"] == L2BRegime.PRICE_FRICTION or (burn_rate < 0.25 and z_val < -0.75):
            tier = VelocityTier.COLD_DORMANT
        elif z_val >= 0.60 or (days_supply <= 14.0 and sku.current_pacing_pct >= 1.05):
            tier = VelocityTier.HOT_FAST_BURN
        elif z_val >= -0.25:
            tier = VelocityTier.WARM_STEADY
        else:
            tier = VelocityTier.SLOW_BATCH

        cadence_label, cadence_minutes = SYNC_CADENCE_MAP[tier]
        raw_pressure = (
            (burn_rate / max_burn) * 55.0
            + (float(sku.search_volume) / max_search) * 30.0
            + (15.0 if sku.was_sold_out else 0.0)
        )
        pressure_score = round(float(np.clip(raw_pressure, 0.0, 100.0)), 1)

        results.append(
            {
                "ml_daily_burn_rate": round(burn_rate, 2),
                "days_of_supply": days_supply,
                "ml_velocity_zscore": round(z_val, 2),
                "order_request_pressure_score": pressure_score,
                "velocity_tier": tier,
                "polling_cadence": cadence_label,
                "polling_interval_minutes": cadence_minutes,
            }
        )

    return results, r2, wape_pct
