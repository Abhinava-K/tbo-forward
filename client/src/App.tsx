import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { fetchSupplierPayload, optimizeInventory } from './api/tboApi';
import { AnalyticsView } from './components/AnalyticsView';
import { DataIngestionView } from './components/DataIngestionView';
import { DecisionRadarView } from './components/DecisionRadarView';
import { KpiStrip } from './components/KpiStrip';
import { DataLineageModal, SupplierPayloadModal } from './components/Modals';
import { NavRail } from './components/NavRail';
import { SkuInspectorDrawer } from './components/SkuInspectorDrawer';
import { TopHeader } from './components/TopHeader';
import type {
  ActiveStep,
  AllocationLineItem,
  AsyncState,
  OptimizationRequest,
  OptimizationResponse,
  SupplierIntegrationPayload,
} from './types';
import { exportPurchaseOrdersCsv } from './utils/csvExport';

const DEFAULT_PARAMS: OptimizationRequest = {
  budget: 500000,
  risk_aversion: 0.35,
  max_destination_concentration: 0.3,
  max_period_concentration: 0.45,
  cancellation_shock: 0,
  supplier_cost_shock: 0,
  asset_filter: null,
  travel_period_filter: null,
  enforce_min_lots: true,
  couple_corridors: true,
};

export function App() {
  const [activeStep, setActiveStep] = useState<ActiveStep>('radar');
  const [params, setParams] = useState<OptimizationRequest>(DEFAULT_PARAMS);
  const [lockedLots, setLockedLots] = useState<Record<string, number>>({});
  const [customMarkups, setCustomMarkups] = useState<Record<string, number>>({});
  const [reloadNonce, setReloadNonce] = useState(0);

  const [optState, setOptState] = useState<AsyncState<OptimizationResponse>>({
    status: 'loading',
  });
  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(null);
  const [showLineageModal, setShowLineageModal] = useState(false);
  const [supplierModalState, setSupplierModalState] =
    useState<AsyncState<SupplierIntegrationPayload> | null>(null);

  const effectiveRequest = useMemo<OptimizationRequest>(
    () => ({
      ...params,
      locked_lots: lockedLots,
      custom_markups: customMarkups,
    }),
    [params, lockedLots, customMarkups],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      setOptState((prev) => ({
        status: 'loading',
        previous: prev.status === 'success' ? prev.data : prev.previous,
      }));

      optimizeInventory(effectiveRequest, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setOptState({ status: 'success', data: res });
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setOptState((prev) => ({
            status: 'error',
            message:
              err instanceof Error ? err.message : 'Unable to reach optimization engine.',
            previous: prev.status === 'success' ? prev.data : prev.previous,
          }));
        });
    }, 150);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [effectiveRequest, reloadNonce]);

  const optData =
    optState.status === 'success' ? optState.data : optState.previous;

  const selectedSku = useMemo(() => {
    if (!selectedSkuId || !optData) return null;
    return optData.allocations.find((a) => a.sku_id === selectedSkuId) ?? null;
  }, [optData, selectedSkuId]);

  const lockedCount = Object.keys(lockedLots).length;

  const handleApplyPreset = useCallback((preset: 'base' | 'surge' | 'stress') => {
    if (preset === 'base') {
      setParams((prev) => ({
        ...prev,
        budget: 500000,
        risk_aversion: 0.35,
        cancellation_shock: 0,
        supplier_cost_shock: 0,
      }));
    } else if (preset === 'surge') {
      setParams((prev) => ({
        ...prev,
        budget: 750000,
        risk_aversion: 0.25,
        cancellation_shock: 0,
        supplier_cost_shock: 0,
      }));
    } else {
      setParams((prev) => ({
        ...prev,
        budget: 400000,
        risk_aversion: 0.55,
        cancellation_shock: 0.1,
        supplier_cost_shock: 0.05,
      }));
    }
  }, []);

  const handleToggleLock = useCallback((sku: AllocationLineItem) => {
    setLockedLots((prev) => {
      if (sku.sku_id in prev) {
        const next = { ...prev };
        delete next[sku.sku_id];
        return next;
      }
      const lotUnits =
        sku.recommended_units > 0 ? sku.recommended_units : sku.min_lot_size;
      return { ...prev, [sku.sku_id]: lotUnits };
    });
  }, []);

  const handleUpdateMarkup = useCallback(
    (skuId: string, markup: number | undefined) => {
      setCustomMarkups((prev) => {
        if (markup === undefined) {
          const next = { ...prev };
          delete next[skuId];
          return next;
        }
        return { ...prev, [skuId]: markup };
      });
    },
    [],
  );

  const handleOpenSupplierModal = useCallback(() => {
    setSupplierModalState({ status: 'loading' });
    fetchSupplierPayload(effectiveRequest)
      .then((payload) => {
        setSupplierModalState({ status: 'success', data: payload });
      })
      .catch((err) => {
        setSupplierModalState({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Failed to assemble supplier dispatch payload.',
        });
      });
  }, [effectiveRequest]);

  const handleDatasetChanged = useCallback(() => {
    setLockedLots({});
    setCustomMarkups({});
    setSelectedSkuId(null);
    setReloadNonce((n) => n + 1);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#EDEDED] md:flex-row">
      <NavRail
        activeStep={activeStep}
        datasetName={optData?.dataset_name ?? 'Loading portfolio...'}
        lockedCount={lockedCount}
        onSelectStep={setActiveStep}
        onOpenLineage={() => setShowLineageModal(true)}
        onOpenSupplierModal={handleOpenSupplierModal}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          activeStep={activeStep}
          datasetName={optData?.dataset_name ?? 'Active Portfolio'}
          isComputing={optState.status === 'loading'}
          lockedCount={lockedCount}
          hasData={Boolean(optData)}
          onUnlockAll={() => setLockedLots({})}
          onApplyPreset={handleApplyPreset}
          onExportCsv={() => {
            if (optData) {
              exportPurchaseOrdersCsv(optData.allocations, lockedLots);
            }
          }}
          onOpenLineage={() => setShowLineageModal(true)}
          onOpenSupplierModal={handleOpenSupplierModal}
          params={params}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:p-6">
          {optState.status === 'error' && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{optState.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded border border-red-400/30 bg-red-500/20 px-2.5 py-1 font-medium text-red-100 hover:bg-red-500/30"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry Solver</span>
              </button>
            </div>
          )}

          {!optData && optState.status === 'loading' && (
            <div className="rounded-lg border border-white/[0.08] bg-[#0F0F12] p-8 text-center text-xs text-zinc-400">
              Initializing Stochastic MILP & Tobit Engine...
            </div>
          )}

          {optData && (
            <>
              <KpiStrip data={optData} />

              {activeStep === 'data' && (
                <DataIngestionView
                  data={optData}
                  onDatasetChanged={handleDatasetChanged}
                  onProceedToRadar={() => setActiveStep('radar')}
                />
              )}

              {activeStep === 'radar' && (
                <DecisionRadarView
                  data={optData}
                  params={params}
                  lockedLots={lockedLots}
                  selectedSkuId={selectedSkuId}
                  onUpdateParams={setParams}
                  onSelectSku={setSelectedSkuId}
                  onToggleLock={handleToggleLock}
                />
              )}

              {activeStep === 'analytics' && (
                <AnalyticsView
                  data={optData}
                  maxDestinationCap={params.max_destination_concentration}
                  onSelectSku={setSelectedSkuId}
                />
              )}
            </>
          )}
        </main>
      </div>

      {selectedSku && (
        <SkuInspectorDrawer
          sku={selectedSku}
          isLocked={selectedSku.sku_id in lockedLots}
          customMarkup={customMarkups[selectedSku.sku_id]}
          cancellationShock={params.cancellation_shock}
          onClose={() => setSelectedSkuId(null)}
          onToggleLock={handleToggleLock}
          onUpdateMarkup={handleUpdateMarkup}
        />
      )}

      {showLineageModal && (
        <DataLineageModal
          datasetName={optData?.dataset_name ?? 'Active Portfolio'}
          skuCount={optData?.allocations.length ?? 0}
          onClose={() => setShowLineageModal(false)}
        />
      )}

      {supplierModalState && (
        <SupplierPayloadModal
          state={supplierModalState}
          onClose={() => setSupplierModalState(null)}
        />
      )}
    </div>
  );
}

export default App;
