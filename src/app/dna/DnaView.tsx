'use client';

/**
 * Manager DNA (lib/dna): every manager's scouting report.
 *
 *   The league   a card each: the archetype, the line that earns it, the shape of their game
 *   A manager    the whole report: the shape against the league, every trait with its number,
 *                lineup IQ season by season and the costliest call, when they make their moves
 *                (in the reader's own time zone), the trade ledger, the pickups and the ones that
 *                got away, the draft, luck, close games, rivals, and how to trade with them.
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { Dna } from '@/lib/dna/compute';
import { InfoTip } from '@/components/ui/Hint';
import { ChevronRight } from '@/components/icons';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const n0 = (x: number) => Math.round(x).toLocaleString('en-US');
const card = 'rounded-2xl border border-border bg-card';
const label = 'text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Face({ src, name, size = 44 }: { src: string | null; name: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  return src && !broken
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" width={size} height={size} onError={() => setBroken(true)} className="shrink-0 rounded-2xl bg-muted object-cover" style={{ width: size, height: size }} />
    : <span className="flex shrink-0 items-center justify-center rounded-2xl bg-primary/12 font-display font-black text-primary" style={{ width: size, height: size, fontSize: size * 0.4 }}>{name.slice(0, 1)}</span>;
}

/** The shape of a manager's game: six measures, each where it ranks in the league. */
export function Radar({ d, size = 220, compact = false }: { d: Dna; size?: number; compact?: boolean }) {
  const reduce = useReducedMotion();
  const R = size * 0.34, C = size / 2, n = d.radar.length;
  const pt = (i: number, k: number) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return [C + Math.cos(a) * R * k, C + Math.sin(a) * R * k]; };
  const shape = d.radar.map((x, i) => pt(i, Math.max(0.06, x.pct / 100)).join(',')).join(' ');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size }} className="shrink-0" role="img" aria-label={d.radar.map(x => `${x.axis}: ${x.pct}th percentile`).join(', ')}>
      {[0.5, 1].map(k => <polygon key={k} points={d.radar.map((_, i) => pt(i, k).join(',')).join(' ')} fill="none" className="stroke-border" strokeWidth={1} strokeDasharray={k === 0.5 ? '2 3' : undefined} />)}
      {d.radar.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={C} y1={C} x2={x} y2={y} className="stroke-border" strokeWidth={0.8} />; })}
      <motion.polygon points={shape} className="fill-primary/25 stroke-primary" strokeWidth={2} strokeLinejoin="round"
        initial={reduce ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} style={{ transformOrigin: `${C}px ${C}px` }} />
      {!compact && d.radar.map((x, i) => { const [lx, ly] = pt(i, 1.24); return <text key={x.axis} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[10px] font-bold">{x.axis}</text>; })}
    </svg>
  );
}

export function DnaGrid() {
  const [all, setAll] = useState<Dna[] | null | undefined>(undefined);
  const reduce = useReducedMotion();
  useEffect(() => { fetch('/api/dna').then(r => r.json()).then(d => setAll(d.managers ?? null)).catch(() => setAll(null)); }, []);
  if (all === undefined) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="lp-skeleton h-64 rounded-2xl" />)}</div>;
  if (!all?.length) return <p className={cn(card, 'p-6 text-center text-[13.5px] text-muted-foreground')}>Scouting reports aren&apos;t available for this league yet.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {all.map((d, i) => (
        <motion.li key={d.userId} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.45 }}>
          <Link href={`/dna/${encodeURIComponent(d.userId)}`} className={cn(card, 'group flex h-full flex-col overflow-hidden transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)]')}>
            <div className="relative bg-gradient-to-br from-primary/14 via-card to-card p-4">
              <div className="flex items-center gap-3">
                <Face src={d.avatar} name={d.name} />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-black text-foreground">{d.name}</p>
                  <p className="text-[11.5px] text-muted-foreground">{d.seasons[0]}{d.seasons.length > 1 ? ` to ${d.seasons[d.seasons.length - 1]}` : ''}, {d.record.w}-{d.record.l}{d.record.t ? `-${d.record.t}` : ''}{d.titles ? `, ${d.titles} title${d.titles === 1 ? '' : 's'}` : ''}</p>
                </div>
              </div>
              <p className="mt-3 font-display text-[22px] font-black leading-tight text-primary">{d.archetype.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-foreground/85">{d.archetype.roast}</p>
            </div>
            <div className="mt-auto flex items-center gap-3 border-t border-border p-3">
              <Radar d={d} size={92} compact />
              <ul className="min-w-0 flex-1 space-y-1 text-[11.5px]">
                <li className="flex justify-between gap-2"><span className="text-muted-foreground">Lineup IQ</span><b className="lp-num">{pct(d.lineup.efficiency)}</b></li>
                <li className="flex justify-between gap-2"><span className="text-muted-foreground">Moves a season</span><b className="lp-num">{d.moves.perSeason}</b></li>
                <li className="flex justify-between gap-2"><span className="text-muted-foreground">Trades</span><b className="lp-num">{d.trades.won}-{d.trades.lost}</b></li>
                <li className="flex justify-between gap-2"><span className="text-muted-foreground">Close games</span><b className="lp-num">{d.clutch.w}-{d.clutch.l}</b></li>
              </ul>
            </div>
            <span className="flex items-center justify-end gap-0.5 border-t border-border/60 px-3 py-2 text-[11.5px] font-semibold text-muted-foreground transition-colors group-hover:text-primary">
              Full report<ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </motion.li>
      ))}
    </ul>
  );
}

