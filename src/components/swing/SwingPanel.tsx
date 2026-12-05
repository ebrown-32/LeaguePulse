'use client';

/**
 * A matchup's swings (lib/live/swing), from one team's side: its chance of winning through the
 * whole week, the plays that moved it most, and, while games are on, how nervy it is right now.
 *
 *   The line      the chance through the week, green above even, the opponent's colour below.
 *                 Hours with no game in them are folded away (a Sunday night to Monday night is a
 *                 notch, not half the chart). Hover or drag for any moment: the score, the chance,
 *                 the play.
 *   The swings    the biggest plays, each with what it did to the chance (before, after).
 *   The sweat     while it's live: how close it is and how much it's been moving lately.
 *   The verdict   once it's over: what kind of game it was (a comeback from 9%, a collapse, a
 *                 thriller), how often the favourite changed, how much the line moved in all.
 *
 * Polls while live (a play lands every few seconds somewhere); still once it's over.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { MatchupStatus, Story } from '@/lib/live/swingServer';
import AlertsButton from './AlertsButton';
import { InfoTip } from '@/components/ui/Hint';
import { sideOf } from '@/lib/live/swingSide';

const pct = (p: number) => `${Math.round(p * 100)}%`;
const time = (t: number) => new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

export { sideOf };

/** Folds the dead hours: each stretch over 40 minutes with nothing moving is shown as a notch. */
function foldTime(ts: number[]) {
  const GAP = 40 * 60_000, NOTCH = 12 * 60_000;
  const xs: number[] = [], breaks: number[] = [];
  let acc = 0;
  ts.forEach((t, i) => {
    if (i) { const d = t - ts[i - 1]; if (d > GAP) { acc += NOTCH; breaks.push(acc - NOTCH / 2); } else acc += d; }
    xs.push(acc);
  });
  return { xs, breaks, span: Math.max(1, acc) };
}

