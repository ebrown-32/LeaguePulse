'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

/** The tooltip's width, and how close it may come to the edge of the screen. */
const TIP_W = 240;
const EDGE = 8;
import { cn } from '@/lib/utils';

/**
 * A quiet explanation attached to a label.
 *
 * The trigger is the label itself with a dotted underline, which reads as
 * "there is more here" without adding an icon to every metric on the page. The
 * existing Radix tooltip was not usable for this: it hardcodes a grey
 * background that ignores the palette, and it opens on hover only, so on a
 * phone the explanations were unreachable.
 *
 * Opens on hover and focus for a pointer, on tap for touch, and closes on
 * Escape or a click elsewhere.
 */
export default function Hint({
  label,
  children,
  className,
  side = 'top',
  bare = false,
  ariaLabel,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  side?: 'top' | 'bottom';
  /** No dotted underline: the trigger is an icon (InfoTip). */
  bare?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const id = useId();
  /** Where the tooltip sits on screen: it renders over the page, so no card can clip it. */
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);

  // Place it against the trigger, kept inside the screen, flipped below when there's no room above.
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      const vw = document.documentElement.clientWidth;
      const w = Math.min(TIP_W, vw - EDGE * 2);
      const h = tip.current?.offsetHeight ?? 80;
      const left = Math.min(Math.max(EDGE, r.left + r.width / 2 - w / 2), vw - w - EDGE);
      const below = side === 'bottom' ? r.bottom + 8 + h <= window.innerHeight || r.top - 8 - h < 0 : r.top - 8 - h < 0;
      setPos({ left, top: below ? r.bottom + 8 : r.top - 8 - h, below });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the tooltip has its real height
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open, side]);

  /**
   * Whether this device opens hints by hovering.
   *
   * On a mouse, hover already opened the hint by the time the click lands, so
   * a click that toggles closes what the user just pointed at. Click only
   * toggles where there is no hover to do the job.
   */
  const hoverCapable = () =>
    typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={wrap} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(o => (hoverCapable() ? true : !o))}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={ariaLabel}
        className={bare ? 'inline-flex cursor-help items-center text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:text-foreground'
          : 'cursor-help border-b border-dotted border-current/40 text-left leading-tight transition-colors hover:border-current'}
      >
        {label}
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {open && (
            <motion.span
              ref={tip}
              id={id}
              role="tooltip"
              initial={{ opacity: 0, y: pos?.below ? -4 : 4 }}
              animate={{ opacity: pos ? 1 : 0, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, width: Math.min(TIP_W, (typeof window !== 'undefined' ? document.documentElement.clientWidth : TIP_W) - EDGE * 2) }}
              className={cn(
                'pointer-events-none fixed z-[200] block',
                'rounded-lg border border-border bg-card p-2.5 text-left text-[11px] font-normal normal-case leading-relaxed tracking-normal',
                'text-muted-foreground shadow-xl',
              )}
            >
              {children}
            </motion.span>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </span>
  );
}

/** An info icon that explains what's next to it, on hover, focus or tap. */
export function InfoTip({ children, label = 'What is this?', side = 'top', className }: { children: React.ReactNode; label?: string; side?: 'top' | 'bottom'; className?: string }) {
  return (
    <Hint bare ariaLabel={label} side={side} className={cn('align-middle normal-case tracking-normal', className)}
      label={<svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9.5" /><path d="M12 11v5.5" /><circle cx="12" cy="7.6" r="0.6" fill="currentColor" /></svg>}>
      {children}
    </Hint>
  );
}
