import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface DelayedTooltipProps {
  content: string;
  delayMs?: number;
  align?: 'center' | 'left' | 'right';
  children: ReactNode;
}

export function DelayedTooltip({
  content,
  delayMs = 250,
  align = 'center',
  children,
}: DelayedTooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeBelow: boolean }>({
    top: 0,
    left: 0,
    placeBelow: false,
  });
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearPendingTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearPendingTimer, []);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const placeBelow = rect.top < 84;
    let left = rect.left + rect.width / 2;
    if (align === 'left') left = rect.left;
    if (align === 'right') left = rect.right;
    setCoords({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left,
      placeBelow,
    });
  };

  const handleEnter = () => {
    clearPendingTimer();
    timerRef.current = window.setTimeout(() => {
      updatePosition();
      setVisible(true);
    }, delayMs);
  };

  const handleLeave = () => {
    clearPendingTimer();
    setVisible(false);
  };

  const transformClass =
    align === 'left'
      ? coords.placeBelow
        ? 'translate-x-0 translate-y-0'
        : 'translate-x-0 -translate-y-full'
      : align === 'right'
      ? coords.placeBelow
        ? '-translate-x-full translate-y-0'
        : '-translate-x-full -translate-y-full'
      : coords.placeBelow
      ? '-translate-x-1/2 translate-y-0'
      : '-translate-x-1/2 -translate-y-full';

  return (
    <span
      ref={triggerRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
    >
      {children}
      {visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            role="tooltip"
            style={{ top: coords.top, left: coords.left }}
            className={`pointer-events-none fixed z-[100] w-max max-w-[240px] rounded-[6px] border border-[var(--border-main)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-left text-[11px] font-normal normal-case tracking-normal leading-snug text-[var(--text-hero)] shadow-xl ${transformClass}`}
          >
            {content}
          </span>,
          document.body,
        )}
    </span>
  );
}
