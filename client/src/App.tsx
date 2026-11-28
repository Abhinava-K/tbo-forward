import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Compass,
  BarChart3,
  FileText,
  Building2,
  Plane,
  AlertTriangle,
  X,
  Search,
  CheckCircle2,
  Layers,
  ArrowRight,
  TrendingUp,
  Download,
  ArrowUpDown,
  Lock,
  Unlock,
  ShieldAlert,
  Database,
  Check,
  Sparkles,
  Activity,
  Upload,
  RotateCcw,
  Clock,
  Code2,
  Copy,
  Calendar
} from 'lucide-react';
import type {
  OptimizationRequest,
  OptimizationResponse,
  AllocationLineItem,
  WashClauseSimResponse,
  SupplierIntegrationPayload
} from './types';

const INITIAL_REQUEST: OptimizationRequest = {
  budget: 250000,
  risk_aversion: 0.5,
  max_destination_concentration: 0.40,
  max_period_concentration: 1.0,
  cancellation_shock: 0.0,
  supplier_cost_shock: 0.0,
  asset_filter: null,
  travel_period_filter: null,
  enforce_min_lots: true,
  couple_corridors: true,
};

const API_BASE_URLS = ['/api/v1', 'http://127.0.0.1:8000/api/v1', 'http://localhost:8000/api/v1'];

const formatCurrency = (val: number): string => {
  const rounded = Math.round(val);
  return rounded < 0 ? `-$${Math.abs(rounded).toLocaleString()}` : `$${rounded.toLocaleString()}`;
};

const formatInteger = (val: number): string => {
  return Math.round(val).toLocaleString();
};

