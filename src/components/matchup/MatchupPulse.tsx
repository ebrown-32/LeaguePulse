'use client';

/**
 * A matchup's pulse, for the matchup itself (the detail sheet): how it's going, the chances, and
 * what to watch for.
 *
 *   SwingPanel   the win chance through the week, play by play, and the plays that moved it
 *                (before kickoff: the pregame picture).
 *   WatchFor     the NFL games still to decide it, ranked by leverage (lib/live/watchGuide):
 *                how much win probability each game can still swing, and whose players are in it.
 */

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import SwingPanel from '@/components/swing/SwingPanel';
import { InfoTip } from '@/components/ui/Hint';
import { Radio } from '@/components/icons';
import { cn } from '@/lib/utils';
import type { WatchGame, WatchGuide, WatchPlayer } from '@/lib/live/watchGuide';

const TEAM_KEY = 'lp_my_team_v1';

/** The visitor's own team, as Game Day and the home page remember it. */
export function readTeam(): string | null { try { return localStorage.getItem(TEAM_KEY); } catch { return null; } }

function kickoff(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(d);
}

/** The watch guide for one side of a matchup, refreshed while games are on. */
function useGuide(user: string | null | undefined, week?: number): WatchGuide | null | undefined {
  const [guide, setGuide] = useState<WatchGuide | null | undefined>(undefined);
  useEffect(() => {
    if (user === undefined) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    setGuide(undefined);
    const load = async () => {
      try {
        const q = new URLSearchParams();
        if (user) q.set('user', user);
        if (week) q.set('week', String(week));
        const d = await fetch(`/api/watch?${q}`, { cache: 'no-store' }).then(r => r.json());
        if (cancelled) return;
        const g: WatchGuide | null = d?.guide ?? null;
        setGuide(g);
        const live = (g?.games ?? []).some(x => x.state === 'in');
        if (document.visibilityState === 'visible') timer = setTimeout(load, live ? 30_000 : 180_000);
      } catch { if (!cancelled) setGuide(null); }
    };
    load();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [user, week]);
  return guide;
}

function Names({ players, mine, label }: { players: WatchPlayer[]; mine: boolean; label: string }) {
  if (!players.length) return null;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1">
      <span className="mr-0.5 max-w-[9rem] truncate text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{label}</span>
      {players.map(p => (
        <span key={p.playerId} className={cn(
          'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
          mine ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground',
        )}>
          <span className="text-[9px] font-bold uppercase opacity-70">{p.position}</span>
          {p.name.split(' ').slice(-1)[0]}
          {p.points != null && p.phase !== 'upcoming' && <span className="lp-num opacity-80">{p.points.toFixed(1)}</span>}
        </span>
      ))}
    </span>
  );
}

function GameRow({ g, max, i, labels }: { g: WatchGame; max: number; i: number; labels: [string, string] }) {
  const reduce = useReducedMotion();
  const live = g.state === 'in';
  const pts = Math.round(g.leverage * 100);
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
      className="rounded-xl border border-border bg-background/50 p-3"
    >
      <div className="flex items-center gap-2">
        <span className="font-display text-[13.5px] font-bold text-foreground">{g.away.abbr} at {g.home.abbr}</span>
        {live
          ? <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400"><Radio className="h-3 w-3" />{g.detail}{g.hot ? ', red zone' : ''}</span>
          : <span className="text-[11px] text-muted-foreground">{kickoff(g.kickoff)}{g.broadcast ? `, ${g.broadcast}` : ''}</span>}
        <span className="ml-auto text-right">
          <span className="lp-num text-[15px] font-black text-foreground">{pts}%</span>
          <span className="ml-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">swing</span>
        </span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <motion.span className="block h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${Math.max(4, (g.leverage / max) * 100)}%` }} transition={{ duration: 0.6 }} />
      </div>
      {(g.mine.length > 0 || g.theirs.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          <Names players={g.mine} mine label={labels[0]} />
          <Names players={g.theirs} mine={false} label={labels[1]} />
        </div>
      )}
    </motion.li>
  );
}

/** The games still to decide it, most leverage first. Nothing once every game is played. */
export function WatchFor({ guide, limit = 4, className }: { guide: WatchGuide; limit?: number; className?: string }) {
  // "Yours" only when it is: someone else's matchup is labelled by its teams.
  const own = guide.me?.userId != null && guide.me.userId === readTeam();
  const labels: [string, string] = own ? ['Yours', 'Theirs'] : [guide.me?.teamName ?? '', guide.opponent?.teamName ?? ''];
  const games = guide.games.filter(g => g.state !== 'post' && g.leverage >= 0.01).sort((x, y) => y.leverage - x.leverage).slice(0, limit);
  if (!games.length) return null;
  const max = games[0].leverage;
  return (
    <div className={className}>
      <p className="mb-2 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        What to watch
        <InfoTip>The NFL games still to play that can move this matchup most. The swing is how far the win chance moves between a good day and a bad one for the players in that game.</InfoTip>
      </p>
      <ol className="space-y-2">{games.map((g, i) => <GameRow key={g.id} g={g} max={max} i={i} labels={labels} />)}</ol>
    </div>
  );
}

/** Swings and what to watch, for any matchup of the current season. */
export function MatchupPulse({ week, a, b, current, guide: given, alerts = false, className }: { week: number; a: string; b: string; current: boolean; guide?: WatchGuide; alerts?: boolean; className?: string }) {
  const fetched = useGuide(current && !given ? a : undefined, week);
  const guide = given ?? fetched;
  const watch = current && guide && guide.me?.userId === a && guide.opponent?.userId === b ? guide : null;
  return (
    <div className={cn('space-y-5', className)}>
      <SwingPanel week={week} a={a} b={b} alerts={alerts} />
      {watch && <WatchFor guide={watch} />}
    </div>
  );
}
