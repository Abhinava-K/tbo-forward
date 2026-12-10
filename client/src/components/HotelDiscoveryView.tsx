import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Compass,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  discoverLiveHotels,
  peekCachedDiscovery,
  pushDiscoveredHotelToDashboard,
} from '../api/tboApi';
import { formatCurrency } from '../utils/formatters';
import { DelayedTooltip } from './DelayedTooltip';
import type {
  AsyncState,
  LiveDiscoveryResponse,
  LiveHotelCandidate,
  SeasonRegime,
} from '../types';

interface HotelDiscoveryViewProps {
  defaultSeason: SeasonRegime;
  pushedHotelSkus: Record<string, string>;
  activeHotelNames: string[];
  onHotelPushed: (candidateId: string, skuId: string) => void;
  onProceedToRadar: () => void;
}

interface CardDraft {
  personaFit: string;
  roomCategory: string;
  mealPlan: string;
  wholesaleCost: string;
  minLotSize: string;
}

type SortOption = 'profit' | 'match' | 'cost_asc' | 'distance';
type TierFilter = 'ALL' | '5-Star' | '4-Star' | 'STANDARD';

const PRESET_LOCALITIES = [
  'Manali',
  'Darjeeling',
  'Rishikesh',
  'Munnar',
  'Ooty',
  'Coorg',
];

const ROOM_OPTIONS = ['Standard Room', 'Deluxe Room', 'Suite / Villa'] as const;

const MEAL_OPTIONS = ['Breakfast Included', 'Room Only', 'Half Board', 'All Inclusive'] as const;

const ROOM_MULTIPLIERS: Record<string, number> = {
  'Standard Room': 1.0,
  'Deluxe Room': 1.25,
  'Suite / Villa': 1.6,
};

const MEAL_MULTIPLIERS: Record<string, number> = {
  'Room Only': 0.9,
  'Breakfast Included': 1.0,
  'Half Board': 1.15,
  'All Inclusive': 1.32,
};

function isHighSeverityWatchout(text: string): boolean {
  const low = text.toLowerCase();
  return (
    low.includes('weather advisory') ||
    low.includes('no heating') ||
    low.includes('star rating unverified') ||
    low.includes('amenities unverified') ||
    low.includes('rate too high')
  );
}