export const App: React.FC = () => {
  const [activeStep, setActiveStep] = useState<'data' | 'radar' | 'analytics'>('radar');
  const [params, setParams] = useState<OptimizationRequest>(INITIAL_REQUEST);
  const [data, setData] = useState<OptimizationResponse | null>(null);
  const [, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<keyof AllocationLineItem>('expected_net_profit');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<string>('default');

  const [lockedLots, setLockedLots] = useState<Record<string, number>>({});
  const [customMarkups, setCustomMarkups] = useState<Record<string, number>>({});

  // Slide-Over SKU Inspector State
  const [selectedSku, setSelectedSku] = useState<AllocationLineItem | null>(null);
  const [washParams, setWashParams] = useState({
    contract_a_discount_pct: 30,
    contract_b_discount_pct: 22,
    contract_b_wash_refund_pct: 75,
    contract_b_cutoff_days: 15,
  });
  const [washSimResult, setWashSimResult] = useState<WashClauseSimResponse | null>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);
  const [simError, setSimError] = useState<string | null>(null);

  // Data Ingestion & Supplier Integration Modals
  const [dataModalOpen, setDataModalOpen] = useState<boolean>(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [supplierModalOpen, setSupplierModalOpen] = useState<boolean>(false);
  const [supplierPayload, setSupplierPayload] = useState<SupplierIntegrationPayload | null>(null);
  const [supplierLoading, setSupplierLoading] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSku(null);
        setDataModalOpen(false);
        setSupplierModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const apiRequest = async <T,>(
    endpoint: string,
    method: 'GET' | 'POST' = 'POST',
    payload?: unknown
  ): Promise<T> => {
    let lastError: unknown = null;
    for (const base of API_BASE_URLS) {
      try {
        const res = await fetch(`${base}/${endpoint}`, {
          method,
          headers: payload !== undefined ? { 'Content-Type': 'application/json' } : undefined,
          body: payload !== undefined ? JSON.stringify(payload) : undefined,
        });
        if (res.ok) {
          return (await res.json()) as T;
        }
        const errBody = await res.json().catch(() => null);
        const detail = errBody?.detail ? String(errBody.detail) : `HTTP ${res.status}`;
        if (res.status >= 400 && res.status < 500) {
          throw new Error(detail);
        }
        lastError = new Error(detail);
      } catch (err) {
        lastError = err;
        if (err instanceof Error && !err.message.includes('Failed to fetch')) {
          if (!err.message.startsWith('HTTP 5')) {
            throw err;
          }
        }
      }
    }
    throw lastError || new Error('Backend unreachable');
  };

  const buildPayload = useCallback(
    (req: OptimizationRequest, locks: Record<string, number>, markups: Record<string, number>): OptimizationRequest => ({
      ...req,
      locked_lots: Object.keys(locks).length > 0 ? locks : undefined,
      custom_markups: Object.keys(markups).length > 0 ? markups : undefined,
    }),
    []
  );

  const runOptimization = useCallback(
    async (req: OptimizationRequest, locks: Record<string, number>, markups: Record<string, number>) => {
      setLoading(true);
      setError(null);
      try {
        const json = await apiRequest<OptimizationResponse>(
          'optimize',
          'POST',
          buildPayload(req, locks, markups)
        );
        setData(json);
        setSelectedSku(prev => {
          if (!prev) return null;
          return json.allocations.find(a => a.sku_id === prev.sku_id) ?? null;
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Backend unreachable';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [buildPayload]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      runOptimization(params, lockedLots, customMarkups);
    }, 100);
    return () => clearTimeout(timer);
  }, [params, lockedLots, customMarkups, runOptimization]);

  const applyPreset = (presetName: string, newParams: Partial<OptimizationRequest>) => {
    setActivePreset(presetName);
    setParams(prev => ({ ...prev, ...newParams }));
  };

  const handleSliderChange = (key: keyof OptimizationRequest, value: number) => {
    setActivePreset('custom');
    setParams(prev => ({ ...prev, [key]: value }));
  };

  const processedAllocations = useMemo(() => {
    if (!data?.allocations) return [];
    let list = [...data.allocations];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        item =>
          item.name.toLowerCase().includes(q) ||
          item.sku_id.toLowerCase().includes(q) ||
          item.destination.toLowerCase().includes(q) ||
          item.travel_period.toLowerCase().includes(q) ||
          item.external_signal.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }
      return sortAsc
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });

    return list;
  }, [data, searchQuery, sortField, sortAsc]);

  const toggleSort = (field: keyof AllocationLineItem) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const runWashClauseSim = useCallback(
    async (skuId: string, simInputs: typeof washParams, shock: number) => {
      setSimLoading(true);
      setSimError(null);
      try {
        const json = await apiRequest<WashClauseSimResponse>('simulate-wash-clause', 'POST', {
          sku_id: skuId,
          contract_a_discount_pct: simInputs.contract_a_discount_pct / 100,
          contract_a_wash_refund_pct: 0.0,
          contract_b_discount_pct: simInputs.contract_b_discount_pct / 100,
          contract_b_wash_refund_pct: simInputs.contract_b_wash_refund_pct / 100,
          contract_b_cutoff_days: simInputs.contract_b_cutoff_days,
          cancellation_shock: shock,
        });
        setWashSimResult(json);
      } catch (err: unknown) {
        setSimError(err instanceof Error ? err.message : 'Wash simulation failed');
        setWashSimResult(null);
      } finally {
        setSimLoading(false);
      }
    },
    []
  );

  const selectedSkuId = selectedSku?.sku_id;
  useEffect(() => {
    if (!selectedSkuId) return;
    const timer = setTimeout(() => {
      runWashClauseSim(selectedSkuId, washParams, params.cancellation_shock);
    }, 100);
    return () => clearTimeout(timer);
  }, [selectedSkuId, washParams, params.cancellation_shock, runWashClauseSim]);

  const openInspector = (sku: AllocationLineItem) => {
    setSelectedSku(sku);
    setWashParams({
      contract_a_discount_pct: 30,
      contract_b_discount_pct: 22,
      contract_b_wash_refund_pct: Math.round(sku.wash_salvage_rate * 100) || 75,
      contract_b_cutoff_days: sku.wash_cutoff_days || 15,
    });
    setWashSimResult(null);
    setSimError(null);
  };

  const toggleLockLot = (sku: AllocationLineItem) => {
    setLockedLots(prev => {
      const next = { ...prev };
      if (sku.sku_id in next) {
        delete next[sku.sku_id];
      } else {
        next[sku.sku_id] = sku.recommended_units;
      }
      return next;
    });
  };

  const handleMarkupChange = (skuId: string, markupPct: number) => {
    setCustomMarkups(prev => ({
      ...prev,
      [skuId]: markupPct,
    }));
  };

  const resetSkuMarkup = (skuId: string) => {
    setCustomMarkups(prev => {
      const next = { ...prev };
      delete next[skuId];
      return next;
    });
  };

  const openSupplierIntegrationModal = async () => {
    setSupplierModalOpen(true);
    setSupplierLoading(true);
    setCopiedPayload(false);
    try {
      const json = await apiRequest<SupplierIntegrationPayload>(
        'supplier-integration/payload',
        'POST',
        buildPayload(params, lockedLots, customMarkups)
      );
      setSupplierPayload(json);
    } catch {
      setSupplierPayload(null);
    } finally {
      setSupplierLoading(false);
    }
  };

  const copySupplierJson = () => {
    if (!supplierPayload) return;
    navigator.clipboard?.writeText(JSON.stringify(supplierPayload, null, 2));
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2000);
  };

  const downloadSupplierJson = () => {
    if (!supplierPayload) return;
    const blob = new Blob([JSON.stringify(supplierPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TBO_Meridian_Supplier_Integration_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadStatus(null);
    try {
      const csvText = await file.text();
      const res = await apiRequest<{ status: string; count: number; dataset_name: string }>(
        'inventory/upload-csv',
        'POST',
        { csv_content: csvText, filename: file.name }
      );
      setLockedLots({});
      setCustomMarkups({});
      setUploadStatus({
        type: 'ok',
        msg: `Loaded ${res.count} SKUs from ${res.dataset_name}. Solver re-optimized.`,
      });
      await runOptimization(params, {}, {});
    } catch (err: unknown) {
      setUploadStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'CSV upload failed',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetBenchmarkData = async () => {
    setUploading(true);
    setUploadStatus(null);
    try {
      const res = await apiRequest<{ count: number; dataset_name: string }>('inventory/reset', 'POST');
      setLockedLots({});
      setCustomMarkups({});
      setUploadStatus({
        type: 'ok',
        msg: `Restored ${res.count} SKUs (${res.dataset_name}).`,
      });
      await runOptimization(params, {}, {});
    } catch (err: unknown) {
      setUploadStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Reset failed',
      });
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplateCsv = () => {
    window.open(`${API_BASE_URLS[0]}/inventory/template-csv`, '_blank');
  };

  const tableSummary = useMemo(() => {
    if (!processedAllocations.length) return { units: 0, capital: 0, profit: 0, committedCount: 0 };
    return processedAllocations.reduce(
      (acc, item) => ({
        units: acc.units + item.recommended_units,
        capital: acc.capital + item.capital_allocated,
        profit: acc.profit + item.expected_net_profit,
        committedCount: acc.committedCount + (item.recommended_units > 0 ? 1 : 0),
      }),
      { units: 0, capital: 0, profit: 0, committedCount: 0 }
    );
  }, [processedAllocations]);

  const synthesisSummary = useMemo(() => {
    if (!data) {
      return {
        line: 'Connecting to TBO Meridian stochastic MILP core...',
        recordsText: 'Syncing telemetry',
      };
    }

    const committedSKUs = data.allocations.filter(a => a.recommended_units > 0);
    const liquidatedSKUs = data.allocations.filter(
      a => a.action_signal === 'DISTRESS_LIQUIDATION_ALERT'
    );
    const mirageSKUs = data.allocations.filter(a => a.action_signal === 'SUPPLIER_RATE_AUDIT');

    const parts: string[] = [];
    parts.push(
      `Commit ${formatCurrency(data.total_allocated)} for ${formatInteger(
        data.total_bookable_units
      )} bookable units across ${committedSKUs.length} block${
        committedSKUs.length === 1 ? '' : 's'
      } (${data.backtest_alpha_pct >= 0 ? '+' : ''}${data.backtest_alpha_pct.toFixed(1)}% alpha)`
    );

    if (data.unallocated_cash >= 5000) {
      parts.push(`hold ${formatCurrency(data.unallocated_cash)} defensive cash`);
    }

    if (liquidatedSKUs.length > 0) {
      const destList = Array.from(new Set(liquidatedSKUs.map(s => s.destination))).join('/');
      parts.push(`liquidate ${liquidatedSKUs.length} distressed ${destList} block${liquidatedSKUs.length > 1 ? 's' : ''}`);
    }

    if (mirageSKUs.length > 0) {
      const destList = Array.from(new Set(mirageSKUs.map(s => s.destination))).join('/');
      parts.push(`shield $0 from ${mirageSKUs.length} ${destList} L2B mirage trap${mirageSKUs.length > 1 ? 's' : ''}`);
    }

    return {
      line: parts.join(', ') + '.',
      recordsText: `${data.allocations.length} Active SKUs · ${formatInteger(
        data.total_search_volume
      )} searches · ${formatInteger(data.total_historical_bookings)} bookings`,
    };
  }, [data]);

  const destinationBreakdown = useMemo(() => {
    if (!data) return [];
    const map: Record<string, { capital: number; profit: number; units: number }> = {};
    data.allocations.forEach(a => {
      if (!map[a.destination]) {
        map[a.destination] = { capital: 0, profit: 0, units: 0 };
      }
      map[a.destination].capital += a.capital_allocated;
      map[a.destination].profit += a.expected_net_profit;
      map[a.destination].units += a.recommended_units;
    });
    return Object.entries(map)
      .map(([dest, val]) => ({
        destination: dest,
        ...val,
        pctOfBudget: (val.capital / Math.max(params.budget, 1)) * 100,
      }))
      .sort((a, b) => b.capital - a.capital);
  }, [data, params.budget]);

  const periodBreakdown = useMemo(() => {
    if (!data) return [];
    const map: Record<string, { capital: number; profit: number; units: number; skus: number }> = {};
    data.allocations.forEach(a => {
      if (!map[a.travel_period]) {
        map[a.travel_period] = { capital: 0, profit: 0, units: 0, skus: 0 };
      }
      map[a.travel_period].capital += a.capital_allocated;
      map[a.travel_period].profit += a.expected_net_profit;
      map[a.travel_period].units += a.recommended_units;
      if (a.recommended_units > 0) map[a.travel_period].skus += 1;
    });
    return Object.entries(map)
      .map(([period, val]) => ({
        period,
        ...val,
        pctOfAllocated: (val.capital / Math.max(data.total_allocated, 1)) * 100,
      }))
      .sort((a, b) => b.capital - a.capital);
  }, [data]);

  const benchmarkMetrics = useMemo(() => {
    const tbo = data?.benchmark?.tbo_meridian_milp;
    const naive = data?.benchmark?.naive_greedy_baseline;
    if (!tbo || !naive) return null;
    const profitDelta = tbo.expected_profit - naive.expected_profit;
    const spoilageSaved = naive.spoilage_write_off - tbo.spoilage_write_off;
    const maxProfitBar = Math.max(Math.abs(tbo.expected_profit), Math.abs(naive.expected_profit), 1);
    return { tbo, naive, profitDelta, spoilageSaved, maxProfitBar };
  }, [data]);

  const regimeAuditCards = useMemo(() => {
    if (!data) return { topYield: [], traps: [], distress: [] };
    return {
      topYield: data.allocations
        .filter(a => a.l2b_regime === 'TRUE_SUPPLY_SHORTAGE' && a.recommended_units > 0)
        .slice(0, 3),
      traps: data.allocations.filter(a => a.l2b_regime === 'PRICE_FRICTION_MIRAGE'),
      distress: data.allocations.filter(a => a.action_signal === 'DISTRESS_LIQUIDATION_ALERT'),
    };
  }, [data]);

  const exportPOCsv = () => {
    if (!data || !data.allocations) return;
    const committed = data.allocations.filter(a => a.recommended_units > 0);
    if (committed.length === 0) return;

    const headers = [
      'SKU ID',
      'Name',
      'Destination',
      'Asset Type',
      'Travel Period',
      'Travel Window',
      'Approval Status',
      'Purchase Timing',
      'Opportunity Score',
      'Min Lot Size',
      'Optimal Units',
      'Wholesale Cost ($)',
      'Discount vs Mkt (%)',
      'Total Capital ($)',
      'Rec. B2B Price ($)',
      'Markup %',
      'Expected Net Profit ($)',
      'Spoilage Risk ($)',
      'ROI %',
      'Optimal Lead Days',
      'Effective Wash Salvage %',
      'L2B Ratio',
      'L2B Regime',
      'Pacing Status',
      'Market Trigger',
      'Directive',
    ];
    const rows = committed.map(a => [
      a.sku_id,
      `"${a.name.replace(/"/g, '""')}"`,
      a.destination,
      a.asset_type,
      `"${a.travel_period}"`,
      `"${a.travel_window}"`,
      a.sku_id in lockedLots ? 'APPROVED_LOCKED' : 'MODEL_RECOMMENDED',
      `"${a.purchase_timing_label}"`,
      a.opportunity_score.toFixed(1),
      a.min_lot_size,
      a.recommended_units,
      Math.round(a.wholesale_cost),
      a.wholesale_discount_pct.toFixed(1),
      Math.round(a.capital_allocated),
      Math.round(a.recommended_selling_price),
      a.recommended_markup_pct.toFixed(1),
      Math.round(a.expected_net_profit),
      Math.round(a.spoilage_risk_cost),
      a.expected_roi_pct.toFixed(1),
      a.optimal_buy_lead_days,
      Math.round(a.effective_wash_salvage_rate * 100),
      a.l2b_ratio.toFixed(1),
      a.l2b_regime,
      `${(a.current_pacing_pct * 100).toFixed(0)}%`,
      `"${a.external_signal.replace(/"/g, '""')}"`,
      a.action_signal,
    ]);
    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `TBO_Meridian_Purchase_Orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeMarkupForSelected = selectedSku
    ? customMarkups[selectedSku.sku_id] ?? selectedSku.recommended_markup_pct
    : 15;
  const lockedCount = Object.keys(lockedLots).length;
  const capPct = Math.round(params.max_destination_concentration * 100);

  return (
    <div className="flex h-screen w-screen bg-[#0A0D10] text-[#F1F5F9] font-sans overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleCsvFileUpload}
        className="hidden"
      />

      {/* LEFT NAVIGATION RAIL */}
      <aside className="w-14 flex-shrink-0 flex flex-col items-center justify-between py-3.5 border-r border-[#1E232A] bg-[#0A0D10] z-20">
        <div className="flex flex-col items-center gap-5 w-full">
          <div
            onClick={() => setActiveStep('radar')}
            title="TBO Meridian Optimization Suite"
            className="w-8 h-8 rounded bg-[#11151A] border border-[#1E232A] flex items-center justify-center text-emerald-400 font-bold text-xs shadow-inner cursor-pointer"
          >
            <span className="w-2.5 h-2.5 rotate-45 border-2 border-emerald-400 bg-emerald-500/20"></span>
          </div>

          <div className="w-8 h-[1px] bg-[#1E232A]"></div>

          <nav className="flex flex-col items-center gap-1.5 w-full">
            <button
              onClick={() => setActiveStep('data')}
              title="Step 1: Data Ingestion & Signal Telemetry"
              className={`w-10 h-10 rounded flex items-center justify-center transition relative ${
                activeStep === 'data'
                  ? 'bg-[#161B22] text-white border-l-2 border-emerald-400'
                  : 'text-[#8B949E] hover:text-white hover:bg-[#11151A]'
              }`}
            >
              <Database className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveStep('radar')}
              title="Step 2: Inventory Decision Radar"
              className={`w-10 h-10 rounded flex items-center justify-center transition relative ${
                activeStep === 'radar'
                  ? 'bg-[#161B22] text-white border-l-2 border-emerald-400'
                  : 'text-[#8B949E] hover:text-white hover:bg-[#11151A]'
              }`}
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveStep('analytics')}
              title="Step 3: Portfolio Risk & Alpha Analytics"
              className={`w-10 h-10 rounded flex items-center justify-center transition relative ${
                activeStep === 'analytics'
                  ? 'bg-[#161B22] text-white border-l-2 border-emerald-400'
                  : 'text-[#8B949E] hover:text-white hover:bg-[#11151A]'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
            </button>

            <button
              onClick={() => setDataModalOpen(true)}
              title="Manage Data Feeds & Upload CSV"
              className="w-10 h-10 rounded flex items-center justify-center text-[#8B949E] hover:text-white hover:bg-[#11151A] transition relative"
            >
              <FileText className="w-4 h-4" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute top-2 right-2"></span>
            </button>

            <button
              onClick={openSupplierIntegrationModal}
              title="Supplier Integration Payload (PO / RFQ / Stop-Sale JSON)"
              className="w-10 h-10 rounded flex items-center justify-center text-[#8B949E] hover:text-white hover:bg-[#11151A] transition"
            >
              <Code2 className="w-4 h-4" />
            </button>
          </nav>
        </div>

        <div className="flex flex-col items-center">
          <div
            title="Logged in as VP of Procurement (Vikram Malhotra)"
            className="w-8 h-8 rounded bg-[#11151A] border border-[#1E232A] flex items-center justify-center text-[10px] font-mono text-[#8B949E] font-semibold hover:border-neutral-600 transition cursor-default"
          >
            VP
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-[#0A0D10] overflow-hidden">
        {/* 1. TOP UTILITY HEADER */}
        <header className="min-h-12 flex-shrink-0 border-b border-[#1E232A] bg-[#0A0D10] px-5 py-1.5 flex flex-wrap items-center justify-between gap-3 z-10">
          <div className="flex items-center gap-4">
            <span className="font-semibold tracking-wider text-white text-xs font-mono">
              TBO MERIDIAN
            </span>
            <span className="text-[#1E232A]">/</span>

            <nav className="flex items-center gap-1 text-xs">
              <button
                onClick={() => setActiveStep('data')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded transition text-xs font-medium ${
                  activeStep === 'data'
                    ? 'bg-[#161B22] text-white border border-[#1E232A]'
                    : 'text-[#8B949E] hover:text-white'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#11151A] text-[10px] flex items-center justify-center font-mono border border-[#1E232A]">
                  1
                </span>
                <span>Data & Signals</span>
              </button>

              <span className="text-[#1E232A]">→</span>

              <button
                onClick={() => setActiveStep('radar')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded transition text-xs font-medium ${
                  activeStep === 'radar'
                    ? 'bg-[#161B22] text-white border border-[#1E232A]'
                    : 'text-[#8B949E] hover:text-white'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] flex items-center justify-center font-mono border border-emerald-500/30">
                  2
                </span>
                <span className={activeStep === 'radar' ? 'text-white' : ''}>Decision Radar</span>
              </button>

              <span className="text-[#1E232A]">→</span>

              <button
                onClick={() => setActiveStep('analytics')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded transition text-xs font-medium ${
                  activeStep === 'analytics'
                    ? 'bg-[#161B22] text-white border border-[#1E232A]'
                    : 'text-[#8B949E] hover:text-white'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-[#11151A] text-[10px] flex items-center justify-center font-mono border border-[#1E232A]">
                  3
                </span>
                <span>Analytics & Export</span>
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {lockedCount > 0 && (
              <button
                onClick={() => setLockedLots({})}
                className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-950/40 border border-emerald-800/40 text-[11px] text-emerald-300 hover:bg-emerald-900/40 transition font-mono"
                title="Clear all manually locked PO quantities"
              >
                <Unlock className="w-3 h-3" />
                <span>Unlock {lockedCount}</span>
              </button>
            )}

            <button
              onClick={() => setDataModalOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#11151A] border border-[#1E232A] text-xs text-[#8B949E] hover:text-white hover:border-neutral-600 transition"
              title="Click to inspect or upload CSV inventory telemetry"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>{data?.dataset_name ?? 'Benchmark Dataset'}</span>
            </button>

            <button
              onClick={openSupplierIntegrationModal}
              className="hidden lg:flex items-center gap-1.5 text-xs text-[#8B949E] hover:text-white px-2.5 py-1 rounded bg-[#11151A] border border-[#1E232A] hover:border-neutral-600 transition"
              title="Inspect GDS / Hotel Extranet API JSON Payloads"
            >
              <Code2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Supplier API</span>
            </button>

            <select
              value={activePreset}
              onChange={e => {
                const val = e.target.value;
                if (val === 'q4_peak') {
                  applyPreset('q4_peak', {
                    budget: 500000,
                    risk_aversion: 0.35,
                    max_destination_concentration: 0.50,
                    cancellation_shock: 0.0,
                    supplier_cost_shock: 0.0,
                  });
                } else if (val === 'monsoon_shock') {
                  applyPreset('monsoon_shock', {
                    budget: 250000,
                    risk_aversion: 1.50,
                    max_destination_concentration: 0.30,
                    cancellation_shock: 0.35,
                    supplier_cost_shock: 0.0,
                  });
                } else if (val === 'capital_preservation') {
                  applyPreset('capital_preservation', {
                    budget: 80000,
                    risk_aversion: 1.80,
                    max_destination_concentration: 0.25,
                    cancellation_shock: 0.10,
                    supplier_cost_shock: 0.0,
                  });
                } else {
                  applyPreset('default', INITIAL_REQUEST);
                }
              }}
              className="bg-[#11151A] border border-[#1E232A] rounded px-2.5 py-1 text-xs text-white focus:outline-none focus:border-neutral-500 cursor-pointer"
            >
              <option value="default">Standard Allocation ($250k)</option>
              <option value="q4_peak">Q4 Peak Holiday ($500k)</option>
              <option value="monsoon_shock">Monsoon Shock (+35%)</option>
              <option value="capital_preservation">Capital Preservation ($80k)</option>
              {activePreset === 'custom' && <option value="custom">Custom Parameters</option>}
            </select>

            <button
              onClick={exportPOCsv}
              disabled={!data || tableSummary.committedCount === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs transition shadow-xs disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export POs ({tableSummary.committedCount})</span>
            </button>
          </div>
        </header>

        {error && (
          <div className="bg-rose-950/40 border-b border-rose-900/60 px-5 py-2 text-xs text-rose-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>Optimization error ({error}). Ensure FastAPI is active on port 8000.</span>
            </div>
            <button
              onClick={() => runOptimization(params, lockedLots, customMarkups)}
              className="underline hover:text-white font-medium"
            >
              Retry Sync
            </button>
          </div>
        )}

        {/* 2. INLINE EXECUTIVE METRIC STRIP (6 KPIs including Bookable Inventory) */}
        <section className="min-h-[72px] flex-shrink-0 border-b border-[#1E232A] bg-[#0A0D10]">
          <div className="grid grid-cols-2 md:grid-cols-6 h-full divide-x divide-[#1E232A]">
            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Committed Capital
              </span>
              <div className="text-lg font-semibold text-[#F1F5F9] tabular-nums mt-0.5">
                {data ? formatCurrency(data.total_allocated) : '—'}
              </div>
              <span className="text-[11px] text-[#8B949E] tabular-nums mt-0.5">
                {data ? `${Math.round(data.budget_utilization_pct)}% of ${formatCurrency(params.budget)} cap` : ''}
              </span>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Bookable Inventory
              </span>
              <div className="text-lg font-semibold text-sky-400 tabular-nums mt-0.5">
                {data ? `${formatInteger(data.total_bookable_units)} units` : '—'}
              </div>
              <span className="text-[11px] text-[#8B949E] tabular-nums mt-0.5">
                {data ? `+${formatInteger(data.recovered_stockout_units)} Tobit recovered` : ''}
              </span>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Expected Net Margin
              </span>
              <div className="text-lg font-semibold text-emerald-400 tabular-nums mt-0.5">
                {data ? formatCurrency(data.expected_portfolio_profit) : '—'}
              </div>
              <span className="text-[11px] text-[#8B949E] tabular-nums mt-0.5">
                {data ? `${data.portfolio_roi_pct.toFixed(1)}% portfolio ROI` : ''}
              </span>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Portfolio Alpha
              </span>
              <div className="text-lg font-semibold text-emerald-300 tabular-nums mt-0.5 flex items-center gap-1">
                <span>
                  {data
                    ? `${data.backtest_alpha_pct >= 0 ? '+' : ''}${data.backtest_alpha_pct.toFixed(2)}%`
                    : '—'}
                </span>
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <span className="text-[11px] text-[#8B949E] mt-0.5">
                {data && data.shadow_price_per_1k > 0
                  ? `+$${Math.round(data.shadow_price_per_1k)} marginal / $1k`
                  : 'vs. naive greedy baseline'}
              </span>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Tail Risk / 95% VaR
              </span>
              <div className="text-lg font-semibold text-amber-400 tabular-nums mt-0.5">
                {data ? formatCurrency(data.total_value_at_risk) : '—'}
              </div>
              <span className="text-[11px] text-[#8B949E] mt-0.5">
                {data
                  ? `${formatCurrency(data.benchmark?.tbo_meridian_milp?.spoilage_write_off ?? 0)} exp. spoilage`
                  : 'spoilage exposure'}
              </span>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#8B949E] font-medium">
                Defensive Cash Reserve
              </span>
              <div className="text-lg font-semibold text-[#F1F5F9] tabular-nums mt-0.5">
                {data ? formatCurrency(data.unallocated_cash) : '—'}
              </div>
              <span className="text-[11px] text-[#8B949E] mt-0.5">
                uncommitted liquidity
              </span>
            </div>
          </div>
        </section>

        {/* EXECUTIVE PLAIN-ENGLISH SYNTHESIS BANNER */}
        <section className="min-h-[38px] flex-shrink-0 border-b border-[#1E232A] bg-[#0E1217] px-5 py-1.5 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-[#8B949E] min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span className="text-[#F1F5F9] font-medium flex-shrink-0">Executive Synthesis:</span>
            <span className="text-[#D1D5DB] truncate">{synthesisSummary.line}</span>
          </div>

          <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#8B949E] flex-shrink-0 font-mono">
            <span>{synthesisSummary.recordsText}</span>
            <span className="text-[#1E232A]">·</span>
            <span className="text-emerald-400">{data?.status ?? 'LOADING'}</span>
          </div>
        </section>

        {/* VIEW 1: DATA INGESTION & ONBOARDING HUB */}
        {activeStep === 'data' && (
          <div className="flex-1 overflow-auto p-6 bg-[#0A0D10] space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-[#8B949E]">
                  <span>STAGE 1 OF 3</span>
                  <span>·</span>
                  <span>DATA INGESTION & FEATURE ENGINEERING</span>
                </div>
                <h2 className="text-lg font-semibold text-white mt-1">
                  Live Inventory Telemetry & CSV Ingestion
                </h2>
                <p className="text-xs text-[#8B949E] mt-1 max-w-3xl">
                  Upload wholesale hotel and flight block CSVs, or benchmark on the Q4–Q1 dataset. The calibration engine runs booking trend forecasting, external signal adjustments, Tobit stockout uncensoring, and L2B classification upon ingestion.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={downloadTemplateCsv}
                  className="px-3 py-1.5 rounded bg-[#161B22] hover:bg-[#1E232A] text-xs font-medium text-white border border-[#1E232A] transition flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV Template</span>
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload Inventory CSV'}</span>
                </button>
              </div>
            </div>

            {uploadStatus && (
              <div
                className={`p-3 rounded border text-xs flex items-center justify-between ${
                  uploadStatus.type === 'ok'
                    ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300'
                    : 'bg-rose-950/30 border-rose-800/50 text-rose-300'
                }`}
              >
                <span>{uploadStatus.msg}</span>
                <button onClick={() => setUploadStatus(null)} className="text-[#8B949E] hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded bg-[#0E1217] border border-[#1E232A] space-y-3">
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded bg-[#161B22] border border-[#1E232A] flex items-center justify-center text-emerald-400">
                    <Database className="w-4 h-4" />
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    ACTIVE · {formatInteger(data?.total_historical_bookings ?? 0)} BOOKINGS
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Booking Trends & Stockouts</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Combines historical conversions, Tobit post-sellout uncensoring, and pacing/event-signal demand lifts.
                  </p>
                </div>
                <div className="text-[11px] font-mono text-[#8B949E] bg-[#11151A] p-2.5 rounded border border-[#1E232A]">
                  <code>{data?.dataset_name ?? 'Benchmark Suite'}</code>
                  <div className="text-emerald-400 text-[10px] mt-0.5">
                    ✓ +{formatInteger(data?.allocations.reduce((s, a) => s + a.lost_demand_searches, 0) ?? 0)} uncensored stockout units
                  </div>
                </div>
              </div>

              <div className="p-4 rounded bg-[#0E1217] border border-[#1E232A] space-y-3">
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded bg-[#161B22] border border-[#1E232A] flex items-center justify-center text-amber-400">
                    <Activity className="w-4 h-4" />
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    ACTIVE · {formatInteger(data?.total_search_volume ?? 0)} SEARCHES
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Look-to-Book Telemetry</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Separates genuine unmet demand from rate-friction window shoppers before capital is committed.
                  </p>
                </div>
                <div className="text-[11px] font-mono text-[#8B949E] bg-[#11151A] p-2.5 rounded border border-[#1E232A]">
                  <code>l2b_regime_classifier</code>
                  <div className="text-amber-400 text-[10px] mt-0.5">
                    ✓ {regimeAuditCards.traps.length} price-friction mirage SKU(s) shielded
                  </div>
                </div>
              </div>

              <div className="p-4 rounded bg-[#0E1217] border border-[#1E232A] space-y-3">
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded bg-[#161B22] border border-[#1E232A] flex items-center justify-center text-sky-400">
                    <FileText className="w-4 h-4" />
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-500/10 text-sky-400 border border-sky-500/30">
                    ACTIVE · {data?.allocations.length ?? 0} SUPPLIER SKUS
                  </span>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">Supplier Contracts & Travel Periods</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Enforces minimum block sizes, active wash-return deadlines, travel-period allocation, and corridor coupling.
                  </p>
                </div>
                <div className="text-[11px] font-mono text-[#8B949E] bg-[#11151A] p-2.5 rounded border border-[#1E232A]">
                  <code>{data?.available_travel_periods.length ?? 0} travel periods mapped</code>
                  <div className="text-sky-400 text-[10px] mt-0.5">
                    ✓ {regimeAuditCards.distress.length} distress liquidation alert(s) active
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded bg-[#0E1217] border border-[#1E232A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span className="text-xs text-[#8B949E]">
                  Active dataset <span className="text-white font-medium">{data?.dataset_name}</span>: {data?.allocations.length ?? 0} SKUs loaded across {destinationBreakdown.length} destinations and {periodBreakdown.length} travel periods.
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetBenchmarkData}
                  disabled={uploading}
                  className="px-3 py-1.5 rounded bg-[#161B22] hover:bg-[#1E232A] text-xs font-medium text-white border border-[#1E232A] transition flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Benchmark Pack</span>
                </button>
                <button
                  onClick={() => setActiveStep('radar')}
                  className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition flex items-center gap-1.5"
                >
                  <span>Proceed to Decision Radar</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: DECISION RADAR */}
        {activeStep === 'radar' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Control Toolbar */}
            <section className="min-h-14 flex-shrink-0 border-b border-[#1E232A] bg-[#0A0D10] px-5 py-2 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4 flex-1 min-w-[320px]">
                {/* Budget Cap Slider + Exact Numeric Input */}
                <div className="flex-1 min-w-[175px] flex flex-col gap-1">
                  <div className="flex justify-between items-center text-[11px] gap-2">
                    <span className="text-[#8B949E]">Max Budget ($)</span>
                    <input
                      type="number"
                      min={0}
                      max={100000000}
                      step={5000}
                      value={params.budget}
                      onChange={e => handleSliderChange('budget', Math.max(0, Number(e.target.value) || 0))}
                      className="w-24 bg-[#11151A] border border-[#1E232A] rounded px-1.5 py-0.5 text-right text-[11px] font-mono font-semibold text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <input
                    type="range"
                    min="10000"
                    max="2000000"
                    step="10000"
                    value={Math.min(2000000, params.budget)}
                    onChange={e => handleSliderChange('budget', Number(e.target.value))}
                    className="w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Risk Aversion */}
                <div className="flex-1 min-w-[140px] flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8B949E] flex items-center gap-1">
                      <span>Risk</span>
                      <span className="text-[10px] text-emerald-400">
                        ({params.risk_aversion <= 0.4 ? 'Aggr.' : params.risk_aversion <= 0.9 ? 'Bal.' : 'Cons.'})
                      </span>
                    </span>
                    <span className="font-semibold text-white tabular-nums">λ {params.risk_aversion.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.0"
                    max="2.0"
                    step="0.05"
                    value={params.risk_aversion}
                    onChange={e => handleSliderChange('risk_aversion', Number(e.target.value))}
                    className="w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Destination Cap */}
                <div className="flex-1 min-w-[115px] flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8B949E]">Dest. Cap</span>
                    <span className="font-semibold text-white tabular-nums">{capPct}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.10"
                    max="1.0"
                    step="0.05"
                    value={params.max_destination_concentration}
                    onChange={e => handleSliderChange('max_destination_concentration', Number(e.target.value))}
                    className="w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Cancellation Shock */}
                <div className="flex-1 min-w-[120px] flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8B949E]">Cancel Shock</span>
                    <span className="font-semibold text-amber-400 tabular-nums">+{Math.round(params.cancellation_shock * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.0"
                    max="0.50"
                    step="0.05"
                    value={params.cancellation_shock}
                    onChange={e => handleSliderChange('cancellation_shock', Number(e.target.value))}
                    className="w-full h-1 cursor-pointer"
                  />
                </div>

                {/* Supplier Wholesale Price Shift */}
                <div className="flex-1 min-w-[125px] flex flex-col gap-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#8B949E]">Supplier Cost</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        params.supplier_cost_shock < 0
                          ? 'text-emerald-400'
                          : params.supplier_cost_shock > 0
                          ? 'text-rose-400'
                          : 'text-white'
                      }`}
                    >
                      {params.supplier_cost_shock > 0 ? '+' : ''}
                      {Math.round(params.supplier_cost_shock * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="-0.25"
                    max="0.30"
                    step="0.05"
                    value={params.supplier_cost_shock}
                    onChange={e => handleSliderChange('supplier_cost_shock', Number(e.target.value))}
                    className="w-full h-1 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Travel Period Filter */}
                <div className="flex items-center gap-1 bg-[#11151A] border border-[#1E232A] rounded px-2 py-1 text-xs">
                  <Calendar className="w-3 h-3 text-[#8B949E]" />
                  <select
                    value={params.travel_period_filter ?? ''}
                    onChange={e =>
                      setParams(p => ({ ...p, travel_period_filter: e.target.value || null }))
                    }
                    className="bg-transparent text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#11151A]">All Periods</option>
                    {(data?.available_travel_periods ?? []).map(period => (
                      <option key={period} value={period} className="bg-[#11151A]">
                        {period}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8B949E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter corridor, SKU..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-8 pr-7 py-1 rounded bg-[#11151A] border border-[#1E232A] text-xs text-[#F1F5F9] placeholder-[#8B949E] focus:outline-none focus:border-neutral-500 w-40 transition"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8B949E] hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex rounded bg-[#11151A] p-0.5 border border-[#1E232A] text-xs">
                  <button
                    onClick={() => setParams(p => ({ ...p, asset_filter: null }))}
                    className={`px-2 py-0.5 rounded transition ${
                      params.asset_filter === null ? 'bg-[#161B22] text-white font-medium' : 'text-[#8B949E] hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setParams(p => ({ ...p, asset_filter: 'HOTEL' }))}
                    className={`px-2 py-0.5 rounded transition flex items-center gap-1 ${
                      params.asset_filter === 'HOTEL' ? 'bg-[#161B22] text-white font-medium' : 'text-[#8B949E] hover:text-white'
                    }`}
                  >
                    <Building2 className="w-3 h-3" />
                    <span>Hotels</span>
                  </button>
                  <button
                    onClick={() => setParams(p => ({ ...p, asset_filter: 'FLIGHT' }))}
                    className={`px-2 py-0.5 rounded transition flex items-center gap-1 ${
                      params.asset_filter === 'FLIGHT' ? 'bg-[#161B22] text-white font-medium' : 'text-[#8B949E] hover:text-white'
                    }`}
                  >
                    <Plane className="w-3 h-3" />
                    <span>Flights</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Table & Slide-Over Drawer */}
            <div className="flex-1 flex overflow-hidden relative">
              <section className="flex-1 overflow-auto bg-[#0A0D10]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#11151A] text-[#8B949E] border-b border-[#1E232A] text-[10px] uppercase tracking-wider sticky top-0 z-10 shadow-xs">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">Asset</th>
                      <th className="py-2.5 px-3 cursor-pointer hover:text-white" onClick={() => toggleSort('name')}>
                        <div className="flex items-center gap-1">
                          <span>Corridor, Period & SKU</span>
                          <ArrowUpDown className="w-3 h-3 text-[#2D3748]" />
                        </div>
                      </th>
                      <th className="py-2.5 px-3">Demand Forecast & L2B</th>
                      <th className="py-2.5 px-3 cursor-pointer hover:text-white" onClick={() => toggleSort('opportunity_score')}>
                        <div className="flex items-center gap-1">
                          <span>Timing & Opp.</span>
                          <ArrowUpDown className="w-3 h-3 text-[#2D3748]" />
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('recommended_units')}>
                        <div className="flex items-center justify-end gap-1">
                          <span>Optimal Lot</span>
                          <ArrowUpDown className="w-3 h-3 text-[#2D3748]" />
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <span>Buy → B2B Sell</span>
                      </th>
                      <th className="py-2.5 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('capital_allocated')}>
                        <div className="flex items-center justify-end gap-1">
                          <span>Capital</span>
                          <ArrowUpDown className="w-3 h-3 text-[#2D3748]" />
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-right cursor-pointer hover:text-white" onClick={() => toggleSort('expected_net_profit')}>
                        <div className="flex items-center justify-end gap-1">
                          <span>Net Profit</span>
                          <ArrowUpDown className="w-3 h-3 text-[#2D3748]" />
                        </div>
                      </th>
                      <th className="py-2.5 px-3 text-center">Directive</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#1E232A] text-[#F1F5F9]">
                    {processedAllocations.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-16 text-center text-[#8B949E]">
                          No inventory records match the active filter criteria.
                        </td>
                      </tr>
                    ) : (
                      processedAllocations.map(item => {
                        const isSelected = selectedSku?.sku_id === item.sku_id;
                        const isLocked = item.sku_id in lockedLots;
                        const markupPct = Math.round(item.recommended_markup_pct);

                        return (
                          <tr
                            key={item.sku_id}
                            onClick={() => openInspector(item)}
                            className={`hover:bg-[#11151A] cursor-pointer transition ${
                              isSelected ? 'bg-[#161B22] border-l-2 border-emerald-400' : ''
                            }`}
                          >
                            <td className="py-3 px-3 text-center">
                              {item.asset_type === 'HOTEL' ? (
                                <span
                                  className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#11151A] border border-[#1E232A] text-[#8B949E]"
                                  title="Hotel Allotment"
                                >
                                  <Building2 className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#11151A] border border-[#1E232A] text-[#8B949E]"
                                  title="Flight Pre-Buy"
                                >
                                  <Plane className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-white text-xs">{item.name}</span>
                                {isLocked && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-800/40 font-mono">
                                    <Lock className="w-2.5 h-2.5" />
                                    LOCKED
                                  </span>
                                )}
                                {item.correlated_sku_id && (
                                  <span className="text-[10px] text-sky-400 font-mono bg-sky-950/40 px-1.5 py-0.5 rounded border border-sky-800/40">
                                    COUPLED
                                  </span>
                                )}
                                {item.sku_id in customMarkups && (
                                  <span className="text-[10px] text-amber-300 font-mono bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-800/40">
                                    CUSTOM PRICE
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#8B949E] font-mono mt-0.5">
                                {item.sku_id} · {item.destination} · {item.travel_period} · min {item.min_lot_size}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-[#11151A] text-[#8B949E] border border-[#1E232A]">
                                  {item.external_signal}
                                </span>
                                <span
                                  className={`text-[10px] font-mono ${
                                    item.current_pacing_pct >= 1.0
                                      ? 'text-emerald-400'
                                      : item.current_pacing_pct <= 0.75
                                      ? 'text-rose-400'
                                      : 'text-[#8B949E]'
                                  }`}
                                >
                                  {Math.round(item.current_pacing_pct * 100)}% pacing
                                </span>
                              </div>
                            </td>

                            <td className="py-3 px-3">
                              {item.l2b_regime === 'PRICE_FRICTION_MIRAGE' ? (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px] text-amber-400 font-mono w-40">
                                    <span>{formatInteger(item.search_volume)} searches</span>
                                    <span className="text-amber-300 font-semibold">
                                      {formatInteger(item.l2b_ratio)}x L2B
                                    </span>
                                  </div>
                                  <div className="w-40 h-1.5 rounded-full bg-[#11151A] overflow-hidden">
                                    <div className="h-full bg-amber-400 rounded-full" style={{ width: '92%' }}></div>
                                  </div>
                                  <span className="text-[10px] text-[#8B949E]">
                                    Only {item.historical_bookings} bookings (rate friction)
                                  </span>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px] text-[#8B949E] font-mono w-40">
                                    <span className="text-white font-medium">
                                      {Math.round(item.uncensored_demand)} forecast
                                    </span>
                                    <span className="text-emerald-400">{item.l2b_ratio.toFixed(0)}x L2B</span>
                                  </div>
                                  <div className="w-40 h-1.5 rounded-full bg-[#11151A] overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-400 rounded-full"
                                      style={{
                                        width: `${Math.min(
                                          100,
                                          (item.recommended_units / Math.max(item.uncensored_demand, 1)) * 100
                                        )}%`,
                                      }}
                                    ></div>
                                  </div>
                                  <span className="text-[10px] text-[#8B949E]">
                                    +{item.lost_demand_searches} Tobit ·{' '}
                                    {item.trend_uplift_pct + item.signal_uplift_pct >= 0 ? '+' : ''}
                                    {(item.trend_uplift_pct + item.signal_uplift_pct).toFixed(0)}% trend/sig
                                  </span>
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3">
                              <div className="space-y-1 font-mono">
                                <div
                                  className={`text-[11px] font-medium ${
                                    item.purchase_timing_status === 'BUY_NOW_WINDOW'
                                      ? 'text-emerald-400'
                                      : item.purchase_timing_status === 'PAST_WASH_URGENT'
                                      ? 'text-rose-400'
                                      : item.purchase_timing_status === 'HOLD_AUDIT'
                                      ? 'text-amber-400'
                                      : 'text-sky-400'
                                  }`}
                                >
                                  {item.purchase_timing_label}
                                </div>
                                <div className="text-[10px] text-[#8B949E] flex items-center gap-2">
                                  <span>Opp: <strong className="text-white">{item.opportunity_score.toFixed(0)}</strong>/100</span>
                                  <span>·</span>
                                  <span className="text-emerald-400/90">-{item.wholesale_discount_pct.toFixed(0)}% mkt</span>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right font-semibold text-white tabular-nums text-sm">
                              {formatInteger(item.recommended_units)}
                            </td>

                            <td className="py-3 px-3 text-right tabular-nums text-xs font-mono text-[#8B949E]">
                              <span className="text-white font-medium">${Math.round(item.wholesale_cost)}</span>
                              <span className="text-[#8B949E] mx-1">→</span>
                              <span className="text-emerald-400 font-medium">${Math.round(item.recommended_selling_price)}</span>
                              <span className="text-[#8B949E] text-[10px] ml-1">
                                ({markupPct >= 0 ? `+${markupPct}%` : `${markupPct}%`})
                              </span>
                            </td>

                            <td className="py-3 px-3 text-right tabular-nums text-sm text-[#F1F5F9]">
                              {formatCurrency(item.capital_allocated)}
                            </td>

                            <td className="py-3 px-3 text-right tabular-nums font-semibold text-emerald-400 text-sm">
                              <div>{item.expected_net_profit >= 0 ? `+${formatCurrency(item.expected_net_profit)}` : formatCurrency(item.expected_net_profit)}</div>
                              {item.spoilage_risk_cost > 0 && (
                                <div className="text-[10px] text-amber-400 font-mono font-normal">
                                  -{formatCurrency(item.spoilage_risk_cost)} spoil
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-3 text-center">
                              {item.action_signal === 'COMMIT_PRE_BUY' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40 whitespace-nowrap">
                                  COMMIT PRE-BUY
                                </span>
                              )}
                              {item.action_signal === 'DISTRESS_LIQUIDATION_ALERT' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/40 whitespace-nowrap">
                                  LIQUIDATE
                                </span>
                              )}
                              {item.action_signal === 'HOLD_MONITOR' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#64748B]/15 text-[#94A3B8] border border-[#64748B]/30 whitespace-nowrap">
                                  HOLD & MONITOR
                                </span>
                              )}
                              {item.action_signal === 'SUPPLIER_RATE_AUDIT' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/40 whitespace-nowrap">
                                  RATE AUDIT
                                </span>
                              )}
                              {item.action_signal === 'UNPROFITABLE_RISK' && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-neutral-900 text-[#64748B] border border-neutral-800 whitespace-nowrap">
                                  SKIP
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                  {processedAllocations.length > 0 && (
                    <tfoot className="bg-[#11151A] border-t border-[#1E232A] text-xs text-[#F1F5F9] sticky bottom-0 z-10">
                      <tr>
                        <td colSpan={4} className="py-3 px-4 uppercase text-[#8B949E] text-[10px] tracking-wider font-semibold">
                          Portfolio Allocation Totals ({processedAllocations.length} Active SKUs)
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-white tabular-nums">
                          {formatInteger(tableSummary.units)} lots
                        </td>
                        <td></td>
                        <td className="py-3 px-3 text-right font-bold text-white tabular-nums">
                          {formatCurrency(tableSummary.capital)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-400 tabular-nums">
                          +{formatCurrency(tableSummary.profit)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </section>

              {/* Slide-Over SKU Decision Drawer */}
              {selectedSku && (
                <aside className="w-[430px] flex-shrink-0 border-l border-[#1E232A] bg-[#0E1217] flex flex-col h-full shadow-2xl z-20 overflow-hidden">
                  <div className="h-14 flex-shrink-0 px-5 border-b border-[#1E232A] flex items-center justify-between bg-[#11151A]">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="text-[#8B949E]">{selectedSku.sku_id}</span>
                      <span className="text-[#1E232A]">·</span>
                      <span className="text-white font-medium">{selectedSku.destination}</span>
                      <span className="text-[#1E232A]">·</span>
                      <span className="text-amber-400 font-semibold">{selectedSku.days_to_departure}d to dep.</span>
                    </div>

                    <button
                      onClick={() => setSelectedSku(null)}
                      className="p-1.5 rounded text-[#8B949E] hover:text-white hover:bg-[#161B22] transition"
                      title="Close Drawer (Esc)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    <div>
                      <h3 className="text-base font-semibold text-white tracking-tight">
                        {selectedSku.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8B949E] font-mono mt-1">
                        <span>{selectedSku.travel_window}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-sky-400">
                          <Clock className="w-3 h-3" />
                          {selectedSku.purchase_timing_label}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span
                          className={`px-2 py-0.5 rounded border ${
                            selectedSku.is_wash_window_active
                              ? 'bg-emerald-950/30 border-emerald-800/40 text-emerald-300'
                              : 'bg-rose-950/30 border-rose-800/40 text-rose-300'
                          }`}
                        >
                          {selectedSku.is_wash_window_active
                            ? `Wash Active (${Math.round(selectedSku.effective_wash_salvage_rate * 100)}% salvage before ${selectedSku.wash_cutoff_days}d)`
                            : `Wash Cutoff Passed (${selectedSku.wash_cutoff_days}d) · 0% Salvage`}
                        </span>
                        <span className="px-2 py-0.5 rounded border border-[#1E232A] bg-[#11151A] text-emerald-300">
                          -{selectedSku.wholesale_discount_pct.toFixed(1)}% vs Market (${Math.round(selectedSku.current_market_price)})
                        </span>
                      </div>
                    </div>

                    {/* Section 1: Demand Trend, External Signal & Tobit Forecast */}
                    <div className="space-y-3 pt-3 border-t border-[#1E232A]">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#8B949E] uppercase tracking-wider font-semibold text-[10px]">
                          Demand Forecast & Signal Decomposition
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                            selectedSku.l2b_regime === 'TRUE_SUPPLY_SHORTAGE'
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {selectedSku.l2b_regime}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs font-mono bg-[#11151A] p-3 rounded border border-[#1E232A]">
                        <div className="flex justify-between">
                          <span className="text-[#8B949E]">Historical Booked:</span>
                          <span className="text-white font-medium">{selectedSku.historical_bookings} units</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#8B949E]">Recovered Stockout Demand:</span>
                          <span className="text-emerald-400 font-medium">
                            +{selectedSku.lost_demand_searches} units (Tobit)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#8B949E]">Trend & Event Uplift ({selectedSku.external_signal_category}):</span>
                          <span className={selectedSku.trend_uplift_pct + selectedSku.signal_uplift_pct >= 0 ? 'text-sky-400' : 'text-rose-400'}>
                            {selectedSku.trend_uplift_pct >= 0 ? '+' : ''}{selectedSku.trend_uplift_pct}% trend ·{' '}
                            {selectedSku.signal_uplift_pct >= 0 ? '+' : ''}{selectedSku.signal_uplift_pct}% signal
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#1E232A]">
                          <div className="text-[10px] text-[#8B949E] mb-1.5">4-Week Booking Velocity & Forecast</div>
                          <div className="grid grid-cols-4 gap-2 items-end h-12">
                            {['T-3w', 'T-2w', 'T-1w', 'Forecast'].map((lbl, idx) => {
                              const val = selectedSku.forecast_trajectory[idx] ?? 0;
                              const maxVal = Math.max(...selectedSku.forecast_trajectory, 1);
                              const hPct = Math.max(12, Math.round((val / maxVal) * 100));
                              return (
                                <div key={lbl} className="flex flex-col items-center gap-0.5">
                                  <span className="text-[9px] text-[#8B949E]">{Math.round(val)}</span>
                                  <div className="w-full h-6 bg-[#0A0D10] rounded-xs flex items-end overflow-hidden">
                                    <div
                                      className={`w-full ${idx === 3 ? 'bg-emerald-400' : 'bg-neutral-500'}`}
                                      style={{ height: `${hPct}%` }}
                                    ></div>
                                  </div>
                                  <span className="text-[9px] text-[#8B949E]">{lbl}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex justify-between pt-2 border-t border-[#1E232A]">
                          <span className="text-white font-semibold">Forecasted True Demand:</span>
                          <span className="text-white font-bold">{Math.round(selectedSku.uncensored_demand)} units</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-[#8B949E]">
                          <span>Expected ROI / Spoilage Risk:</span>
                          <span>
                            <span className="text-emerald-400">{selectedSku.expected_roi_pct.toFixed(1)}%</span> ·{' '}
                            <span className="text-amber-400">{formatCurrency(selectedSku.spoilage_risk_cost)}</span>
                          </span>
                        </div>
                      </div>

                      {selectedSku.l2b_regime === 'PRICE_FRICTION_MIRAGE' && (
                        <div className="p-3 rounded bg-amber-950/20 border border-amber-800/40 text-xs text-amber-300 space-y-1">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                            <span>Look-to-Book Window-Shopper Trap</span>
                          </div>
                          <p className="text-[11px] text-[#8B949E]">
                            {formatInteger(selectedSku.search_volume)} inquiries produced only{' '}
                            {selectedSku.historical_bookings} bookings ({formatInteger(selectedSku.l2b_ratio)}x L2B).
                            Solver allocates 0 units until supplier net rate is renegotiated.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Section 2: Interactive Newsvendor Wash-Clause Simulator */}
                    <div className="space-y-3 pt-3 border-t border-[#1E232A]">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#8B949E] uppercase tracking-wider font-semibold text-[10px]">
                          Newsvendor Wash-Clause Simulator
                        </span>
                        {simLoading && <span className="text-[#8B949E] text-[10px]">Simulating...</span>}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-[#11151A] p-2.5 rounded border border-[#1E232A]">
                        <label className="space-y-1">
                          <span className="text-[#8B949E] block">Contract A Disc %</span>
                          <input
                            type="number"
                            min={5}
                            max={60}
                            value={washParams.contract_a_discount_pct}
                            onChange={e =>
                              setWashParams(p => ({ ...p, contract_a_discount_pct: Number(e.target.value) }))
                            }
                            className="w-full bg-[#0A0D10] border border-[#1E232A] rounded px-2 py-1 text-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#8B949E] block">Contract B Disc %</span>
                          <input
                            type="number"
                            min={5}
                            max={60}
                            value={washParams.contract_b_discount_pct}
                            onChange={e =>
                              setWashParams(p => ({ ...p, contract_b_discount_pct: Number(e.target.value) }))
                            }
                            className="w-full bg-[#0A0D10] border border-[#1E232A] rounded px-2 py-1 text-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#8B949E] block">B Wash Refund %</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={washParams.contract_b_wash_refund_pct}
                            onChange={e =>
                              setWashParams(p => ({ ...p, contract_b_wash_refund_pct: Number(e.target.value) }))
                            }
                            className="w-full bg-[#0A0D10] border border-[#1E232A] rounded px-2 py-1 text-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[#8B949E] block">B Cutoff (Days)</span>
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={washParams.contract_b_cutoff_days}
                            onChange={e =>
                              setWashParams(p => ({ ...p, contract_b_cutoff_days: Number(e.target.value) }))
                            }
                            className="w-full bg-[#0A0D10] border border-[#1E232A] rounded px-2 py-1 text-white"
                          />
                        </label>
                      </div>

                      {simError && (
                        <div className="p-2.5 rounded bg-rose-950/30 border border-rose-800/40 text-xs text-rose-300">
                          {simError}
                        </div>
                      )}

                      {washSimResult ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                            <div
                              className={`p-2.5 rounded bg-[#11151A] border ${
                                washSimResult.recommended_contract === 'CONTRACT_A_DEEP_DISCOUNT'
                                  ? 'border-emerald-500/40'
                                  : 'border-[#1E232A]'
                              }`}
                            >
                              <div className="text-[10px] text-[#8B949E]">Contract A (Hard Block)</div>
                              <div className="text-[10px] text-white">
                                {washParams.contract_a_discount_pct}% Disc · Q*={washSimResult.contract_a_optimal_units}
                              </div>
                              <div className="text-white font-semibold mt-1 tabular-nums">
                                {formatCurrency(washSimResult.contract_a_net_profit)}
                              </div>
                              <div className="text-[10px] text-amber-400">
                                Spoil: {formatCurrency(washSimResult.contract_a_spoilage_risk)}
                              </div>
                            </div>
                            <div
                              className={`p-2.5 rounded bg-[#11151A] border ${
                                washSimResult.recommended_contract === 'CONTRACT_B_FLEXIBLE_WASH'
                                  ? 'border-emerald-500/40'
                                  : 'border-[#1E232A]'
                              }`}
                            >
                              <div className="text-[10px] text-[#8B949E]">Contract B (Wash Clause)</div>
                              <div className="text-[10px] text-white">
                                {washParams.contract_b_discount_pct}% Disc · Q*={washSimResult.contract_b_optimal_units}
                              </div>
                              <div className="text-emerald-400 font-semibold mt-1 tabular-nums">
                                {formatCurrency(washSimResult.contract_b_net_profit)}
                              </div>
                              <div className="text-[10px] text-amber-400">
                                Spoil: {formatCurrency(washSimResult.contract_b_spoilage_risk)}
                              </div>
                            </div>
                          </div>
                          <div className="p-2.5 rounded bg-[#11151A] border border-[#1E232A] text-[11px] text-[#8B949E] flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                            <span>{washSimResult.recommendation_reason}</span>
                          </div>
                        </div>
                      ) : !simError ? (
                        <div className="text-xs text-[#8B949E] font-mono">Evaluating supplier contract clauses...</div>
                      ) : null}

                      {/* Live Elasticity-Coupled Markup Slider */}
                      <div className="space-y-1.5 pt-2">
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-[#8B949E] flex items-center gap-2">
                            <span>B2B Agent Portal Markup</span>
                            {selectedSku.sku_id in customMarkups && (
                              <button
                                onClick={() => resetSkuMarkup(selectedSku.sku_id)}
                                className="text-[10px] text-amber-400 underline hover:text-white"
                              >
                                Reset
                              </button>
                            )}
                          </span>
                          <span className="text-white font-semibold">{activeMarkupForSelected.toFixed(1)}%</span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="65"
                          step="0.5"
                          value={activeMarkupForSelected}
                          onChange={e => handleMarkupChange(selectedSku.sku_id, Number(e.target.value))}
                          className="w-full h-1 cursor-pointer"
                        />
                        <div className="flex justify-between text-[11px] font-mono text-[#8B949E]">
                          <span>Portal Price: ${Math.round(selectedSku.recommended_selling_price)}</span>
                          <span>Model Net Profit: {formatCurrency(selectedSku.expected_net_profit)}</span>
                        </div>
                      </div>

                      {selectedSku.is_distress_risk && (
                        <div className="p-3 rounded bg-rose-950/20 border border-rose-800/40 text-xs space-y-1 mt-2">
                          <div className="text-rose-400 font-semibold flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Wash Cutoff Liquidation Alert</span>
                          </div>
                          <p className="text-[11px] text-[#8B949E]">
                            Lagging velocity inside {selectedSku.wash_cutoff_days}d cutoff. Solver halted fresh pre-buys; liquidate existing stock at break-even.
                          </p>
                          <div className="flex justify-between font-mono text-[11px] text-white pt-1 border-t border-rose-900/40">
                            <span>Break-Even Fire Sale Price:</span>
                            <span className="font-bold text-rose-300">
                              {formatCurrency(selectedSku.liquidation_break_even_price)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {selectedSku.correlated_sku_id && (
                      <div className="space-y-2 pt-3 border-t border-[#1E232A]">
                        <div className="flex items-center gap-1.5 text-xs font-mono text-[#8B949E]">
                          <Layers className="w-3.5 h-3.5 text-sky-400" />
                          <span className="uppercase text-[10px] font-semibold">Corridor Coupled Asset</span>
                        </div>
                        <p className="text-xs text-[#8B949E]">
                          MILP enforces 2.5:1 corridor balance with{' '}
                          <span className="text-white font-mono">{selectedSku.correlated_sku_id}</span> across flights and hotel rooms.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="p-4 border-t border-[#1E232A] bg-[#11151A] flex-shrink-0">
                    <button
                      onClick={() => toggleLockLot(selectedSku)}
                      disabled={selectedSku.recommended_units === 0 && !(selectedSku.sku_id in lockedLots)}
                      className={`w-full flex items-center justify-center gap-2 py-2.5 rounded text-xs font-semibold transition disabled:opacity-40 ${
                        selectedSku.sku_id in lockedLots
                          ? 'bg-neutral-800 text-white border border-emerald-700/50 hover:bg-neutral-700'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                      }`}
                    >
                      {selectedSku.sku_id in lockedLots ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>
                            Locked in Solver ({lockedLots[selectedSku.sku_id]} Units) · Click to Unlock
                          </span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock & Queue for PO ({selectedSku.recommended_units} Units)</span>
                          <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                        </>
                      )}
                    </button>
                  </div>
                </aside>
              )}
            </div>
          </div>
        )}

        {/* VIEW 3: PORTFOLIO RISK & ANALYTICS VIEW */}
        {activeStep === 'analytics' && (
          <div className="flex-1 overflow-auto p-6 bg-[#0A0D10] space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-[#8B949E]">
                  <span>STAGE 3 OF 3</span>
                  <span>·</span>
                  <span>PORTFOLIO RISK, TRAVEL PERIODS & SUPPLIER INTEGRATION</span>
                </div>
                <h2 className="text-lg font-semibold text-white mt-1">
                  Constrained Capital Allocation & Quantified Alpha
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={openSupplierIntegrationModal}
                  className="px-3.5 py-1.5 rounded bg-[#161B22] hover:bg-[#1E232A] text-white border border-[#1E232A] font-medium text-xs transition flex items-center gap-1.5"
                >
                  <Code2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Supplier Integration JSON</span>
                </button>
                <button
                  onClick={exportPOCsv}
                  disabled={!data || tableSummary.committedCount === 0}
                  className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Purchase Order Manifest ({tableSummary.committedCount})</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart 1: Destination Allocation vs Cap */}
              <div className="p-5 rounded bg-[#0E1217] border border-[#1E232A] space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    Destination Allocation vs. {capPct}% Cap
                  </h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    MILP constraint enforces Q(destination) ≤ {capPct}% of {formatCurrency(params.budget)} budget.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  {destinationBreakdown.map(item => (
                    <div key={item.destination} className="space-y-1 text-xs">
                      <div className="flex justify-between font-mono">
                        <span className="text-white">{item.destination}</span>
                        <span className="text-[#8B949E]">
                          {formatCurrency(item.capital)} ({item.pctOfBudget.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded bg-neutral-800 overflow-hidden relative">
                        <div
                          className={`h-full rounded ${
                            item.pctOfBudget >= capPct - 1 ? 'bg-amber-400' : 'bg-emerald-400'
                          }`}
                          style={{ width: `${Math.min(100, (item.pctOfBudget / Math.max(capPct, 1)) * 100)}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart 2: Capital & Bookable Units by Travel Period */}
              <div className="p-5 rounded bg-[#0E1217] border border-[#1E232A] space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-white">Allocation by Travel Period</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Distribution across seasonal travel windows optimizing bookable inventory and margin.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  {periodBreakdown.map(item => (
                    <div key={item.period} className="space-y-1 text-xs">
                      <div className="flex justify-between font-mono">
                        <span className="text-white">{item.period}</span>
                        <span className="text-[#8B949E]">
                          {formatCurrency(item.capital)} · {formatInteger(item.units)} units ({item.pctOfAllocated.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded bg-neutral-800 overflow-hidden">
                        <div
                          className="h-full rounded bg-sky-400"
                          style={{ width: `${Math.min(100, item.pctOfAllocated)}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart 3: Live MILP vs Naive Greedy Benchmark */}
              <div className="p-5 rounded bg-[#0E1217] border border-[#1E232A] space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-white">Stochastic MILP vs. Naive Greedy Heuristic</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Evaluated on identical stochastic demand scenarios, +{Math.round(params.cancellation_shock * 100)}% cancel shock, and {params.supplier_cost_shock >= 0 ? '+' : ''}{Math.round(params.supplier_cost_shock * 100)}% cost shift.
                  </p>
                </div>

                {benchmarkMetrics ? (
                  <div className="space-y-4 pt-2 text-xs font-mono">
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-[#8B949E]">Net Profit Alpha:</span>
                        <span
                          className={`font-bold ${
                            benchmarkMetrics.profitDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {benchmarkMetrics.profitDelta >= 0 ? '+' : ''}
                          {formatCurrency(benchmarkMetrics.profitDelta)} (
                          {data && data.backtest_alpha_pct >= 0 ? '+' : ''}
                          {data?.backtest_alpha_pct.toFixed(1)}% ROI)
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-[11px] text-white">
                          <span>TBO Meridian MILP ({benchmarkMetrics.tbo.expected_roi_pct.toFixed(1)}% ROI)</span>
                          <span className="text-emerald-400">{formatCurrency(benchmarkMetrics.tbo.expected_profit)}</span>
                        </div>
                        <div className="w-full h-2 rounded bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(100, (benchmarkMetrics.tbo.expected_profit / benchmarkMetrics.maxProfitBar) * 100)
                              )}%`,
                            }}
                          ></div>
                        </div>

                        <div className="flex justify-between text-[11px] text-[#8B949E] pt-1">
                          <span>Naive Greedy ({benchmarkMetrics.naive.expected_roi_pct.toFixed(1)}% ROI)</span>
                          <span className={benchmarkMetrics.naive.expected_profit < 0 ? 'text-rose-400' : ''}>
                            {formatCurrency(benchmarkMetrics.naive.expected_profit)}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded bg-neutral-800 overflow-hidden">
                          <div
                            className={`h-full ${
                              benchmarkMetrics.naive.expected_profit < 0 ? 'bg-rose-500' : 'bg-neutral-500'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                (Math.abs(benchmarkMetrics.naive.expected_profit) / benchmarkMetrics.maxProfitBar) * 100
                              )}%`,
                            }}
                          ></div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 pt-2 border-t border-[#1E232A]">
                      <div className="flex justify-between">
                        <span className="text-[#8B949E]">Spoilage Write-Off Delta:</span>
                        <span className="text-emerald-400 font-bold">
                          {formatCurrency(Math.max(0, benchmarkMetrics.spoilageSaved))} Saved
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-white">TBO Meridian Exp. Spoilage:</span>
                        <span className="text-amber-300 font-bold">
                          {formatCurrency(benchmarkMetrics.tbo.spoilage_write_off)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#8B949E]">
                        <span>Naive Greedy Exp. Spoilage:</span>
                        <span className="text-rose-400 font-bold">
                          {formatCurrency(benchmarkMetrics.naive.spoilage_write_off)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px] text-[#8B949E] pt-1 border-t border-[#1E232A]">
                        <span>Budget Marginal Shadow Price:</span>
                        <span className="text-white font-semibold">
                          ${Math.round(data?.shadow_price_per_1k ?? 0)} / $1k
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-[#8B949E]">Loading benchmark telemetry...</div>
                )}
              </div>

              {/* Chart 4: Dynamic L2B Regime & Risk Audit */}
              <div className="p-5 rounded bg-[#0E1217] border border-[#1E232A] space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-white">Look-to-Book & Risk Regime Audit</h4>
                  <p className="text-xs text-[#8B949E] mt-0.5">
                    Live classification separating true stockout demand from rate friction and wash-expired risk.
                  </p>
                </div>

                <div className="space-y-3 pt-2 text-xs font-mono">
                  {regimeAuditCards.topYield.length > 0 && (
                    <div className="p-3 rounded bg-[#11151A] border border-emerald-500/30 space-y-1">
                      <div className="flex items-center justify-between text-emerald-400 font-semibold">
                        <span>{regimeAuditCards.topYield.map(s => s.destination).join(' / ')}</span>
                        <span>HIGH YIELD</span>
                      </div>
                      <p className="text-[11px] text-[#8B949E] font-sans">
                        {regimeAuditCards.topYield
                          .map(
                            s =>
                              `${s.sku_id}: ${s.l2b_ratio.toFixed(0)}x L2B (+${s.lost_demand_searches} Tobit, ${s.recommended_units} committed)`
                          )
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  {regimeAuditCards.traps.map(trap => (
                    <div key={trap.sku_id} className="p-3 rounded bg-[#11151A] border border-amber-500/30 space-y-1">
                      <div className="flex items-center justify-between text-amber-400 font-semibold">
                        <span>{trap.name}</span>
                        <span>L2B TRAP ({trap.recommended_units} UNITS)</span>
                      </div>
                      <p className="text-[11px] text-[#8B949E] font-sans">
                        {formatInteger(trap.search_volume)} searches vs {trap.historical_bookings} bookings (
                        {formatInteger(trap.l2b_ratio)}x L2B). Solver shields budget and routes to supplier rate audit.
                      </p>
                    </div>
                  ))}

                  {regimeAuditCards.distress.map(d => (
                    <div key={d.sku_id} className="p-3 rounded bg-[#11151A] border border-rose-500/30 space-y-1">
                      <div className="flex items-center justify-between text-rose-400 font-semibold">
                        <span>{d.name}</span>
                        <span>LIQUIDATE ({d.recommended_units} NEW)</span>
                      </div>
                      <p className="text-[11px] text-[#8B949E] font-sans">
                        Pacing {Math.round(d.current_pacing_pct * 100)}% with {d.days_to_departure}d to departure. Fire-sale break-even:{' '}
                        {formatCurrency(d.liquidation_break_even_price)}.
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DATA INGESTION & LINEAGE MODAL */}
      {dataModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[#0E1217] border border-[#1E232A] rounded-lg shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-[#1E232A] pb-4">
              <div>
                <h3 className="text-base font-semibold text-white">TBO Meridian Data Lineage & CSV Upload</h3>
                <p className="text-xs text-[#8B949E] mt-0.5">
                  Upload custom supplier inventory CSVs or reset to the verified Q4–Q1 benchmark suite.
                </p>
              </div>
              <button onClick={() => setDataModalOpen(false)} className="p-1 rounded text-[#8B949E] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded bg-[#11151A] border border-[#1E232A] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Database className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="text-xs font-semibold text-white">1. Active Bookings & Uncensored Stockouts</div>
                    <div className="text-[11px] text-[#8B949E]">Tobit stockout recovery across all loaded SKUs.</div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/40">
                  {formatInteger(data?.total_historical_bookings ?? 0)} bookings
                </span>
              </div>

              <div className="p-3 rounded bg-[#11151A] border border-[#1E232A] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Activity className="w-4 h-4 text-amber-400" />
                  <div>
                    <div className="text-xs font-semibold text-white">2. Look-to-Book Search Funnel</div>
                    <div className="text-[11px] text-[#8B949E]">Flags high-L2B rate friction mirages before committing capital.</div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40">
                  {formatInteger(data?.total_search_volume ?? 0)} queries
                </span>
              </div>

              <div className="p-3 rounded bg-[#11151A] border border-[#1E232A] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-sky-400" />
                  <div>
                    <div className="text-xs font-semibold text-white">3. Supplier Allotments & Wash Cutoffs</div>
                    <div className="text-[11px] text-[#8B949E]">Enforces minimum lot sizes, wash deadlines, and corridor coupling.</div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-sky-400 bg-sky-950/40 px-2 py-0.5 rounded border border-sky-800/40">
                  {data?.allocations.length ?? 0} active SKUs
                </span>
              </div>
            </div>

            {uploadStatus && (
              <div
                className={`p-2.5 rounded border text-xs ${
                  uploadStatus.type === 'ok'
                    ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300'
                    : 'bg-rose-950/30 border-rose-800/50 text-rose-300'
                }`}
              >
                {uploadStatus.msg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E232A] pt-4">
              <span className="text-xs text-[#8B949E]">
                Active: <span className="text-white font-mono">{data?.dataset_name}</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={downloadTemplateCsv}
                  className="px-3 py-1.5 rounded bg-[#161B22] text-xs font-medium text-white hover:bg-[#1E232A] transition"
                >
                  Template CSV
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded bg-[#161B22] text-xs font-medium text-emerald-400 border border-emerald-800/40 hover:bg-[#1E232A] transition"
                >
                  Upload CSV
                </button>
                <button
                  onClick={handleResetBenchmarkData}
                  className="px-3 py-1.5 rounded bg-[#161B22] text-xs font-medium text-white hover:bg-[#1E232A] transition"
                >
                  Reset
                </button>
                <button
                  onClick={() => {
                    setDataModalOpen(false);
                    setActiveStep('radar');
                  }}
                  className="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUPPLIER INTEGRATION PAYLOAD MODAL */}
      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-3xl bg-[#0E1217] border border-[#1E232A] rounded-lg shadow-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between border-b border-[#1E232A] pb-3 flex-shrink-0">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Supplier Extranet & GDS Integration Payload
                </h3>
                <p className="text-xs text-[#8B949E] mt-0.5">
                  Structured JSON ready for TBO supplier APIs: confirmed POs, rate-audit RFQs, and stop-sale liquidation floors.
                </p>
              </div>
              <button onClick={() => setSupplierModalOpen(false)} className="p-1 rounded text-[#8B949E] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {supplierLoading ? (
              <div className="py-12 text-center text-xs font-mono text-[#8B949E]">
                Building supplier integration payload...
              </div>
            ) : supplierPayload ? (
              <>
                <div className="grid grid-cols-3 gap-3 text-xs font-mono flex-shrink-0">
                  <div className="p-2.5 rounded bg-[#11151A] border border-[#1E232A]">
                    <div className="text-[10px] text-[#8B949E]">PURCHASE ORDERS</div>
                    <div className="text-sm font-bold text-emerald-400">
                      {supplierPayload.purchase_orders.length} blocks ({formatInteger(supplierPayload.total_bookable_units)} units)
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#11151A] border border-[#1E232A]">
                    <div className="text-[10px] text-[#8B949E]">RATE AUDIT RFQS</div>
                    <div className="text-sm font-bold text-amber-400">
                      {supplierPayload.rate_audit_rfqs.length} supplier(s)
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#11151A] border border-[#1E232A]">
                    <div className="text-[10px] text-[#8B949E]">STOP-SALE / LIQUIDATE</div>
                    <div className="text-sm font-bold text-rose-400">
                      {supplierPayload.distress_stop_sales.length} alert(s)
                    </div>
                  </div>
                </div>

                <pre className="flex-1 overflow-auto p-3 rounded bg-[#0A0D10] border border-[#1E232A] text-[11px] font-mono text-[#D1D5DB]">
                  {JSON.stringify(supplierPayload, null, 2)}
                </pre>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-rose-400">
                Could not generate supplier payload. Verify FastAPI backend is reachable.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[#1E232A] pt-3 flex-shrink-0">
              <button
                onClick={copySupplierJson}
                disabled={!supplierPayload}
                className="px-3 py-1.5 rounded bg-[#161B22] hover:bg-[#1E232A] text-xs font-medium text-white border border-[#1E232A] transition flex items-center gap-1.5 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedPayload ? 'Copied!' : 'Copy JSON'}</span>
              </button>
              <button
                onClick={downloadSupplierJson}
                disabled={!supplierPayload}
                className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
