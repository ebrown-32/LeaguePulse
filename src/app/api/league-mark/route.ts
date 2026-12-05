/** The league's generated mark (lib/leagueMark): its logo until its admin uploads one. */

import { leagueMarkSvg } from '@/lib/leagueMark';
import { leagueMarkName } from '@/lib/themeStorage';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const svg = leagueMarkSvg(await leagueMarkName().catch(() => 'League'));
  const versioned = new URL(req.url).searchParams.has('v');
  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      // The URL carries the name's version, so a rename is a new URL and this one can be cached for good.
      'cache-control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