// ── A manager ────────────────────────────────────────────────────────────────

function Section({ title, children, note, className }: { title: string; children: React.ReactNode; note?: string; className?: string }) {
  return (
    <section className={cn(card, 'p-4 sm:p-5', className)}>
      <h2 className={cn(label, 'flex items-center gap-1.5')}>{title}{note && <InfoTip>{note}</InfoTip>}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
function Stat({ k, v, sub }: { k: string; v: React.ReactNode; sub?: React.ReactNode }) {
  return <div className="rounded-xl bg-muted/50 px-3 py-2.5"><p className={label}>{k}</p><p className="lp-num mt-0.5 text-[20px] font-black leading-tight">{v}</p>{sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}</div>;
}

/** When they make their moves, in the reader's time zone: a week of hours. */
function Clock({ hours }: { hours: number[] }) {
  const local = useMemo(() => {
    const off = -new Date().getTimezoneOffset() / 60; // hours ahead of UTC
    const out = new Array(168).fill(0);
    hours.forEach((n, i) => { out[((i + Math.round(off)) % 168 + 168) % 168] += n; });
    return out;
  }, [hours]);
  const max = Math.max(1, ...local);
  const total = local.reduce((a, b) => a + b, 0);
  const night = local.reduce((a, n, i) => a + (i % 24 < 5 ? n : 0), 0);
  const busiest = local.indexOf(max);
  if (!total) return <p className="text-[12.5px] text-muted-foreground">No timestamps on their moves.</p>;
  return (
    <div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: '34px repeat(24, minmax(0, 1fr))' }}>
        {DAYS.map((d, di) => [
          <span key={`l${d}`} className="text-[10px] font-semibold leading-[14px] text-muted-foreground">{d}</span>,
          ...Array.from({ length: 24 }, (_, h) => { const v = local[di * 24 + h]; return <span key={`${d}${h}`} title={`${d} ${h}:00, ${v} move${v === 1 ? '' : 's'}`} className="h-[14px] rounded-[3px]" style={{ background: v ? `hsl(var(--primary) / ${0.15 + 0.85 * (v / max)})` : 'hsl(var(--muted))' }} />; }),
        ])}
      </div>
      <div className="mt-1 grid text-[9.5px] text-muted-foreground" style={{ gridTemplateColumns: '34px repeat(24, minmax(0, 1fr))' }}>
        <span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 6 === 0 ? (h === 0 ? '12a' : h === 12 ? '12p' : h < 12 ? `${h}a` : `${h - 12}p`) : ''}</span>)}
      </div>
      <p className="mt-2 text-[12px] text-muted-foreground">Busiest: <b className="text-foreground">{DAYS[Math.floor(busiest / 24)]} around {busiest % 24 === 0 ? '12 a.m' : busiest % 24 < 12 ? `${busiest % 24} a.m` : busiest % 24 === 12 ? '12 p.m' : `${busiest % 24 - 12} p.m`}</b>. {night ? `${pct(night / total)} of their moves come between midnight and 5 a.m.` : 'Never after midnight.'}</p>
    </div>
  );
}

