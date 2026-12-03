"""Dynamic seasonal peer comp-set benchmarking for wholesale vs. retail undercut pricing."""

from typing import Dict, List
import numpy as np

from app.schemas import InventorySKU


def compute_dynamic_comp_set(skus: List[InventorySKU], params: List[dict]) -> List[dict]:
    """
    Groups comparable hotels and flight blocks by asset class, star/cabin tier,
    and seasonal demand velocity to compute dynamic peer retail & wholesale benchmarks
    plus TBO's competitive B2B undercut savings (% below retail).
    """
    if not skus:
        return []

    tier_groups: Dict[tuple, List[tuple]] = {}
    asset_groups: Dict[str, List[tuple]] = {}

    for sku, p in zip(skus, params):
        seasonal_factor = float(
            np.clip(1.0 + (p["trend_uplift_pct"] + p["signal_uplift_pct"]) / 100.0, 0.85, 1.30)
        )
        adj_market = float(sku.current_market_price * seasonal_factor)
        adj_wholesale = float(p["eff_wholesale_cost"])

        tier_key = (sku.asset_type.value, sku.star_or_cabin.lower(), sku.location_tag.lower())
        tier_groups.setdefault(tier_key, []).append((adj_market, adj_wholesale))
        asset_groups.setdefault(sku.asset_type.value, []).append((adj_market, adj_wholesale))

    results: List[dict] = []
    for sku, p in zip(skus, params):
        seasonal_factor = float(
            np.clip(1.0 + (p["trend_uplift_pct"] + p["signal_uplift_pct"]) / 100.0, 0.85, 1.30)
        )
        local_seasonal_retail = float(sku.current_market_price * seasonal_factor)
        tier_key = (sku.asset_type.value, sku.star_or_cabin.lower(), sku.location_tag.lower())
        peers = tier_groups.get(tier_key, [])

        if len(peers) >= 2:
            peer_mkt = float(np.mean([m for m, _ in peers]))
            peer_whs = float(np.mean([w for _, w in peers]))
            comp_market_avg = round(0.65 * local_seasonal_retail + 0.35 * peer_mkt, 2)
            comp_wholesale_avg = round(0.65 * float(p["eff_wholesale_cost"]) + 0.35 * peer_whs, 2)
        else:
            asset_peers = asset_groups.get(sku.asset_type.value, [(local_seasonal_retail, p["eff_wholesale_cost"])])
            peer_mkt = float(np.mean([m for m, _ in asset_peers]))
            peer_whs = float(np.mean([w for _, w in asset_peers]))
            comp_market_avg = round(0.80 * local_seasonal_retail + 0.20 * peer_mkt, 2)
            comp_wholesale_avg = round(0.80 * float(p["eff_wholesale_cost"]) + 0.20 * peer_whs, 2)

        comp_market_avg = max(comp_market_avg, float(sku.current_market_price) * 0.95)
        undercut_pct = round(
            max(0.0, ((comp_market_avg - float(p["rec_price"])) / max(comp_market_avg, 1.0)) * 100.0),
            1,
        )

        results.append(
            {
                "comp_set_market_avg": comp_market_avg,
                "comp_set_wholesale_avg": comp_wholesale_avg,
                "agent_undercut_pct": undercut_pct,
            }
        )

    return results
