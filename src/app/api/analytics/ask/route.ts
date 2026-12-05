/**
 * Ask a question, get a report.
 *
 * The model writes a query spec, never an answer: it picks the table, the
 * fields, the filters and the chart, and the numbers then come from the same
 * engine as a report built by hand. That is the guard against a confident,
 * wrong figure. The model can misunderstand a question, which the user sees
 * plainly in the fields it chose; it cannot invent a number.
 *
 * Public, so it carries the same protections as the chat assistant: a per-IP
 * allowance, a short input cap, a small output cap, and the fast model.
 */

import { NextResponse } from 'next/server';
import { streamObject } from 'ai';
import { z } from 'zod';
import { claude, MODEL_FAST, isAIConfigured, dailyQuestionLimit } from '@/lib/ai/claude';
import { rateLimit, clientIp, dailyAllowance } from '@/lib/ai/rateLimit';
import { getCurrentLeagueId } from '@/config/league';
import { getNFLState } from '@/lib/api';
import { analyticsTables } from '@/lib/analytics/datasets';
import { datasetById, fieldOf, type QuerySpec } from '@/lib/analytics/schema';
import { SpecSchema, describeSchema, valueHints, SPEC_GUIDE } from '@/lib/analytics/prompt';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_QUESTION = 300;

export async function POST(request: Request) {
  if (!(await isAIConfigured())) {
    return NextResponse.json({ error: 'AI is not configured' }, { status: 503 });
  }
  const { ok } = await rateLimit('lp_analytics_rl_', clientIp(request), RATE_LIMIT, RATE_WINDOW_MS);
  if (!ok) {
    return NextResponse.json({ error: 'You have asked a lot this hour. Try again later, or build it by hand.' }, { status: 429 });
  }
  // League-wide, so many visitors together cannot run up the league's AI bill.
  if (!(await dailyAllowance('lp_ask_day_', await dailyQuestionLimit('ask')))) {
    return NextResponse.json({ error: 'Your league has used today\u2019s AI questions. Try again tomorrow, or build it by hand.' }, { status: 429 });
  }

  let question = '';
  try {
    const body = await request.json();
    question = String(body?.question ?? '').trim();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!question) return NextResponse.json({ error: 'Ask a question' }, { status: 400 });
  if (question.length > MAX_QUESTION) {
    return NextResponse.json({ error: `Keep it under ${MAX_QUESTION} characters` }, { status: 413 });
  }

  try {
    const [tables, state] = await Promise.all([
      analyticsTables(await getCurrentLeagueId()),
      getNFLState().catch(() => null as any),
    ]);

    const system = `You turn questions about a fantasy football league into a query spec for a reporting tool.
You never answer the question yourself; the tool computes the numbers from your spec.

${describeSchema()}

KNOWN VALUES (use these exact strings in filters):
${valueHints(tables as unknown as Record<string, any[]>)}

The current NFL season is ${state?.season ?? 'unknown'}. "This season" means that season, "last season" the one before.
Only weeks whose games are final are in the data.

${SPEC_GUIDE}`;

    const result = streamObject({
      model: claude(MODEL_FAST),
      schema: SpecSchema,
      maxOutputTokens: 1200,
      providerOptions: { anthropic: { thinking: { type: 'disabled' as const } } },
      system,
      prompt: question,
    });
    for await (const _ of result.partialObjectStream) { /* drain */ }
    const raw = await result.object;

    // Keep only what exists. A field the model invented is dropped rather
    // than passed through to fail later as an empty column.
    const ds = datasetById(raw.dataset)!;
    const known = (k: string) => k === '*' || Boolean(fieldOf(ds, k));
    const spec: QuerySpec = {
      dataset: ds.id,
      dimensions: raw.dimensions.filter(known),
      measures: raw.measures.filter(m => known(m.field)) as QuerySpec['measures'],
      filters: raw.filters.filter(f => known(f.field)) as QuerySpec['filters'],
      sort: raw.sort,
      limit: raw.limit,
      chart: raw.chart as QuerySpec['chart'],
      title: raw.title,
    };
    if (!spec.dimensions.length && !spec.measures.length) {
      return NextResponse.json({ error: "Couldn't turn that into a report. Try naming what to measure." }, { status: 422 });
    }
    return NextResponse.json({ spec });
  } catch (err) {
    console.error('[api/analytics/ask]', err);
    return NextResponse.json({ error: 'Could not build that report' }, { status: 500 });
  }
}