export function SwingChart({ story, userId, height = 190, onHover }: { story: Story; userId: string; height?: number; onHover?: (i: number | null) => void }) {
  const reduce = useReducedMotion();
  const v = sideOf(story, userId);
  const pts = story.points;
  const box = useRef<HTMLDivElement>(null);
  const [hot, setHot] = useState<number | null>(null);
  const W = 640, H = height, pad = { t: 10, b: 18, l: 0, r: 0 };
  const { xs, breaks, span } = useMemo(() => foldTime(pts.map(p => p.t)), [pts]);
  const x = (i: number) => pad.l + (xs[i] / span) * (W - pad.l - pad.r);
  const y = (p: number) => pad.t + (1 - p) * (H - pad.t - pad.b);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v.p(p.p)).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${y(0.5)}L${x(0).toFixed(1)},${y(0.5)}Z`;
  // The biggest swings, marked on the line.
  const marks = useMemo(() => story.swings.slice(0, 5).map(s => {
    let i = pts.findIndex(p => p.t >= s.t); if (i < 0) i = pts.length - 1;
    return { s, i };
  }), [story, pts]);
  const id = `sw-${story.season}-${story.week}-${story.matchupId}`;

  const pick = (clientX: number) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    const fx = ((clientX - r.left) / r.width) * W;
    let best = 0, d = Infinity;
    for (let i = 0; i < pts.length; i++) { const dd = Math.abs(x(i) - fx); if (dd < d) { d = dd; best = i; } }
    setHot(best); onHover?.(best);
  };
  const h = hot !== null ? pts[hot] : null;
  const atHot = h ? story.swings.find(s => Math.abs(s.t - h.t) < 90_000) : null;

  return (
    <div ref={box} className="relative select-none touch-pan-y" onPointerMove={e => pick(e.clientX)} onPointerDown={e => pick(e.clientX)}
      onPointerLeave={() => { setHot(null); onHover?.(null); }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" style={{ height }} role="img"
        aria-label={`${v.me.name}'s chance of winning through the week: ${pct(v.p(pts[0].p))} before kickoff, ${pct(v.p(pts[pts.length - 1].p))} ${story.verdict.final ? 'at the end' : 'now'}.`}>
        <defs>
          <clipPath id={`${id}-up`}><rect x="0" y="0" width={W} height={y(0.5)} /></clipPath>
          <clipPath id={`${id}-down`}><rect x="0" y={y(0.5)} width={W} height={H - y(0.5)} /></clipPath>
          <linearGradient id={`${id}-g1`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.38" /><stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.04" /></linearGradient>
          <linearGradient id={`${id}-g2`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#f59e0b" stopOpacity="0.38" /><stop offset="1" stopColor="#f59e0b" stopOpacity="0.04" /></linearGradient>
        </defs>
        {[0.25, 0.75].map(k => <line key={k} x1="0" x2={W} y1={y(k)} y2={y(k)} className="stroke-border" strokeDasharray="2 4" />)}
        <line x1="0" x2={W} y1={y(0.5)} y2={y(0.5)} className="stroke-foreground/25" />
        {breaks.map((b, i) => <g key={i}><line x1={(b / span) * W} x2={(b / span) * W} y1={pad.t} y2={H - pad.b} className="stroke-border" strokeDasharray="1 3" /></g>)}
        <motion.g initial={reduce ? false : { clipPath: 'inset(0 100% 0 0)' }} animate={{ clipPath: 'inset(0 0% 0 0)' }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}>
          <path d={area} fill={`url(#${id}-g1)`} clipPath={`url(#${id}-up)`} />
          <path d={area} fill={`url(#${id}-g2)`} clipPath={`url(#${id}-down)`} />
          <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.2" strokeLinejoin="round" clipPath={`url(#${id}-up)`} />
          <path d={line} fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeLinejoin="round" clipPath={`url(#${id}-down)`} />
          {marks.map(({ s, i }) => {
            const up = v.p(s.after) > v.p(s.before);
            return <circle key={s.id} cx={x(i)} cy={y(v.p(pts[i].p))} r="4.5" className={up ? 'fill-primary' : 'fill-amber-500'} stroke="hsl(var(--card))" strokeWidth="2" />;
          })}
        </motion.g>
        {h && <line x1={x(hot!)} x2={x(hot!)} y1={pad.t} y2={H - pad.b} className="stroke-foreground/40" />}
        {h && <circle cx={x(hot!)} cy={y(v.p(h.p))} r="5" fill="hsl(var(--card))" stroke="currentColor" strokeWidth="2" className="text-foreground" />}
        <text x="4" y={y(0.75) - 4} className="fill-muted-foreground text-[10px]">75%</text>
        <text x="4" y={y(0.25) - 4} className="fill-muted-foreground text-[10px]">25%</text>
        <text x="4" y={H - 4} className="fill-muted-foreground text-[10px]">{time(pts[0].t + 60_000)}</text>
        <text x={W - 4} y={H - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">{story.verdict.final ? 'Final' : 'Now'}</text>
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-1 z-10 w-56 rounded-xl border border-border bg-card/95 p-2.5 text-[11.5px] shadow-lg backdrop-blur"
          style={{ left: `clamp(0px, calc(${(x(hot!) / W) * 100}% - 112px), calc(100% - 224px))` }}>
          <p className="font-semibold text-muted-foreground">{time(h.t)}</p>
          <p className="mt-0.5 flex items-baseline justify-between gap-2"><span className="lp-num text-[17px] font-black text-foreground">{pct(v.p(h.p))}</span><span className="lp-num font-semibold text-foreground">{(v.mine('host') ? h.h : h.g).toFixed(1)} to {(v.mine('host') ? h.g : h.h).toFixed(1)}</span></p>
          {atHot && <p className="mt-1 line-clamp-3 text-foreground/85">{atHot.text}</p>}
        </div>
      )}
    </div>
  );
}

