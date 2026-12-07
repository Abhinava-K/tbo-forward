import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Globe,
  Layers,
  Lock,
  Menu,
  Moon,
  Plane,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Sun,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import type { AuthUser } from '../../types';
import { ROUTES, navigateTo } from '../../utils/router';
import {
  AnimatedMetricValue,
  BinaryScrambleText,
  BlurFadeText,
  ChannelFlowCanvas,
  CountUpMetric,
  HeroTiltStage,
  ScrollStatement,
  SectionEyebrow,
  SectionFooterStrip,
  TerrainFigure,
  WordRevealHeading,
  usePreloaderReleased,
} from '../MetrivoMotion';
import {
  CUSTOMER_RECEIPTS,
  DASHBOARD_TABS,
  MANIFESTO_KPIS,
  WORKFLOW_STEPS,
} from './LandingData';

interface NavAndHeroProps {
  theme: 'dark' | 'light';
  currentUser: AuthUser | null;
  onToggleTheme: () => void;
  primaryHref: string;
  primaryLabel: string;
}

/* -------------------------------------------------------------------------- */
/* 1. Floating Pill Navbar + Mobile Drawer                                    */
/* -------------------------------------------------------------------------- */

export function FloatingNavbar({
  theme,
  currentUser,
  onToggleTheme,
  primaryHref,
  primaryLabel,
}: NavAndHeroProps) {
  const loaderReleased = usePreloaderReleased();
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const navLinks = [
    { label: 'Board', href: '#queue' },
    { label: 'How It Works', href: '#workflow' },
    { label: 'Capabilities', href: '#features' },
    { label: 'FAQ', href: '#faq' },
  ];

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 sm:top-4 sm:px-4">
      <div
        className={`pointer-events-auto flex w-full max-w-[1220px] items-center justify-between gap-4 rounded-[16px] border border-[var(--border-main)] bg-[var(--bg-panel)] py-2 pr-2 pl-[18px] shadow-sm transition-opacity duration-300 ${loaderReleased ? 'opacity-100' : 'opacity-0'
          }`}
      >
        <a
          href={ROUTES.home}
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            navigateTo(ROUTES.home);
          }}
          className="flex shrink-0 items-center gap-[10px]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--text-hero)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-[22px] w-[22px] shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="4.5" r="2.5" />
            <circle cx="4.5" cy="12" r="2.5" />
            <circle cx="19.5" cy="12" r="2.5" />
            <circle cx="12" cy="19.5" r="2.5" />
            <path d="m10.2 6.3-3.9 3.9M7 12h10m-3.2 5.7 3.9-3.9" />
          </svg>
          <span className="text-[16px] font-medium leading-[1.4em] tracking-[-0.01em] text-[var(--text-hero)]">
            TBO Forward
          </span>
        </a>

        <nav className="hidden items-center gap-[28px] text-[14px] font-medium tracking-[-0.01em] text-[var(--text-muted)] md:flex">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="py-2 transition-colors hover:text-[var(--text-hero)]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="btn-tactile inline-flex h-[44px] items-center gap-1.5 rounded-[10px] border border-[var(--border-main)] bg-[var(--bg-subtle)] px-3 text-[13px] font-medium text-[var(--text-body)] hover:bg-[var(--bg-hover)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            )}
            <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>

          {!currentUser && (
            <a
              href={ROUTES.login}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(ROUTES.login);
              }}
              className="btn-tactile hidden h-[44px] items-center rounded-[10px] px-3 text-[14px] font-medium tracking-[-0.01em] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-hero)] sm:inline-flex"
            >
              Sign in
            </a>
          )}

          <a
            href={primaryHref}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(primaryHref);
            }}
            className="btn-tactile hidden h-[44px] items-center rounded-[10px] bg-[var(--accent-solid)] px-[18px] text-[15px] font-medium leading-none tracking-[-0.01em] text-[var(--accent-solid-fg)] hover:bg-[var(--accent-solid-hover)] sm:inline-flex"
          >
            <span>{primaryLabel}</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[var(--border-main)] bg-[var(--bg-subtle)] text-[var(--text-hero)] md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer below pill (< 768px) */}
      {mobileOpen && (
        <div
          style={{ width: 'min(1080px, calc(100vw - 24px))' }}
          className="pointer-events-auto fixed top-[76px] left-1/2 z-40 -translate-x-1/2 overscroll-contain rounded-[16px] border border-[var(--border-main)] bg-[var(--bg-panel)] p-4 shadow-lg md:hidden"
        >
          <nav className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-[10px] px-3 py-2.5 text-[14px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-card-subtle)]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border-light)] pt-3">
            {!currentUser && (
              <a
                href={ROUTES.login}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileOpen(false);
                  navigateTo(ROUTES.login);
                }}
                className="flex h-[42px] items-center justify-center rounded-[10px] border border-[var(--border-light)] text-[14px] font-medium text-[var(--ink-primary)]"
              >
                Sign in
              </a>
            )}
            <a
              href={primaryHref}
              onClick={(e) => {
                e.preventDefault();
                setMobileOpen(false);
                navigateTo(primaryHref);
              }}
              className="flex h-[42px] items-center justify-center rounded-[10px] bg-[var(--bg-forest)] text-[14px] font-medium text-white dark:bg-[var(--accent-mint)] dark:text-[#09271A]"
            >
              {primaryLabel}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Dark Forest Hero Section (#09271A, rounded-b-[32px])                    */
/* -------------------------------------------------------------------------- */

export function HeroSection({
  theme,
  currentUser,
  primaryHref,
  primaryLabel,
}: Omit<NavAndHeroProps, 'onToggleTheme'>) {
  const loaderReleased = usePreloaderReleased();

  const heroGradient =
    theme === 'dark'
      ? 'radial-gradient(120% 90% at 50% 0%, #102A20 0%, #0B1612 48%, #09090B 100%)'
      : 'radial-gradient(120% 90% at 50% 0%, #1C4E39 0%, #10372A 45%, #0A281E 100%)';

  return (
    <section
      className="relative flex min-h-[104dvh] flex-col justify-between overflow-hidden rounded-b-[28px] pt-[164px] pb-0 sm:pt-[188px] lg:h-[106vh] lg:min-h-[920px] lg:rounded-b-[40px] lg:pt-[220px]"
      style={{ background: heroGradient }}
    >
      <div className="relative z-10 mx-auto flex w-full max-w-[1200px] flex-col items-center gap-[24px] px-5 text-center sm:gap-[28px] sm:px-8">
        <div className="flex flex-col items-center gap-[16px]">
          <WordRevealHeading text="Allotments, untangled." as="h1" waitForLoader={true} />
          <p
            className={`max-w-[600px] text-[16px] font-normal leading-[1.55em] tracking-[-0.01em] text-[#CFEEDD]/85 sm:text-[17px] ${loaderReleased ? 'metrivo-fade-up' : 'opacity-0'
              }`}
            style={loaderReleased ? { animationDelay: '0.17s' } : undefined}
          >
            Stochastic allotment &amp; pricing engines that lock the right hotel rooms and undercut
            retail until every season sells through.
          </p>
        </div>

        <div
          className={`flex flex-col items-center justify-center gap-[10px] sm:flex-row sm:gap-[12px] ${loaderReleased ? 'metrivo-fade-up' : 'opacity-0'
            }`}
          style={loaderReleased ? { animationDelay: '0.23s' } : undefined}
        >
          <a
            href={primaryHref}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(primaryHref);
            }}
            className="btn-tactile inline-flex h-[52px] items-center justify-center rounded-[12px] bg-white px-[22px] text-[15px] font-medium leading-none tracking-[-0.01em] text-[#10372A] shadow-sm hover:bg-white/90"
          >
            <span>{currentUser ? 'Open Procurement Desk' : primaryLabel}</span>
          </a>
          <a
            href={currentUser ? ROUTES.dashboard : ROUTES.login}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(currentUser ? ROUTES.dashboard : ROUTES.login);
            }}
            className="btn-tactile inline-flex h-[52px] items-center justify-center rounded-[12px] border border-white/20 bg-white/[0.06] px-[22px] text-[15px] font-medium leading-none tracking-[-0.01em] text-white hover:bg-white/[0.12]"
          >
            <span>{currentUser ? `Signed in as ${currentUser.full_name}` : 'Sign in to workspace'}</span>
          </a>
        </div>

        <div
          className={`flex flex-wrap items-center justify-center gap-[14px] text-[13px] font-medium tracking-[-0.005em] text-[#CFEEDD]/75 ${loaderReleased ? 'metrivo-fade-up' : 'opacity-0'
            }`}
          style={loaderReleased ? { animationDelay: '0.29s' } : undefined}
        >
          <div className="relative h-[32px] w-[124px]">
            {['AM', 'RK', 'SP', 'JD', 'TB'].map((initials, idx) => (
              <span
                key={initials}
                style={{ left: `${idx * 23}px` }}
                className="absolute top-0 flex h-[32px] w-[32px] items-center justify-center rounded-full border-2 border-[#10372A] bg-[#1D543D] font-mono text-[10px] font-semibold text-[#CFEEDD]"
              >
                {initials}
              </span>
            ))}
          </div>
          <span>Trusted by 340+ travel ops teams</span>
          <span className="hidden h-[22px] w-px bg-white/20 sm:inline-block" />
          <span className="inline-flex items-center gap-[2px] text-[#CFEEDD]/75">
            <Star className="h-[15px] w-[15px]" />
            <Star className="h-[15px] w-[15px]" />
            <Star className="h-[15px] w-[15px]" />
            <Star className="h-[15px] w-[15px]" />
            <Star className="h-[15px] w-[15px]" />
            <span className="ml-2">4.9 Partner Rating</span>
          </span>
        </div>
      </div>

      {/* Full-Bleed Edge-to-Edge Canvas Bézier Channel Flow */}
      <div className="mt-4 w-full lg:mt-auto">
        <ChannelFlowCanvas />
        {/* Empty extension spacer so green background extends past the fold while ChannelFlow stays higher */}
        <div aria-hidden="true" className="h-[68px] w-full shrink-0 sm:h-[88px]" />
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Scroll-Linked 3D Tilted Interactive Dashboard (Bezel + Live Tween)      */
/* -------------------------------------------------------------------------- */

