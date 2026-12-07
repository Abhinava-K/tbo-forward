import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

// Module-level StrictMode-safe tracking across React 19 development double-mount.
let loaderOriginTs: number | null = null;
let loaderCompletedThisLoad = false;

const LOADER_RELEASE_EVENT = 'tbo:loader-released';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function hasLoaderCompleted(): boolean {
  return loaderCompletedThisLoad;
}

/** Subscribes to preloader exit so navbar and hero choreography start right on reveal. */
export function usePreloaderReleased(): boolean {
  const [released, setReleased] = useState<boolean>(
    () => loaderCompletedThisLoad || prefersReducedMotion()
  );

  useEffect(() => {
    if (loaderCompletedThisLoad || prefersReducedMotion()) {
      return;
    }
    const handleRelease = () => setReleased(true);
    window.addEventListener(LOADER_RELEASE_EVENT, handleRelease);
    return () => window.removeEventListener(LOADER_RELEASE_EVENT, handleRelease);
  }, []);

  return released;
}

function dispatchLoaderRelease(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOADER_RELEASE_EVENT));
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Preloader Curtain — max(3.0s, actual load time), 50vh hairline, split   */
/* -------------------------------------------------------------------------- */

interface SiteLoaderProps {
  brand?: string;
  background?: string;
  accent?: string;
  textColor?: string;
  duration?: number;
  ready?: boolean;
}

export function SiteLoader({
  brand = 'TBO Forward',
  background = '#0A281E',
  accent = '#8FD3AE',
  textColor = '#FFFFFF',
  duration = 3.0,
  ready = true,
}: SiteLoaderProps) {
  const [phase, setPhase] = useState<'loading' | 'hold' | 'exit' | 'gone'>(() =>
    loaderCompletedThisLoad || prefersReducedMotion() ? 'gone' : 'loading'
  );
  const [progress, setProgress] = useState<number>(() =>
    loaderCompletedThisLoad || prefersReducedMotion() ? 100 : 0
  );
  const [titleNaturalWidth, setTitleNaturalWidth] = useState<number>(280);

  const measureRef = useRef<HTMLSpanElement | null>(null);
  const readyRef = useRef<boolean>(ready);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (measureRef.current) {
        const measured = measureRef.current.getBoundingClientRect().width;
        if (measured > 40) {
          setTitleNaturalWidth(Math.ceil(measured));
        }
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [brand]);

  // Prevent background page scroll only while blocking curtain is mounted on top
  useEffect(() => {
    if (phase === 'gone' || phase === 'exit') return;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevOverflow;
    };
  }, [phase]);

  useEffect(() => {
    if (loaderCompletedThisLoad || prefersReducedMotion()) {
      loaderCompletedThisLoad = true;
      dispatchLoaderRelease();
      return;
    }

    if (loaderOriginTs === null) {
      loaderOriginTs = performance.now();
    }

    const minDurationMs = Math.max(3.0, duration) * 1000;
    const holdMs = 260;
    const exitDurationMs = 800;

    let rafId = 0;
    let holdTimer: number | null = null;
    let exitTimer: number | null = null;
    let settled = false;

    const finishLoading = () => {
      if (settled) return;
      settled = true;
      setProgress(100);
      setPhase('hold');

      holdTimer = window.setTimeout(() => {
        setPhase('exit');
        dispatchLoaderRelease();
        exitTimer = window.setTimeout(() => {
          loaderCompletedThisLoad = true;
          setPhase('gone');
        }, exitDurationMs);
      }, holdMs);
    };

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - (loaderOriginTs ?? now));
      const rawRatio = Math.max(0, Math.min(1, elapsed / minDurationMs));

      if (rawRatio < 1) {
        // Smooth 0% -> 100% (or 98% if still waiting on async ready) without jumps
        const ceiling = readyRef.current ? 100 : 98;
        const eased = 1 - Math.pow(1 - rawRatio, 2.15);
        setProgress(Math.max(0, Math.min(ceiling, eased * ceiling)));
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (!readyRef.current) {
        const overtimeSec = Math.max(0, (elapsed - minDurationMs) / 1000);
        const asymptotic = 98 + 1.8 * (1 - Math.exp(-overtimeSec * 1.1));
        setProgress(Math.min(99.8, asymptotic));
        rafId = requestAnimationFrame(tick);
        return;
      }

      finishLoading();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (holdTimer !== null) window.clearTimeout(holdTimer);
      if (exitTimer !== null) window.clearTimeout(exitTimer);
    };
  }, [duration]);

  if (phase === 'gone') return null;

  // Center-start (0..22%) -> Logo glides left & Title glides right -> Center-aligned lockup by 80%
  const rawSlide = progress <= 22 ? 0 : Math.min(1, (progress - 22) / 58);
  const slideRatio = 1 - Math.pow(1 - rawSlide, 3);
  const logoScale = 1.2 - 0.2 * slideRatio;
  const gapPx = 14 * slideRatio;
  const titleBoxWidth = slideRatio * (titleNaturalWidth + gapPx);
  const titleOpacity = progress <= 25 ? 0 : Math.min(1, (progress - 25) / 28);
  const titleOffsetX = (1 - slideRatio) * -18;
  const isFadingInner = phase === 'hold' || phase === 'exit';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${brand}`}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 100,
        backgroundColor: background,
        clipPath: phase === 'exit' ? 'inset(0 0 100% 0)' : 'inset(0 0 0% 0)',
        transition: 'clip-path 800ms cubic-bezier(0.76, 0, 0.24, 1)',
      }}
      className="select-none overflow-hidden"
    >
      {/* Hidden span to measure exact rendered title width so lockup is centered at 80% */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible fixed -top-96 left-0 whitespace-nowrap text-[38px] font-medium tracking-[-0.04em] sm:text-[52px]"
      >
        {brand}
      </span>

      {/* Exact 50vh full-viewport 2px mint horizontal hairline matching homepage/ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 bg-[#8FD3AE]/20"
        style={{
          height: '2px',
          opacity: isFadingInner ? 0 : 1,
          transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div
          className="h-full w-full"
          style={{
            backgroundColor: accent,
            transform: `scaleX(${Math.max(0.005, progress / 100)})`,
            transformOrigin: 'left center',
          }}
        />
      </div>

      {/* Above 50vh hairline: Centered emblem -> split slide lockup */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-1/2 flex justify-center pb-[26px]"
        style={{
          opacity: isFadingInner ? 0 : 1,
          transform: isFadingInner ? 'translateY(-24px)' : 'translateY(0)',
          transition:
            'opacity 450ms cubic-bezier(0.22, 1, 0.36, 1), transform 550ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="flex items-center justify-center">
          <div
            style={{
              backgroundColor: accent,
              color: background,
              transform: `scale(${logoScale})`,
            }}
            className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full shadow-[0_0_28px_rgba(143,211,174,0.28)] sm:h-[64px] sm:w-[64px]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-[28px] w-[28px] sm:h-[32px] sm:w-[32px]"
              aria-hidden="true"
            >
              <circle cx="12" cy="5" r="2.3" />
              <circle cx="5" cy="12" r="2.3" />
              <circle cx="19" cy="12" r="2.3" />
              <circle cx="12" cy="19" r="2.3" />
              <path d="M10.2 6.8 6.8 10.2M7.3 12h9.4M13.8 17.2l3.4-3.4" />
            </svg>
          </div>

          <div
            style={{
              width: `${titleBoxWidth}px`,
              overflow: 'hidden',
            }}
            className="shrink-0"
          >
            <span
              style={{
                color: textColor,
                opacity: titleOpacity,
                transform: `translateX(${titleOffsetX}px)`,
                paddingLeft: `${gapPx}px`,
              }}
              className="inline-block whitespace-nowrap text-[38px] font-medium leading-none tracking-[-0.04em] sm:text-[52px]"
            >
              {brand}
            </span>
          </div>
        </div>
      </div>

      {/* Directly below 50vh hairline: Monospace tabular percentage readout */}
      <div
        className="pointer-events-none fixed inset-x-0 top-1/2 flex justify-center pt-[16px]"
        style={{
          opacity: isFadingInner ? 0 : 1,
          transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <span
          style={{ color: accent }}
          className="font-mono text-[14px] font-medium tracking-[0.04em] tabular-nums"
        >
          {Math.round(progress)}%
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. BinaryScrambleText — Signature 0/1 decode on viewport entry (450ms)     */
/* -------------------------------------------------------------------------- */

interface BinaryScrambleTextProps {
  text: string;
  className?: string;
  waitForLoader?: boolean;
  delayMs?: number;
}

export function BinaryScrambleText({
  text,
  className = '',
  waitForLoader = false,
  delayMs = 0,
}: BinaryScrambleTextProps) {
  const elRef = useRef<HTMLSpanElement | null>(null);
  const loaderReleased = usePreloaderReleased();
  const [rendered, setRendered] = useState<string>(text);
  const [scrambling, setScrambling] = useState<boolean>(false);
  const hasPlayedRef = useRef<boolean>(false);

  useEffect(() => {
    if (prefersReducedMotion()) {
      return;
    }

    if (waitForLoader && !loaderReleased) {
      return;
    }

    const el = elRef.current;
    if (!el || hasPlayedRef.current) return;

    let rafId = 0;
    let delayTimer: number | null = null;
    let cancelled = false;

    const runScramble = () => {
      if (hasPlayedRef.current || cancelled) return;
      hasPlayedRef.current = true;
      setScrambling(true);

      const durationMs = 450;
      const startTs = performance.now();
      let lastNoiseTs = 0;
      let noiseBuffer = text
        .split('')
        .map((ch) => (ch === ' ' ? ' ' : Math.random() > 0.5 ? '1' : '0'));

      const frame = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTs;
        const progress = Math.min(1, elapsed / durationMs);

        if (now - lastNoiseTs > 36) {
          lastNoiseTs = now;
          noiseBuffer = text
            .split('')
            .map((ch) => (ch === ' ' ? ' ' : Math.random() > 0.5 ? '1' : '0'));
        }

        const resolvedCount = Math.floor(progress * text.length);
        const nextString = text
          .split('')
          .map((ch, idx) => {
            if (ch === ' ') return ' ';
            if (idx < resolvedCount) return ch;
            return noiseBuffer[idx] ?? '0';
          })
          .join('');

        setRendered(nextString);

        if (progress < 1) {
          rafId = requestAnimationFrame(frame);
        } else {
          setRendered(text);
          setScrambling(false);
        }
      };

      rafId = requestAnimationFrame(frame);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          observer.disconnect();
          if (delayMs > 0) {
            delayTimer = window.setTimeout(runScramble, delayMs);
          } else {
            runScramble();
          }
        }
      },
      { threshold: 0.45 }
    );

    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
      cancelAnimationFrame(rafId);
      if (delayTimer !== null) window.clearTimeout(delayTimer);
    };
  }, [text, waitForLoader, loaderReleased, delayMs]);

  return (
    <span
      ref={elRef}
      aria-label={text}
      className={`${className} ${scrambling ? 'font-mono' : ''} tabular-nums`.trim()}
    >
      {rendered}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. SectionEyebrow & SectionFooterStrip                                     */
/* -------------------------------------------------------------------------- */

interface SectionEyebrowProps {
  label: string;
  icon: ReactNode;
  darkSurface?: boolean;
}

export function SectionEyebrow({
  label,
  icon,
  darkSurface = false,
}: SectionEyebrowProps) {
  return (
    <div className="inline-flex items-center gap-[8px]">
      <span
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] ${darkSurface
          ? 'bg-[rgba(138,227,172,0.16)] text-[var(--accent-mint)]'
          : 'bg-[var(--accent-mint-soft)] text-[var(--accent-emerald)]'
          }`}
      >
        {icon}
      </span>
      <BinaryScrambleText
        text={label}
        className={`text-[12.5px] font-medium tracking-[-0.005em] ${darkSurface ? 'text-[#8AE3AC]/90' : 'text-[var(--ink-muted)]'
          }`}
      />
    </div>
  );
}

