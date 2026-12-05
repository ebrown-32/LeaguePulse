import { redirect } from 'next/navigation';

/** Swings live in the matchups now: your matchup's line on Home and Matchups, the league's biggest under the week's games. */
export default function SwingsPage() {
  redirect('/matchups');
}