/** How nervy it is right now: how close, and how much it has moved in the last half hour. */
function sweat(story: Story) {
  const last = story.points[story.points.length - 1];
  const close = 1 - Math.abs(2 * last.p - 1);
  let moved = 0;
  for (let i = story.points.length - 1; i > 0 && story.points[i].t > last.t - 30 * 60_000; i--) moved += Math.abs(story.points[i].p - story.points[i - 1].p);
  const v = Math.max(0, Math.min(1, close * 0.6 + Math.min(1, moved / 0.25) * 0.4));
  return { v, label: v >= 0.8 ? 'Unwatchable' : v >= 0.6 ? 'Sweating' : v >= 0.35 ? 'Tense' : 'Calm' };
}

export function SwingList({ story, userId, limit = 6, onPick }: { story: Story; userId: string; limit?: number; onPick?: (t: number) => void }) {
  const v = sideOf(story, userId);
  if (!story.swings.length) return <p className="text-[12.5px] text-muted-foreground">No plays from your starters yet.</p>;
  return (
    <ol className="space-y-2">
      {story.swings.slice(0, limit).map(s => {
        const d = v.p(s.after) - v.p(s.before), good = d >= 0;
        const who = s.credits.map(c => `${c.name} ${c.points > 0 ? '+' : ''}${c.points.toFixed(1)}`).join(', ');
        return (
          <li key={s.id}>
            <button type="button" onClick={() => onPick?.(s.t)} className="flex w-full items-start gap-2.5 rounded-xl p-2 text-left hover:bg-muted/50">
              <span className={cn('lp-num mt-0.5 w-14 shrink-0 rounded-lg py-1 text-center text-[12.5px] font-black', good ? 'bg-primary/15 text-primary' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300')}>
                {good ? '+' : ''}{Math.round(d * 100)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-foreground">{s.text}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">Q{s.period > 4 ? 'OT' : s.period} {s.clock}, {who}. {pct(v.p(s.before))} to {pct(v.p(s.after))}.</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function Verdict({ story, userId }: { story: Story; userId: string }) {
  const v = sideOf(story, userId), d = story.verdict;
  const chips: { k: string; v: string; tone?: string }[] = [];
  if (d.final && v.won !== null) chips.push({ k: v.won ? 'Won' : 'Lost', v: story.label, tone: v.won ? 'bg-primary/12 text-primary' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300' });
  chips.push({ k: 'Before kickoff', v: pct(v.p(d.pregame)) });
  if (d.final && v.won !== null) {
    if (v.won && d.comeback) chips.push({ k: 'Lowest it got', v: pct(d.comeback.p) });
    if (!v.won && d.heartbreak) chips.push({ k: 'Highest it got', v: pct(d.heartbreak.p) });
  }
  chips.push({ k: 'Favourite changed', v: `${d.leadChanges} time${d.leadChanges === 1 ? '' : 's'}` });
  chips.push({ k: 'Total swing', v: `${d.excitement} pts` });
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map(c => (
        <span key={c.k} className={cn('rounded-lg px-2.5 py-1.5 text-[11.5px]', c.tone ?? 'bg-muted/60 text-foreground')}>
          <span className="block text-[9.5px] font-bold uppercase tracking-[0.12em] opacity-70">{c.k}</span>
          <span className="lp-num font-black">{c.v}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * A matchup's swings at a glance, for under its stadium: a small line of the chance through the
 * week, where it stands, and the play that moved it most. Nothing until the first snap; the
 * whole story is a tap away, in the matchup.
 */
export function SwingGlance({ story, userId, className }: { story: Story; userId: string; className?: string }) {
  if (!story.swings.length && !story.verdict.final) return null;
  const v = sideOf(story, userId), pts = story.points;
  const now = v.p(pts[pts.length - 1].p);
  const t0 = pts[0].t, span = Math.max(1, pts[pts.length - 1].t - t0);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(((p.t - t0) / span) * 100).toFixed(1)},${((1 - v.p(p.p)) * 24).toFixed(1)}`).join('');
  const top = story.swings[0];
  const move = top ? Math.round((v.p(top.after) - v.p(top.before)) * 100) : 0;
  const who = top?.credits[0]?.name;
  return (
    <div className={cn('flex items-center gap-3 text-[12px]', className)}>
      <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 w-20 shrink-0 sm:w-24" aria-hidden>
        <line x1="0" x2="100" y1="12" y2="12" className="stroke-border" strokeWidth="1" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="hsl(var(--primary))" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="shrink-0 text-muted-foreground">
        {!story.verdict.final ? <><b className="lp-num font-black text-foreground">{pct(now)}</b> to win</>
          : <><b className="font-black text-foreground">{v.won ? 'Won' : v.won === false ? 'Lost' : 'Final'}</b>{v.won && story.verdict.comeback ? `, from ${pct(story.verdict.comeback.p)}` : v.won === false && story.verdict.heartbreak ? `, after ${pct(story.verdict.heartbreak.p)}` : ''}</>}
      </span>
      {top && who && (
        <span className="min-w-0 truncate text-muted-foreground">
          Biggest swing: {who}, <span className={cn('lp-num font-semibold', move >= 0 ? 'text-primary' : 'text-amber-600 dark:text-amber-400')}>{move >= 0 ? '+' : ''}{move}</span>
        </span>
      )}
    </div>
  );
}

/** SwingGlance for one matchup, fetched (and kept moving while it's live). */
export function SwingGlanceFor({ week, a, b, className }: { week: number; a: string; b: string; className?: string }) {
  const [story, setStory] = useState<Story | null>(null);
  useEffect(() => {
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => fetch(`/api/swing?week=${week}&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`)
      .then(r => r.json()).then(d => {
        if (cancelled) return;
        setStory(d.story ?? null);
        if (d.story && !d.story.verdict.final && document.visibilityState === 'visible') timer = setTimeout(load, 60_000);
      }).catch(() => {});
    load();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [week, a, b]);
  return story ? <SwingGlance story={story} userId={a} className={className} /> : null;
}

/** Where a matchup stands without its line: the pregame picture, or the scoreboard when the play by play is down. */
function Standing({ status: s, className, alerts }: { status: MatchupStatus; className?: string; alerts: string | null }) {
  const kick = s.kickoff.at ? new Date(s.kickoff.at).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })
    : s.kickoff.day ? new Date(`${s.kickoff.day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' }) : null;
  const pre = s.phase === 'upcoming';
  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Swings{pre ? ', before kickoff' : s.phase === 'live' ? ', live' : ''}<InfoTip>Your chance of winning through the week. Every NFL play your starters and theirs are in moves it.</InfoTip></p>
          <p className="text-[13px] text-foreground"><b className="lp-num text-[20px] font-black">{pct(s.p)}</b> {pre ? 'to win, going in' : s.phase === 'live' ? 'to win right now' : 'at the end'}</p>
        </div>
        {alerts && <AlertsButton userId={alerts} />}
      </div>
      {/* The line so far: flat at the pregame chance, waiting for the first snap. */}
      <div className="relative h-24 overflow-hidden rounded-xl border border-dashed border-border bg-muted/30">
        <span className="absolute inset-x-0 top-1/2 border-t border-foreground/15" />
        <span className="absolute inset-x-3 border-t-2 border-primary" style={{ top: `${(1 - s.p) * 100}%` }} />
        {pre && kick && <span className="absolute right-3 top-2 text-[10.5px] font-semibold text-muted-foreground">Kicks off {kick}</span>}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { k: pre ? 'Projected' : 'Score', v: pre ? `${s.a.projected.toFixed(1)} to ${s.b.projected.toFixed(1)}` : `${s.a.score.toFixed(1)} to ${s.b.score.toFixed(1)}` },
          { k: pre ? 'Starters' : 'Still to play', v: `${s.a.left} v ${s.b.left}` },
          pre ? { k: 'Projected margin', v: `${s.a.projected - s.b.projected >= 0 ? '+' : ''}${(s.a.projected - s.b.projected).toFixed(1)}` }
            : { k: 'Projected final', v: `${s.a.projected.toFixed(1)} to ${s.b.projected.toFixed(1)}` },
        ].map(x => <div key={x.k} className="rounded-xl bg-muted/50 px-2 py-2"><p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{x.k}</p><p className="lp-num mt-0.5 text-[13px] font-black">{x.v}</p></div>)}
      </div>
    </div>
  );
}

/** The whole panel, fetched: Game Day's matchup, a past week's, any two teams. */
export default function SwingPanel({ season, week, a, b, className, alerts = false }: { season?: number | string; week: number; a: string; b: string; className?: string; alerts?: boolean }) {
  const [story, setStory] = useState<Story | null>(null);
  const [status, setStatus] = useState<MatchupStatus | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');
  useEffect(() => {
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const r = await fetch(`/api/swing?${season ? `season=${season}&` : ''}week=${week}&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, { cache: 'no-store' });
        const d = await r.json();
        if (cancelled) return;
        if (!r.ok) { setState('error'); return; }
        setStory(d.story ?? null); setStatus(d.status ?? null);
        setState(d.story || d.status ? 'ready' : 'none');
        // While it's being played, again shortly; before kickoff, every few minutes (not in a hidden tab).
        const live = d.story ? !d.story.verdict.final : d.status?.phase === 'live';
        const soon = d.status?.phase === 'upcoming';
        if ((live || soon) && document.visibilityState === 'visible') timer = setTimeout(load, live ? 15_000 : 180_000);
      } catch { if (!cancelled) setState('error'); }
    };
    load();
    const onVis = () => { if (document.visibilityState === 'visible') { if (timer) clearTimeout(timer); load(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelled = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [season, week, a, b]);

  if (state === 'loading') return <div className={cn('lp-skeleton h-56 rounded-2xl', className)} />;
  if (state !== 'ready') {
    return state === 'none' ? null : <p className={cn('text-[12.5px] text-muted-foreground', className)}>The swings couldn&apos;t be worked out right now.</p>;
  }
  // No line yet (before kickoff), or none to be had (the play by play is down): where it stands.
  const started = story && (story.swings.length > 0 || story.verdict.final);
  if (!story || !started) return status ? <Standing status={status} className={className} alerts={alerts ? a : null} /> : null;
  const v = sideOf(story, a), live = !story.verdict.final, sw = live ? sweat(story) : null;
  const now = story.points[story.points.length - 1];
  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Swings{live ? ', live' : ''}<InfoTip>Your chance of winning through the week. Every NFL play your starters and theirs are in moves it. Points per play are estimated from the play by play; the line always ends on the official score.</InfoTip></p>
          <p className="text-[13px] text-foreground"><b className="lp-num text-[20px] font-black">{pct(v.p(now.p))}</b> {live ? 'to win right now' : v.won ? 'and the win' : v.won === false ? 'and the loss' : 'at the end'}</p>
        </div>
        {sw && (
          <div className="min-w-[150px]">
            <p className="flex justify-between gap-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground"><span className="flex items-center gap-1.5">Sweat meter<InfoTip>How close it is, and how much it has moved in the last half hour.</InfoTip></span><span className={cn(sw.v >= 0.6 ? 'text-red-600 dark:text-red-400' : 'text-foreground')}>{sw.label}</span></p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><motion.span className="block h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500" initial={{ width: 0 }} animate={{ width: `${Math.round(sw.v * 100)}%` }} transition={{ duration: 0.8 }} /></div>
          </div>
        )}
        {alerts && <AlertsButton userId={a} />}
      </div>
      <SwingChart story={story} userId={a} />
      {story.verdict.final && <Verdict story={story} userId={a} />}
      <div>
        <p className="mb-1 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{live ? 'The plays moving it' : 'The plays that decided it'}</p>
        <SwingList story={story} userId={a} limit={live ? 5 : 6} />
      </div>
    </div>
  );
}