const WAVEFORM_BARS = [
  24, 38, 62, 44, 78, 52, 30, 86, 66, 40, 92, 58, 34, 72, 48, 84, 36, 56, 74, 42, 64, 32,
];

interface SectionFooterStripProps {
  label: string;
  href?: string;
  onClick?: () => void;
}

export function SectionFooterStrip({ label, href, onClick }: SectionFooterStripProps) {
  return (
    <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-light)] pt-6 sm:mt-12">
      <div className="flex h-[20px] items-end gap-[4px]" aria-hidden="true">
        {WAVEFORM_BARS.map((heightPct, idx) => (
          <span
            key={idx}
            style={{
              height: `${heightPct}%`,
              backgroundColor:
                idx >= WAVEFORM_BARS.length - 3 ? 'var(--accent-emerald)' : 'var(--tick-muted)',
              opacity: idx >= WAVEFORM_BARS.length - 3 ? 0.85 : 0.9,
            }}
            className="w-[2px] rounded-full"
          />
        ))}
      </div>

      {href || onClick ? (
        <a
          href={href ?? '#'}
          onClick={(e) => {
            if (onClick) {
              e.preventDefault();
              onClick();
            }
          }}
          className="group inline-flex items-center gap-2.5 text-[13px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] transition-colors hover:text-[var(--accent-emerald)]"
        >
          <span>{label}</span>
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[var(--bg-forest)] text-white transition-transform duration-200 group-hover:translate-x-[2px]">
            <ArrowRight className="h-[13px] w-[13px] transition-transform duration-200 group-hover:translate-x-[1px]" />
          </span>
        </a>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. WordRevealHeading (y: 105% -> 0% masked word stagger, 0.035s)           */
/* -------------------------------------------------------------------------- */

interface WordRevealHeadingProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  waitForLoader?: boolean;
  delayOffsetSec?: number;
}

export function WordRevealHeading({
  text,
  as = 'h1',
  className,
  waitForLoader = as === 'h1',
  delayOffsetSec = 0,
}: WordRevealHeadingProps) {
  const words = text.split(' ');
  const loaderReleased = usePreloaderReleased();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [inView, setInView] = useState<boolean>(
    () => as === 'h1' || prefersReducedMotion()
  );

  useEffect(() => {
    if (as === 'h1' || prefersReducedMotion()) {
      return;
    }
    const el = headingRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [as]);

  const shouldAnimate = inView && (!waitForLoader || loaderReleased);

  const defaultClass =
    as === 'h1'
      ? 'text-[clamp(2.75rem,5.5vw,4.7rem)] font-medium leading-[1.05] tracking-[-0.035em] text-white text-balance'
      : 'text-[clamp(2rem,3.4vw,2.875rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[var(--ink-primary)] text-balance';

  const Tag = as;

  return (
    <Tag ref={headingRef} className={className ?? defaultClass}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="metrivo-word-mask mr-[0.23em] last:mr-0">
          <span
            className={shouldAnimate ? 'metrivo-word' : 'inline-block opacity-0 translate-y-[105%]'}
            style={
              shouldAnimate
                ? { animationDelay: `${delayOffsetSec + idx * 0.035}s` }
                : undefined
            }
          >
            {word}
          </span>
        </span>
      ))}
    </Tag>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. CountUpMetric (Ease-out cubic 1.2s, tabular-nums)                       */
/* -------------------------------------------------------------------------- */

function parseMetricString(value: string): {
  prefix: string;
  target: number;
  decimals: number;
  suffix: string;
  valid: boolean;
} {
  const match = value.match(/^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!match) {
    return { prefix: '', target: 0, decimals: 0, suffix: '', valid: false };
  }
  const numStr = match[2];
  const dotIdx = numStr.indexOf('.');
  return {
    prefix: match[1] ?? '',
    target: parseFloat(numStr),
    decimals: dotIdx >= 0 ? numStr.length - dotIdx - 1 : 0,
    suffix: match[3] ?? '',
    valid: Number.isFinite(parseFloat(numStr)),
  };
}

interface CountUpMetricProps {
  value?: string;
  end?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  durationMs?: number;
}

export function CountUpMetric({
  value,
  end,
  prefix,
  suffix,
  decimals,
  durationMs = 1200,
}: CountUpMetricProps) {
  const parsed = value ? parseMetricString(value) : null;
  const resolvedTarget = end !== undefined ? end : parsed?.target ?? 0;
  const resolvedPrefix = prefix ?? parsed?.prefix ?? '';
  const resolvedSuffix = suffix ?? parsed?.suffix ?? '';
  const resolvedDecimals = decimals ?? parsed?.decimals ?? 0;
  const isRangeOrNonSingle = value !== undefined && parsed && !parsed.valid;
  const hasRangeDash = value !== undefined && /^\d+[–-]\d+/.test(value);

  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState<string>(() => {
    if (isRangeOrNonSingle || hasRangeDash) return value ?? '';
    if (prefersReducedMotion()) {
      return `${resolvedPrefix}${resolvedTarget.toFixed(resolvedDecimals)}${resolvedSuffix}`;
    }
    return `${resolvedPrefix}${(0).toFixed(resolvedDecimals)}${resolvedSuffix}`;
  });
  const startedRef = useRef<boolean>(false);

  useEffect(() => {
    if (isRangeOrNonSingle || hasRangeDash || prefersReducedMotion()) {
      return;
    }

    const el = ref.current;
    if (!el || startedRef.current) return;

    let rafId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || startedRef.current) return;
        startedRef.current = true;
        observer.disconnect();

        const start = performance.now();
        const animate = (now: number) => {
          const t = Math.min(1, (now - start) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          const current = resolvedTarget * eased;
          setDisplay(
            `${resolvedPrefix}${current.toFixed(resolvedDecimals)}${resolvedSuffix}`
          );
          if (t < 1) {
            rafId = requestAnimationFrame(animate);
          } else {
            setDisplay(
              `${resolvedPrefix}${resolvedTarget.toFixed(resolvedDecimals)}${resolvedSuffix}`
            );
          }
        };
        rafId = requestAnimationFrame(animate);
      },
      { threshold: 0.4 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [
    value,
    resolvedTarget,
    resolvedPrefix,
    resolvedSuffix,
    resolvedDecimals,
    durationMs,
    isRangeOrNonSingle,
    hasRangeDash,
  ]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. HeroTiltStage (Scroll-linked 3D perspective stage)                      */
/* -------------------------------------------------------------------------- */

export function HeroTiltStage({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ rotateX: number; scale: number }>(() =>
    prefersReducedMotion()
      ? { rotateX: 0, scale: 1 }
      : { rotateX: 18, scale: 0.9 }
  );

  useEffect(() => {
    if (prefersReducedMotion()) {
      return;
    }

    let raf = 0;
    const update = () => {
      raf = 0;
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const raw = (vh - rect.top) / (vh * 0.8);
      const p = Math.min(1, Math.max(0, raw));
      const maxTilt = window.innerWidth < 810 ? 10 : 18;
      setTilt({
        rotateX: (1 - p) * maxTilt,
        scale: 0.9 + p * 0.1,
      });
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    raf = requestAnimationFrame(update);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div ref={wrapRef} style={{ perspective: '1400px' }}>
      <div
        style={{
          transform: `rotateX(${tilt.rotateX.toFixed(2)}deg) scale(${tilt.scale.toFixed(4)})`,
          transformOrigin: '50% 0%',
          transition: 'transform 80ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. ScrollStatement (Scroll-scrubbed opacity 0.22 -> 1.0 + inline icon chips */
/* -------------------------------------------------------------------------- */

export type StatementSegment =
  | { type: 'text'; text: string }
  | { type: 'icon'; icon: ReactNode; label: string };

interface ScrollStatementProps {
  text?: string;
  segments?: StatementSegment[];
}

export function ScrollStatement({ text, segments }: ScrollStatementProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState<number>(1);

  useEffect(() => {
    if (prefersReducedMotion()) {
      return;
    }

    let raf = 0;
    const update = () => {
      raf = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const raw = (vh * 0.86 - rect.top) / (vh * 0.56);
      setProgress(Math.min(1, Math.max(0, raw)));
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    raf = requestAnimationFrame(update);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const normalizedSegments: StatementSegment[] =
    segments && segments.length > 0 ? segments : [{ type: 'text', text: text ?? '' }];

  // Expand into token list so every word and inline icon reveals linearly across scroll
  const tokens: Array<
    | { kind: 'word'; word: string }
    | { kind: 'icon'; icon: ReactNode; label: string }
  > = [];

  for (const seg of normalizedSegments) {
    if (seg.type === 'icon') {
      tokens.push({ kind: 'icon', icon: seg.icon, label: seg.label });
    } else {
      for (const word of seg.text.trim().split(/\s+/).filter(Boolean)) {
        tokens.push({ kind: 'word', word });
      }
    }
  }

  const total = Math.max(1, tokens.length);

  return (
    <div ref={containerRef} className="max-w-[1040px]">
      <p className="text-[clamp(1.85rem,3.6vw,3.375rem)] font-medium leading-[1.14] tracking-[-0.025em] text-[var(--ink-primary)] text-balance">
        {tokens.map((token, idx) => {
          const threshold = idx / total;
          const lit = progress >= threshold * 0.85;
          const chipStyle: CSSProperties = {
            opacity: lit ? 1 : 0.55,
            transition: 'opacity 350ms cubic-bezier(0.22, 1, 0.36, 1)',
          };

          if (token.kind === 'icon') {
            return (
              <span
                key={`icon-${idx}`}
                style={chipStyle}
                title={token.label}
                aria-label={token.label}
                className="mx-[0.12em] inline-flex h-[0.96em] w-[0.96em] translate-y-[-0.1em] items-center justify-center rounded-[27%] border border-[var(--border-light)] bg-[var(--bg-card-surface)] align-middle text-[var(--ink-primary)]"
              >
                {token.icon}
              </span>
            );
          }

          return (
            <span
              key={`word-${idx}`}
              style={{
                color: lit ? 'var(--ink-primary)' : 'var(--text-faint)',
                transition: 'color 350ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="mr-[0.24em] inline-block"
            >
              {token.word}
            </span>
          );
        })}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7b. BlurFadeText & AnimatedMetricValue (Dashboard Tab Switch Physics)     */
/* -------------------------------------------------------------------------- */

interface BlurFadeTextProps {
  contentKey: string;
  children: ReactNode;
  className?: string;
}

export function BlurFadeText({ contentKey, children, className = '' }: BlurFadeTextProps) {
  return (
    <span key={contentKey} className={`metrivo-blur-fade-in inline-block ${className}`}>
      {children}
    </span>
  );
}

interface ParsedMetric {
  kind: 'duration' | 'numeric' | 'raw';
  prefix: string;
  target: number;
  decimals: number;
  hasCommas: boolean;
  explicitPlus: boolean;
  suffix: string;
  raw: string;
}

function parseMetricValue(value: string): ParsedMetric {
  const trimmed = value.trim();
  const durationMatch = trimmed.match(/^(\d+)\s*h\s+(\d+)\s*m$/i);
  if (durationMatch) {
    const hours = Number.parseInt(durationMatch[1], 10);
    const mins = Number.parseInt(durationMatch[2], 10);
    return {
      kind: 'duration',
      prefix: '',
      target: hours * 60 + mins,
      decimals: 0,
      hasCommas: false,
      explicitPlus: false,
      suffix: '',
      raw: trimmed,
    };
  }

  const numMatch = trimmed.match(/^([^\d+-]*)([+-]?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!numMatch) {
    return {
      kind: 'raw',
      prefix: '',
      target: 0,
      decimals: 0,
      hasCommas: false,
      explicitPlus: false,
      suffix: '',
      raw: trimmed,
    };
  }

  const prefix = numMatch[1] ?? '';
  const rawNum = numMatch[2] ?? '0';
  const suffix = numMatch[3] ?? '';
  const parsed = Number.parseFloat(rawNum.replace(/,/g, ''));

  if (!Number.isFinite(parsed)) {
    return {
      kind: 'raw',
      prefix: '',
      target: 0,
      decimals: 0,
      hasCommas: false,
      explicitPlus: false,
      suffix: '',
      raw: trimmed,
    };
  }

  const dotIdx = rawNum.indexOf('.');
  return {
    kind: 'numeric',
    prefix,
    target: parsed,
    decimals: dotIdx >= 0 ? rawNum.length - dotIdx - 1 : 0,
    hasCommas: rawNum.includes(','),
    explicitPlus: rawNum.startsWith('+'),
    suffix,
    raw: trimmed,
  };
}

function formatMetricAtValue(spec: ParsedMetric, current: number): string {
  if (spec.kind === 'raw') return spec.raw;

  if (spec.kind === 'duration') {
    const clamped = Math.max(0, Math.round(current));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${h}h ${m}m`;
  }

  const fixed =
    spec.decimals > 0 ? current.toFixed(spec.decimals) : String(Math.round(current));
  let formatted = fixed;

  if (spec.hasCommas) {
    const [intPart, fracPart] = fixed.split('.');
    const withCommas = Number(intPart).toLocaleString('en-US');
    formatted = fracPart !== undefined ? `${withCommas}.${fracPart}` : withCommas;
  }

  if (spec.explicitPlus && current > 0 && !formatted.startsWith('+')) {
    formatted = `+${formatted}`;
  }

  return `${spec.prefix}${formatted}${spec.suffix}`;
}

export function AnimatedMetricValue({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  const parsed = parseMetricValue(value);
  const currentNumRef = useRef<number>(parsed.target);
  const prevKindRef = useRef<ParsedMetric['kind']>(parsed.kind);
  const [rendered, setRendered] = useState<string>(value);

  useEffect(() => {
    if (
      parsed.kind === 'raw' ||
      prefersReducedMotion() ||
      prevKindRef.current !== parsed.kind
    ) {
      currentNumRef.current = parsed.target;
      prevKindRef.current = parsed.kind;
      setRendered(value);
      return;
    }

    const startVal = currentNumRef.current;
    const endVal = parsed.target;
    if (Math.abs(endVal - startVal) < 0.0001) {
      setRendered(value);
      return;
    }

    let rafId = 0;
    let startTs = 0;
    const DURATION_MS = 920;

    const tick = (now: number) => {
      if (!startTs) startTs = now;
      const elapsed = Math.min(1, (now - startTs) / DURATION_MS);
      const eased = 1 - Math.pow(1 - elapsed, 3.2);
      const val = startVal + (endVal - startVal) * eased;
      currentNumRef.current = val;
      setRendered(elapsed >= 1 ? value : formatMetricAtValue(parsed, val));
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentNumRef.current = endVal;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, parsed.kind, parsed.target]);

  return <span className={`tabular-nums ${className}`}>{rendered}</span>;
}

/* -------------------------------------------------------------------------- */
/* 9. TerrainFigure — Isometric 81-Pillar 3D Hairline Plinth Figure           */
/* -------------------------------------------------------------------------- */

interface TerrainFigureProps {
  /** Controls how wide/tall the pointer ripple rises (0.0 to 1.0, default 1.0). */
  intensity?: number;
  play?: boolean;
  className?: string;
}

const TERRAIN_GRID = 9;
const TERRAIN_STEP = 17.5;
const PILLAR_HALF = 5.4;
const TERRAIN_ORIGIN_X = 190;
const TERRAIN_ORIGIN_Y = 154;

function isoProject(gx: number, gy: number, z = 0): { x: number; y: number } {
  const cx = gx - (TERRAIN_GRID - 1) / 2;
  const cy = gy - (TERRAIN_GRID - 1) / 2;
  return {
    x: TERRAIN_ORIGIN_X + (cx - cy) * TERRAIN_STEP * 0.96,
    y: TERRAIN_ORIGIN_Y + (cx + cy) * TERRAIN_STEP * 0.5 - z,
  };
}

function restingDuneHeight(_gx: number, _gy: number): number {
  return 8;
}

function roundedPolyPath(pts: Array<{ x: number; y: number }>, radius: number): string {
  const n = pts.length;
  if (n < 3) return '';
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const r = Math.min(radius, len1 * 0.32, len2 * 0.32);

    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    d += i === 0 ? `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} ` : `L ${p1x.toFixed(1)} ${p1y.toFixed(1)} `;
    d += `Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)} `;
  }
  return `${d}Z`;
}

export function TerrainFigure({
  intensity = 1,
  play = true,
  className = '',
}: TerrainFigureProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointerRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: TERRAIN_ORIGIN_X,
    y: TERRAIN_ORIGIN_Y,
  });
  const idleTargetRef = useRef<{ gx: number; gy: number; switchAt: number }>({
    gx: 5,
    gy: 3,
    switchAt: 1.8,
  });
  const heightsRef = useRef<number[]>(
    Array.from({ length: TERRAIN_GRID * TERRAIN_GRID }, (_, idx) =>
      restingDuneHeight(idx % TERRAIN_GRID, Math.floor(idx / TERRAIN_GRID))
    )
  );
  const [, setTick] = useState<number>(0);

  useEffect(() => {
    if (prefersReducedMotion()) return;

    let rafId = 0;
    let t = 0;
    let last = performance.now();
    let inView = true;

    const el = svgRef.current;
    const observer =
      el && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
          (entries) => {
            inView = entries[0]?.isIntersecting ?? true;
          },
          { threshold: 0.05 }
        )
        : null;
    if (el && observer) observer.observe(el);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (inView) {
        t += dt;
        const clampedIntensity = Math.max(0, Math.min(1.5, intensity));
        const spreadSigma = 1800 + clampedIntensity * 3400;
        const arr = heightsRef.current;

        // When idle (no mouse over), pick one random bar, pop it + neighbors up, hold ~2s, then pick another
        if (!pointerRef.current.active && play && t >= idleTargetRef.current.switchAt) {
          let nextGx = Math.floor(Math.random() * TERRAIN_GRID);
          let nextGy = Math.floor(Math.random() * TERRAIN_GRID);
          if (nextGx === idleTargetRef.current.gx && nextGy === idleTargetRef.current.gy) {
            nextGx = (nextGx + 3) % TERRAIN_GRID;
            nextGy = (nextGy + 2) % TERRAIN_GRID;
          }
          idleTargetRef.current = {
            gx: nextGx,
            gy: nextGy,
            switchAt: t + 1.9 + Math.random() * 0.7,
          };
        }

        const idleCenter = isoProject(idleTargetRef.current.gx, idleTargetRef.current.gy, 0);

        for (let gy = 0; gy < TERRAIN_GRID; gy++) {
          for (let gx = 0; gx < TERRAIN_GRID; gx++) {
            const idx = gy * TERRAIN_GRID + gx;
            const base = restingDuneHeight(gx, gy);
            const pt = isoProject(gx, gy, 0);

            let target = base;
            if (pointerRef.current.active) {
              const dist = Math.hypot(pt.x - pointerRef.current.x, pt.y - pointerRef.current.y);
              const ripple = Math.exp(-(dist * dist) / spreadSigma) * 44 * clampedIntensity;
              target += ripple;
            } else if (play) {
              const dist = Math.hypot(pt.x - idleCenter.x, pt.y - idleCenter.y);
              const popRipple = Math.exp(-(dist * dist) / spreadSigma) * 38 * clampedIntensity;
              target += popRipple;
            }

            arr[idx] += (target - arr[idx]) * Math.min(1, dt * 6.5);
          }
        }
        setTick((n) => (n + 1) % 10000);
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [intensity, play]);

  const pad = 0.72;
  const plinthTop = [
    isoProject(-pad, -pad, 0),
    isoProject(TERRAIN_GRID - 1 + pad, -pad, 0),
    isoProject(TERRAIN_GRID - 1 + pad, TERRAIN_GRID - 1 + pad, 0),
    isoProject(-pad, TERRAIN_GRID - 1 + pad, 0),
  ];
  const plinthDrop = 9;
  const plinthLeft = [
    plinthTop[3],
    plinthTop[2],
    { x: plinthTop[2].x, y: plinthTop[2].y + plinthDrop },
    { x: plinthTop[3].x, y: plinthTop[3].y + plinthDrop },
  ];
  const plinthRight = [
    plinthTop[2],
    plinthTop[1],
    { x: plinthTop[1].x, y: plinthTop[1].y + plinthDrop },
    { x: plinthTop[2].x, y: plinthTop[2].y + plinthDrop },
  ];

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerRef.current = {
      active: true,
      x: ((e.clientX - rect.left) / rect.width) * 380,
      y: ((e.clientY - rect.top) / rect.height) * 260,
    };
  };

  // Back-to-front painter's order so tall foreground pillars cleanly occlude rear pillars
  const cellHalf = PILLAR_HALF / TERRAIN_STEP;
  const orderedCells: Array<{ gx: number; gy: number }> = [];
  for (let diag = 0; diag <= (TERRAIN_GRID - 1) * 2; diag++) {
    for (let gx = 0; gx < TERRAIN_GRID; gx++) {
      const gy = diag - gx;
      if (gy >= 0 && gy < TERRAIN_GRID) orderedCells.push({ gx, gy });
    }
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 380 260"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      role="img"
      aria-label="Interactive 81-pillar isometric terrain figure"
      className={`h-auto w-full max-w-[460px] select-none ${className}`}
    >
      {/* Smooth-Cornered Plinth Base Slab */}
      <path
        d={roundedPolyPath(plinthLeft, 3.5)}
        fill="var(--bg-card-subtle)"
        stroke="var(--ink-primary)"
        strokeOpacity="0.24"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d={roundedPolyPath(plinthRight, 3.5)}
        fill="var(--bg-hover)"
        stroke="var(--ink-primary)"
        strokeOpacity="0.24"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d={roundedPolyPath(plinthTop, 6)}
        fill="var(--bg-card-surface)"
        stroke="var(--ink-primary)"
        strokeOpacity="0.26"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* 81 Smooth-Cornered Isometric 3D Pillars */}
      {orderedCells.map(({ gx, gy }) => {
        const h = Math.max(3, heightsRef.current[gy * TERRAIN_GRID + gx] ?? 8);
        const norm = Math.max(0, Math.min(1, (h - 8) / 42));
        const strokeOp = 0.24 + norm * 0.62;

        const bN = isoProject(gx - cellHalf, gy - cellHalf, 0);
        const bE = isoProject(gx + cellHalf, gy - cellHalf, 0);
        const bS = isoProject(gx + cellHalf, gy + cellHalf, 0);
        const bW = isoProject(gx - cellHalf, gy + cellHalf, 0);

        const tN = isoProject(gx - cellHalf, gy - cellHalf, h);
        const tE = isoProject(gx + cellHalf, gy - cellHalf, h);
        const tS = isoProject(gx + cellHalf, gy + cellHalf, h);
        const tW = isoProject(gx - cellHalf, gy + cellHalf, h);

        return (
          <g key={`${gx}-${gy}`}>
            <path
              d={roundedPolyPath([tW, tS, bS, bW], 1.6)}
              fill="var(--bg-card-subtle)"
              stroke="var(--ink-primary)"
              strokeOpacity={strokeOp}
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
            <path
              d={roundedPolyPath([tS, tE, bE, bS], 1.6)}
              fill="var(--bg-hover)"
              stroke="var(--ink-primary)"
              strokeOpacity={strokeOp}
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
            <path
              d={roundedPolyPath([tN, tE, tS, tW], 2.2)}
              fill="var(--bg-card-surface)"
              stroke="var(--ink-primary)"
              strokeOpacity={strokeOp}
              strokeWidth="0.95"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. ChannelFlowCanvas — Exact homepage/ ChannelFlow.tsx Implementation     */
/* -------------------------------------------------------------------------- */

type ChannelKind = 'email' | 'chat' | 'sheet' | 'form';

interface StreamSpec {
  channel: ChannelKind;
  label: string;
  messages: string[];
}

const CHANNEL_ICONS: Record<
  ChannelKind,
  { rects: [number, number, number, number, number][]; paths: string[] }
> = {
  email: { rects: [[3, 5, 18, 14, 3]], paths: ['M4 7l8 6 8-6'] },
  chat: {
    rects: [],
    paths: ['M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z'],
  },
  sheet: { rects: [[4, 3, 16, 18, 3]], paths: ['M4 9h16M4 15h16M10 3v18'] },
  form: { rects: [[4, 3, 16, 18, 3]], paths: ['M8 8h8M8 12h8M8 16h5'] },
};

const CHANNEL_STREAMS: readonly StreamSpec[] = [
  {
    channel: 'email',
    label: 'GDS Feeds',
    messages: [
      'Booking.com $280 · Goa 5-Star retail parity alert',
      'Expedia $284 · Comp-Set benchmark updated',
    ],
  },
  {
    channel: 'chat',
    label: 'Demand API',
    messages: [
      'Look-to-Book 12.4x spike · crawler noise isolated',
      'Goa Peak +31% · Maldives seasonal lift +18%',
    ],
  },
  {
    channel: 'sheet',
    label: 'Personas',
    messages: [
      'Festive Family +0.14 weight · connecting suites',
      'Corporate MICE cohort shift · Q4 release rules',
    ],
  },
  {
    channel: 'form',
    label: 'Risk Guard',
    messages: [
      'Capital Cap $190/nt · Undercut -8% floor',
      'T-14d refund cutoff · downside exposure locked',
    ],
  },
] as const;

const CHANNEL_OUTPUT =
  'GOI-HTL-05 · 499 Goa Suites → $263/nt (-6.1% vs retail) ✓      DXB-HTL-01 · 294 rms locked → +24.8% margin ✓      LON-FLT-07 · 87 seats → -15% GDS spread ✓      MLE-HTL-03 · L2B noise scrubbed ✓      ';

const CHANNEL_CHIPS = [
  'Undercut verified: -8.4% vs retail',
  'Sized 499 Goa peak blocks',
  'Scrubbed 2,720x L2B crawler spike',
  'Persona prior: Festive Family',
  'PO dispatched · Capital locked',
] as const;

const CF_FONT = '"Inter", sans-serif';
const CF_GAP = '        ';
const CF_NARROW = 760;
const CF_CHIP_MS = 2600;
const CF_HALO_SCALE = 1.45;
const CF_OUT_MS = 280;
const CF_IN_MS = 520;
const CF_PAD = 64;

interface ChannelGlyph {
  icon?: ChannelKind;
  char?: string;
  width: number;
}

interface ChannelRun {
  glyphs: ChannelGlyph[];
  unit: number;
  len: number;
  lut: Float32Array;
}

type Pt = [number, number];

function buildChannelCurveLut(p0: Pt, p1: Pt, p2: Pt, p3: Pt): { len: number; lut: Float32Array } {
  const at = (t: number): Pt => {
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return [
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    ];
  };
  const tangent = (t: number) => {
    const u = 1 - t;
    const dx =
      3 * u * u * (p1[0] - p0[0]) +
      6 * u * t * (p2[0] - p1[0]) +
      3 * t * t * (p3[0] - p2[0]);
    const dy =
      3 * u * u * (p1[1] - p0[1]) +
      6 * u * t * (p2[1] - p1[1]) +
      3 * t * t * (p3[1] - p2[1]);
    return Math.atan2(dy, dx);
  };

  const steps = 800;
  const pts: Pt[] = [];
  const dist: number[] = [0];
  for (let i = 0; i <= steps; i++) {
    pts.push(at(i / steps));
    if (i) {
      dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
  }
  const len = dist[steps];
  const lut = new Float32Array(Math.ceil(len + 2) * 3);
  let j = 0;
  for (let k = 0; k <= len + 1; k++) {
    const target = Math.min(k, len);
    while (j < steps - 1 && dist[j + 1] < target) j++;
    const seg = dist[j + 1] - dist[j] || 1;
    const f = Math.min(1, Math.max(0, (target - dist[j]) / seg));
    const t = (j + f) / steps;
    const p = at(t);
    lut[k * 3] = p[0];
    lut[k * 3 + 1] = p[1];
    lut[k * 3 + 2] = tangent(t);
  }
  return { len, lut };
}

function fillGlyphRun(unit: ChannelGlyph[], len: number): { glyphs: ChannelGlyph[]; unit: number } {
  const unitWidth = unit.reduce((a, g) => a + g.width, 0) || 1;
  const glyphs: ChannelGlyph[] = [];
  let total = 0;
  while (total < len + unitWidth) {
    glyphs.push(...unit);
    total += unitWidth;
  }
  return { glyphs, unit: unitWidth };
}

function ChannelChips({
  list,
  animate,
  left,
  top,
  narrow,
  background,
  color,
}: {
  list: readonly string[];
  animate: boolean;
  left: number;
  top: number;
  narrow: boolean;
  background: string;
  color: string;
}) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!animate || list.length < 2) return;
    const timer = window.setInterval(() => setI((c) => c + 1), CF_CHIP_MS);
    return () => window.clearInterval(timer);
  }, [animate, list.length]);

  const pill = (n: number, state: 'in' | 'out' | 'still') => (
    <div
      key={n}
      aria-hidden={state === 'out' || undefined}
      style={{
        position: 'absolute',
        left,
        top,
        transform: 'translate(-50%, -50%)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: narrow ? '8px 14px' : '9px 16px',
        borderRadius: 999,
        background,
        color,
        fontFamily: CF_FONT,
        fontSize: narrow ? 13 : 14,
        fontWeight: 500,
        whiteSpace: 'nowrap',
        animation:
          state === 'in'
            ? `channel-flow-chip-in ${CF_IN_MS}ms cubic-bezier(0.22, 1, 0.36, 1) ${CF_OUT_MS - 60}ms both`
            : state === 'out'
              ? `channel-flow-chip-out ${CF_OUT_MS}ms cubic-bezier(0.64, 0, 0.78, 0) both`
              : undefined,
      }}
    >
      <svg
        width={15}
        height={15}
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: color }}
        aria-hidden="true"
      >
        <path d="M5 12l5 5L20 7" />
      </svg>
      {list[n % list.length]}
    </div>
  );

  return (
    <>
      {animate && i > 0 && pill(i - 1, 'out')}
      {pill(i, animate && i > 0 ? 'in' : 'still')}
    </>
  );
}

function ChannelTag({
  top,
  left,
  right,
  color,
  text,
  textColor,
}: {
  top: number;
  left?: number;
  right?: number;
  color: string;
  text: string;
  textColor: string;
}) {
  const dot = (
    <span
      style={{
        width: 6,
        height: 6,
        borderRadius: 9,
        background: color,
        display: 'inline-block',
      }}
    />
  );

  return (
    <div
      style={{
        position: 'absolute',
        top: top - 8,
        left,
        right,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontFamily: CF_FONT,
        fontSize: 12,
        fontWeight: 500,
        color: textColor,
        whiteSpace: 'nowrap',
      }}
    >
      {left !== undefined && dot}
      {text}
      {right !== undefined && dot}
    </div>
  );
}

export function ChannelFlowCanvas() {
  const ref = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const outPhase = useRef<number>(0);

  const loaderReleased = usePreloaderReleased();
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [fontsReady, setFontsReady] = useState<boolean>(false);
  const [shown, setShown] = useState<boolean>(false);

  const reduced = prefersReducedMotion();
  const animate = loaderReleased && !reduced;

  const lineColor = '#CFEEDD';
  const textColor = '#A8C7B6';
  const accent = '#8FD3AE';
  const labelColor = '#93A399';
  const nodeColor = '#8FD3AE';
  const markColor = '#10372A';
  const chipTextColor = '#10372A';
  const beforeColor = '#FF6A5C';
  const nodeBottom = 150;
  const speed = 52;

  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) {
      setFontsReady(true);
      return;
    }
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      setSize((s) =>
        s.w === el.offsetWidth && s.h === el.offsetHeight
          ? s
          : { w: el.offsetWidth, h: el.offsetHeight }
      );
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { w, h } = size;
  const narrow = w > 0 && w < CF_NARROW;
  const fontSize = narrow ? 12 : 15;
  const inset = narrow ? 20 : 48;
  const cx = w / 2;
  const ny = h - nodeBottom;
  const diameter = narrow ? 60 : 76;
  const half = diameter / 2;
  const spacing = narrow ? 74 : 92;
  const iconSize = narrow ? 15 : 18;
  const outText = CHANNEL_OUTPUT.replace(/\s+/g, ' ').trim() + ' ';

  const scene = useMemo(() => {
    if (!w || !h || typeof document === 'undefined') return null;
    const used = narrow ? CHANNEL_STREAMS.slice(0, 3) : CHANNEL_STREAMS;
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) ctx.font = `500 ${fontSize}px ${CF_FONT}`;
    const widthOf = (c: string) => (ctx ? ctx.measureText(c).width : fontSize * 0.55) || 4;

    const streamsIn = used.map((s, i) => {
      const y0 = ny - (spacing * (used.length - 1)) / 2 + i * spacing - (narrow ? 30 : 10);
      const sx = narrow ? -10 : inset;
      const ex = cx - half;
      const pts: [Pt, Pt, Pt, Pt] = [
        [sx, y0],
        [sx + (ex - sx) * 0.55, y0],
        [sx + (ex - sx) * 0.62, ny],
        [ex, ny],
      ];
      const unit: ChannelGlyph[] = [];
      for (const msg of s.messages) {
        unit.push({ icon: s.channel, width: iconSize + 10 });
        for (const c of msg + CF_GAP) unit.push({ char: c, width: widthOf(c) });
      }
      const { len, lut } = buildChannelCurveLut(...pts);
      return { y0, sx, pts, label: s.label, run: { ...fillGlyphRun(unit, len), len, lut } as ChannelRun };
    });

    const outStart = cx + half;
    const span = w + 40 - outStart;
    const rise = Math.min(52, span * 0.085);
    const outPts: [Pt, Pt, Pt, Pt] = [
      [outStart, ny],
      [outStart + span * 0.45, ny],
      [outStart + span * 0.6, ny - rise * 0.45],
      [w + 40, ny - rise],
    ];
    const out = buildChannelCurveLut(...outPts);
    const outRun: ChannelRun = {
      ...fillGlyphRun([...outText].map((c) => ({ char: c, width: widthOf(c) })), out.len),
      len: out.len,
      lut: out.lut,
    };

    return { streamsIn, outPts, outRun };
  }, [w, h, narrow, fontSize, ny, cx, half, inset, spacing, outText, iconSize, fontsReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!scene || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const cw = w + CF_PAD * 2;
    const ch = h + CF_PAD * 2;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);

    const font = `500 ${fontSize}px ${CF_FONT}`;
    const icons = Object.fromEntries(
      (Object.keys(CHANNEL_ICONS) as ChannelKind[]).map((k) => [
        k,
        CHANNEL_ICONS[k].paths.map((d) => new Path2D(d)),
      ])
    ) as Record<ChannelKind, Path2D[]>;

    const curve = (p: [Pt, Pt, Pt, Pt]) => {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      ctx.bezierCurveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]);
    };

    const roundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, r);
      ctx.arcTo(x + rw, y + rh, x, y + rh, r);
      ctx.arcTo(x, y + rh, x, y, r);
      ctx.arcTo(x, y, x + rw, y, r);
      ctx.closePath();
    };

    const placeAt = (lut: Float32Array, mid: number) => {
      const last = lut.length / 3 - 2;
      const k = Math.max(0, Math.min(last, Math.floor(mid)));
      const f = Math.max(0, Math.min(1, mid - k));
      const i = k * 3;
      const x = lut[i] + (lut[i + 3] - lut[i]) * f;
      const y = lut[i + 1] + (lut[i + 4] - lut[i + 1]) * f;
      const a = lut[i + 2] + (lut[i + 5] - lut[i + 2]) * f;
      const c = Math.cos(a) * dpr;
      const s = Math.sin(a) * dpr;
      ctx.setTransform(c, s, -s, c, (x + CF_PAD) * dpr, (y + CF_PAD) * dpr);
    };

    const base = () => ctx.setTransform(dpr, 0, 0, dpr, CF_PAD * dpr, CF_PAD * dpr);
    const phases = scene.streamsIn.map((_, i) => i * 137);

    const draw = (dt: number) => {
      const v = speed * (narrow ? 0.8 : 1);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      base();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Incoming curves, channel labels and start dots.
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.24;
      for (const s of scene.streamsIn) {
        curve(s.pts);
        ctx.stroke();
      }
      if (!narrow) {
        ctx.font = `500 12px ${CF_FONT}`;
        ctx.textAlign = 'left';
        for (const s of scene.streamsIn) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = labelColor;
          ctx.fillText(s.label, s.sx, s.y0 - 16);
          ctx.globalAlpha = 0.6;
          ctx.fillStyle = lineColor;
          ctx.beginPath();
          ctx.arc(s.sx, s.y0, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // The line out.
      ctx.globalAlpha = 1;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      curve(scene.outPts);
      ctx.stroke();

      // Incoming glyphs travel toward the node, fading in at the start and out before the node.
      ctx.font = font;
      ctx.textAlign = 'center';
      scene.streamsIn.forEach(({ run }, r) => {
        phases[r] = (phases[r] + v * dt) % run.unit;
        let pos = run.len + phases[r];
        for (let i = run.glyphs.length - 1; i >= 0; i--) {
          const g = run.glyphs[i];
          pos -= g.width;
          const mid = pos + g.width / 2;
          if (mid < 0 || mid > run.len) continue;
          const fade = narrow
            ? Math.max(0, Math.min(1, (run.len - mid - 14) / 50)) * Math.min(1, mid / 24)
            : Math.max(0, Math.min(1, (run.len - mid - 60) / 180)) * Math.min(1, mid / 60);
          if (fade <= 0) continue;
          ctx.globalAlpha = 0.9 * fade;
          placeAt(run.lut, mid);
          if (g.icon) {
            const s = iconSize;
            roundRect(-s / 2, -s / 2, s, s, 5);
            ctx.fillStyle = accent;
            const alpha = ctx.globalAlpha;
            ctx.globalAlpha = alpha * 0.12;
            ctx.fill();
            ctx.globalAlpha = alpha * 0.4;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.globalAlpha = alpha;
            ctx.transform((s * 0.66) / 24, 0, 0, (s * 0.66) / 24, -s * 0.33, -s * 0.33);
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 2.2;
            for (const [rx, ry, rw, rh, rr] of CHANNEL_ICONS[g.icon].rects) {
              roundRect(rx, ry, rw, rh, rr);
              ctx.stroke();
            }
            for (const p of icons[g.icon]) ctx.stroke(p);
          } else if (g.char && g.char !== ' ') {
            ctx.fillStyle = textColor;
            ctx.fillText(g.char, 0, narrow ? 4 : 5);
          }
        }
      });

      // Output text travels left-to-right above the single output strand.
      const run = scene.outRun;
      outPhase.current = (outPhase.current + v * dt) % run.unit;
      let pos = outPhase.current - run.unit;
      ctx.globalAlpha = 1;
      ctx.fillStyle = textColor;
      for (const g of run.glyphs) {
        const mid = pos + g.width / 2;
        pos += g.width;
        if (mid < 0 || mid > run.len || !g.char || g.char === ' ') continue;
        placeAt(run.lut, mid);
        ctx.fillText(g.char, 0, narrow ? -10 : -12);
      }
      base();
    };

    let frame = 0;
    let last = performance.now();
    let onScreen = true;
    draw(0);
    const reveal = window.requestAnimationFrame(() => setShown(true));

    if (!animate) {
      return () => window.cancelAnimationFrame(reveal);
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (onScreen) draw(dt);
      frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);

    const observer =
      typeof IntersectionObserver !== 'undefined' && ref.current
        ? new IntersectionObserver(([entry]) => {
          onScreen = entry.isIntersecting;
          last = performance.now();
        })
        : null;
    if (observer && ref.current) observer.observe(ref.current);

    return () => {
      window.cancelAnimationFrame(reveal);
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [scene, animate, narrow, w, h, fontSize, iconSize]);

  return (
    <div
      ref={ref}
      style={{
        position: 'relative',
        width: '100%',
        overflow: 'visible',
        opacity: shown ? 1 : 0,
        transition: reduced ? undefined : 'opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="h-[290px] select-none sm:h-[360px]"
    >
      <style>{`
        @keyframes channel-flow-halo { from { opacity: .55; scale: 1; } to { opacity: 0; scale: ${CF_HALO_SCALE}; } }
        @keyframes channel-flow-chip-in { from { opacity: 0; translate: 0 10px; filter: blur(2px); } to { opacity: 1; translate: 0 0; filter: blur(0); } }
        @keyframes channel-flow-chip-out { from { opacity: 1; translate: 0 0; } to { opacity: 0; translate: 0 -10px; } }
      `}</style>

      {w > 0 && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: -CF_PAD,
            top: -CF_PAD,
            width: w + CF_PAD * 2,
            height: h + CF_PAD * 2,
            pointerEvents: 'none',
          }}
        />
      )}

      {w > 0 && !narrow && scene && (
        <>
          <ChannelTag
            top={scene.streamsIn[0].y0 - 52}
            left={inset}
            color={beforeColor}
            text="Before TBO Forward"
            textColor={labelColor}
          />
          <ChannelTag
            top={scene.streamsIn[0].y0 - 52}
            right={inset}
            color={accent}
            text="With TBO Forward"
            textColor={labelColor}
          />
        </>
      )}

      {w > 0 && (
        <div
          style={{
            position: 'absolute',
            left: cx,
            top: ny,
            width: diameter,
            height: diameter,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none"
        >
          {animate && (
            <span
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                border: `1.5px solid ${accent}`,
                animation: 'channel-flow-halo 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite',
              }}
            />
          )}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: nodeColor,
              border: `1.5px solid ${accent}`,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke={markColor}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ width: narrow ? 28 : 34, height: narrow ? 28 : 34 }}
              aria-hidden="true"
            >
              <circle cx="12" cy="4.5" r="2.5" />
              <path d="m10.2 6.3-3.9 3.9" />
              <circle cx="4.5" cy="12" r="2.5" />
              <path d="M7 12h10" />
              <circle cx="19.5" cy="12" r="2.5" />
              <path d="m13.8 17.7 3.9-3.9" />
              <circle cx="12" cy="19.5" r="2.5" />
            </svg>
          </div>
        </div>
      )}

      {w > 0 && (
        <ChannelChips
          list={CHANNEL_CHIPS}
          animate={animate}
          left={cx}
          top={ny - half * CF_HALO_SCALE - (narrow ? 34 : 42)}
          narrow={narrow}
          background={accent}
          color={chipTextColor}
        />
      )}
    </div>
  );
}
