/**
 * The pages the league assistant can take a visitor to, and the check that it only goes to real
 * ones. Pure (no imports), so it can be tested.
 */

export interface SitePage { path: string; title: string; about: string }

/** Pages that need the archive database (franchises, DNA, swings, wrapped) or the rankings feed. */
export interface SiteFeatures { archive: boolean; rankings: boolean }

const PAGES: (SitePage & { needs?: keyof SiteFeatures })[] = [
  { path: '/', title: 'Home', about: 'the league at a glance: headline numbers, the game of the week, recent results' },
  { path: '/live', title: 'Game Day', about: "this week's games live, every matchup's score and win chances" },
  { path: '/matchups', title: 'Matchups', about: "this week's and past weeks' head to head games, box scores and odds" },
  { path: '/standings', title: 'Standings', about: 'the table: records, points for and against, playoff picture' },
  { path: '/report', title: 'Weekly Report', about: "the week's report card: best and worst lineups, awards" },
  { path: '/history', title: 'History', about: 'every season: champions, records, the record book, playoffs' },
  { path: '/rivalries', title: 'Rivalries', about: 'head to head records between every pair of managers, rivalry week' },
  { path: '/swings', title: 'Swings', about: 'the greatest comebacks, collapses and wildest games, by win probability', needs: 'archive' },
  { path: '/dna', title: 'Manager DNA', about: "every manager's scouting report: archetype, lineup IQ, trades, luck, clutch", needs: 'archive' },
  { path: '/trades', title: 'Trade Finder', about: 'trade ideas that help both sides' },
  { path: '/transactions', title: 'Transactions', about: 'every trade, waiver claim and free agent move' },
  { path: '/drafts', title: 'Drafts', about: 'every draft board, pick by pick, and how the picks turned out' },
  { path: '/rosters', title: 'Rosters', about: "every team's roster" },
  { path: '/edge', title: 'The Edge', about: 'research desk: your lineup calls, player stats, matchups, waiver wire, team comparisons' },
  { path: '/rankings', title: 'Player Rankings', about: 'expert rankings', needs: 'rankings' },
  { path: '/next-gen', title: 'Next Gen', about: 'advanced team metrics' },
  { path: '/simulator', title: 'Simulator', about: 'season and playoff odds simulation' },
  { path: '/schedule-lab', title: 'Schedule Lab', about: "how each team's record would look with other schedules" },
  { path: '/analytics', title: 'Analytics', about: 'build any report or chart from league history' },
  { path: '/franchises', title: 'Franchises', about: "every manager's franchise: stadium, money, sponsors", needs: 'archive' },
  { path: '/wrapped', title: 'League Wrapped', about: 'the season wrapped up, manager by manager', needs: 'archive' },
  { path: '/desk', title: 'The Feed', about: "the league's feed of posts and takes" },
  { path: '/media', title: 'Media', about: 'NFL news, articles and the injury report' },
  { path: '/weather', title: 'Weather', about: "the weather at this week's NFL games" },
  { path: '/constitution', title: 'Constitution', about: "the league's rules" },
];

/** The pages this site has, for the assistant's prompt. */
export function sitePages(f: SiteFeatures): SitePage[] {
  return PAGES.filter(p => !p.needs || f[p.needs]).map(({ needs: _n, ...p }) => p);
}

/** Paths with an id in them, described for the prompt. */
export const DEEP_LINKS = [
  '/team/<userId>: one manager\'s team page (userId from listTeams)',
  '/dna/<userId>: one manager\'s full scouting report',
  '/edge?tab=week|players|matchups|teams|waivers: a tab of The Edge',
  '/edge?tab=players&p=<playerId>: one player\'s research page',
];

const EDGE_TABS = new Set(['week', 'players', 'matchups', 'teams', 'waivers', 'field']);

/**
 * The path if it's a page this site has, normalised, else null. Never an outside address: the
 * assistant can't be talked into sending someone off the site.
 */
export function checkPath(raw: string, f: SiteFeatures): string | null {
  const s = String(raw ?? '').trim();
  if (!s.startsWith('/') || s.startsWith('//') || s.length > 200) return null;
  let u: URL;
  try { u = new URL(s, 'https://site.invalid'); } catch { return null; }
  if (u.origin !== 'https://site.invalid') return null;
  const path = u.pathname.replace(/\/+$/, '') || '/';
  if (sitePages(f).some(p => p.path === path)) {
    if (path !== '/edge') return path;
    const tab = u.searchParams.get('tab');
    const p = u.searchParams.get('p');
    const q = new URLSearchParams();
    if (tab && EDGE_TABS.has(tab)) q.set('tab', tab);
    if (p && /^[\w-]{1,20}$/.test(p)) { q.set('tab', tab && EDGE_TABS.has(tab) ? tab : 'players'); q.set('p', p); }
    return q.size ? `/edge?${q}` : '/edge';
  }
  const team = /^\/team\/([\w-]{1,40})$/.exec(path);
  if (team) return `/team/${team[1]}`;
  const dna = /^\/dna\/([\w-]{1,40})$/.exec(path);
  if (dna && f.archive) return `/dna/${dna[1]}`;
  return null;
}

/** A page's title, for the chip that says where the assistant went. */
export function titleOf(path: string, f: SiteFeatures): string {
  const base = path.split('?')[0];
  if (base.startsWith('/team/')) return 'Team page';
  if (base.startsWith('/dna/')) return 'Scouting report';
  if (path.includes('p=')) return 'Player research';
  return sitePages(f).find(p => p.path === base)?.title ?? 'Page';
}