const DESK_AVATARS = [
  { initials: 'AM', bg: '#10372A' },
  { initials: 'RK', bg: '#1D543D' },
  { initials: 'SP', bg: '#2F8F62' },
] as const;

export function TiltedDashboardSection({ primaryHref }: { primaryHref: string }) {
  const [activeTabIdx, setActiveTabIdx] = useState<number>(0);
  const [displayedTabIdx, setDisplayedTabIdx] = useState<number>(0);
  const [isExitingCards, setIsExitingCards] = useState<boolean>(false);
  const [autoCycle, setAutoCycle] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'Board' | 'List' | 'Timeline'>('Board');
  const [indicatorStyle, setIndicatorStyle] = useState<{ top: number; height: number }>({
    top: 0,
    height: 36,
  });

  const tabNavRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resumeTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  // Auto-cycle every 3400ms unless paused by user
  useEffect(() => {
    if (!autoCycle) return;
    const timer = window.setInterval(() => {
      setActiveTabIdx((prev) => (prev + 1) % DASHBOARD_TABS.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [autoCycle]);

  // Coordinate 160ms Kanban exit -> staggered enter cascade on tab change
  useEffect(() => {
    if (activeTabIdx === displayedTabIdx) return;
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplayedTabIdx(activeTabIdx);
      setIsExitingCards(false);
      return;
    }

    setIsExitingCards(true);
    exitTimerRef.current = window.setTimeout(() => {
      setDisplayedTabIdx(activeTabIdx);
      setIsExitingCards(false);
    }, 160);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, [activeTabIdx, displayedTabIdx]);

  // Measure active tab button for spring-sliding sidebar pill indicator
  useEffect(() => {
    const updatePill = () => {
      const btn = tabBtnRefs.current[activeTabIdx];
      const nav = tabNavRef.current;
      if (!btn || !nav) return;
      setIndicatorStyle({
        top: btn.offsetTop,
        height: btn.offsetHeight,
      });
    };
    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeTabIdx]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const currentTab = DASHBOARD_TABS[activeTabIdx] ?? DASHBOARD_TABS[0];
  const boardTab = DASHBOARD_TABS[displayedTabIdx] ?? DASHBOARD_TABS[0];

  const handleSelectTab = (idx: number) => {
    setActiveTabIdx(idx);
    setAutoCycle(false);
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setAutoCycle(true);
    }, 8000);
  };

  return (
    <section
      id="queue"
      className="bg-[var(--bg-white)] px-6 pt-[96px] pb-[64px] sm:px-10 sm:pt-[118px]"
    >
      <div className="mx-auto max-w-[1320px]">
        <div className="mx-auto flex max-w-[700px] flex-col items-center gap-4 text-center">
          <SectionEyebrow
            label="Your queue"
            icon={<Layers className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading text="One calm board for every allotment." as="h2" />
          <p className="max-w-[560px] text-[15.5px] font-normal leading-[1.55] tracking-[-0.01em] text-[var(--ink-secondary)] sm:text-[16.5px]">
            Candidate hotel blocks, charter seats, and parity alerts flow in continuously. Filter
            by corridor cohort to watch MILP allocations re-balance live.
          </p>
        </div>

        <div className="mt-12 sm:mt-14">
          <HeroTiltStage>
            {/* 10px Sage-Tinted Outer Hardware Bezel matching reference image */}
            <div className="rounded-[26px] border border-[rgba(14,32,24,0.08)] bg-[#E8ECE8] p-[10px] shadow-[0_24px_60px_-15px_rgba(9,39,26,0.08)] dark:border-white/10 dark:bg-[#181B19]">
              {/* Fixed-Height Inner App Shell (constant height across all tabs & view modes) */}
              <div className="grid grid-cols-1 overflow-hidden rounded-[18px] border border-[rgba(14,32,24,0.06)] bg-[var(--bg-card-surface)] dark:border-white/8 min-[900px]:h-[676px] min-[900px]:grid-cols-[224px_minmax(0,1fr)]">
                {/* Left Sidebar (224px, no bottom-left dark box) */}
                <aside className="flex flex-col border-b border-[rgba(14,32,24,0.07)] bg-[#F4F6F3] px-3 py-4 dark:border-white/8 dark:bg-[var(--bg-card-subtle)] min-[900px]:border-r min-[900px]:border-b-0">
                  <div>
                    {/* Workspace Switcher */}
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-[8px] bg-[#0C2B1D] text-[#8AE3AC] dark:bg-[#8FD3AE] dark:text-[#0A281E]">
                          <Layers className="h-4 w-4" />
                        </span>
                        <span className="text-[14px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]">
                          TBO Forward
                        </span>
                      </div>
                      <ChevronDown className="h-[14px] w-[14px] text-[#6E7B75]" />
                    </div>

                    <p className="mt-[24px] px-[10px] text-[11.5px] font-medium text-[#7B8781]">
                      Corridors
                    </p>

                    {/* 6 Sidebar Tabs with Spring-Gliding Active Pill */}
                    <div
                      ref={tabNavRef}
                      className="relative mt-[6px] flex gap-1 overflow-x-auto pb-1 min-[900px]:flex-col min-[900px]:gap-[3px] min-[900px]:overflow-visible min-[900px]:pb-0"
                    >
                      {/* Sliding Active Indicator (Desktop vertical) */}
                      <span
                        aria-hidden="true"
                        style={{
                          transform: `translateY(${indicatorStyle.top}px)`,
                          height: `${indicatorStyle.height}px`,
                          transition:
                            'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), height 220ms ease',
                        }}
                        className="pointer-events-none absolute right-0 left-0 z-0 hidden rounded-[10px] border border-[#DDE4DD] bg-[var(--bg-card-surface)] shadow-[0_1px_2px_rgba(9,39,26,0.04)] dark:border-white/10 min-[900px]:block"
                      />

                      {DASHBOARD_TABS.map((tab, idx) => {
                        const active = idx === activeTabIdx;
                        return (
                          <button
                            key={tab.id}
                            ref={(el) => {
                              tabBtnRefs.current[idx] = el;
                            }}
                            type="button"
                            onClick={() => handleSelectTab(idx)}
                            className={`relative z-10 flex shrink-0 items-center justify-between gap-2 rounded-[10px] px-[11px] py-[9px] text-left text-[13.5px] transition-colors ${active
                              ? 'bg-[var(--bg-card-surface)] font-medium text-[var(--ink-primary)] ring-1 ring-[#DDE4DD] min-[900px]:bg-transparent min-[900px]:ring-0'
                              : 'text-[#4E5B55] hover:text-[var(--ink-primary)] dark:text-[var(--ink-secondary)]'
                              }`}
                          >
                            <span className="truncate">{tab.label}</span>
                            <span
                              className={`font-mono text-[12px] tabular-nums transition-colors ${active
                                ? 'font-medium text-[#0D5232] dark:text-[#8FD3AE]'
                                : 'text-[#6E7B75]'
                                }`}
                            >
                              {tab.items.length}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </aside>

                {/* Main Panel (flex-col h-full for constant demo frame height) */}
                <div className="flex h-full flex-col px-5 pt-5 pb-6 sm:px-7">
                  {/* Top Bar: Search + Avatars + Primary CTA */}
                  <div className="flex flex-wrap items-center gap-3.5">
                    <div className="flex h-[38px] min-w-[200px] flex-1 items-center justify-between rounded-[10px] border border-[#DFE5DF] bg-[var(--bg-card-surface)] pr-2.5 pl-3.5 dark:border-white/10">
                      <div className="flex items-center gap-2 text-[13px] text-[#7B8781]">
                        <Search className="h-[14px] w-[14px] text-[#8B9791]" />
                        <span>Search corridors, properties, rules...</span>
                      </div>
                      <span className="rounded-[6px] border border-[#E2E7E2] bg-[#F4F5F3] px-1.5 py-0.5 font-mono text-[11px] text-[#6E7B75] dark:border-white/10 dark:bg-white/5">
                        ⌘K
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="hidden items-center sm:flex">
                        {DESK_AVATARS.map((av, idx) => (
                          <span
                            key={av.initials}
                            style={{ backgroundColor: av.bg }}
                            className={`flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-[var(--bg-card-surface)] font-mono text-[10px] font-semibold text-[#CFEEDD] ${idx > 0 ? '-ml-2' : ''
                              }`}
                          >
                            {av.initials}
                          </span>
                        ))}
                      </div>
                      <a
                        href={primaryHref}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateTo(primaryHref);
                        }}
                        className="inline-flex h-[38px] items-center rounded-[10px] bg-[#0C2B1D] px-[16px] text-[13px] font-medium text-white transition-colors hover:bg-[#194D36] hover:text-white dark:bg-[#8FD3AE] dark:text-[#0A281E] dark:hover:bg-[#A6DFC0] dark:hover:text-[#0A281E]"
                      >
                        + New allotment
                      </a>
                    </div>
                  </div>

                  {/* Greeting & View Switcher Row */}
                  <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h3 className="text-[21px] font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                        Good morning, Contracting Desk
                      </h3>
                      <p className="mt-[3px] text-[13.5px] text-[#66736D] dark:text-[var(--ink-secondary)]">
                        <BlurFadeText contentKey={currentTab.id}>
                          {currentTab.items.length} active blocks in {currentTab.label} · Comp-set
                          bounds verified.
                        </BlurFadeText>
                      </p>
                    </div>

                    <div className="inline-flex gap-[2px] rounded-[10px] border border-[#E4E9E4] bg-[#F4F5F2] p-[3px] dark:border-white/10 dark:bg-[var(--bg-card-subtle)]">
                      {(['Board', 'List', 'Timeline'] as const).map((mode) => {
                        const selected = viewMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setViewMode(mode)}
                            className={`rounded-[7px] px-3 py-[5px] text-[12.5px] font-medium transition-all ${selected
                              ? 'bg-[var(--bg-card-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(9,39,26,0.06)]'
                              : 'text-[#66736D] hover:text-[var(--ink-primary)] dark:text-[var(--ink-muted)]'
                              }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4-Column KPI Row — Numbers Tween Live Without Blur; Deltas Blur-Fade */}
                  <div className="mt-4 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                    {currentTab.kpis.map((kpi, idx) => {
                      const isAlert =
                        kpi.delta.toLowerCase().includes('spike') ||
                        kpi.delta.toLowerCase().includes('risk');
                      return (
                        <div
                          key={`kpi-slot-${idx}`}
                          className="rounded-[12px] border border-[#E2E7E2] bg-[var(--bg-card-surface)] px-4 py-3.5 dark:border-white/10"
                        >
                          <p className="text-[12px] text-[#6B7872] dark:text-[var(--ink-muted)]">
                            <BlurFadeText contentKey={`${currentTab.id}-lbl-${idx}`}>
                              {kpi.label}
                            </BlurFadeText>
                          </p>
                          <div className="mt-2 flex items-baseline gap-2">
                            <AnimatedMetricValue
                              value={kpi.value}
                              className="text-[25px] font-medium leading-none tracking-[-0.025em] text-[var(--ink-primary)]"
                            />
                            <BlurFadeText
                              contentKey={`${currentTab.id}-dlt-${idx}`}
                              className={`truncate text-[12px] font-medium ${isAlert
                                ? 'text-[#9E1C16] dark:text-rose-300'
                                : 'text-[#0D5232] dark:text-[#8FD3AE]'
                                }`}
                            >
                              {kpi.delta}
                            </BlurFadeText>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Main Body (flex-1 fixed-height container for Board / List / Timeline) */}
                  <div className="mt-4 flex-1 overflow-hidden">
                    {viewMode === 'Board' ? (
                      <div className="grid h-full grid-cols-1 gap-3.5 md:grid-cols-3">
                        {(
                          [
                            ['queued', 'Staged Quotes', '#47D18C', 'mint'],
                            ['review', 'Rate Audit Required', '#F26C4F', 'alert'],
                            ['locked', 'Locked Supplier PO', '#0E2018', 'neutral'],
                          ] as const
                        ).map(([colKey, colTitle, dotHex, badgeTone], colIdx) => {
                          const cards = boardTab.items.filter((item) => item.column === colKey);
                          const headerCount = currentTab.items.filter(
                            (item) => item.column === colKey
                          ).length;

                          const badgeClass =
                            badgeTone === 'mint'
                              ? 'bg-[#E3F6EB] text-[#0D5232] dark:bg-[var(--accent-mint-soft)] dark:text-[#8FD3AE]'
                              : badgeTone === 'alert'
                                ? 'bg-[#FDECE8] text-[#9E1C16] dark:bg-rose-500/15 dark:text-rose-300'
                                : 'bg-[#EEF0ED] text-[#35433C] dark:bg-white/10 dark:text-[var(--ink-secondary)]';

                          return (
                            <div
                              key={colKey}
                              className="flex h-full min-h-[320px] flex-col rounded-[14px] bg-[#F4F5F2] p-3.5 dark:bg-[var(--bg-card-subtle)]"
                            >
                              <div className="mb-3 flex items-center justify-between px-0.5">
                                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-primary)]">
                                  <span
                                    className={`h-[6px] w-[6px] rounded-full ${colKey === 'locked' ? 'dark:bg-white' : ''
                                      }`}
                                    style={{ backgroundColor: dotHex }}
                                  />
                                  {colTitle}
                                </span>
                                <AnimatedMetricValue
                                  value={String(headerCount)}
                                  className="text-[12px] text-[#7B8781]"
                                />
                              </div>

                              <div className="space-y-2.5 overflow-y-auto pr-0.5">
                                {cards.map((card, cardIdx) => {
                                  const av = DESK_AVATARS[(cardIdx + colIdx) % DESK_AVATARS.length];
                                  return (
                                    <div
                                      key={`${boardTab.id}-${card.code}`}
                                      title={card.meta}
                                      style={
                                        isExitingCards
                                          ? undefined
                                          : {
                                            animationDelay: `${cardIdx * 85 + colIdx * 35}ms`,
                                          }
                                      }
                                      className={`rounded-[11px] border border-[rgba(14,32,24,0.08)] bg-[var(--bg-card-surface)] px-[14px] py-[12px] shadow-[0_1px_2px_rgba(9,39,26,0.03)] dark:border-white/10 ${isExitingCards
                                        ? 'metrivo-kanban-card-out'
                                        : 'metrivo-kanban-card-in'
                                        }`}
                                    >
                                      <p className="mb-[10px] truncate text-[13px] font-medium text-[var(--ink-primary)]">
                                        {card.title}
                                      </p>
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                          <span
                                            className={`rounded-[6px] px-[8px] py-[3px] text-[11px] font-semibold tabular-nums ${badgeClass}`}
                                          >
                                            {card.rate}
                                          </span>
                                          <span className="truncate font-mono text-[11px] text-[#7B8781]">
                                            {card.code}
                                          </span>
                                        </div>
                                        <span
                                          style={{ backgroundColor: av.bg }}
                                          className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full font-mono text-[8px] font-semibold text-[#CFEEDD]"
                                        >
                                          {av.initials}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : viewMode === 'List' ? (
                      <div className="h-full overflow-y-auto rounded-[14px] border border-[#E2E7E2] bg-[#F4F5F2] dark:border-white/10 dark:bg-[var(--bg-card-subtle)]">
                        <div className="divide-y divide-[#E6EBE6] dark:divide-white/8">
                          {boardTab.items.map((item, idx) => (
                            <div
                              key={`${boardTab.id}-list-${item.code}`}
                              style={{ animationDelay: `${idx * 55}ms` }}
                              className="metrivo-kanban-card-in flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-card-surface)] px-4 py-3 text-[13px]"
                            >
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-[11.5px] text-[#7B8781]">
                                  {item.code}
                                </span>
                                <span className="font-medium text-[var(--ink-primary)]">
                                  {item.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[12px] text-[var(--ink-secondary)]">
                                  {item.meta}
                                </span>
                                <span className="rounded-[6px] bg-[#E3F6EB] px-2.5 py-[3px] font-mono text-[11.5px] font-semibold text-[#0D5232] tabular-nums">
                                  {item.rate}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-full flex-col justify-start gap-3 overflow-y-auto rounded-[14px] bg-[#F4F5F2] p-4 dark:bg-[var(--bg-card-subtle)]">
                        {boardTab.items.slice(0, 5).map((item, idx) => (
                          <div
                            key={`${boardTab.id}-tl-${item.code}`}
                            style={{ animationDelay: `${idx * 65}ms` }}
                            className="metrivo-kanban-card-in flex items-center gap-4 rounded-[10px] border border-[#E2E7E2] bg-[var(--bg-card-surface)] px-4 py-3 dark:border-white/10"
                          >
                            <span className="w-[88px] shrink-0 font-mono text-[11.5px] text-[#7B8781]">
                              {item.code}
                            </span>
                            <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[#E8ECE8] dark:bg-white/10">
                              <span
                                style={{
                                  width: `${55 + ((idx * 17) % 38)}%`,
                                  marginLeft: `${(idx * 9) % 22}%`,
                                }}
                                className="block h-full rounded-full bg-[#1D9E63]"
                              />
                            </div>
                            <span className="font-mono text-[11.5px] font-semibold text-[#0D5232] tabular-nums dark:text-[#8FD3AE]">
                              {item.rate}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </HeroTiltStage>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Counter-Scrolling Dual-Row Alternating Stack Marquee                    */
/* -------------------------------------------------------------------------- */

const MARQUEE_ROW_ONE = [
  { kind: 'icon', title: 'Hotel Contracting', icon: Building2 },
  { kind: 'dots', id: 'd1' },
  { kind: 'icon', title: 'Air Charters', icon: Plane },
  { kind: 'dots', id: 'd2' },
  { kind: 'icon', title: 'Comp-Set Parity', icon: Activity },
  { kind: 'dots', id: 'd3' },
  { kind: 'icon', title: 'MILP Allocation', icon: Cpu },
  { kind: 'dots', id: 'd4' },
  { kind: 'icon', title: 'Capital Cap Guard', icon: Lock },
  { kind: 'dots', id: 'd5' },
  { kind: 'icon', title: 'Global Corridors', icon: Globe },
  { kind: 'dots', id: 'd6' },
] as const;

const MARQUEE_ROW_TWO = [
  { kind: 'dots', id: 'd7' },
  { kind: 'icon', title: 'Undercut Rules', icon: TrendingDown },
  { kind: 'dots', id: 'd8' },
  { kind: 'icon', title: 'Persona Learning', icon: Sparkles },
  { kind: 'dots', id: 'd9' },
  { kind: 'icon', title: 'PO Dispatch', icon: Zap },
  { kind: 'dots', id: 'd10' },
  { kind: 'icon', title: 'FX Tolerance', icon: Sliders },
  { kind: 'dots', id: 'd11' },
  { kind: 'icon', title: 'Parity Verified', icon: ShieldCheck },
  { kind: 'dots', id: 'd12' },
  { kind: 'icon', title: 'Release Windows', icon: Clock },
] as const;

function DotMatrixTile() {
  return (
    <div
      aria-hidden="true"
      className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[16px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)]"
    >
      <div className="grid grid-cols-3 gap-[6px]">
        {Array.from({ length: 9 }).map((_, idx) => (
          <span
            key={idx}
            className="h-[3.5px] w-[3.5px] rounded-full bg-[var(--ink-muted)] opacity-35"
          />
        ))}
      </div>
    </div>
  );
}

export function MarqueeSection() {
  return (
    <section className="overflow-hidden bg-[var(--bg-white)] py-[56px]">
      <div className="mx-auto max-w-[1240px] px-6 text-center sm:px-10">
        <p className="text-[12.5px] font-medium tracking-[-0.005em] text-[var(--ink-muted)]">
          Connected across supplier net sheets, GDS cabins, retail crawlers &amp; agent desks
        </p>
      </div>

      <div className="metrivo-marquee-mask mt-6 flex flex-col gap-4">
        <div className="metrivo-marquee-track-left">
          {[0, 1].map((half) => (
            <div key={`left-half-${half}`} className="flex shrink-0 gap-4 pr-4">
              {[...MARQUEE_ROW_ONE, ...MARQUEE_ROW_ONE].map((tile, idx) => {
                if (tile.kind === 'dots') {
                  return <DotMatrixTile key={`r1-${half}-${tile.id}-${idx}`} />;
                }
                const Icon = tile.icon;
                return (
                  <div
                    key={`r1-${half}-${tile.title}-${idx}`}
                    title={tile.title}
                    className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[16px] bg-[var(--accent-emerald)] text-white shadow-[0_6px_18px_rgba(47,143,98,0.18)]"
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.75} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="metrivo-marquee-track-right">
          {[0, 1].map((half) => (
            <div key={`right-half-${half}`} className="flex shrink-0 gap-4 pr-4">
              {[...MARQUEE_ROW_TWO, ...MARQUEE_ROW_TWO].map((tile, idx) => {
                if (tile.kind === 'dots') {
                  return <DotMatrixTile key={`r2-${half}-${tile.id}-${idx}`} />;
                }
                const Icon = tile.icon;
                return (
                  <div
                    key={`r2-${half}-${tile.title}-${idx}`}
                    title={tile.title}
                    className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-[16px] bg-[var(--accent-emerald)] text-white shadow-[0_6px_18px_rgba(47,143,98,0.18)]"
                  >
                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.75} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Scroll-Revealed Manifesto Statement + 24-Bar Tick-Meter KPI Strip       */
/* -------------------------------------------------------------------------- */

const KPI_TAGS = ['Net Margin', 'Noise Scrubbed', 'Agent Advantage', 'Solver Latency'] as const;

export function StatementKpisSection() {
  return (
    <section className="border-b border-[var(--border-light)] bg-[var(--bg-white)] px-6 py-[96px] sm:px-10 lg:py-[124px]">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-14">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.42fr_0.58fr] lg:items-center">
          <ScrollStatement
            segments={[
              { type: 'text', text: 'Every unsold room locks working capital,' },
              {
                type: 'icon',
                label: 'Hotel Allotment Blocks',
                icon: <Building2 className="h-[46%] w-[46%]" strokeWidth={2} />,
              },
              { type: 'text', text: 'raw look-to-book traffic inflates risk, and' },
              {
                type: 'icon',
                label: 'Dynamic Undercut Floor',
                icon: <TrendingDown className="h-[46%] w-[46%]" strokeWidth={2} />,
              },
              {
                type: 'text',
                text: 'overpriced quotes send travel advisors straight to competing retail.',
              },
            ]}
          />

          {/* Shift right / widen left text by tuning `lg:grid-cols-[1.42fr_0.58fr]` and `lg:translate-x-6` */}
          <div className="flex items-center justify-center lg:translate-x-6 lg:justify-end">
            {/* Adjust `intensity` (0.0 - 1.5) to control bar ripple spread & height */}
            <TerrainFigure play={true} intensity={0.7} />
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border-light)] border-t border-[var(--border-light)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          {MANIFESTO_KPIS.map((stat, idx) => (
            <div
              key={stat.label}
              className="pt-7 pr-6 pb-2 sm:pl-6 sm:first:pl-0 lg:pt-8"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-medium tracking-[0.04em] text-[var(--ink-muted)] uppercase">
                  0{idx + 1} · {KPI_TAGS[idx]}
                </span>
                <span className="h-[6px] w-[6px] rounded-full bg-[var(--accent-emerald)]" />
              </div>

              <p className="mt-4 font-mono text-[36px] font-medium leading-none tracking-[-0.03em] text-[var(--ink-primary)] tabular-nums sm:text-[40px]">
                <CountUpMetric value={stat.metric} />
              </p>
              <p className="mt-2.5 text-[14px] leading-[1.55] tracking-[-0.005em] text-[var(--ink-secondary)]">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Pinned 3-Step Story ("How It Works" — 280vh Scroll-Scrubbed Track)      */
/* -------------------------------------------------------------------------- */

const STEP_VISUAL_META = [
  {
    stageLabel: 'Step 01 · Live Market Filtering',
    headline: 'Separate real buyers from bot clicks',
    subline: 'Taj Exotica Goa · Peak Festive Corridor',
    channel: 'Market Parity Check · Live',
    actor: 'Rate Watch',
    role: 'Retail Benchmark',
    badge: 'Active',
    gradient: 'linear-gradient(155deg, #10372A 0%, #164434 55%, #0B271D 100%)',
  },
  {
    stageLabel: 'Step 02 · Safe Block & Undercut Pricing',
    headline: 'Price every block below public OTAs',
    subline: '499 Rooms Sized Within Budget Cap',
    channel: 'Agent Pricing · Verified',
    actor: 'Allotment Desk',
    role: 'Retail Undercut',
    badge: 'Locked',
    gradient: 'linear-gradient(155deg, #0D2F23 0%, #184D3A 55%, #0E2F23 100%)',
  },
  {
    stageLabel: 'Step 03 · Closed-Loop Seasonal Learning',
    headline: 'Turn past sales into smarter forecasts',
    subline: '18 Partner Hotels · Automatic Re-Weighting',
    channel: 'Seasonal Feedback · Synced',
    actor: 'Portfolio Sync',
    role: 'Demand Learning',
    badge: 'Synced',
    gradient: 'linear-gradient(155deg, #0A281E 0%, #154234 55%, #0C2B1D 100%)',
  },
] as const;

export function PinnedWorkflowSection() {
  const trackRef = useRef<HTMLElement | null>(null);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [localProgress, setLocalProgress] = useState<number>(0.18);

  useEffect(() => {
    let rafId = 0;

    const updateFromScroll = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track || window.innerWidth < 1024) return;

      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, rect.height - window.innerHeight);
      const rawProgress = Math.max(0, Math.min(0.9999, -rect.top / scrollable));
      const nextStep = Math.min(2, Math.floor(rawProgress * 3));
      const sliceProgress = Math.max(0, Math.min(1, (rawProgress - nextStep / 3) * 3));

      setActiveStep((prev) => (prev === nextStep ? prev : nextStep));
      setLocalProgress(sliceProgress);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateFromScroll);
    };

    updateFromScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleJumpToStep = (stepIdx: number) => {
    const track = trackRef.current;
    if (!track || window.innerWidth < 1024) {
      setActiveStep(stepIdx);
      setLocalProgress(1);
      return;
    }

    const rect = track.getBoundingClientRect();
    const scrollable = Math.max(1, rect.height - window.innerHeight);
    const targetY = window.scrollY + rect.top + (stepIdx / 3 + 0.02) * scrollable;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const currentStep = WORKFLOW_STEPS[activeStep] ?? WORKFLOW_STEPS[0];
  const currentMeta = STEP_VISUAL_META[activeStep] ?? STEP_VISUAL_META[0];

  return (
    <section
      ref={trackRef}
      id="workflow"
      className="relative border-b border-[var(--border-light)] bg-[var(--bg-alabaster)] lg:h-[280vh]"
    >
      <div className="mx-auto max-w-[1240px] px-6 py-[72px] sm:px-10 lg:sticky lg:top-[84px] lg:pt-[48px] lg:pb-[64px]">
        {/* Split Editorial Header */}
        <div className="mb-[44px] flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div>
            <SectionEyebrow
              label="How it works"
              icon={<Zap className="h-[11px] w-[11px]" strokeWidth={2.2} />}
            />
            <WordRevealHeading
              text="From supplier feed to profitable sell-through."
              as="h2"
              className="mt-3 max-w-[640px] text-[clamp(2rem,3.2vw,2.75rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)] text-balance"
            />
          </div>
          <p className="max-w-[260px] text-[13.5px] leading-[1.45] text-[#66736D] dark:text-[var(--ink-secondary)]">
            Three auditable stages replace spreadsheet guesswork as you scroll through each phase.
          </p>
        </div>

        {/* Two-Column Stage: 330px Expandable Rail + 1fr Editorial Stage */}
        <div className="grid grid-cols-1 items-stretch gap-9 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* Left Column: 3-Step Expandable Rail */}
          <div className="flex flex-col gap-2">
            {WORKFLOW_STEPS.map((step, idx) => {
              const isActive = idx === activeStep;
              const showTopSeparator = !isActive && idx > 0 && idx !== activeStep + 1;

              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => handleJumpToStep(idx)}
                  className={`group rounded-[16px] text-left transition-all duration-300 ${isActive
                    ? 'border border-[rgba(14,32,24,0.08)] bg-[var(--bg-card-surface)] px-[22px] pt-[22px] pb-[24px] shadow-[0_6px_24px_rgba(9,39,26,0.045)] dark:border-white/10'
                    : `border border-transparent bg-transparent px-5 py-4 ${showTopSeparator
                      ? 'border-t-[rgba(14,32,24,0.08)] dark:border-t-white/10'
                      : ''
                    }`
                    }`}
                >
                  <span
                    className={`block font-mono text-[11px] tabular-nums transition-colors ${isActive
                      ? 'text-[#6B7872] dark:text-[var(--ink-secondary)]'
                      : 'text-[#8C9791]'
                      }`}
                  >
                    {step.num}
                  </span>

                  <h3
                    className={`mt-1.5 font-medium transition-colors ${isActive
                      ? 'text-[17px] leading-[1.3] text-[var(--ink-primary)]'
                      : 'text-[16px] leading-[1.32] text-[#5F6D66] group-hover:text-[#2A3A32] dark:text-[var(--ink-muted)] dark:group-hover:text-[var(--ink-primary)]'
                      }`}
                  >
                    {step.title}
                  </h3>

                  {/* Smooth CSS Grid Expandable Body + Pill + Scroll-Scrubbed Bar */}
                  <div
                    className={`grid transition-all duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${isActive ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                  >
                    <div className="overflow-hidden">
                      <p className="mt-[10px] text-[13.5px] leading-[1.5] text-[#5B6862] dark:text-[var(--ink-secondary)]">
                        {step.shortDesc}
                      </p>

                      <span className="mt-[14px] inline-block rounded-[6px] bg-[#E3F6EB] px-[10px] py-[4px] font-mono text-[11px] font-semibold text-[#0D5232] tabular-nums dark:bg-[var(--accent-mint-soft)] dark:text-[var(--accent-mint)]">
                        {step.duration} turnaround
                      </span>

                      <div className="mt-4 h-[2px] w-full overflow-hidden rounded-full bg-[rgba(14,32,24,0.08)] dark:bg-white/10">
                        <div
                          style={{
                            transform: `scaleX(${isActive ? localProgress : 0})`,
                            transformOrigin: 'left center',
                          }}
                          className="h-full w-full bg-[#1D9E63] transition-transform duration-75 ease-out"
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Sleek Image-Ready Stage + Floating Notification Card */}
          <div className="relative min-h-[465px] overflow-hidden rounded-[20px] border border-[rgba(14,32,24,0.08)] bg-[#E3E6E2] dark:border-white/10 dark:bg-[#141418]">
            {WORKFLOW_STEPS.map((step, idx) => {
              const active = idx === activeStep;
              const meta = STEP_VISUAL_META[idx] ?? STEP_VISUAL_META[0];
              return (
                <div
                  key={step.num}
                  style={{
                    background: meta.gradient,
                    opacity: active ? 1 : 0,
                    transform: active ? 'scale(1)' : 'scale(1.035)',
                    transition:
                      'opacity 500ms cubic-bezier(0.22, 1, 0.36, 1), transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                  aria-hidden={!active}
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 pb-[164px] text-white sm:p-7 sm:pb-[168px]"
                >
                  {/* Subtle Topographic Visual Backdrop */}
                  <svg
                    viewBox="0 0 640 440"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
                    aria-hidden="true"
                  >
                    <path
                      d="M -20 320 Q 180 205 360 240 T 680 115"
                      fill="none"
                      stroke="#8FD3AE"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M -20 375 Q 210 255 390 290 T 680 170"
                      fill="none"
                      stroke="#8FD3AE"
                      strokeWidth="1"
                    />
                    <circle cx="540" cy="96" r="128" fill="none" stroke="#8FD3AE" strokeWidth="0.9" />
                  </svg>

                  {/* Top Stage Header */}
                  <div className="relative z-10 flex items-center justify-between border-b border-white/12 pb-3.5">
                    <span className="text-[12.5px] font-medium tracking-[-0.005em] text-[#CFEEDD]">
                      {meta.stageLabel}
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-mono text-[11px] text-white/90 tabular-nums">
                      {step.duration}
                    </span>
                  </div>

                  {/* Clean Storytelling Product Card */}
                  <div className="relative z-10 mt-5 rounded-[16px] border border-white/14 bg-white/[0.07] p-5 backdrop-blur-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h4 className="text-[18px] font-medium tracking-[-0.015em] text-white">
                          {meta.headline}
                        </h4>
                        <p className="mt-0.5 text-[12.5px] text-[#CFEEDD]/75">{meta.subline}</p>
                      </div>
                      {idx === 1 && (
                        <span className="rounded-full bg-[#8FD3AE] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0A281E] tabular-nums">
                          $263 vs $280 OTA
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {step.telemetryRows.map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-col justify-between rounded-[11px] border border-white/10 bg-black/22 p-3.5"
                        >
                          <span className="text-[11.5px] leading-[1.35] text-white/75">
                            {row.label}
                          </span>
                          <span
                            className={`mt-2.5 font-mono text-[14px] font-medium tabular-nums ${
                              row.tone === 'emerald' ? 'text-[#8FD3AE]' : 'text-white'
                            }`}
                          >
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Anchored Bottom-Left Floating White Notification Card */}
            <div className="absolute bottom-5 left-5 z-10 w-[min(390px,calc(100%-40px))] rounded-[14px] border border-[#E2E7E2] bg-[var(--bg-card-surface)] px-4 py-3.5 shadow-[0_14px_36px_rgba(9,39,26,0.18)] dark:border-white/10">
              <div key={activeStep} className="metrivo-toast-swap">
                <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[#EEF1EE] pb-[9px] dark:border-white/10">
                  <div className="flex items-center gap-1.5">
                    <span className="h-[6px] w-[6px] rounded-full bg-[#1D9E63]" />
                    <span className="text-[11.5px] font-medium text-[#526059] dark:text-[var(--ink-secondary)]">
                      {currentMeta.channel}
                    </span>
                  </div>
                  <span className="rounded-[5px] bg-[#E3F6EB] px-2 py-0.5 text-[10.5px] font-semibold text-[#0D5232]">
                    {currentMeta.badge}
                  </span>
                </div>

                <div className="flex items-start gap-[11px]">
                  <span
                    className={`flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] ${activeStep === 1
                      ? 'bg-[#0C2B1D] text-[#8AE3AC]'
                      : 'bg-[#E3F6EB] text-[#0D5232]'
                      }`}
                  >
                    <Check className="h-4 w-4" strokeWidth={2.3} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-baseline">
                      <span className="text-[13px] font-medium text-[var(--ink-primary)]">
                        {currentMeta.actor}
                      </span>
                      <span className="ml-1.5 text-[12px] text-[#7B8781]">
                        {currentMeta.role}
                      </span>
                    </div>
                    <p className="mt-[3px] text-[12.5px] leading-[1.45] text-[#25352D] dark:text-[var(--ink-secondary)]">
                      {currentStep.toastTitle} — {currentStep.toastDetail}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Asymmetric Bento Grid Features + SectionFooterStrip                     */
/* -------------------------------------------------------------------------- */

export function BentoFeaturesSection({ primaryHref }: { primaryHref: string }) {
  const [decisionState, setDecisionState] = useState<'committed' | 'audit'>('committed');

  return (
    <section
      id="features"
      className="border-b border-[var(--border-light)] bg-[var(--bg-white)] px-6 py-[96px] sm:px-10 lg:py-[128px]"
    >
      <div className="mx-auto max-w-[1240px]">
        <div className="max-w-[660px] space-y-4">
          <SectionEyebrow
            label="Features"
            icon={<Cpu className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Every supply discipline under one roof."
            as="h2"
          />
          <p className="text-[15.5px] leading-[1.55] text-[var(--ink-secondary)]">
            Engineered to prevent capital lockup, isolate crawler noise, and maintain strict retail
            undercuts across thousands of global properties.
          </p>
        </div>

        {/* Row 1: col-span-8 Light Featured + col-span-4 Dark Forest Card */}
        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-[22px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6 sm:p-8 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-[440px]">
                <span className="font-mono text-[11px] font-medium text-[var(--accent-emerald)]">
                  CONSTRAINT-FIRST OPTIMIZER
                </span>
                <h3 className="mt-2 text-[24px] font-medium leading-[1.2] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
                  Untangle supplier sheets into bounded, margin-positive blocks.
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.55] text-[var(--ink-secondary)]">
                  Ingests fragmented hotelier Excel rates and extracts only allotments that pass
                  look-to-book quality checks and retail undercut ceilings.
                </p>
              </div>

              <a
                href={primaryHref}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(primaryHref);
                }}
                className="inline-flex h-[42px] items-center gap-2 rounded-[10px] bg-[var(--bg-forest)] px-5 text-[13.5px] font-medium text-white transition-transform hover:opacity-95 active:scale-[0.98] dark:bg-[var(--accent-mint)] dark:text-[#09271A]"
              >
                <span>Inspect Solver</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* Clean Extracted Chips + Signal SVG */}
            <div className="mt-8 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-light)] pt-6">
              {[
                'OTA Retail Cap: -8.4%',
                'L2B Threshold <= 38x',
                'Release Cutoff T-14d',
                'Persona: Festive Family',
              ].map((tag) => (
                <span
                  key={tag}
                  className="rounded-[9px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] px-3 py-1.5 font-mono text-[11.5px] text-[var(--ink-primary)] tabular-nums"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Dark Forest Card (col-span-4) */}
          <div className="flex flex-col justify-between rounded-[22px] bg-[#10372A] p-6 text-white sm:p-7 lg:col-span-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-medium text-[#8FD3AE]">
                PARITY MONITOR
              </span>
              <span className="h-2 w-2 rounded-full bg-[#8FD3AE]" />
            </div>

            {/* Dot-Matrix & Mint Polyline Graphic */}
            <div className="my-6 rounded-[14px] border border-white/10 bg-[#17483A] p-4">
              <svg viewBox="0 0 260 88" className="h-[88px] w-full" aria-hidden="true">
                <polyline
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.5"
                  strokeDasharray="3 4"
                  points="8,24 62,22 118,30 174,18 252,20"
                />
                <polyline
                  fill="none"
                  stroke="#8FD3AE"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points="8,58 62,48 118,54 174,38 252,44"
                />
                <circle cx="252" cy="44" r="4" fill="#8FD3AE" />
              </svg>
              <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] text-white/65 tabular-nums">
                <span>OTA Floor</span>
                <span className="text-[#8FD3AE]">Agent Sell -8.4%</span>
              </div>
            </div>

            <div className="border-t border-white/12 pt-4">
              <BinaryScrambleText
                text="LIVE PARITY SHIELD · 0 BREACHES"
                className="text-[11px] font-medium tracking-[0.04em] text-[#8FD3AE]"
              />
            </div>
          </div>
        </div>

        {/* Row 2: 3-Col Feature Bento Cards */}
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Card 3: Deterministic Rule Snippet */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Hard floor &amp; margin rules
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">
                Contract bounds guarantee every quoted room beats public OTA retail.
              </p>
            </div>
            <pre className="mt-5 overflow-x-auto rounded-[12px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] p-3.5 font-mono text-[11.5px] leading-[1.6] text-[var(--ink-primary)] tabular-nums">
              {`max_sell   = retail_avg * 0.94\nmin_margin = 0.16 * buy_rate\nif l2b_ratio > 85: hold_audit()`}
            </pre>
          </div>

          {/* Card 4: Stacked Micro-Notifications */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Auto release escalation
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">
                Track T-14d cutoff alerts and supplier counter-bids automatically.
              </p>
            </div>
            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between rounded-[11px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] px-3.5 py-2.5 text-[12px]">
                <span className="text-[var(--ink-secondary)]">
                  <strong className="font-mono text-[var(--ink-primary)]">Day 1</strong> · Goa
                  OTA flash drop flagged
                </span>
              </div>
              <div className="flex items-center justify-between rounded-[11px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] px-3.5 py-2.5 text-[12px]">
                <span className="text-[var(--ink-primary)]">
                  <strong className="font-mono">Day 2</strong> · Undercut repriced -$14
                </span>
                <span className="rounded-full bg-[var(--accent-mint-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-emerald)]">
                  Verified
                </span>
              </div>
            </div>
          </div>

          {/* Card 5: Live Interactive Decision Toggle */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Human-in-the-loop signoff
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">
                Commit clean blocks or route outlier net sheets straight to audit.
              </p>
            </div>
            <div className="mt-5 rounded-[12px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] p-3.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                <span>DXB-HTL-01 · 294 rms</span>
                <span className="text-[var(--accent-emerald)]">
                  {decisionState === 'committed' ? 'PO Staged' : 'Hold · Audit'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionState('committed')}
                  className={`rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors ${decisionState === 'committed'
                    ? 'bg-[#10372A] text-white dark:bg-[#8FD3AE] dark:text-[#0A281E]'
                    : 'bg-[var(--bg-card-subtle)] text-[var(--ink-secondary)]'
                    }`}
                >
                  Commit PO
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionState('audit')}
                  className={`rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors ${decisionState === 'audit'
                    ? 'bg-[#10372A] text-white dark:bg-[#8FD3AE] dark:text-[#0A281E]'
                    : 'bg-[var(--bg-card-subtle)] text-[var(--ink-secondary)]'
                    }`}
                >
                  Hold Rate
                </button>
              </div>
            </div>
          </div>
        </div>

        <SectionFooterStrip
          label="Open live optimization desk"
          href={primaryHref}
          onClick={() => navigateTo(primaryHref)}
        />
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Sticky-Stacking Customer / Partner Receipts                             */
/* -------------------------------------------------------------------------- */

export function StickyReceiptsSection({ primaryHref }: { primaryHref: string }) {
  const stackRef = useRef<HTMLDivElement | null>(null);
  const [scales, setScales] = useState<number[]>(() =>
    CUSTOMER_RECEIPTS.map(() => 1)
  );

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    const OFFSET = 32;
    const SHRINK = 0.04;

    const updateStack = () => {
      rafId = 0;
      const root = stackRef.current;
      if (!root) return;

      if (window.innerWidth < 1024) {
        setScales((prev) => (prev.every((s) => s === 1) ? prev : CUSTOMER_RECEIPTS.map(() => 1)));
        return;
      }

      const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-stack-card]'));
      const tops = cards.map((el) => el.getBoundingClientRect().top);

      const nextScales = cards.map((_, idx) => {
        if (idx >= cards.length - 1) return 1;
        let covered = 0;
        const currTop = tops[idx];
        for (let next = idx + 1; next < cards.length; next++) {
          const diff = tops[next] - currTop;
          const stepGap = OFFSET * (next - idx);
          if (diff <= stepGap + 140) {
            const p = Math.max(0, Math.min(1, (stepGap + 140 - diff) / 140));
            covered += p;
          }
        }
        return Number(Math.max(0.86, 1 - covered * SHRINK).toFixed(4));
      });

      setScales((prev) => {
        if (prev.length === nextScales.length && prev.every((v, i) => v === nextScales[i])) {
          return prev;
        }
        return nextScales;
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateStack);
      }
    };

    updateStack();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section
      id="customers"
      className="border-b border-[var(--border-light)] bg-[var(--bg-alabaster)] px-6 py-[96px] sm:px-10 lg:py-[128px]"
    >
      <div className="mx-auto max-w-[1240px]">
        <div className="max-w-[660px] space-y-4">
          <SectionEyebrow
            label="Customers"
            icon={<ShieldCheck className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Real receipts from high-volume wholesale desks."
            as="h2"
          />
        </div>

        {/* Sticky Stacking Horizontal Cards with Metrivo Fanned Scale-Down */}
        <div ref={stackRef} className="mt-12 space-y-6">
          {CUSTOMER_RECEIPTS.map((receipt, idx) => (
            <article
              key={receipt.id}
              data-stack-card
              style={{
                transform: `scale(${scales[idx] ?? 1})`,
                transformOrigin: '50% 0%',
                transition: 'transform 120ms linear',
              }}
              className={`rounded-[22px] border border-[var(--border-soft)] bg-[var(--bg-card-surface)] p-6 shadow-[0_14px_40px_rgba(16,55,42,0.06)] sm:p-7 lg:sticky ${receipt.topOffsetClass}`}
            >
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                {/* Left Visual Corridor Tile */}
                <div className="flex flex-col justify-between rounded-[14px] bg-[#10372A] p-5 text-white lg:col-span-3 lg:h-full">
                  <span className="font-mono text-[10.5px] font-medium tracking-[0.04em] text-[#8FD3AE]">
                    {receipt.corridorCode}
                  </span>
                  <div className="my-5 space-y-2">
                    {receipt.metricsPreview.map((m) => (
                      <div
                        key={m.k}
                        className="flex items-center justify-between border-b border-white/10 pb-1.5 text-[11.5px]"
                      >
                        <span className="text-white/65">{m.k}</span>
                        <span className="font-mono font-medium text-white tabular-nums">
                          {m.v}
                        </span>
                      </div>
                    ))}
                  </div>
                  <span className="font-mono text-[10.5px] text-[#8FD3AE]/85">
                    Settled Telemetry ✓
                  </span>
                </div>

                {/* Center Quote & Contracting Attribution */}
                <div className="space-y-4 lg:col-span-5">
                  <span className="inline-block rounded-full bg-[var(--accent-mint-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-emerald)]">
                    {receipt.regionTag}
                  </span>
                  <blockquote className="text-[18px] font-medium leading-[1.38] tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[20px]">
                    {receipt.quote}
                  </blockquote>
                  <div className="pt-1">
                    <p className="text-[13.5px] font-medium text-[var(--ink-primary)]">
                      {receipt.author}
                    </p>
                    <p className="text-[12.5px] text-[var(--ink-muted)]">{receipt.role}</p>
                  </div>
                </div>

                {/* Right Receipt Before -> After Metrics */}
                <div className="flex flex-col justify-between border-t border-[var(--border-light)] pt-5 lg:col-span-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
                  <span className="font-mono text-[11px] font-medium text-[var(--ink-muted)]">
                    {receipt.beforeLabel}
                  </span>

                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="font-mono text-[16px] text-[var(--ink-muted)] line-through tabular-nums">
                      {receipt.beforeValue}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                    <span className="font-mono text-[32px] font-medium leading-none tracking-[-0.03em] text-[var(--ink-primary)] tabular-nums sm:text-[36px]">
                      <CountUpMetric value={receipt.afterValue} />
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[var(--border-light)] pt-3">
                    <span className="text-[12px] text-[var(--ink-secondary)]">
                      Seasonal Net Impact
                    </span>
                    <span className="rounded-full bg-[var(--accent-mint-soft)] px-2.5 py-0.5 font-mono text-[12px] font-semibold text-[var(--accent-emerald)] tabular-nums">
                      {receipt.totalImpact}
                    </span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <SectionFooterStrip
          label="Simulate your contracting corridor"
          href={primaryHref}
          onClick={() => navigateTo(primaryHref)}
        />
      </div>
    </section>
  );
}
