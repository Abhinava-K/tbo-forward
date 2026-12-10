import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import {
  fetchSupplierPayload,
  logoutUser,
  optimizeInventory,
  peekCachedOptimization,
  peekCachedSession,
  validateSession,
} from './api/tboApi';
import { AnalyticsView } from './components/AnalyticsView';
import { DataIngestionView } from './components/DataIngestionView';
import { DecisionRadarView } from './components/DecisionRadarView';
import { HotelDiscoveryView } from './components/HotelDiscoveryView';
import { KpiStrip } from './components/KpiStrip';
import { SupplierPayloadModal } from './components/Modals';
import { NavRail } from './components/NavRail';
import { SkuInspectorDrawer } from './components/SkuInspectorDrawer';
import { TopHeader } from './components/TopHeader';
import { SiteLoader } from './components/MetrivoMotion';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import type {
  ActiveStep,
  AllocationLineItem,
  AsyncState,
  AuthSessionResponse,
  AuthUser,
  OptimizationRequest,
  OptimizationResponse,
  SupplierIntegrationPayload,
} from './types';
import { exportPurchaseOrdersCsv } from './utils/csvExport';
import { type AppRoute, navigateTo, resolveCurrentRoute, ROUTES } from './utils/router';

const SESSION_TOKEN_KEY = 'tbo-session-token';
const ACTIVE_STEP_KEY = 'tbo-active-step';

