/**
 * How a model is told about the report engine (lib/analytics): the spec it writes, the datasets and
 * fields it can use, the values worth knowing, and how to build a good spec. Shared by Ask on the
 * Analytics page and by the league assistant's charts, so both describe the data the same way.
 */

import { z } from 'zod';
import { distinctValues } from './engine';
import { DATASETS, AGGS, datasetById, fieldOf, type QuerySpec } from './schema';

export const SpecSchema = z.object({
  dataset: z.enum(DATASETS.map(d => d.id) as [string, ...string[]]),
  dimensions: z.array(z.string()).max(2)
    .describe('Field keys to group by. The second, if any, splits the chart into series.'),
  measures: z.array(z.object({
    field: z.string().describe('A measure field key, or "*" to count rows'),
    agg: z.enum(AGGS.map(a => a.id) as [string, ...string[]]),
  })).max(3),
  filters: z.array(z.object({
    field: z.string(),
    op: z.enum(['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'contains', 'is']),
    value: z.union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()]))]),
  })).max(6),
  sort: z.object({ by: z.string(), dir: z.enum(['asc', 'desc']) }).optional()
    .describe('Sort by a dimension key, or a measure written as agg(field), e.g. "sum(points)"'),
  limit: z.number().int().min(1).max(100).optional(),
  chart: z.enum(['auto', 'bar', 'hbar', 'line', 'area', 'donut', 'scatter', 'kpi', 'table']),
  title: z.string().describe('A short title for the report, in plain words'),
});

/** Values worth telling the model about: low-cardinality dimensions only. */
export function valueHints(tables: Record<string, any[]>): string {
  const lines: string[] = [];
  for (const ds of DATASETS) {
    const rows = tables[ds.id] ?? [];
    for (const f of ds.fields) {
      if (f.role !== 'dimension' || f.type === 'boolean') continue;
      const vals = distinctValues(rows, f.key, f.ordinal);
      if (vals.length > 0 && vals.length <= 20) {
        lines.push(`  ${ds.id}.${f.key}: ${vals.map(v => JSON.stringify(v)).join(', ')}`);
      }
    }
  }
  return lines.join('\n');
}

export function describeSchema(): string {
  return DATASETS.map(d => [
    `DATASET ${d.id} (${d.grain}):`,
    ...d.fields.map(f => `  ${f.key} [${f.type}, ${f.role}] ${f.label}: ${f.description}`),
  ].join('\n')).join('\n\n');
}

export const SPEC_GUIDE = `How to build a good spec:
- Pick the ONE dataset whose grain fits the question.
- Group by at most two dimensions. Put time (season, week) first when the question is about change over time.
- A ranking ("who has the most...", "best", "top") is one dimension, a measure, sort desc, and a limit (10 is a good default).
- A single number ("what was the highest...", "how many...") has no dimensions and chart "kpi".
- To count wins in matchups, sum the "win" field. For win rate, average it.
- Transactions: "trades" means filter type eq "Trade"; "waiver claims" type eq "Waiver"; "pickups" or
  "free agents" type eq "Free agent". Only leave type unfiltered for "moves" or "transactions" in general.
  Count with the "moves" field (sum) or "*" (count).
- "Playoffs" means phase eq "Playoffs". Consolation games are not playoff games.
- "Bench points", "points left on the bench": players.bench_points, or matchups.bench_points per week.
- Prefer chart "auto" unless the question implies a form (trend -> line, share -> donut).
- Boolean filters use op "is" with value true or false.
- Measures sorted by key agg(field), e.g. "sum(points)". Use "*" with agg "count" to count rows.`;

/** A spec the model wrote, with anything it invented dropped. Null when nothing usable is left. */
export function cleanSpec(raw: z.infer<typeof SpecSchema>): QuerySpec | null {
  const ds = datasetById(raw.dataset);
  if (!ds) return null;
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
  return spec.dimensions.length || spec.measures.length ? spec : null;
}
