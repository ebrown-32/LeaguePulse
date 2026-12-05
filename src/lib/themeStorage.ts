/**
 * Server-only: theme persistence (Redis in prod, JSON file in dev).
 * Do NOT import this in client components. Import themeConfig.ts instead.
 */
import { promises as fs } from 'fs';
import path from 'path';
import { type ThemeConfig, type FontPairKey, DEFAULT_THEME, defaultTheme, fontPairs, accentPresets } from './themeConfig';
import { getRedis } from './redisClient';
import { perLeague } from '@/lib/tenant/perLeague';
import { DEFAULT_BACKDROP } from './backdrop';
import { isMarkUrl, markUrl } from './leagueMark';

// Re-export everything from themeConfig for convenience (server-side callers)
export { DEFAULT_THEME, fontPairs, accentPresets };
export type { ThemeConfig, FontPairKey };

// ─── Storage backend ───────────────────────────────────────────────

// Transport selection lives in redisClient.ts, shared with the AI desk, so
// Upstash REST and plain TCP both work here without a second copy of the setup.
const redis = getRedis().client;

const DATA_DIR   = path.join(process.cwd(), 'data');
const THEME_FILE = path.join(DATA_DIR, 'theme.json');
const REDIS_KEY  = 'league_theme';

async function ensureDataDir() {
  try { await fs.access(DATA_DIR); }
  catch { await fs.mkdir(DATA_DIR, { recursive: true }); }
}

// In-memory cache. Deliberately short-lived: getTheme() runs several times per
// render (root layout, ThemeInjector, Footer), and this collapses those into a
// single read without letting an admin save go unnoticed.
//
// It used to be 5 minutes, which is why saved changes appeared not to apply —
// Next bundles route handlers and server components separately, so saveTheme()
// busting *its* module instance's cache never reached the render path's copy,
// and noStore() doesn't touch a module-level cache.
// One per league on the hosted product, where a single server renders many.
const memCaches = perLeague<{ theme: ThemeConfig; expiry: number; mtimeMs: number }>();
const MEM_TTL = 1000; // 1s

/** 0 when the file doesn't exist yet (or on the Redis backend). */
async function themeFileMtime(): Promise<number> {
  try {
    return (await fs.stat(THEME_FILE)).mtimeMs;
  } catch {
    return 0;
  }
}

/**
 * The name a league's mark is made from: its display name, else its name on its host (the
 * tenant's on the hosted product, the Sleeper league's on a self-hosted copy).
 */
export async function leagueMarkName(saved?: ThemeConfig): Promise<string> {
  const own = (saved ?? await readTheme()).leagueName?.trim();
  if (own) return own;
  if (process.env.LP_HOSTED === '1') {
    const t = await (await import('@/lib/tenant/context')).currentTenant().catch(() => null);
    if (t?.leagueName?.trim()) return t.leagueName.trim();
  } else {
    try {
      const [{ getCurrentLeagueId }, { getLeagueInfo }] = await Promise.all([import('@/config/league'), import('@/lib/api')]);
      const info: any = await getLeagueInfo(await getCurrentLeagueId());
      if (info?.name?.trim()) return info.name.trim();
    } catch { /* no league yet */ }
  }
  return 'League';
}

/**
 * The theme as the site wears it: a league with no logo of its own (none, the old LeaguePulse
 * default, or its mark under an earlier name) gets its mark, and the tab icon follows the logo.
 */
async function resolve(theme: ThemeConfig): Promise<ThemeConfig> {
  const logo = theme.logoUrl?.trim();
  const fav = theme.faviconUrl?.trim();
  const generated = !logo || logo.startsWith('/brand/') || isMarkUrl(logo);
  const out = { ...theme };
  if (generated) out.logoUrl = markUrl(await leagueMarkName(theme).catch(() => 'League'));
  if (fav && (fav.startsWith('/brand/') || isMarkUrl(fav))) out.faviconUrl = null;
  return out;
}

/** A saved theme, over the defaults. One saved before the backdrop existed keeps the plain look it had. */
function overDefaults(saved: Partial<ThemeConfig>): ThemeConfig {
  const base = { ...defaultTheme(), ...saved };
  if (!saved.backdrop) base.backdrop = { ...DEFAULT_BACKDROP };
  return base;
}

export async function getTheme(): Promise<ThemeConfig> {
  const mem = await memCaches.get();
  if (mem && Date.now() < mem.expiry) {
    if (redis || (await themeFileMtime()) === mem.mtimeMs) return mem.theme;
  }
  const theme = await resolve(await readTheme()).catch(async () => readTheme());
  await memCaches.set({ theme, expiry: Date.now() + MEM_TTL, mtimeMs: await themeFileMtime() });
  return theme;
}

/** The stored theme over the defaults, unresolved: what saving builds on. */
async function readTheme(): Promise<ThemeConfig> {
  try {
    let theme: ThemeConfig | null = null;

    if (redis) {
      const raw = await redis.get(REDIS_KEY);
      if (raw) theme = overDefaults(JSON.parse(raw));
    } else {
      await ensureDataDir();
      try {
        const raw = await fs.readFile(THEME_FILE, 'utf-8');
        theme = overDefaults(JSON.parse(raw));
      } catch { /* file doesn't exist yet */ }
    }

    return theme ?? { ...defaultTheme() };
  } catch {
    return { ...defaultTheme() };
  }
}

/** Whether an admin has ever saved this league's theme (only the Appearance editor does). */
export async function themeSaved(): Promise<boolean> {
  try {
    if (redis) return (await redis.get(REDIS_KEY)) !== null;
    return (await themeFileMtime()) > 0;
  } catch {
    return false;
  }
}

export async function saveTheme(theme: Partial<ThemeConfig>): Promise<ThemeConfig> {
  const current = await readTheme();
  const next: ThemeConfig = { ...current, ...theme };
  try {
    if (redis) {
      await redis.set(REDIS_KEY, JSON.stringify(next));
    } else {
      await ensureDataDir();
      await fs.writeFile(THEME_FILE, JSON.stringify(next, null, 2));
    }
  } catch (err) {
    console.error('themeStorage.saveTheme error:', err);
  }
  // Bust in-memory cache so the new theme is served immediately
  const shown = await resolve(next).catch(() => next);
  await memCaches.set({ theme: shown, expiry: Date.now() + MEM_TTL, mtimeMs: await themeFileMtime() });
  return shown;
}

export async function resetTheme(): Promise<ThemeConfig> {
  return saveTheme(defaultTheme());
}
