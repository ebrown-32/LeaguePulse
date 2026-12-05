'use client';

/**
 * December's decoration, on every league's site through the month (the visitor's own calendar):
 * a string of small bulbs along the top edge, each twinkling on its own slow beat. Meant to be
 * noticed once and then forgotten. Reduced motion (the visitor's or the league's) keeps them lit
 * and still. Off the rest of the year, and drawn only after the page is up, so the server's page
 * is the same every month.
 */

import { useEffect, useState } from 'react';

const BULBS = ['#ef4444', '#f5c451', '#22c55e', '#e8f1ff'];
/** Between the string's hanging points. */
const SPAN = 120;
const SAG = 7;

function reducedMotion(): boolean {
  return document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Lights({ still }: { still: boolean }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    on();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  if (!w) return null;
  const spans = Math.ceil(w / SPAN) + 1;
  // The wire: a shallow sag between each pair of hooks.
  const wire = Array.from({ length: spans }, (_, i) => `${i ? '' : 'M0,1 '}Q${i * SPAN + SPAN / 2},${1 + SAG * 2} ${(i + 1) * SPAN},1`).join(' ');
  // Two bulbs to a span, hung from the wire where it is.
  const bulbs = Array.from({ length: spans * 2 }, (_, k) => {
    const i = Math.floor(k / 2), t = k % 2 ? 0.72 : 0.28;
    const x = i * SPAN + t * SPAN, y = 1 + 2 * (1 - t) * t * SAG * 2;
    return { x, y, c: BULBS[k % BULBS.length], tilt: (k % 3 - 1) * 9, dur: 2.6 + ((k * 7) % 5) * 0.45, delay: -((k * 13) % 9) * 0.37 };
  });
  return (
    <svg className="lp-holiday-lights" width={w} height={22} viewBox={`0 0 ${w} 22`} aria-hidden>
      <path d={wire} fill="none" stroke="hsl(var(--foreground) / 0.28)" strokeWidth="1" />
      {bulbs.map((b, k) => (
        <g key={k} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.tilt})`}>
          <rect x="-1.6" y="0" width="3.2" height="2.6" rx="0.6" fill="hsl(var(--foreground) / 0.45)" />
          <ellipse
            cx="0" cy="6.6" rx="2.6" ry="4" fill={b.c}
            className={still ? undefined : 'lp-holiday-bulb'}
            style={{ color: b.c, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }}
          />
        </g>
      ))}
    </svg>
  );
}

/** December only: the lights along the top. */
export default function HolidayDecor() {
  const [on, setOn] = useState<{ still: boolean } | null>(null);
  useEffect(() => {
    if (new Date().getMonth() !== 11) return;
    setOn({ still: reducedMotion() });
  }, []);
  if (!on) return null;
  return <Lights still={on.still} />;
}
