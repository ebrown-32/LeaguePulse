'use client';

/**
 * The league's biggest swings, from every week told so far (api/swing/board): the greatest
 * comebacks, the cruellest collapses, the wildest games and the biggest single plays, each
 * opening to its whole line. Shown on Matchups, under the week's games.
 */

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { BoardRow, Story } from '@/lib/live/swingServer';
import { SwingChart, SwingList, Verdict } from '@/components/swing/SwingPanel';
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

export default function SwingBoard({ className }: { className?: string }) {
  const [b, setB] = useState<Board | null | undefined>(undefined);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('comebacks');
  useEffect(() => { fetch('/api/swing/board').then(r => r.json()).then(d => setB(d?.unavailable || d?.error ? null : d)).catch(() => setB(null)); }, []);
  if (b === undefined) return null;
  // Nothing told yet (or no archive): the section just isn't there.
  if (b === null || !(b.comebacks.length + b.collapses.length + b.wildest.length + b.plays.length)) return null;
  const t = TABS.find(x => x.id === tab)!;
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-[20px] font-black text-foreground">The biggest swings</h2>
          <p className="text-[12.5px] text-muted-foreground">Every game the league has played, told as its win chance.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 overflow-x-auto rounded-xl bg-muted/60 p-1" role="tablist">
            {TABS.map(x => (
              <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}
                className={cn('shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-bold transition-colors', tab === x.id ? 'bg-card text-foreground shadow' : 'text-muted-foreground hover:text-foreground')}>{x.label}</button>
            ))}
          </div>
          <InfoTip side="bottom">{t.blurb} {b.weeks} week{b.weeks === 1 ? '' : 's'} so far; older seasons fill in daily.</InfoTip>
        </div>
      </div>
      <BoardList rows={b[tab].slice(0, 8)} kind={tab} />
    </section>
  );
}
