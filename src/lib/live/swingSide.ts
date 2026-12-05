/**
 * One team's view of a swing story (lib/live/swing): its chance, its score, the other side's.
 * Pure: the browser's panel, the server's alerts and the tests share it.
 */

import type { Verdict } from './swing.ts';

interface SideLike { userId: string; name: string; score: number }
export interface StoryLike { host: SideLike; guest: SideLike; verdict: Verdict }

export function sideOf<S extends StoryLike>(s: S, userId: string) {
  const host = s.host.userId === userId;
  return {
    me: (host ? s.host : s.guest) as S['host'], them: (host ? s.guest : s.host) as S['guest'],
    p: (x: number) => (host ? x : 1 - x),
    mine: (side: 'host' | 'guest') => (side === 'host') === host,
    won: s.verdict.winner ? (s.verdict.winner === 'host') === host : null,
  };
}