function readInitialStep(): ActiveStep {
  if (typeof window === 'undefined') return 'radar';
  try {
    const saved = window.sessionStorage.getItem(ACTIVE_STEP_KEY);
    if (saved === 'data' || saved === 'radar' || saved === 'analytics' || saved === 'discovery') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'radar';
}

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
  season_override: 'AUTO',
};

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return window.localStorage.getItem('tbo-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [route, setRoute] = useState<AppRoute>(() => resolveCurrentRoute());
  const [authStatus, setAuthStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(SESSION_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [activeStep, setActiveStep] = useState<ActiveStep>(() => readInitialStep());
  const [params, setParams] = useState<OptimizationRequest>(DEFAULT_PARAMS);
  const [lockedLots, setLockedLots] = useState<Record<string, number>>({});
  const [customMarkups, setCustomMarkups] = useState<Record<string, number>>({});
  const [pushedHotelSkus, setPushedHotelSkus] = useState<Record<string, string>>({});
  const [reloadNonce, setReloadNonce] = useState(0);
  const handledReloadNonceRef = useRef(0);

  const [optState, setOptState] = useState<AsyncState<OptimizationResponse>>(() => {
    const cached = peekCachedOptimization({
      ...DEFAULT_PARAMS,
      locked_lots: {},
      custom_markups: {},
    });
    if (cached.data) {
      return { status: 'success', data: cached.data };
    }
    return { status: 'loading' };
  });
  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(null);
  const [supplierModalState, setSupplierModalState] =
    useState<AsyncState<SupplierIntegrationPayload> | null>(null);
  const [docAndFontsReady, setDocAndFontsReady] = useState(false);

  useEffect(() => {
    let active = true;
    let timeoutId = 0;
    const waitDoc =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            window.addEventListener('load', () => resolve(), { once: true });
          });
    const waitFonts = document.fonts?.ready ?? Promise.resolve();
    const fallbackTimeout = new Promise<void>((resolve) => {
      timeoutId = window.setTimeout(resolve, 6000);
    });
    void Promise.race([Promise.all([waitDoc, waitFonts]), fallbackTimeout]).then(() => {
      if (active) setDocAndFontsReady(true);
    });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('tbo-theme', theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [theme]);

  useEffect(() => {
    const syncRoute = () => setRoute(resolveCurrentRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(ACTIVE_STEP_KEY, activeStep);
    } catch {
      // ignore storage errors
    }
  }, [activeStep]);

  useEffect(() => {
    if (!sessionToken) {
      setCurrentUser(null);
      setAuthStatus('unauthenticated');
      return;
    }

    const cachedAuth = peekCachedSession(sessionToken);
    if (cachedAuth.data) {
      setCurrentUser(cachedAuth.data.user);
      setAuthStatus('authenticated');
      if (cachedAuth.status === 'fresh') {
        return;
      }
    } else {
      setAuthStatus('checking');
    }

    const controller = new AbortController();
    validateSession(sessionToken, controller.signal, { forceRefresh: cachedAuth.status === 'stale' })
      .then((res) => {
        if (!controller.signal.aborted) {
          setCurrentUser(res.user);
          setAuthStatus('authenticated');
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : '';
        const isTransientBackendReload =
          msg.includes('Backend unreachable') ||
          msg.includes('Failed to fetch') ||
          msg.startsWith('HTTP 5');
        if (isTransientBackendReload) {
          if (cachedAuth.data) {
            return;
          }
          // Retry once after brief delay in case uvicorn is mid-reload
          window.setTimeout(() => {
            if (!controller.signal.aborted) {
              validateSession(sessionToken, controller.signal, { forceRefresh: true })
                .then((res) => {
                  if (!controller.signal.aborted) {
                    setCurrentUser(res.user);
                    setAuthStatus('authenticated');
                  }
                })
                .catch(() => {
                  if (!controller.signal.aborted) {
                    setCurrentUser(null);
                    setAuthStatus('unauthenticated');
                  }
                });
            }
          }, 900);
          return;
        }
        try {
          window.localStorage.removeItem(SESSION_TOKEN_KEY);
        } catch {
          // ignore
        }
        setSessionToken(null);
        setCurrentUser(null);
        setAuthStatus('unauthenticated');
      });
    return () => controller.abort();
  }, [sessionToken]);

  useEffect(() => {
    if (route === 'dashboard' && authStatus === 'unauthenticated') {
      navigateTo(ROUTES.login, true);
    } else if ((route === 'login' || route === 'signup') && authStatus === 'authenticated') {
      navigateTo(ROUTES.dashboard, true);
    }
  }, [route, authStatus]);

  const handleAuthSuccess = useCallback((session: AuthSessionResponse) => {
    try {
      window.localStorage.setItem(SESSION_TOKEN_KEY, session.token);
    } catch {
      // ignore
    }
    setSessionToken(session.token);
    setCurrentUser(session.user);
    setAuthStatus('authenticated');
    navigateTo(ROUTES.dashboard);
  }, []);

  const handleLogout = useCallback(() => {
    const token = sessionToken;
    if (token) {
      void logoutUser(token).catch(() => undefined);
    }
    try {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // ignore
    }
    setSessionToken(null);
    setCurrentUser(null);
    setAuthStatus('unauthenticated');
    setOptState({ status: 'loading' });
    navigateTo(ROUTES.home);
  }, [sessionToken]);

  const effectiveRequest = useMemo<OptimizationRequest>(
    () => ({
      ...params,
      locked_lots: lockedLots,
      custom_markups: customMarkups,
    }),
    [params, lockedLots, customMarkups],
  );

  useEffect(() => {
    if (route !== 'dashboard' || authStatus !== 'authenticated') {
      return;
    }

    const forceRefresh = reloadNonce !== handledReloadNonceRef.current;
    handledReloadNonceRef.current = reloadNonce;

    const cached = !forceRefresh ? peekCachedOptimization(effectiveRequest) : { status: 'miss' as const };
    if (cached.status === 'fresh' && cached.data) {
      setOptState({ status: 'success', data: cached.data });
      return;
    }

    const controller = new AbortController();
    if (cached.status === 'stale' && cached.data) {
      setOptState({ status: 'success', data: cached.data });
      optimizeInventory(effectiveRequest, controller.signal, { forceRefresh: true })
        .then((res) => {
          if (!controller.signal.aborted) {
            setOptState({ status: 'success', data: res });
          }
        })
        .catch(() => {
          // Stale snapshot stays rendered if background refresh fails transiently
        });
      return () => controller.abort();
    }

    const timerId = window.setTimeout(() => {
      setOptState((prev) => ({
        status: 'loading',
        previous: prev.status === 'success' ? prev.data : prev.previous,
      }));

      optimizeInventory(effectiveRequest, controller.signal, { forceRefresh })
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
  }, [effectiveRequest, reloadNonce, route, authStatus]);

  const optData =
    optState.status === 'success' ? optState.data : optState.previous;

  const selectedSku = useMemo(() => {
    if (!selectedSkuId || !optData) return null;
    return optData.allocations.find((a) => a.sku_id === selectedSkuId) ?? null;
  }, [optData, selectedSkuId]);

  const lockedCount = Object.keys(lockedLots).length;
  const totalBlocks = optData?.allocations.length ?? 0;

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
    setPushedHotelSkus({});
    setSelectedSkuId(null);
    setReloadNonce((n) => n + 1);
  }, []);

  const toggleTheme = useCallback(
    () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    [],
  );

  let viewContent: ReactNode;

  if (route === 'home') {
    viewContent = (
      <LandingPage
        theme={theme}
        currentUser={currentUser}
        onToggleTheme={toggleTheme}
      />
    );
  } else if (route === 'login' || route === 'signup') {
    viewContent = (
      <AuthPage
        mode={route}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  } else if (route === 'not_found') {
    viewContent = (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 text-center text-[var(--text-hero)]">
        <p className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--accent-text)]">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">Page not found</h1>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">
          Use one of the valid workspace routes below.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={ROUTES.home}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(ROUTES.home);
            }}
            className="rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
          >
            Home (/)
          </a>
          <a
            href={currentUser ? ROUTES.dashboard : ROUTES.login}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(currentUser ? ROUTES.dashboard : ROUTES.login);
            }}
            className="rounded-[6px] bg-[var(--accent-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)]"
          >
            {currentUser ? 'Dashboard (/dashboard)' : 'Sign In (/login)'}
          </a>
        </div>
      </div>
    );
  } else if (authStatus !== 'authenticated') {
    viewContent = (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-xs text-[var(--text-muted)]">
        Validating workspace session...
      </div>
    );
  } else {
    viewContent = (
      <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-hero)] md:h-screen md:flex-row md:overflow-hidden">
      <NavRail
        activeStep={activeStep}
        totalBlocks={totalBlocks}
        onSelectStep={setActiveStep}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col md:overflow-y-auto">
        <TopHeader
          activeStep={activeStep}
          isComputing={optState.status === 'loading'}
          lockedCount={lockedCount}
          hasData={Boolean(optData)}
          theme={theme}
          currentUser={currentUser}
          onToggleTheme={toggleTheme}
          onUnlockAll={() => setLockedLots({})}
          onExportCsv={() => {
            if (optData) {
              exportPurchaseOrdersCsv(optData.allocations, lockedLots);
            }
          }}
          onOpenDiscovery={() => setActiveStep('discovery')}
          onOpenSupplierModal={handleOpenSupplierModal}
          onLogout={handleLogout}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:p-6">
          {optState.status === 'error' && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{optState.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-[6px] border border-red-400/30 bg-red-500/20 px-2.5 py-1 font-medium text-red-100 hover:bg-red-500/30"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry Solver</span>
              </button>
            </div>
          )}

          {!optData && optState.status === 'loading' && (
            <div className="rounded-[8px] border border-white/[0.08] bg-[#0F0F12] p-8 text-center text-xs text-zinc-400">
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

              {activeStep === 'discovery' && (
                <HotelDiscoveryView
                  defaultSeason={params.season_override ?? 'AUTO'}
                  pushedHotelSkus={pushedHotelSkus}
                  activeHotelNames={optData.allocations.map((a) => a.name)}
                  onHotelPushed={(candidateId, skuId) => {
                    setPushedHotelSkus((prev) => ({ ...prev, [candidateId]: skuId }));
                    setReloadNonce((n) => n + 1);
                  }}
                  onProceedToRadar={() => setActiveStep('radar')}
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
          seasonOverride={params.season_override ?? 'AUTO'}
          onClose={() => setSelectedSkuId(null)}
          onToggleLock={handleToggleLock}
          onUpdateMarkup={handleUpdateMarkup}
          onFeedbackSubmitted={() => setReloadNonce((n) => n + 1)}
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

  const isAppReady =
    docAndFontsReady &&
    authStatus !== 'checking' &&
    (route !== 'dashboard' ||
      authStatus !== 'authenticated' ||
      optState.status !== 'loading' ||
      optData !== undefined);

  return (
    <>
      {route === 'home' && (
        <SiteLoader brand="TBO Forward" duration={3.0} ready={isAppReady} />
      )}
      {viewContent}
    </>
  );
}

export default App;
