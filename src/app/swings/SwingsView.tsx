'use client';

/**
 * Swings: the league's games told as their win probability (lib/live/swing).
 *
 *   The board    the greatest comebacks, the cruellest collapses, the wildest games and the
 *                biggest single plays, from every week told so far (api/swing/board). Tap one
 *                for its whole line.
 *   Any week     every matchup of a week, each as a little line, the closest first.
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { BoardRow, Story } from '@/lib/live/swingServer';
import { SwingChart, SwingList, Verdict } from '@/components/swing/SwingPanel';
import { swingSize } from '@/lib/live/swing';
import { InfoTip } from '@/components/ui/Hint';

const pct = (p: number) => `${Math.round(p * 100)}%`;
type Board = { comebacks: BoardRow[]; collapses: BoardRow[]; wildest: BoardRow[]; plays: BoardRow[]; weeks: number; seasons: number[] };
const TABS = [
  { id: 'comebacks', label: 'Comebacks', blurb: 'Won from furthest behind: the winner\'s lowest chance of the week.' },
  { id: 'collapses', label: 'Collapses', blurb: 'Lost from furthest ahead: the loser\'s highest chance of the week.' },
  { id: 'wildest', label: 'Wildest', blurb: 'The most movement in the line, start to finish.' },
  { id: 'plays', label: 'Biggest plays', blurb: 'One play, the biggest change in a matchup\'s odds.' },
] as const;

function Face({ src, size = 26 }: { src: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element
  return src && !broken ? <img onError={() => setBroken(true)} src={src} alt="" width={size} height={size} className="shrink-0 rounded-full bg-muted object-cover" style={{ width: size, height: size }} /> : <span className="shrink-0 rounded-full bg-muted" style={{ width: size, height: size }} />;
}

/** One game's line, small: the winner's chance through the week. */
function Spark({ story, userId }: { story: Story; userId: string }) {
  const host = story.host.userId === userId, pts = story.points;
  const t0 = pts[0].t, span = Math.max(1, pts[pts.length - 1].t - t0);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(((p.t - t0) / span) * 100).toFixed(1)},${((1 - (host ? p.p : 1 - p.p)) * 30).toFixed(1)}`).join('');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <line x1="0" x2="100" y1="15" y2="15" className="stroke-border" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke="hsl(var(--primary))" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function StoryOpen({ season, week, a, b, onClose }: { season: number; week: number; a: string; b: string; onClose: () => void }) {
  const [story, setStory] = useState<Story | null | undefined>(undefined);
  useEffect(() => { fetch(`/api/swing?season=${season}&week=${week}&a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`).then(r => r.json()).then(d => setStory(d.story ?? null)).catch(() => setStory(null)); }, [season, week, a, b]);
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="mt-3 space-y-3 rounded-2xl border border-border bg-background/40 p-3 sm:p-4">
        {story === undefined ? <div className="lp-skeleton h-48 rounded-xl" /> : !story ? <p className="text-[12.5px] text-muted-foreground">Unavailable.</p> : (
          <>
            <SwingChart story={story} userId={a} />
            <Verdict story={story} userId={a} />
            <SwingList story={story} userId={a} limit={5} />
          </>
        )}
        <button type="button" onClick={onClose} className="text-[12px] font-semibold text-muted-foreground hover:text-foreground">Close</button>
      </div>
    </motion.div>
  );
}

function BoardList({ rows, kind }: { rows: BoardRow[]; kind: (typeof TABS)[number]['id'] }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<string | null>(null);
  if (!rows.length) return <p className="rounded-2xl border border-dashed border-border p-6 text-center text-[13px] text-muted-foreground">Nothing here yet.</p>;
  return (
    <ol className="space-y-2.5">
      {rows.map((r, i) => {
        const win = r.winner === 'host' ? r.host : r.guest, lose = r.winner === 'host' ? r.guest : r.host;
        const key = `${r.season}-${r.week}-${r.matchupId}`;
        const stat = kind === 'comebacks' ? pct(r.comeback ?? 0) : kind === 'collapses' ? pct(r.heartbreak ?? 0) : kind === 'wildest' ? `${r.excitement}` : `${r.biggest.toFixed(0)}`;
        const statLabel = kind === 'comebacks' ? 'lowest chance' : kind === 'collapses' ? 'highest chance' : kind === 'wildest' ? 'pts of swing' : 'pt swing';
        const lead = kind === 'collapses' ? lose : win, other = kind === 'collapses' ? win : lose;
        return (
          <motion.li key={key} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className="rounded-2xl border border-border bg-card p-3 sm:p-4">
            <button type="button" onClick={() => setOpen(o => (o === key ? null : key))} className="flex w-full items-center gap-3 text-left" aria-expanded={open === key}>
              <span className={cn('lp-num w-6 shrink-0 text-center text-[15px] font-black', i < 3 ? 'text-primary' : 'text-muted-foreground')}>{i + 1}</span>
              <Face src={lead.avatar} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-black text-foreground">{lead.name}</span>
                <span className="block truncate text-[11.5px] text-muted-foreground">
                  {kind === 'collapses' ? 'lost to' : 'beat'} {other.name}, {Math.max(r.host.score, r.guest.score).toFixed(1)} to {Math.min(r.host.score, r.guest.score).toFixed(1)}. {r.season} week {r.week}.
                </span>
                {kind === 'plays' && r.top && <span className="mt-0.5 line-clamp-1 block text-[11.5px] text-foreground/80">{r.top.text}</span>}
              </span>
              <span className="shrink-0 text-right">
                <span className={cn('lp-num block text-[22px] font-black leading-none', kind === 'collapses' ? 'text-amber-600 dark:text-amber-400' : 'text-primary')}>{stat}</span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{statLabel}</span>
              </span>
            </button>
            {open === key && <StoryOpen season={r.season} week={r.week} a={lead.userId} b={other.userId} onClose={() => setOpen(null)} />}
          </motion.li>
        );
      })}
    </ol>
  );
}

function WeekBrowser({ seasons }: { seasons: number[] }) {
  const [season, setSeason] = useState<number | null>(seasons[0] ?? null);
  const [week, setWeek] = useState(1);
  const [stories, setStories] = useState<Story[] | null | undefined>(undefined);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    if (!season) return;
    setStories(undefined); setOpen(null);
    fetch(`/api/swing?season=${season}&week=${week}`).then(r => r.json()).then(d => setStories(d.stories ?? null)).catch(() => setStories(null));
  }, [season, week]);
  const sorted = useMemo(() => [...(stories ?? [])].sort((a, b) => b.verdict.excitement - a.verdict.excitement), [stories]);
  if (!season) return null;
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-[20px] font-black">Any week</h2>
        <select value={season} onChange={e => setSeason(Number(e.target.value))} aria-label="Season" className="h-9 rounded-lg border border-border bg-card px-2 text-[13px] font-semibold">
          {seasons.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={week} onChange={e => setWeek(Number(e.target.value))} aria-label="Week" className="h-9 rounded-lg border border-border bg-card px-2 text-[13px] font-semibold">
          {Array.from({ length: 18 }, (_, i) => <option key={i + 1} value={i + 1}>Week {i + 1}</option>)}
        </select>
      </div>
      {stories === undefined ? <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map(i => <div key={i} className="lp-skeleton h-28 rounded-2xl" />)}</div>
        : !sorted.length ? <p className="rounded-2xl border border-dashed border-border p-6 text-center text-[13px] text-muted-foreground">Nothing for that week yet.</p>
        : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {sorted.map(s => {
              const w = s.verdict.winner === 'guest' ? s.guest : s.host, l = w === s.host ? s.guest : s.host;
              return (
                <li key={s.matchupId} className={cn('rounded-2xl border border-border bg-card p-3', open === s.matchupId && 'sm:col-span-2')}>
                  <button type="button" onClick={() => setOpen(o => (o === s.matchupId ? null : s.matchupId))} className="w-full text-left" aria-expanded={open === s.matchupId}>
                    <p className="flex items-center gap-2 text-[13px]"><Face src={w.avatar} size={22} /><b className="truncate">{w.name}</b><span className="lp-num ml-auto font-black">{w.score.toFixed(1)}</span></p>
                    <p className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground"><Face src={l.avatar} size={22} /><span className="truncate">{l.name}</span><span className="lp-num ml-auto">{l.score.toFixed(1)}</span></p>
                    <Spark story={s} userId={w.userId} />
                    <p className="text-[11px] font-semibold text-muted-foreground">{s.label}{s.swings[0] ? `. Biggest play: ${Math.abs(swingSize(s.swings[0])).toFixed(0)} pts` : ''}</p>
                  </button>
                  {open === s.matchupId && (
                    <div className="mt-3 space-y-3 border-t border-border pt-3">
                      <SwingChart story={s} userId={w.userId} />
                      <Verdict story={s} userId={w.userId} />
                      <SwingList story={s} userId={w.userId} limit={5} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}

export default function SwingsView() {
  const [b, setB] = useState<Board | null | undefined>(undefined);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('comebacks');
  useEffect(() => { fetch('/api/swing/board').then(r => r.json()).then(d => setB(d?.unavailable || d?.error ? null : d)).catch(() => setB(null)); }, []);
  if (b === undefined) return <div className="space-y-3">{[0, 1, 2].map(i => <div key={i} className="lp-skeleton h-24 rounded-2xl" />)}</div>;
  if (b === null) return <p className="rounded-2xl border border-border bg-card p-6 text-center text-[13.5px] text-muted-foreground">Swing history isn&apos;t available for this league.</p>;
  const t = TABS.find(x => x.id === tab)!;
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/60 p-1" role="tablist">
            {TABS.map(x => (
              <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}
                className={cn('shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-bold transition-colors', tab === x.id ? 'bg-card text-foreground shadow' : 'text-muted-foreground hover:text-foreground')}>{x.label}</button>
            ))}
          </div>
          <InfoTip side="bottom">{t.blurb} {b.weeks} week{b.weeks === 1 ? '' : 's'} so far; older seasons fill in daily.</InfoTip>
        </div>
        <BoardList rows={b[tab]} kind={tab} />
      </section>
      <WeekBrowser seasons={b.seasons} />
    </div>
  );
}
