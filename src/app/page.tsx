'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import Avatar from '@/components/ui/Avatar';
import TeamLink from '@/components/ui/TeamLink';
import { PageLayout } from '@/components/layout/PageLayout';
import MatchupDetailModal, { prefetchMatchup, type MatchupTarget } from '@/components/matchup/MatchupDetailModal';
import GameOfWeekCard from '@/components/matchup/GameOfWeekCard';
import { StatTile, SectionHeader, StatusPill, WinBar } from '@/components/ui/kit';
import {
  getLeagueInfo,
  getLeagueRosters,
  getLeagueUsers,
  getNFLState,
  getAllLeagueSeasons,
  getAllLinkedLeagueIds,
  getLeagueMatchups,
  generateComprehensiveLeagueHistory,
} from '@/lib/api';
import {
  Flame,
  CalendarDays,
  Swords,
  Trophy,
  ArrowLeftRight,
  Receipt,
  ChevronRight,
  ListOrdered,
  Radio,
} from '@/components/icons';
import { motion } from 'framer-motion';
import { getCurrentLeagueId, leagueConfigured } from '@/config/league';
import TransactionTicker from '@/components/ui/TransactionTicker';
import LeagueCarousel from '@/components/home/LeagueCarousel';
import HomeFeed from '@/components/home/HomeFeed';
import TrophyCase from '@/components/home/TrophyCase';
import StandingsTable from '@/components/standings/StandingsTable';
import { allTimePointsAgainst } from '@/lib/allTimePointsAgainst';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { LoadingPage, LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { SeasonSelect } from '@/components/ui/SeasonSelect';
import {
  getDefaultSeason,
  getDefaultValue,
  formatPoints,
  formatRecord,
} from '@/lib/utils';
import { cn } from '@/lib/utils';
import { teamAvatar } from '@/lib/teamAvatar';
import { seasonGamesPlayed } from '@/lib/games';

// ─── Profanity filter ────────────────────────────────────────────────────────

const PROFANITY_LIST = new Set([
  'fuck','fuckin','fucking','fucker','fucked','fucks',
  'shit','shitty','shitting','bullshit',
  'cunt','cunts',
  'bitch','bitches','bitchin',
  'cock','cocks',
  'dick','dicks',
  'pussy','pussies',
  'asshole','assholes','arsehole',
  'whore','whores',
  'nigger','niggers','nigga','niggas',
  'faggot','faggots','fag','fags',
  'retard','retarded','retards',
  'bastard','bastards',
]);

function censorWord(word: string): string {
  if (word.length <= 2) return '***';
  return word[0] + '*'.repeat(word.length - 2) + word[word.length - 1];
}

function censorTeamName(name: string): string {
  if (!name) return name;
  return name.replace(/\b\w+\b/g, (match) =>
    PROFANITY_LIST.has(match.toLowerCase()) ? censorWord(match) : match
  );
}

// ─── Data helpers ─────────────────────────────────────────────────────────────

async function calculateHistoricalInsights(seasons: string[], currentLeagueId: string) {
  try {
    const linkedLeagues = await getAllLinkedLeagueIds(currentLeagueId);
    const historyData   = await generateComprehensiveLeagueHistory(linkedLeagues);
    const totalTeams    = historyData.seasonAnalyses.reduce((s: number, season: any) => s + season.rosters.length, 0);
    const uniqueChampions = new Set<string>();
    historyData.seasonAnalyses.forEach((season: any) =>
      season.champions.forEach((c: any) => uniqueChampions.add(c.owner_id)),
    );
    return {
      totalSeasons:          historyData.allTimeStats.totalSeasons,
      totalTeams,
      // Matchups, counted as History counts them (see lib/games.ts).
      totalGames:            historyData.seasonAnalyses.reduce((n: number, s: any) => n + seasonGamesPlayed(s.rosters, s.league), 0),
      champions:             historyData.records.filter((r: any) => r.type === 'championship'),
      uniqueChampionsCount:  uniqueChampions.size,
      highestScore:          historyData.allTimeStats.highestScore,
      lowestScore:           historyData.allTimeStats.lowestScore,
      averageScore:          historyData.allTimeStats.averageScore,
      totalPoints:           historyData.allTimeStats.totalPoints,
      seasonAnalyses:        historyData.seasonAnalyses,
    };
  } catch {
    return { totalSeasons: seasons.length, totalTeams: 0, totalGames: 0, champions: [], uniqueChampionsCount: 0, highestScore: 0, lowestScore: 0, averageScore: 0, totalPoints: 0, seasonAnalyses: [] };
  }
}

function getEffectiveLeagueStatus(league: any, nflState: any): string {
  if (['in_season', 'post_season', 'complete'].includes(league.status)) return league.status;
  if (league.status === 'drafting') return 'drafting';
  if (league.status === 'pre_draft' && league.draft_id && nflState?.week === 0) return 'preseason';
  if (league.status === 'pre_draft' && league.draft_id && nflState?.week >= 1) return 'in_season';
  return 'pre_draft';
}

function formatLeagueStatus(status: string): string {
  const map: Record<string, string> = { pre_draft: 'Pre-Draft', drafting: 'Drafting', preseason: 'Preseason', in_season: 'In Season', post_season: 'Playoffs', complete: 'Complete' };
  return map[status] ?? 'Unknown';
}

/**
 * Sleeper flips a league to post_season as soon as the last regular-season
 * week is scored, days before the first playoff game. Until a playoff week
 * has been scored, the playoffs are still ahead.
 */
function playoffsUnderway(league: any, nflState: any): boolean {
  const start = Number(league.settings?.playoff_week_start) || 0;
  if (!start) return true;
  const scored = Number(league.settings?.last_scored_leg ?? nflState?.week - 1) || 0;
  return scored >= start;
}

function phaseLabel(status: string, league: any, nflState: any): string {
  if (status === 'post_season') return playoffsUnderway(league, nflState) ? 'playoffs' : 'playoffs start this week';
  return formatLeagueStatus(status).toLowerCase();
}

function formatDraftDate(draftId: string | null): string {
  if (!draftId) return 'Not set';
  try { const d = new Date(Number(draftId)); return !isNaN(d.getTime()) ? d.toLocaleDateString() : 'Not set'; }
  catch { return 'Not set'; }
}

function formatWeekDisplay(status: string, week: number | null): string {
  switch (status) {
    case 'drafting':    return 'Draft Week';
    case 'preseason':   return 'Preseason';
    case 'in_season':
    case 'post_season': return `Week ${getDefaultValue(week, 0)}`;
    default:            return '-';
  }
}

function getSeasonContext(league: any, nflState: any): string | null {
  switch (getEffectiveLeagueStatus(league, nflState)) {
    case 'pre_draft':   return league.draft_id ? `Draft: ${formatDraftDate(league.draft_id)}` : 'Draft not scheduled.';
    case 'drafting':    return 'Draft in progress.';
    case 'preseason':   return 'Season starting soon.';
    case 'in_season':   return 'Regular season active.';
    case 'post_season': return playoffsUnderway(league, nflState) ? 'Playoffs underway.' : 'Playoffs start this week.';
    case 'complete':    return 'Season completed.';
    default:            return null;
  }
}

function getHighlightMatchups(matchups: any[], rosters: any[], users: any[]): any[] {
  if (!matchups?.length) return [];
  const grouped = matchups.reduce((acc: any, m: any) => {
    if (!m.matchup_id) return acc;
    acc[m.matchup_id] = acc[m.matchup_id] ?? [];
    acc[m.matchup_id].push(m);
    return acc;
  }, {});
  return (Object.values(grouped) as any[][]).map((pair) => {
    const [t1, t2] = pair;
    if (!t1 || !t2) return null;
    const r1 = rosters.find((r: any) => r.roster_id === t1.roster_id);
    const r2 = rosters.find((r: any) => r.roster_id === t2.roster_id);
    const u1 = users.find((u: any) => u.user_id === r1?.owner_id);
    const u2 = users.find((u: any) => u.user_id === r2?.owner_id);
    if (!r1 || !r2 || !u1 || !u2) return null;
    const p1 = t1.points ?? 0, p2 = t2.points ?? 0;
    return { id: t1.matchup_id, team1: { userId: u1.user_id, name: censorTeamName(u1.metadata?.team_name || u1.display_name), avatar: teamAvatar(u1), points: p1 }, team2: { userId: u2.user_id, name: censorTeamName(u2.metadata?.team_name || u2.display_name), avatar: teamAvatar(u2), points: p2 }, isHighlight: p1 + p2 > 200 || (Math.abs(p1 - p2) < 10 && p1 + p2 > 0), totalPoints: p1 + p2 };
  }).filter(Boolean).sort((a: any, b: any) => { if (a.isHighlight !== b.isHighlight) return a.isHighlight ? -1 : 1; return b.totalPoints - a.totalPoints; }).slice(0, 6);
}

// ─── Stat card component ─────────────────────────────────────────────────────

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Home() {
  const [loading,          setLoading]          = useState(true);
  const [error,            setError]            = useState<string | null>(null);
  const [league,           setLeague]           = useState<any>(null);
  const [users,            setUsers]            = useState<any[]>([]);
  const [rosters,          setRosters]          = useState<any[]>([]);
  const [nflState,         setNFLState]         = useState<any>(null);
  const [totals, setTotals] = useState<{
    totals: { trade: number; waiver: number; free_agent: number; total: number };
    bySeason: { season: string; trades: number; total: number }[];
  } | null>(null);
  const [seasons,          setSeasons]          = useState<string[]>([]);
  const [selectedSeason,   setSelectedSeason]   = useState('');
  const [seasonRosters,    setSeasonRosters]    = useState<any[]>([]);
  const [loadingSeasonData,setLoadingSeasonData]= useState(false);
  const [historyData,      setHistoryData]      = useState<any>(null);
  const [currentWeekMatchups, setCurrentWeekMatchups] = useState<any[]>([]);
  const [allTimeUserStats, setAllTimeUserStats] = useState<any>(null);
  const [paByUser, setPaByUser] = useState<Record<string, number>>({});
  const [openMatchup, setOpenMatchup] = useState<MatchupTarget | null>(null);
  /**
   * Live win odds for the week's fixtures, keyed by roster id.
   *
   * One request for the whole slate rather than one per card: the projections,
   * game statuses and calibration behind it are fetched once regardless.
   */
  const [odds, setOdds] = useState<Map<string, { winProb: number; projectedFinal: number; startersLeft: number }>>(new Map());

  const effectiveWeek = nflState?.season_type === 'regular' ? nflState.week : 1;

  // Odds arrive after the page, so nothing waits on them and the cards render
  // immediately with scores alone.
  useEffect(() => {
    if (league?.status !== 'in_season') return;
    let cancelled = false;
    fetch('/api/matchups/odds')
      .then(r => r.json())
      .then(d => {
        if (cancelled || !d?.fixtures) return;
        // Keyed by user, which is what the cards carry.
        const next = new Map<string, { winProb: number; projectedFinal: number; startersLeft: number }>();
        for (const f of d.fixtures) {
          next.set(f.a.userId, {
            winProb: f.forecast.aWinProb,
            projectedFinal: f.forecast.a.projectedFinal,
            startersLeft: f.forecast.a.startersLeft,
          });
          next.set(f.b.userId, {
            winProb: 1 - f.forecast.aWinProb,
            projectedFinal: f.forecast.b.projectedFinal,
            startersLeft: f.forecast.b.startersLeft,
          });
        }
        setOdds(next);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [league?.status, effectiveWeek]);

  // Counted across every season, so it arrives on its own rather than holding
  // up the rest of the dashboard.
  useEffect(() => {
    fetch('/api/league-totals')
      .then(r => r.json())
      .then(d => { if (d?.totals) setTotals(d); })
      .catch(() => { /* the cards fall back to a placeholder */ });
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      if (!(await leagueConfigured())) {
        setError('Please set your Sleeper league ID in the .env.local file.');
        setLoading(false);
        return;
      }
      try {
        const leagueId = await getCurrentLeagueId();
        const [leagueData, allSeasons] = await Promise.all([getLeagueInfo(leagueId), getAllLeagueSeasons(leagueId)]);
        const defaultSeason = getDefaultSeason(allSeasons, leagueData.draft_id);
        const [usersData, rostersData, nflStateData] = await Promise.all([getLeagueUsers(leagueId), getLeagueRosters(leagueId), getNFLState()]);

        let matchupsData: any[] = [];
        const ew = nflStateData?.season_type === 'regular' ? nflStateData.week : 1;
        if (ew && leagueData.status === 'in_season') {
          try { matchupsData = await getLeagueMatchups(leagueId, ew); } catch {}
        }

        const history = await calculateHistoricalInsights(allSeasons, leagueId);
        setLeague(leagueData); setUsers(usersData); setRosters(rostersData);
        setNFLState(nflStateData); setSeasons(allSeasons); setSelectedSeason(defaultSeason);
        setSeasonRosters(rostersData); setCurrentWeekMatchups(matchupsData); setHistoryData(history);

        if (history?.seasonAnalyses?.length > 1) {
          const linked = await getAllLinkedLeagueIds(leagueId);
          const comp   = await generateComprehensiveLeagueHistory(linked);
          setAllTimeUserStats(comp.userAllTimeStats);
          // Points against is not in that aggregate; sum it from the rosters.
          setPaByUser(await allTimePointsAgainst(leagueId).catch(() => ({})));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch league data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    const fetchSeasonRosters = async () => {
      if (!selectedSeason || !league || selectedSeason === 'all-time') { setLoadingSeasonData(false); return; }
      setLoadingSeasonData(true);
      try {
        const linked = await getAllLinkedLeagueIds(league.league_id);
        let seasonLeagueId = league.league_id;
        for (const id of linked) {
          const info = await getLeagueInfo(id);
          if (info.season === selectedSeason) { seasonLeagueId = id; break; }
        }
        setSeasonRosters(await getLeagueRosters(seasonLeagueId));
      } catch { setSeasonRosters(rosters); }
      finally   { setLoadingSeasonData(false); }
    };
    fetchSeasonRosters();
  }, [selectedSeason, league, rosters]);

  if (loading) return <LoadingPage />;
  if (error)   return <ErrorMessage title="Error" message={error} />;
  if (!league || !users.length || !rosters.length) return null;

  const commissioner = users.find((u: any) => u.is_owner);

  const sortedRosters = [...seasonRosters].sort((a: any, b: any) => {
    const bw = getDefaultValue(b.settings?.wins, 0), aw = getDefaultValue(a.settings?.wins, 0);
    if (bw !== aw) return bw - aw;
    return (getDefaultValue(b.settings?.fpts, 0) + getDefaultValue(b.settings?.fpts_decimal, 0) / 100)
         - (getDefaultValue(a.settings?.fpts, 0) + getDefaultValue(a.settings?.fpts_decimal, 0) / 100);
  });

  const allTimeStandings = selectedSeason === 'all-time' && allTimeUserStats
    ? Object.entries(allTimeUserStats)
        .map(([userId, s]: any) => ({
          user: users.find((u: any) => u.user_id === userId),
          userId,
          ...s,
          totalPointsAgainst: paByUser[userId],
        }))
        .filter((x: any) => x.user)
        .sort((a: any, b: any) => {
          if (Math.abs(b.winPercentage - a.winPercentage) > 0.001) return b.winPercentage - a.winPercentage;
          if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
          return b.championships - a.championships;
        })
    : [];

  const effectiveStatus = getEffectiveLeagueStatus(league, nflState);
  const playoffTeams    = getDefaultValue(league.settings?.playoff_teams, 6);

  // ── Spotlight subject ──────────────────────────────────────────────────
  // Once games are on the board the standings leader is the live story; before
  // then (preseason, where every record is 0-0) that card would be empty, so
  // the reigning champion carries it instead.
  const gamesPlayed = sortedRosters.some(
    (r: any) => getDefaultValue(r.settings?.wins, 0) + getDefaultValue(r.settings?.losses, 0) > 0,
  );

  const leaderRoster = gamesPlayed ? sortedRosters[0] : null;
  const leaderUser   = leaderRoster ? users.find((u: any) => u.user_id === leaderRoster.owner_id) : null;

  const reigningChampion = historyData?.champions?.length
    ? [...historyData.champions].sort((a: any, b: any) => parseInt(b.season) - parseInt(a.season))[0]
    : null;

  const spotlight = leaderUser && leaderRoster
    ? {
        eyebrow: 'Current Leader',
        name:    censorTeamName(leaderUser.metadata?.team_name || leaderUser.display_name),
        avatar:  leaderUser.avatar,
        userId:  leaderUser.user_id,
        line:    formatRecord(
          getDefaultValue(leaderRoster.settings?.wins, 0),
          getDefaultValue(leaderRoster.settings?.losses, 0),
          getDefaultValue(leaderRoster.settings?.ties, 0),
        ),
        lineLabel: 'Record',
        metric:  formatPoints(
          getDefaultValue(leaderRoster.settings?.fpts, 0) +
          getDefaultValue(leaderRoster.settings?.fpts_decimal, 0) / 100,
        ),
        metricLabel: 'Points For',
      }
    : reigningChampion
      ? {
          eyebrow: 'Reigning Champion',
          name:    censorTeamName(reigningChampion.username),
          avatar:  reigningChampion.avatar,
          userId:  reigningChampion.userId,
          // Career title count rather than that season's record — the
          // championship record doesn't always carry a `details.record`, and
          // an em-dash in the hero card is worse than no stat at all.
          line:    String(
            historyData.champions.filter((c: any) => c.userId === reigningChampion.userId).length,
          ),
          lineLabel: 'Career Titles',
          // No second stat: the season they won is already implied by
          // "Reigning Champion", so spelling it out just added noise.
          metric:  undefined,
          metricLabel: undefined,
        }
      : null;

  const currentSeason = nflState?.season ?? league?.season ?? '';
  const headerSubtitle = `Season ${currentSeason}, ${phaseLabel(effectiveStatus, league, nflState)}`;

  return (
    <PageLayout
      title="Home"
      subtitle={headerSubtitle}
    >
      <div className="space-y-6">

        {/* ── The league at a glance ── */}
        {historyData && historyData.totalSeasons > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile
              icon={CalendarDays}
              label="Seasons"
              value={historyData.totalSeasons}
              sub={seasons.length ? `since ${[...seasons].sort()[0]}` : undefined}
              href="/history"
            />
            <StatTile
              icon={Swords}
              label="Games"
              value={historyData.totalGames}
              sub="all time"
              href="/matchups"
            />
            <StatTile
              icon={Flame}
              label="Best score"
              value={Number(historyData.highestScore) || 0}
              decimals={2}
              sub="single week"
              href="/history"
            />
            <StatTile
              icon={Trophy}
              label="Champions"
              value={historyData.uniqueChampionsCount}
              sub={`${historyData.champions.length} title${historyData.champions.length === 1 ? '' : 's'}`}
              href="/history"
            />
            <StatTile
              icon={ArrowLeftRight}
              label="Trades"
              value={totals ? totals.totals.trade : '...'}
              sub={totals ? `${totals.bySeason[0]?.trades ?? 0} this season` : undefined}
              href="/transactions"
            />
            <StatTile
              icon={Receipt}
              label="Moves"
              value={totals ? totals.totals.total : '...'}
              sub={totals ? `${totals.totals.waiver.toLocaleString()} on waivers` : undefined}
              href="/transactions"
            />
          </div>
        )}

        {/* ── Game of the Week ──
            High on the page in season: it is the one game the whole league is
            being pointed at, and it changes every week. */}
        {league.status === 'in_season' && nflState?.season_type === 'regular' && (
          <GameOfWeekCard onOpen={setOpenMatchup} />
        )}

        {/* ── The feed ──
            Directly under the stats, so the way into the liveliest part of the
            app is on screen when the page opens. It used to be reachable only
            through the carousel below the trophy case, which on a phone put it
            past a 3D ring render and a scroll away. */}
        <HomeFeed />

        {/* ── Trophy case ── */}
        {historyData && historyData.champions.length > 0 && (
          <TrophyCase
            champions={historyData.champions}
            currentSeason={String(nflState?.season ?? new Date().getFullYear())}
            leagueSeasons={seasons}
          />
        )}

        {/* ── Outside media ──
            Desk posts are no longer mixed in here: with the feed above, the
            same post appeared twice on one page. */}
        <LeagueCarousel />

        {/* ── Transaction ticker ── */}
        <TransactionTicker />

        {/* ── This Week&apos;s Battles ── */}
        {league.status === 'in_season' && currentWeekMatchups.length > 0 && (
          <section className="lp-surface rounded-2xl p-4 sm:p-5">
            <SectionHeader icon={Swords} title="This Week&apos;s Battles" meta={`Week ${effectiveWeek}`}
              action={
                <span className="flex shrink-0 items-center gap-3">
                  {/* The way in on a Sunday: which games to have on, and
                      where your players are. */}
                  <Link href="/live" className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15">
                    <Radio className="h-3 w-3" /> Game Day
                  </Link>
                  <Link href="/matchups" className="text-[11px] font-semibold text-primary">Open</Link>
                </span>
              } />
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {getHighlightMatchups(currentWeekMatchups, seasonRosters, users).map((matchup: any, idx: number) => {
                const p1 = matchup.team1.points ?? 0;
                const p2 = matchup.team2.points ?? 0;
                const hasScores = p1 + p2 > 0;
                const o1 = odds.get(matchup.team1.userId);
                const o2 = odds.get(matchup.team2.userId);
                const left = (o1?.startersLeft ?? 0) + (o2?.startersLeft ?? 0);
                // Before a ball is kicked the score is 0.0 to 0.0, which says
                // nothing; the projection is the number worth showing.
                const status = !hasScores ? 'upcoming' : left > 0 ? 'live' : 'final';
                const shown1 = status === 'upcoming' ? (o1?.projectedFinal ?? null) : p1;
                const shown2 = status === 'upcoming' ? (o2?.projectedFinal ?? null) : p2;
                const lead1 = o1 ? o1.winProb >= 0.5 : p1 > p2;
                const target: MatchupTarget = {
                  a: { userId: matchup.team1.userId, teamName: matchup.team1.name, avatar: matchup.team1.avatar },
                  b: { userId: matchup.team2.userId, teamName: matchup.team2.name, avatar: matchup.team2.avatar },
                  week: effectiveWeek,
                };
                const row = (team: any, shown: number | null, o: typeof o1, lead: boolean) => (
                  <div className="flex items-center gap-2.5">
                    <Avatar avatarId={team.avatar} size={32} className={cn('shrink-0 rounded-[10px]', !lead && 'opacity-80')} />
                    <span className={cn('min-w-0 flex-1 truncate text-[13px] leading-tight',
                      lead ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground')}>
                      {team.name}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={cn('block font-display text-lg font-bold leading-none tabular-nums',
                        lead ? 'text-foreground' : 'text-muted-foreground/80')}>
                        {shown == null ? '--' : shown.toFixed(1)}
                      </span>
                      {o && (
                        <span className={cn('mt-0.5 block text-[10px] font-semibold tabular-nums',
                          lead ? 'text-primary' : 'text-muted-foreground/70')}>
                          {(o.winProb * 100).toFixed(0)}%
                        </span>
                      )}
                    </span>
                  </div>
                );
                return (
                  <motion.button
                    key={matchup.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05, duration: 0.35 }}
                    onPointerEnter={() => prefetchMatchup(target)}
                    onTouchStart={() => prefetchMatchup(target)}
                    onClick={() => setOpenMatchup(target)}
                    className="group lp-sheen flex w-full flex-col gap-3 rounded-xl border border-border bg-background/60 p-3.5 text-left transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[var(--elev-2)]"
                  >
                    <div className="flex items-center justify-between">
                      <StatusPill status={status} label={status === 'upcoming' ? 'Projected' : status === 'live' ? `Live · ${left} left` : undefined} />
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </div>
                    {row(matchup.team1, shown1, o1, lead1)}
                    {o1 ? <WinBar p={o1.winProb} /> : <div className="h-px bg-border/70" />}
                    {row(matchup.team2, shown2, o2, !lead1)}
                  </motion.button>
                );
              })}
            </div>
          </section>
        )}

        {/* ── Standings ── */}
        <div>
          <Card>
            <CardHeader>
              <SectionHeader icon={ListOrdered} title="Standings" />
              <SeasonSelect
                seasons={seasons}
                selectedSeason={selectedSeason}
                onSeasonChange={setSelectedSeason}
                className="w-[130px]"
              />
            </CardHeader>
            <CardContent>
              {loadingSeasonData ? (
                <div className="flex items-center justify-center py-12">
                  <LoadingSpinner />
                </div>
              ) : (
                <StandingsTable
                  rosters={selectedSeason === 'all-time' ? undefined : sortedRosters}
                  users={users}
                  allTime={selectedSeason === 'all-time' ? allTimeStandings : undefined}
                  playoffTeams={playoffTeams}
                  censor={censorTeamName}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <MatchupDetailModal target={openMatchup} onClose={() => setOpenMatchup(null)} />
    </PageLayout>
  );
}