/** How to deal with them, from their numbers. */
function Tips({ d }: { d: Dna }) {
  const tips: string[] = [];
  const early = Object.entries(d.draft.early).sort((a, b) => b[1] - a[1]);
  const earlyTotal = early.reduce((a, [, n]) => a + n, 0);
  if (early[0] && earlyTotal >= 6 && early[0][1] / earlyTotal >= 0.45) tips.push(`They prize ${early[0][0]}s: ${pct(early[0][1] / earlyTotal)} of their first three rounds. Offer one, ask for the rest.`);
  if (d.moves.trades / Math.max(1, d.seasons.length) >= 1) tips.push(`They trade: ${d.moves.trades} deals. An offer won't offend them.`);
  else tips.push(`They rarely trade (${d.moves.trades} deal${d.moves.trades === 1 ? '' : 's'} ever). It will take an overpay.`);
  if (d.trades.count >= 3) tips.push(d.trades.net < 0 ? `Their trades have cost them ${n0(Math.abs(d.trades.net))} starter points. History says the deal goes your way.` : `Their trades have gained them ${n0(d.trades.net)} starter points. Check the fine print.`);
  if (d.draft.kept !== null) tips.push(d.draft.kept >= 0.5 ? 'They hold their draft picks: expect them to value their own guys over the market.' : 'They move on from draft picks fast. Their sell-low candidates are your buy-lows.');
  if (d.moves.biggestBid) tips.push(`On waivers they bid big: $${d.moves.biggestBid.amount} on ${d.moves.biggestBid.name} once.`);
  return <ul className="space-y-1.5">{tips.slice(0, 5).map(t => <li key={t} className="flex gap-2 text-[13px] text-foreground/90"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{t}</li>)}</ul>;
}

