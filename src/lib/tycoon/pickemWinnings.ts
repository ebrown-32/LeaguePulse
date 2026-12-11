/**
 * What Pick'em paid before it was retired. The game is gone, but its winnings were money in the
 * bank, some of it since spent, and the economy replays a franchise's whole history: without them
 * the balance drops and what they bought comes undone.
 *
 * Pure: the cards as they were stored, scored by the rules they were played under. The service
 * works it out once a league and keeps the answer (tycoon/service).
 */

import type { Earning } from './economy.ts';

/** The weeks whose picks had locked when it was retired. */
export const PICKEM_SEASON = 2026;
export const PICKEM_LAST_WEEK = 13;
/** $100k a point, in the economy's units. */
const PER_POINT = 25;

export interface PickemCard { picks: Record<string, number>; lock?: number | null; odds?: Record<string, number>; auto?: boolean }
export interface PickemResult { matchupId: number; /** The roster that won; null for a tie. */ winner: number | null }

/** A right pick is a point, the lock two; a right underdog one more under 40%, two under 25%. */
export function cardPoints(card: PickemCard, results: PickemResult[]): number {
  let points = 0;
  for (const r of results) {
    if (r.winner === null || card.picks?.[String(r.matchupId)] !== r.winner) continue;
    const odds = card.odds?.[String(r.matchupId)];
    points += (card.lock === r.matchupId ? 2 : 1) + (odds === undefined ? 0 : odds < 0.25 ? 2 : odds < 0.4 ? 1 : 0);
  }
  return points;
}

/** Each franchise's winnings, by week. A card the sim filled in paid nothing. */
export function pickemWinnings(weeks: { week: number; at: number; cards: Record<string, PickemCard>; results: PickemResult[] }[]): Record<string, Earning[]> {
  const out: Record<string, Earning[]> = {};
  for (const w of weeks) {
    for (const [id, card] of Object.entries(w.cards)) {
      const points = card.auto ? 0 : cardPoints(card, w.results);
      if (!points) continue;
      const line = { at: w.at, vc: points * PER_POINT, title: `Pick'em, week ${w.week}`, detail: `${points} point${points === 1 ? '' : 's'}, $${points / 10}M to the bank.` };
      out[id] = [...(out[id] ?? []), line];
    }
  }
  return out;
}
