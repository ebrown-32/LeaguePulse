/**
 * A league's own mark, made from its name: what a new league's site wears until its admin uploads
 * a logo, so it looks like theirs from the first visit. Pure (no imports), so it can be tested.
 *
 * Everything comes from the name, the same every time:
 *
 *   the monogram   the initials of its words (up to two), in athletic block letters drawn as
 *                  strokes, so they render the same in a browser, a phone icon and a share card
 *                  with no font to load
 *   the crest      a shield, hexagon, roundel or tile
 *   the colours    a two-tone hue, and a stripe across it
 */

/** Letters as strokes on a 4 by 6 grid, y down. */
const GLYPHS: Record<string, number[][][]> = {
  A: [[[0, 6], [0, 2], [2, 0], [4, 2], [4, 6]], [[0, 3.6], [4, 3.6]]],
  B: [[[0, 3], [3, 3], [4, 4], [4, 5], [3, 6], [0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
  C: [[[4, 0], [1, 0], [0, 1], [0, 5], [1, 6], [4, 6]]],
  D: [[[0, 0], [2.6, 0], [4, 1.4], [4, 4.6], [2.6, 6], [0, 6], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.2], [2.2, 3.2]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]],
  J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.6]], [[1.5, 2.3], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  P: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.5], [0, 3.5]]],
  Q: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]], [[2.4, 4.4], [4, 6]]],
  R: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.5], [0, 3.5]], [[2, 3.5], [4, 6]]],
  S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
  V: [[[0, 0], [2, 6], [4, 0]]],
  W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
  Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  0: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  1: [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]],
  2: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
  3: [[[0, 0], [4, 0], [2, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [1, 6], [0, 5]]],
  4: [[[3, 6], [3, 0], [0, 4], [4, 4]]],
  5: [[[4, 0], [0, 0], [0, 2.5], [3, 2.5], [4, 3.5], [4, 5], [3, 6], [0, 6]]],
  6: [[[3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3.5], [3, 2.5], [0, 2.5]]],
  7: [[[0, 0], [4, 0], [1.5, 6]]],
  8: [[[1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0]], [[1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3]]],
  9: [[[4, 3.5], [1, 3.5], [0, 2.5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6]]],
};

/** Words that don't make a monogram. */
const FILLER = new Set(['the', 'of', 'a', 'an', 'and', 'league', 'fantasy', 'football', 'ff', 'ffl', 'club', 'association']);

/** FNV-1a: a stable number from the name. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}

/** The monogram: the first letter of up to two of the name's words, skipping filler. */
export function initialsOf(name: string): string {
  const words = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const real = words.filter(w => !FILLER.has(w.toLowerCase()));
  const use = real.length ? real : words;
  if (!use.length) return 'L';
  // A lone number ("2017 Draft Kings") reads better whole, if short.
  if (use.length === 1 && /^\d{1,2}$/.test(use[0])) return use[0];
  return use.slice(0, 2).map(w => w[0]).join('');
}

/** Hues that hold up as a two-tone crest with white on it: no muddy olives. */
const HUES = [0, 12, 24, 36, 140, 152, 166, 180, 196, 210, 222, 236, 252, 268, 284, 300, 320, 338];

/** The mark's hue, for anything else that wants to match it. */
export function markHue(name: string): number {
  return HUES[hash(name.trim().toLowerCase()) % HUES.length];
}

const SHAPES = ['shield', 'hex', 'roundel', 'tile'] as const;

function shapePath(shape: (typeof SHAPES)[number]): string {
  switch (shape) {
    case 'shield': return 'M256 24 L462 86 V246 C462 372 372 450 256 492 C140 450 50 372 50 246 V86 Z';
    case 'hex': {
      const pts = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(256 + Math.cos(a) * 240).toFixed(1)} ${(256 + Math.sin(a) * 240).toFixed(1)}`; });
      return `M${pts.join(' L')} Z`;
    }
    case 'roundel': return 'M256 16 A240 240 0 1 1 255.9 16 Z';
    default: return 'M128 32 H384 A96 96 0 0 1 480 128 V384 A96 96 0 0 1 384 480 H128 A96 96 0 0 1 32 384 V128 A96 96 0 0 1 128 32 Z';
  }
}

const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);

/** The mark as an SVG document, 512 square. */
export function leagueMarkSvg(name: string): string {
  const clean = name.trim() || 'League';
  const h = hash(clean.toLowerCase());
  const hue = HUES[h % HUES.length];
  const shape = SHAPES[(h >>> 9) % SHAPES.length];
  const stripe = (h >>> 13) % 3; // 0 none, 1 a band across, 2 a sash
  const d = shapePath(shape);
  const top = `hsl(${hue} 62% 46%)`, bottom = `hsl(${(hue + 24) % 360} 66% 28%)`;

  // The monogram, centred (a touch high in a shield, whose point carries weight below).
  const letters = [...initialsOf(clean)].filter(c => GLYPHS[c]);
  const GAP = 1.5, W = 4, H = 6;
  const span = letters.length * W + (letters.length - 1) * GAP;
  const scale = Math.min(168 / H, 236 / span);
  const cx = 256, cy = shape === 'shield' ? 236 : 256;
  const ox = cx - (span * scale) / 2, oy = cy - (H * scale) / 2;
  const strokes = letters.flatMap((c, i) => GLYPHS[c].map(line =>
    'M' + line.map(([x, y]) => `${(ox + (x + i * (W + GAP)) * scale).toFixed(1)} ${(oy + y * scale).toFixed(1)}`).join(' L'))).join(' ');
  const sw = (scale * 0.95).toFixed(1);

  const band = stripe === 1
    ? `<rect x="0" y="${cy + H * scale / 2 + 26}" width="512" height="22" fill="#fff" fill-opacity="0.9"/><rect x="0" y="${cy + H * scale / 2 + 56}" width="512" height="8" fill="#fff" fill-opacity="0.9"/>`
    : stripe === 2 ? `<path d="M-20 380 L380 -20 L440 -20 L40 400 Z" fill="#fff" fill-opacity="0.12"/>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="${esc(clean)}">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
    + `<clipPath id="c"><path d="${d}"/></clipPath></defs>`
    + `<path d="${d}" fill="url(#g)"/>`
    + `<g clip-path="url(#c)">${band}<path d="M0 0 H512 V200 C380 160 132 160 0 200 Z" fill="#fff" fill-opacity="0.07"/></g>`
    + `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="10" transform="translate(25.6 25.6) scale(0.9)"/>`
    + `<path d="${strokes}" fill="none" stroke="#000" stroke-opacity="0.28" stroke-width="${sw}" stroke-linecap="square" stroke-linejoin="miter" transform="translate(0 9)"/>`
    + `<path d="${strokes}" fill="none" stroke="#fff" stroke-width="${sw}" stroke-linecap="square" stroke-linejoin="miter"/>`
    + `</svg>`;
}

/** Where a league's generated mark is served, versioned by name so a rename is a new address. */
export const MARK_PATH = '/api/league-mark';
export function markUrl(name: string): string {
  return `${MARK_PATH}?v=${hash(name.trim()).toString(36)}`;
}
export function isMarkUrl(u: string | null | undefined): boolean {
  return Boolean(u?.startsWith(MARK_PATH));
}