export function DnaReport({ userId }: { userId: string }) {
  const [data, setData] = useState<{ manager: Dna | null; league: { userId: string; name: string; archetype: string }[] } | null | undefined>(undefined);
  useEffect(() => { fetch(`/api/dna?user=${encodeURIComponent(userId)}`).then(r => r.json()).then(d => setData(d.unavailable || d.error ? null : d)).catch(() => setData(null)); }, [userId]);
  if (data === undefined) return <div className="space-y-4"><div className="lp-skeleton h-64 rounded-2xl" /><div className="lp-skeleton h-48 rounded-2xl" /></div>;
  const d = data?.manager;
  if (!d) return <p className={cn(card, 'p-6 text-center text-[13.5px] text-muted-foreground')}>No scouting report for this manager.</p>;
  const L = d.lineup, M = d.moves, T = d.trades;
  const nameOf = (u: string) => data!.league.find(x => x.userId === u)?.name ?? 'Another manager';
  const effMax = Math.max(0.01, ...L.perSeason.map(s => s.efficiency)), effMin = Math.min(...L.perSeason.map(s => s.efficiency), 1);
  const earlyTotal = Object.values(d.draft.early).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      <section className={cn(card, 'overflow-hidden')}>
        <div className="grid items-center gap-4 bg-gradient-to-br from-primary/15 via-card to-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <Face src={d.avatar} name={d.name} size={56} />
              <div className="min-w-0">
                <p className="truncate text-[18px] font-black">{d.name}</p>
                <p className="text-[12.5px] text-muted-foreground">{d.seasons.length} season{d.seasons.length === 1 ? '' : 's'} ({d.seasons[0]}{d.seasons.length > 1 ? ` to ${d.seasons[d.seasons.length - 1]}` : ''}), {d.record.w}-{d.record.l}{d.record.t ? `-${d.record.t}` : ''}{d.titles ? `, ${d.titles} title${d.titles === 1 ? '' : 's'}` : ''}{d.finals > d.titles ? `, ${d.finals - d.titles} more final${d.finals - d.titles === 1 ? '' : 's'}` : ''}</p>
              </div>
            </div>
            <p className={cn(label, 'mt-5')}>Archetype</p>
            <h2 className="font-display text-[30px] font-black leading-none text-primary sm:text-[38px]">{d.archetype.name}</h2>
            <p className="mt-2 max-w-xl text-[15px] leading-snug text-foreground">{d.archetype.roast}</p>
            {d.traits.length > 1 && (
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {d.traits.filter(t => t.id !== d.archetype.id).map(t => <li key={t.id} className="rounded-full border border-border bg-card px-2.5 py-1 text-[12px] font-bold" title={t.stat}>{t.name}</li>)}
              </ul>
            )}
          </div>
          <div className="mx-auto"><Radar d={d} size={240} /></div>
        </div>
        <ul className="divide-y divide-border border-t border-border">
          {d.traits.map(t => (
            <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 sm:px-6">
              <span className="text-[13.5px] font-black">{t.name}</span>
              <span className="text-[12.5px] text-muted-foreground">{t.stat}. <b className="text-foreground">{t.pct >= 50 ? `Top ${Math.max(1, 100 - t.pct)}%` : `Bottom ${Math.max(1, t.pct)}%`}</b> of the league.</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Lineup IQ" note="Every week's lineup against the best one the roster could have started, with its real points.">
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Of the best" v={pct(L.efficiency)} sub={`${L.weeks} weeks`} />
            <Stat k="Left on bench" v={n0(L.benchLost)} sub="points" />
            <Stat k="Lost anyway" v={L.lostOnBench} sub="with the win on the bench" />
          </div>
          {L.perSeason.length > 1 && (
            <div className="mt-4 flex h-24 items-end gap-1.5" aria-label="Lineup IQ by season">
              {L.perSeason.map(s => {
                const k = effMax > effMin ? (s.efficiency - effMin) / (effMax - effMin) : 1;
                return <div key={s.season} className="flex flex-1 flex-col items-center gap-1" title={`${s.season}: ${pct(s.efficiency)}, ${n0(s.benchLost)} points on the bench`}>
                  <span className="lp-num text-[9.5px] font-bold text-muted-foreground">{Math.round(s.efficiency * 100)}</span>
                  <span className="w-full rounded-t-md bg-primary" style={{ height: `${18 + k * 62}%`, opacity: 0.45 + k * 0.55 }} />
                  <span className="text-[9.5px] text-muted-foreground">&apos;{String(s.season).slice(2)}</span>
                </div>;
              })}
            </div>
          )}
          {L.worst && <p className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-[12.5px]"><b>The costliest call:</b> {L.worst.season} week {L.worst.week}, {n0(L.worst.lost)} points on the bench{L.worst.sat ? `, ${L.worst.sat.name}'s ${L.worst.sat.points} among them` : ''}.</p>}
        </Section>

        <Section title="When they move" note="Free-agent moves and trades, by the hour, in your time zone. Waiver claims run on the league's schedule, so they're left out.">
          <Clock hours={M.hours} />
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat k="Adds" v={M.adds} sub={`${M.perSeason} moves a season`} />
            <Stat k="Trades" v={M.trades} />
            <Stat k="Waiver budget" v={M.faabShare !== null ? pct(M.faabShare) : 'n/a'} sub={M.biggestBid ? `top bid $${M.biggestBid.amount}` : 'spent a season'} />
          </div>
        </Section>

        <Section title="The trade ledger" note={`${T.longTerm
          ? 'Starter points each side got from what it received, for as long as it kept it, across seasons. A traded pick counts as the player drafted with it.'
          : 'Starter points each side got from what it received, for the rest of that season.'}${T.unjudgedPicks ? ` ${T.unjudgedPicks} pick${T.unjudgedPicks === 1 ? '' : 's'} couldn't be traced to a player and ${T.unjudgedPicks === 1 ? "isn't" : "aren't"} counted.` : ''}`}>
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Won" v={T.won} /><Stat k="Lost" v={T.lost} />
            <Stat k="Net" v={<span className={T.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>{T.net > 0 ? '+' : ''}{n0(T.net)}</span>} sub="starter points" />
          </div>
          {[{ k: T.best && T.best.net < 0 ? 'Least bad deal' : 'Best deal', t: T.best }, { k: T.worst && T.worst.net > 0 ? 'Smallest win' : 'Worst deal', t: T.worst }].map(({ k, t }) => t && (T.count > 1 || t === T.best) && (
            <div key={k} className="mt-3 rounded-xl border border-border p-3 text-[12.5px]">
              <p className="flex justify-between"><b>{k}</b><span className={cn('lp-num font-black', t.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>{t.net > 0 ? '+' : ''}{n0(t.net)}</span></p>
              <p className="mt-1 text-muted-foreground">{t.season} week {t.week}{t.with ? `, with ${nameOf(t.with)}` : ''}. Got {t.got.join(', ') || 'nothing'}; gave {t.gave.join(', ') || 'nothing'}.</p>
            </div>
          ))}
          {T.partners.length > 0 && <p className="mt-3 text-[12px] text-muted-foreground">Trades most with {T.partners.slice(0, 3).map(p => `${p.name} (${p.count}, ${p.net > 0 ? '+' : ''}${n0(p.net)})`).join(', ')}.</p>}
          {!T.count && !T.pending && <p className="text-[12.5px] text-muted-foreground">No trades on record.</p>}
          {T.open.length > 0 && (
            <div className="mt-3">
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">Still playing out<InfoTip>Not in the record until its season is over and its picks are drafted.</InfoTip></p>
              <ul className="mt-1.5 space-y-1.5">
                {T.open.map((t, i) => (
                  <li key={i} className="flex justify-between gap-3 text-[12px]">
                    <span className="min-w-0 text-muted-foreground">{t.season} week {t.week}{t.with ? `, with ${nameOf(t.with)}` : ''}. Got {t.got.join(', ') || 'nothing'}; gave {t.gave.join(', ') || 'nothing'}.</span>
                    <span className={cn('lp-num shrink-0 font-bold', t.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')} title="So far">{t.net > 0 ? '+' : ''}{n0(t.net)} so far</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        <Section title="Trading with them">
          <Tips d={d} />
        </Section>

        <Section title="The wire" note="Adds that paid off most, and drops that came back to bite (starter points afterwards that season).">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[12px] font-bold text-emerald-700 dark:text-emerald-300">Best pickups</p>
              <ul className="mt-1.5 space-y-1">{d.pickups.map((p, i) => <li key={`${p.playerId}-${p.season}-${i}`} className="flex justify-between gap-2 text-[12.5px]"><span className="truncate">{p.name} <span className="text-muted-foreground">{p.season}</span></span><b className="lp-num">{n0(p.points)}</b></li>)}{!d.pickups.length && <li className="text-[12.5px] text-muted-foreground">None of note.</li>}</ul>
            </div>
            <div>
              <p className="text-[12px] font-bold text-red-700 dark:text-red-300">The ones that got away</p>
              <ul className="mt-1.5 space-y-1">{d.gotAway.map((p, i) => <li key={`${p.playerId}-${p.season}-${i}`} className="flex justify-between gap-2 text-[12.5px]"><span className="truncate">{p.name} <span className="text-muted-foreground">to {nameOf(p.by)}, {p.season}</span></span><b className="lp-num">{n0(p.points)}</b></li>)}{!d.gotAway.length && <li className="text-[12.5px] text-muted-foreground">Nobody came back to haunt them.</li>}</ul>
            </div>
          </div>
        </Section>

        <Section title="The draft" note="Their first three rounds, their best pick from round three on, and how many picks last the season.">
          {earlyTotal > 0 && (
            <div className="flex h-7 overflow-hidden rounded-lg">
              {Object.entries(d.draft.early).sort((a, b) => b[1] - a[1]).map(([pos, nn], i) => (
                <span key={pos} className="flex items-center justify-center text-[11px] font-black text-white" style={{ width: `${(nn / earlyTotal) * 100}%`, background: ['hsl(var(--primary))', '#f59e0b', '#3b82f6', '#a855f7', '#64748b'][i % 5] }} title={`${pos}: ${nn}`}>{nn / earlyTotal >= 0.12 ? `${pos} ${Math.round((nn / earlyTotal) * 100)}%` : ''}</span>
              ))}
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat k="Best pick" v={d.draft.best ? <span className="text-[15px]">{d.draft.best.name}</span> : 'n/a'} sub={d.draft.best ? `round ${d.draft.best.round}, ${d.draft.best.season}, ${n0(d.draft.best.points)} starter points` : undefined} />
            <Stat k="Still rostered" v={d.draft.kept !== null ? pct(d.draft.kept) : 'n/a'} sub="of picks, at season's end" />
          </div>
        </Section>

        <Section title="Luck and nerve" note="All-play: what their scores would have won against the whole league every week.">
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Wins" v={d.luck.wins} sub={`scores worth ${d.luck.expected.toFixed(1)}`} />
            <Stat k="Luck" v={<span className={d.luck.wins - d.luck.expected >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>{d.luck.wins - d.luck.expected >= 0 ? '+' : ''}{(d.luck.wins - d.luck.expected).toFixed(1)}</span>} sub="wins" />
            <Stat k="Under 5 pts" v={`${d.clutch.w}-${d.clutch.l}`} sub="close games" />
          </div>
          <p className="mt-3 text-[12px] text-muted-foreground">Their weekly score swings {d.consistency.sd.toFixed(1)} points either way; the league&apos;s, {d.consistency.leagueSd.toFixed(1)}.</p>
        </Section>

        <Section title="Rivals" note="Three meetings or more, playoffs included.">
          <div className="grid gap-2 sm:grid-cols-2">
            {[{ k: 'Owns', r: d.rivals.best, good: true }, { k: 'Owned by', r: d.rivals.worst, good: false }].map(({ k, r, good }) => (
              <div key={k} className="rounded-xl bg-muted/50 p-3">
                <p className={label}>{k}</p>
                {r ? <Link href={`/dna/${encodeURIComponent(r.userId)}`} className="mt-1 block"><span className="block truncate text-[14px] font-black hover:underline">{r.name}</span><span className={cn('lp-num text-[13px] font-bold', good ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>{r.w}-{r.l}</span></Link> : <p className="mt-1 text-[12.5px] text-muted-foreground">Nobody, yet.</p>}
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
