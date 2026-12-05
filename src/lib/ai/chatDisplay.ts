/**
 * The league assistant's display tools: what it shows rather than says.
 *
 *   openPage     takes the visitor to a page of the site (checked against lib/ai/siteMap, so only
 *                real pages, never an outside address)
 *   chartLeague  a chart or table from the report engine (lib/analytics): the model writes the
 *                query, the engine computes every number, so a chart can't carry an invented one
 *
 * Both run on the server and hand the chat a checked payload, which the widget renders.
 */

import { tool } from 'ai';
import { z } from 'zod';
import { checkPath, titleOf, type SiteFeatures } from './siteMap';
import { SpecSchema, cleanSpec } from '@/lib/analytics/prompt';
import { runQuery } from '@/lib/analytics/engine';
import { analyticsTables } from '@/lib/analytics/datasets';
import { getCurrentLeagueId } from '@/config/league';

/** Rows a chart carries back: enough for any chart, small enough for the conversation's history. */
const MAX_ROWS = 40;

export function buildDisplayTools(features: SiteFeatures) {
  return {
    openPage: tool({
      description:
        'Take the user to a page of this site. Use it whenever the answer lives on a page, or the user asks to see, ' +
        'open or go to something. Only paths from SITE PAGES or DEEP LINKS. Call it at most once per answer, ' +
        'then say in one line what they will find there.',
      inputSchema: z.object({
        path: z.string().describe('A path from SITE PAGES or DEEP LINKS, e.g. "/standings" or "/team/123"'),
      }),
      execute: async ({ path }) => {
        const ok = checkPath(path, features);
        return ok ? { path: ok, title: titleOf(ok, features) } : { error: 'Not a page on this site' };
      },
    }),

    chartLeague: tool({
      description:
        'Show a chart, table or headline number computed from the league\'s full history (see REPORT ENGINE). ' +
        'Use it for any question about numbers across teams, seasons or weeks: rankings, trends, comparisons, ' +
        'records. The engine computes the numbers; read them from the result to write your answer.',
      inputSchema: SpecSchema,
      execute: async raw => {
        const spec = cleanSpec(raw);
        if (!spec) return { error: 'That query has nothing to measure' };
        const tables = await analyticsTables(await getCurrentLeagueId());
        const result = runQuery((tables as any)[spec.dataset] ?? [], spec);
        return { spec, result: { ...result, rows: result.rows.slice(0, MAX_ROWS) } };
      },
    }),
  };
}