function formatDistanceLabel(km: number): string {
  if (km < 0.1) {
    const meters = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return `${meters} m`;
  }
  return `${km.toFixed(1)} km`;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isNameInActiveDesk(hotelName: string, activeNames: string[]): boolean {
  const norm = normalizeName(hotelName);
  if (!norm) return false;
  return activeNames.some((existing) => {
    const exNorm = normalizeName(existing);
    return norm === exNorm || (norm.length > 6 && exNorm.includes(norm));
  });
}

function computeLiveCardEconomics(
  hotel: LiveHotelCandidate,
  buyCost: number,
  minLot: number,
  tierMultiplier = 1.0,
): {
  marketPrice: number;
  baseBuyPrice: number;
  priceDelta: number;
  sellPrice: number;
  blockUnits: number;
  netProfit: number;
  isOvercut: boolean;
  isSevereUndercut: boolean;
  isUnprofitable: boolean;
} {
  const market = Math.round(hotel.suggested_market_price * tierMultiplier);
  const baseBuy = Math.round(hotel.suggested_wholesale_cost * tierMultiplier);
  const priceDelta = Math.round(buyCost - baseBuy);

  if (buyCost >= market * 0.94) {
    return {
      marketPrice: market,
      baseBuyPrice: baseBuy,
      priceDelta,
      sellPrice: Math.round(buyCost * 1.05),
      blockUnits: 0,
      netProfit: 0,
      isOvercut: true,
      isSevereUndercut: false,
      isUnprofitable: true,
    };
  }

  const isSevereUndercut = buyCost < market * 0.5;
  const sellPrice = Math.min(
    market * 0.94,
    Math.max(buyCost * 1.18, market * 0.92),
  );
  const margin = sellPrice - buyCost;
  const salvage = buyCost * 0.72;
  const cf = Math.max(0.05, Math.min(0.95, margin / Math.max(sellPrice - salvage, 1)));

  const baseBlocks = hotel.recommended_block_units > 0
    ? hotel.recommended_block_units
    : Math.max(minLot, Math.round((hotel.estimated_historical_bookings || 40) * 0.85));

  const origCost = Math.max(1, baseBuy);
  const costRatio = origCost / Math.max(1, buyCost);
  const adjustedDemand = baseBlocks * Math.max(0.4, Math.min(1.5, costRatio ** 0.65));
  const scaledUnits = Math.round(adjustedDemand * (0.65 + 0.55 * cf));
  const cap = hotel.estimated_physical_capacity || 100;
  const blockUnits = Math.max(minLot, Math.min(cap, scaledUnits));

  const expectedSold = Math.min(blockUnits, adjustedDemand * 0.94);
  const unsold = Math.max(0, blockUnits - expectedSold);
  const spoilage = unsold * (buyCost - salvage);
  const netProfit = Math.round(expectedSold * margin - spoilage);

  if (netProfit <= 0) {
    return {
      marketPrice: market,
      baseBuyPrice: baseBuy,
      priceDelta,
      sellPrice: Math.round(sellPrice),
      blockUnits: 0,
      netProfit: 0,
      isOvercut: true,
      isSevereUndercut: false,
      isUnprofitable: true,
    };
  }

  return {
    marketPrice: market,
    baseBuyPrice: baseBuy,
    priceDelta,
    sellPrice: Math.round(sellPrice),
    blockUnits,
    netProfit,
    isOvercut: false,
    isSevereUndercut,
    isUnprofitable: false,
  };
}

const LAST_LOCALITY_KEY = 'tbo-discovery-last-locality';

function readInitialLocality(): string {
  if (typeof window === 'undefined') return 'Manali';
  try {
    return window.sessionStorage.getItem(LAST_LOCALITY_KEY)?.trim() || 'Manali';
  } catch {
    return 'Manali';
  }
}

function buildInitialDrafts(hotels: LiveHotelCandidate[]): Record<string, CardDraft> {
  const nextDrafts: Record<string, CardDraft> = {};
  for (const h of hotels) {
    nextDrafts[h.candidate_id] = {
      personaFit: h.recommended_persona,
      roomCategory: 'Standard Room',
      mealPlan: 'Breakfast Included',
      wholesaleCost: String(Math.round(h.suggested_wholesale_cost)),
      minLotSize: String(h.suggested_min_lot),
    };
  }
  return nextDrafts;
}

export function HotelDiscoveryView({
  defaultSeason: _defaultSeason,
  pushedHotelSkus,
  activeHotelNames,
  onHotelPushed,
  onProceedToRadar,
}: HotelDiscoveryViewProps) {
  const [initialLocality] = useState(() => readInitialLocality());
  const [localityInput, setLocalityInput] = useState(initialLocality);
  const [onlyUnblocked, setOnlyUnblocked] = useState(true);
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('profit');
  const [filterText, setFilterText] = useState('');

  const [discoveryState, setDiscoveryState] = useState<AsyncState<LiveDiscoveryResponse>>(() => {
    const cached = peekCachedDiscovery(initialLocality, undefined, 'AUTO');
    if (cached.data) {
      return { status: 'success', data: { ...cached.data, cache_hit: true } };
    }
    return { status: 'idle' };
  });
  const [drafts, setDrafts] = useState<Record<string, CardDraft>>(() => {
    const cached = peekCachedDiscovery(initialLocality, undefined, 'AUTO');
    return cached.data ? buildInitialDrafts(cached.data.hotels) : {};
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [isBulkPushing, setIsBulkPushing] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  const localityInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const runSearch = useCallback((targetLocality: string, forceRefresh = false) => {
    const clean = targetLocality.trim();
    if (!clean) return;
    abortRef.current?.abort();

    try {
      window.sessionStorage.setItem(LAST_LOCALITY_KEY, clean);
    } catch {
      // ignore storage errors
    }

    setPushError(null);
    setSelectedIds(new Set());

    const cached = !forceRefresh
      ? peekCachedDiscovery(clean, undefined, 'AUTO')
      : { status: 'miss' as const };

    if (cached.status === 'fresh' && cached.data) {
      setDiscoveryState({ status: 'success', data: { ...cached.data, cache_hit: true } });
      setDrafts(buildInitialDrafts(cached.data.hotels));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    if (cached.status === 'stale' && cached.data) {
      setDiscoveryState({ status: 'success', data: { ...cached.data, cache_hit: true } });
      setDrafts(buildInitialDrafts(cached.data.hotels));
    } else {
      setDiscoveryState((prev) => ({
        status: 'loading',
        previous: prev.status === 'success' ? prev.data : prev.previous,
      }));
    }

    discoverLiveHotels(clean, undefined, 'AUTO', controller.signal, undefined, undefined, {
      forceRefresh,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setDiscoveryState({ status: 'success', data: res });
        setDrafts(buildInitialDrafts(res.hotels));
      })
      .catch((err) => {
        if (controller.signal.aborted || cached.status === 'stale') return;
        setDiscoveryState((prev) => ({
          status: 'error',
          message:
            err instanceof Error ? err.message : 'Unable to fetch live hotels from web.',
          previous: prev.status === 'success' ? prev.data : prev.previous,
        }));
      });
  }, []);

  useEffect(() => {
    runSearch(initialLocality);
    return () => {
      abortRef.current?.abort();
    };
  }, [initialLocality, runSearch]);

  const activeData =
    discoveryState.status === 'success' ? discoveryState.data : discoveryState.previous;

  const isHotelInDesk = useCallback(
    (hotel: LiveHotelCandidate) => {
      if (hotel.candidate_id in pushedHotelSkus) return true;
      if (hotel.already_in_tbo_desk) return true;
      return isNameInActiveDesk(hotel.name, activeHotelNames);
    },
    [activeHotelNames, pushedHotelSkus],
  );

  const liveCounts = useMemo(() => {
    if (!activeData) return { unblocked: 0, inDesk: 0 };
    let inDesk = 0;
    for (const h of activeData.hotels) {
      if (isHotelInDesk(h)) inDesk += 1;
    }
    return {
      unblocked: activeData.hotels.length - inDesk,
      inDesk,
    };
  }, [activeData, isHotelInDesk]);

  const filteredHotels = useMemo(() => {
    if (!activeData) return [];
    const q = filterText.trim().toLowerCase();
    const list = activeData.hotels.filter((h) => {
      const inDesk = isHotelInDesk(h);
      const isSessionPushed = h.candidate_id in pushedHotelSkus;
      if (onlyUnblocked && inDesk && !isSessionPushed) return false;
      if (tierFilter === '5-Star' && !h.star_rating.includes('5-Star')) return false;
      if (tierFilter === '4-Star' && !h.star_rating.includes('4-Star')) return false;
      if (
        tierFilter === 'STANDARD' &&
        (h.star_rating.includes('5-Star') || h.star_rating.includes('4-Star'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q) ||
        h.amenities.some((a) => a.toLowerCase().includes(q)) ||
        h.nearby_pois.some((p) => p.name.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'match') {
        return b.seasonal_fit_score - a.seasonal_fit_score;
      }
      if (sortBy === 'cost_asc') {
        const ca = Number(drafts[a.candidate_id]?.wholesaleCost ?? a.suggested_wholesale_cost);
        const cb = Number(drafts[b.candidate_id]?.wholesaleCost ?? b.suggested_wholesale_cost);
        return ca - cb;
      }
      if (sortBy === 'distance') {
        const da = a.nearby_pois[0]?.distance_km ?? 999;
        const db = b.nearby_pois[0]?.distance_km ?? 999;
        return da - db;
      }
      const multA =
        (ROOM_MULTIPLIERS[drafts[a.candidate_id]?.roomCategory ?? 'Standard Room'] ?? 1) *
        (MEAL_MULTIPLIERS[drafts[a.candidate_id]?.mealPlan ?? 'Breakfast Included'] ?? 1);
      const multB =
        (ROOM_MULTIPLIERS[drafts[b.candidate_id]?.roomCategory ?? 'Standard Room'] ?? 1) *
        (MEAL_MULTIPLIERS[drafts[b.candidate_id]?.mealPlan ?? 'Breakfast Included'] ?? 1);
      const ecoA = computeLiveCardEconomics(
        a,
        Number(drafts[a.candidate_id]?.wholesaleCost ?? a.suggested_wholesale_cost),
        Number(drafts[a.candidate_id]?.minLotSize ?? a.suggested_min_lot),
        multA,
      );
      const ecoB = computeLiveCardEconomics(
        b,
        Number(drafts[b.candidate_id]?.wholesaleCost ?? b.suggested_wholesale_cost),
        Number(drafts[b.candidate_id]?.minLotSize ?? b.suggested_min_lot),
        multB,
      );
      return ecoB.netProfit - ecoA.netProfit;
    });
  }, [activeData, drafts, filterText, isHotelInDesk, onlyUnblocked, pushedHotelSkus, sortBy, tierFilter]);

  const updateDraft = (candidateId: string, patch: Partial<CardDraft>) => {
    setDrafts((prev) => {
      const current = prev[candidateId] ?? {
        personaFit: 'Family & Leisure',
        roomCategory: 'Standard Room',
        mealPlan: 'Breakfast Included',
        wholesaleCost: '140',
        minLotSize: '8',
      };
      return { ...prev, [candidateId]: { ...current, ...patch } };
    });
  };

  const toggleSelect = (candidateId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(candidateId)) next.delete(candidateId);
      else next.add(candidateId);
      return next;
    });
  };

  const pushSingleHotel = async (hotel: LiveHotelCandidate) => {
    const draft = drafts[hotel.candidate_id];
    const roomCategory = draft?.roomCategory ?? 'Standard Room';
    const mealPlan = draft?.mealPlan ?? 'Breakfast Included';
    const tierMult =
      (ROOM_MULTIPLIERS[roomCategory] ?? 1.0) * (MEAL_MULTIPLIERS[mealPlan] ?? 1.0);
    const parsedWholesale = Number(draft?.wholesaleCost ?? hotel.suggested_wholesale_cost);
    const parsedLot = Number(draft?.minLotSize ?? hotel.suggested_min_lot);
    const safeWholesale =
      Number.isFinite(parsedWholesale) && parsedWholesale > 0
        ? parsedWholesale
        : Math.round(hotel.suggested_wholesale_cost * tierMult);
    const safeLot =
      Number.isFinite(parsedLot) && parsedLot >= 1
        ? Math.round(parsedLot)
        : hotel.suggested_min_lot;

    const res = await pushDiscoveredHotelToDashboard({
      candidate_id: hotel.candidate_id,
      name: hotel.name,
      locality: hotel.locality,
      star_rating: hotel.star_rating,
      hotel_chain: hotel.hotel_chain,
      location_tag: hotel.nearby_pois[0]
        ? `Near ${hotel.nearby_pois[0].name}`
        : hotel.locality,
      amenities: hotel.amenities,
      persona_fit: hotel.recommended_persona,
      custom_tags: [],
      seasonal_reasoning: hotel.seasonal_reasoning,
      wholesale_cost: safeWholesale,
      current_market_price: Math.round(hotel.suggested_market_price * tierMult),
      min_lot_size: safeLot,
      travel_window: hotel.estimated_travel_window,
      days_to_departure: hotel.estimated_days_to_departure,
      historical_bookings: hotel.estimated_historical_bookings,
      search_volume: hotel.estimated_search_volume,
      physical_capacity: hotel.estimated_physical_capacity,
      was_sold_out: hotel.estimated_was_sold_out,
      post_sellout_searches: hotel.estimated_post_sellout_searches,
      room_category: roomCategory,
      meal_plan: mealPlan,
    });
    onHotelPushed(hotel.candidate_id, res.sku.sku_id);
  };

  const handlePushHotel = async (hotel: LiveHotelCandidate) => {
    setPushingId(hotel.candidate_id);
    setPushError(null);
    try {
      await pushSingleHotel(hotel);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(hotel.candidate_id);
        return next;
      });
    } catch (err) {
      setPushError(
        err instanceof Error ? err.message : 'Failed to push hotel to dashboard.',
      );
    } finally {
      setPushingId(null);
    }
  };

  const handleBulkPush = async () => {
    if (!activeData || selectedIds.size === 0) return;
    setIsBulkPushing(true);
    setPushError(null);
    try {
      const targets = activeData.hotels.filter(
        (h) => selectedIds.has(h.candidate_id) && !isHotelInDesk(h),
      );
      for (const h of targets) {
        await pushSingleHotel(h);
      }
      setSelectedIds(new Set());
    } catch (err) {
      setPushError(
        err instanceof Error ? err.message : 'Bulk add failed for one or more properties.',
      );
    } finally {
      setIsBulkPushing(false);
    }
  };

  const pushedCount = Object.keys(pushedHotelSkus).length;

  return (
    <div className="space-y-5">
      {/* Search & Date Header */}
      <section className="rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[var(--accent-text)]" />
              <h1 className="text-xl font-semibold tracking-[-0.03em] text-[var(--text-hero)] sm:text-2xl">
                Hotel Discovery
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Search live hotels across any city for the current season, check amenities &amp; risks, and add them to your procurement plan.
            </p>
          </div>

          {pushedCount > 0 && (
            <button
              type="button"
              onClick={onProceedToRadar}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)] tabular-nums"
            >
              <span>Review {pushedCount} in Radar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const latest = localityInputRef.current?.value ?? localityInput;
            setLocalityInput(latest);
            const sameDisplayed =
              activeData?.locality.trim().toLowerCase() === latest.trim().toLowerCase();
            runSearch(latest, sameDisplayed);
          }}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end"
        >
          <label className="block flex-1">
            <span className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              City / Destination
            </span>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
              <input
                ref={localityInputRef}
                type="text"
                value={localityInput}
                onChange={(e) => setLocalityInput(e.target.value)}
                placeholder="e.g. Pune, Manali, Goa, Mumbai"
                className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] py-2 pr-3 pl-8.5 text-xs text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none"
              />
            </div>
          </label>

          <button
            type="submit"
            className="btn-tactile inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-5 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                discoveryState.status === 'loading' ? 'animate-spin' : ''
              }`}
            />
            <span>{discoveryState.status === 'loading' ? 'Searching...' : 'Search City'}</span>
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {PRESET_LOCALITIES.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => {
                setLocalityInput(loc);
                runSearch(loc);
              }}
              className={`rounded-[5px] border px-2.5 py-0.5 text-[11px] transition-colors ${
                localityInput.toLowerCase() === loc.toLowerCase()
                  ? 'border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] font-medium text-[var(--accent-text)]'
                  : 'border-[var(--border-soft)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-hero)]'
              }`}
            >
              {loc}
            </button>
          ))}
        </div>
      </section>

      {/* Error Banners */}
      {discoveryState.status === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs text-[var(--danger-text)]"
        >
          <span>{discoveryState.message}</span>
          <button
            type="button"
            onClick={() => runSearch(localityInputRef.current?.value ?? localityInput, true)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--danger-border)] bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-semibold text-[var(--danger-text)] hover:opacity-90"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry Search</span>
          </button>
        </div>
      )}

      {pushError && (
        <div
          role="alert"
          className="rounded-[8px] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs text-[var(--danger-text)]"
        >
          {pushError}
        </div>
      )}

      {/* Context, Transparency & Filter Bar */}
      {activeData && (
        <section className="space-y-3 rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-semibold text-[var(--text-hero)]">
                {activeData.resolved_display_name}
              </span>
              <span className="text-[var(--border-main)]">·</span>
              <span className="text-[var(--text-body)] tabular-nums">
                {activeData.live_weather_summary}
              </span>
              <span className="text-[var(--border-main)]">·</span>
              <span className="font-medium text-[var(--accent-text)]">
                {activeData.season_label}
              </span>
            </div>

            <div className="text-[11px] text-[var(--text-faint)] tabular-nums">
              {liveCounts.unblocked} new · {liveCounts.inDesk} already added
            </div>
          </div>

          {activeData.weather_advisory && (
            <div className="rounded-[6px] border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3 py-2 text-xs text-[var(--warn-text)]">
              {activeData.weather_advisory}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-soft)] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyUnblocked(true)}
                className={`rounded-[5px] border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                  onlyUnblocked
                    ? 'border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] text-[var(--accent-text)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-hero)]'
                }`}
              >
                New Hotels ({liveCounts.unblocked})
              </button>
              <button
                type="button"
                onClick={() => setOnlyUnblocked(false)}
                className={`rounded-[5px] border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums ${
                  !onlyUnblocked
                    ? 'border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] text-[var(--accent-text)]'
                    : 'border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-hero)]'
                }`}
              >
                All Hotels ({activeData.hotels.length})
              </button>

              {selectedIds.size > 0 && (
                <button
                  type="button"
                  disabled={isBulkPushing}
                  onClick={() => void handleBulkPush()}
                  className="btn-tactile rounded-[5px] bg-[var(--accent-solid)] px-3 py-1 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)] disabled:opacity-50 tabular-nums"
                >
                  {isBulkPushing
                    ? 'Adding Selected...'
                    : `Add Selected (${selectedIds.size})`}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by hotel tier"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as TierFilter)}
                className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none"
              >
                <option value="ALL">All Tiers</option>
                <option value="5-Star">5-Star Luxury</option>
                <option value="4-Star">4-Star Upscale</option>
                <option value="STANDARD">3-Star &amp; Budget</option>
              </select>

              <select
                aria-label="Sort hotels"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none"
              >
                <option value="profit">Sort: Best Profit</option>
                <option value="match">Sort: Highest Match</option>
                <option value="cost_asc">Sort: Lowest Buy Rate</option>
                <option value="distance">Sort: Nearest Landmark</option>
              </select>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-faint)]" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter name, landmark, amenity..."
                  className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] py-1 pr-3 pl-8 text-xs text-[var(--text-hero)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-solid)] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Loading & Empty States */}
      {discoveryState.status === 'loading' && !activeData && (
        <div className="rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-10 text-center text-xs text-[var(--text-muted)]">
          Searching live properties, nearby landmarks, and weather...
        </div>
      )}

      {activeData && filteredHotels.length === 0 && (
        <div className="rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-10 text-center text-xs text-[var(--text-muted)]">
          No properties match your current filter. Try expanding the radius or switching to All Hotels.
        </div>
      )}

      {/* Legend above Hotel Listings */}
      {activeData && filteredHotels.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[11.5px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-solid)]" />
            <span>Strength / Verified</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span>Verify Before Booking</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            <span>High-Risk Watchout</span>
          </span>
        </div>
      )}

      {/* Clean 2-Column Hotel Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filteredHotels.map((hotel) => {
          const draft = drafts[hotel.candidate_id] ?? {
            personaFit: hotel.recommended_persona,
            roomCategory: 'Standard Room',
            mealPlan: 'Breakfast Included',
            wholesaleCost: String(Math.round(hotel.suggested_wholesale_cost)),
            minLotSize: String(hotel.suggested_min_lot),
          };
          const buyCostNum = Number(draft.wholesaleCost);
          const minLotNum = Number(draft.minLotSize);
          const safeBuy =
            Number.isFinite(buyCostNum) && buyCostNum > 0
              ? buyCostNum
              : hotel.suggested_wholesale_cost;
          const safeLot =
            Number.isFinite(minLotNum) && minLotNum >= 1
              ? Math.round(minLotNum)
              : hotel.suggested_min_lot;

          const tierMult =
            (ROOM_MULTIPLIERS[draft.roomCategory] ?? 1.0) *
            (MEAL_MULTIPLIERS[draft.mealPlan] ?? 1.0);
          const eco = computeLiveCardEconomics(hotel, safeBuy, safeLot, tierMult);
          const pushedSkuId = pushedHotelSkus[hotel.candidate_id];
          const inDesk = isHotelInDesk(hotel);
          const isPushing = pushingId === hotel.candidate_id;
          const isChecked = selectedIds.has(hotel.candidate_id);
          const nearestPoi = hotel.nearby_pois[0];
          const amenities = hotel.amenities;
          const pros = hotel.positive_signals ?? [];
          const cons = hotel.negative_signals ?? [];

          return (
            <article
              key={hotel.candidate_id}
              className="flex flex-col justify-between rounded-[8px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-5"
            >
              <div>
                {/* Level 1: Selection + Tier / Added Status + Hotel Name + Season Match */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {!inDesk && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelect(hotel.candidate_id)}
                        aria-label={`Select ${hotel.name}`}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[var(--border-main)] accent-[var(--accent-solid)]"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)]">
                        {inDesk && (
                          <>
                            <span className="inline-flex items-center gap-1.5 text-[var(--accent-text)]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-text)]" />
                              {pushedSkuId ? `Added · ${pushedSkuId}` : 'Already Added'}
                            </span>
                            <span className="text-[var(--border-main)]">·</span>
                          </>
                        )}
                        <span>
                          {hotel.star_rating}
                          {hotel.hotel_chain !== 'Independent' ? ` · ${hotel.hotel_chain}` : ''}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center gap-2">
                        <h2 className="truncate text-[18px] font-semibold leading-[1.25] tracking-[-0.025em] text-[var(--text-hero)]">
                          {hotel.name}
                        </h2>
                        <a
                          href={hotel.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="View on Google Maps"
                          className="inline-flex shrink-0 items-center text-[var(--text-faint)] transition-colors hover:text-[var(--accent-text)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>

                      <p className="mt-1 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.03em] text-[var(--text-muted)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-faint)]" />
                        <span className="truncate">{hotel.address || hotel.locality}</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right tabular-nums">
                    <div className="font-mono text-[22px] font-semibold leading-none tracking-[-0.02em] text-[var(--accent-text)]">
                      {hotel.seasonal_fit_score.toFixed(0)}%
                    </div>
                    <div className="mt-1 text-[10.5px] font-medium text-[var(--text-faint)]">
                      Season Match
                    </div>
                  </div>
                </div>

                {/* Level 2: Live Room-Blocking Strategy Strip */}
                <div
                  className={`mt-3.5 grid grid-cols-3 divide-x divide-[var(--border-soft)] rounded-[6px] border py-2.5 text-center tabular-nums ${
                    eco.isOvercut || eco.isSevereUndercut
                      ? 'border-[var(--warn-border)] bg-[var(--warn-bg)]'
                      : 'border-[var(--border-main)] bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="px-2">
                    <p className="text-[10.5px] font-medium text-[var(--text-faint)]">
                      Rooms to Block
                    </p>
                    <p
                      className={`mt-0.5 text-[15px] font-semibold ${
                        eco.isOvercut
                          ? 'text-[var(--danger-text)]'
                          : eco.isSevereUndercut
                            ? 'text-[var(--warn-text)]'
                            : 'text-[var(--text-hero)]'
                      }`}
                    >
                      {eco.isOvercut ? '0 (Overcut)' : `${eco.blockUnits} rooms`}
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="text-[10.5px] font-medium text-[var(--text-faint)]">
                      {hotel.is_live_market_rate ? "Today's Market" : "Market Rate (Est.)"}
                    </p>
                    <p className="mt-0.5 text-[15px] font-semibold text-[var(--text-hero)]">
                      {formatCurrency(eco.marketPrice)}/nt
                      {eco.priceDelta !== 0 && (
                        <span
                          className={`ml-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium ${
                            eco.priceDelta > 0 ? 'text-rose-500' : 'text-[var(--accent-text)]'
                          }`}
                        >
                          <span>{eco.priceDelta > 0 ? '▲' : '▼'}</span>
                          <span>{formatCurrency(Math.abs(eco.priceDelta))}</span>
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="text-[10.5px] font-medium text-[var(--text-faint)]">
                      Agent Sell · Profit
                    </p>
                    <p
                      className={`mt-0.5 text-[15px] font-semibold ${
                        eco.isOvercut
                          ? 'text-[var(--danger-text)]'
                          : eco.isSevereUndercut
                            ? 'text-[var(--warn-text)]'
                            : 'text-[var(--accent-text)]'
                      }`}
                    >
                      {eco.isOvercut
                        ? 'Overcutting Market'
                        : eco.isSevereUndercut
                          ? `${formatCurrency(eco.sellPrice)} · Unrealistic`
                          : `${formatCurrency(eco.sellPrice)} (+${formatCurrency(eco.netProfit)})`}
                    </p>
                  </div>
                </div>

                {/* Level 3: Landmark & Prominent Amenities */}
                {(nearestPoi || amenities.length > 0) && (
                  <div className="mt-3.5 space-y-2.5">
                    {nearestPoi && (
                      <p className="text-[14px] font-medium text-[var(--text-hero)] tabular-nums">
                        {formatDistanceLabel(nearestPoi.distance_km)}{' '}
                        <span className="font-normal text-[var(--text-body)]">
                          from {nearestPoi.name}
                        </span>
                      </p>
                    )}

                    {amenities.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {amenities.map((amenity) => (
                          <span
                            key={`${hotel.candidate_id}-am-${amenity}`}
                            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[13px] font-medium text-[var(--text-hero)]"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-solid)]" />
                            <span>{amenity}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Level 4: Boxed Signal Pills (Green = Strength, Yellow = Verify, Red = High Risk) */}
                {(pros.length > 0 || cons.length > 0 || eco.isOvercut || eco.isSevereUndercut) && (
                  <div className="mt-3.5 flex flex-wrap gap-2 border-t border-[var(--border-soft)] pt-3">
                    {pros.slice(0, 3).map((item) => (
                      <span
                        key={`pro-${item}`}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-hero)]"
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-solid)]" />
                        <span>{item}</span>
                      </span>
                    ))}

                    {eco.isOvercut && (
                      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-hero)]">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                        <span>Overcutting {formatCurrency(eco.marketPrice)} market rate — no room to beat OTAs</span>
                      </span>
                    )}

                    {eco.isSevereUndercut && (
                      <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-hero)]">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                        <span>
                          Severe undercut (&lt;50% of {formatCurrency(eco.marketPrice)} market) — hotel will likely reject below {formatCurrency(Math.round(eco.marketPrice * 0.55))}/nt
                        </span>
                      </span>
                    )}

                    {cons.slice(0, 3).map((item) => {
                      const highRisk = isHighSeverityWatchout(item);
                      return (
                        <span
                          key={`con-${item}`}
                          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-hero)]"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              highRisk ? 'bg-rose-500' : 'bg-amber-400'
                            }`}
                          />
                          <span>{item}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Level 5: Contract Spec & Action Footer */}
              <div className="mt-4 space-y-2 border-t border-[var(--border-soft)] pt-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-medium text-[var(--text-faint)]">
                      Room Category
                    </span>
                    <select
                      disabled={inDesk}
                      value={draft.roomCategory}
                      onChange={(e) => {
                        const nextRoom = e.target.value;
                        const nextMult =
                          (ROOM_MULTIPLIERS[nextRoom] ?? 1.0) *
                          (MEAL_MULTIPLIERS[draft.mealPlan] ?? 1.0);
                        updateDraft(hotel.candidate_id, {
                          roomCategory: nextRoom,
                          wholesaleCost: String(
                            Math.round(hotel.suggested_wholesale_cost * nextMult),
                          ),
                        });
                      }}
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2 py-1.5 text-xs text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none disabled:opacity-60"
                    >
                      {ROOM_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-medium text-[var(--text-faint)]">
                      Meal Plan
                    </span>
                    <select
                      disabled={inDesk}
                      value={draft.mealPlan}
                      onChange={(e) => {
                        const nextMeal = e.target.value;
                        const nextMult =
                          (ROOM_MULTIPLIERS[draft.roomCategory] ?? 1.0) *
                          (MEAL_MULTIPLIERS[nextMeal] ?? 1.0);
                        updateDraft(hotel.candidate_id, {
                          mealPlan: nextMeal,
                          wholesaleCost: String(
                            Math.round(hotel.suggested_wholesale_cost * nextMult),
                          ),
                        });
                      }}
                      className="w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2 py-1.5 text-xs text-[var(--text-hero)] focus:border-[var(--accent-solid)] focus:outline-none disabled:opacity-60"
                    >
                      {MEAL_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_0.9fr_auto] sm:items-end">
                  <div className="block">
                    <span className="mb-1 flex h-4 items-center justify-between text-[10.5px] font-medium text-[var(--text-faint)]">
                      <span>Your Buy / Night ($)</span>
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        Floor ~{formatCurrency(Math.round(eco.marketPrice * 0.55))}
                      </span>
                    </span>
                    <div className="flex h-[36px] items-stretch overflow-hidden rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] focus-within:border-[var(--accent-solid)]">
                      <input
                        type="number"
                        min={10}
                        step={5}
                        disabled={inDesk}
                        aria-label={`Buy cost per night for ${hotel.name}`}
                        value={draft.wholesaleCost}
                        onChange={(e) =>
                          updateDraft(hotel.candidate_id, { wholesaleCost: e.target.value })
                        }
                        className="h-full w-full min-w-0 bg-transparent px-2.5 text-xs text-[var(--text-hero)] tabular-nums [appearance:textfield] focus:outline-none disabled:opacity-60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <div className="flex h-full flex-col border-l border-[var(--border-main)]">
                        <button
                          type="button"
                          disabled={inDesk}
                          aria-label="Increase buy cost by $5"
                          onClick={() =>
                            updateDraft(hotel.candidate_id, {
                              wholesaleCost: String(Math.round(safeBuy + 5)),
                            })
                          }
                          className="flex h-1/2 items-center justify-center px-2 text-[8px] leading-none text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-hero)] disabled:opacity-50"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          disabled={inDesk}
                          aria-label="Decrease buy cost by $5"
                          onClick={() =>
                            updateDraft(hotel.candidate_id, {
                              wholesaleCost: String(Math.max(10, Math.round(safeBuy - 5))),
                            })
                          }
                          className="flex h-1/2 items-center justify-center border-t border-[var(--border-main)] px-2 text-[8px] leading-none text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-hero)] disabled:opacity-50"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="block">
                    <span className="mb-1 flex h-4 items-center">
                      <DelayedTooltip
                        align="left"
                        content="Minimum rooms the hotel requires you to pre-buy together to unlock this wholesale rate."
                      >
                        <span className="cursor-help border-b border-dotted border-[var(--text-faint)] text-[10.5px] font-medium text-[var(--text-faint)]">
                          Min Block
                        </span>
                      </DelayedTooltip>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      disabled={inDesk}
                      value={draft.minLotSize}
                      onChange={(e) =>
                        updateDraft(hotel.candidate_id, { minLotSize: e.target.value })
                      }
                      className="h-[36px] w-full rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-hero)] tabular-nums focus:border-[var(--accent-solid)] focus:outline-none disabled:opacity-60"
                    />
                  </label>

                  <div className="col-span-2 flex items-end sm:col-span-1">
                    {inDesk ? (
                      <button
                        type="button"
                        onClick={onProceedToRadar}
                        className="btn-tactile inline-flex h-[36px] w-full items-center justify-center gap-1.5 rounded-[6px] border border-[var(--accent-pill-border)] bg-[var(--accent-pill-bg)] px-3.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{pushedSkuId ? `Added (${pushedSkuId})` : 'Already Added'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isPushing || isBulkPushing}
                        onClick={() => void handlePushHotel(hotel)}
                        className="btn-tactile inline-flex h-[36px] w-full items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-solid)] px-4 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)] disabled:opacity-50"
                      >
                        <span>{isPushing ? 'Adding...' : 'Add Hotel'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
