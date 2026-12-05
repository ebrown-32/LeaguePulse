/**
 * The app's backdrop: what sits behind every page. Safe on client and server (no imports).
 *
 * Six stacked layers, bottom to top, all inside one fixed `.lp-bd` element the root layout renders:
 *
 *   photo     the league's own picture, dimmed into the ground and optionally blurred
 *   glow      a static wash of light: a spotlight, stadium banks, an aurora, a horizon
 *   pattern   a fine texture: a grid, yard lines, X's and O's, honeycomb, scanlines...
 *   vignette  darkened corners
 *   grain     film grain
 *
 * Every layer is still. A moving backdrop repaints the screen every frame on every page, which is
 * a steady drain on a phone for something nobody watches (see globals.css). The one moving option,
 * particles, is its own canvas (components/ParticleField).
 *
 * Colours come from the live theme tokens (--foreground, --primary, --background), so a backdrop
 * follows the palette and the light/dark switch without being told.
 */

export type BackgroundStyle =
  | 'grid' | 'field' | 'dots' | 'hex' | 'playbook' | 'pinstripe' | 'turf' | 'radar' | 'broadcast'
  | 'particles' | 'plain';
export type BackdropGlow = 'none' | 'spotlight' | 'stadium' | 'aurora' | 'horizon' | 'duotone';
export type BackdropFade = 'top' | 'edges' | 'full';
export type BackdropInk = 'neutral' | 'accent';

export interface Backdrop {
  /** Pattern strength, 0 to 100. 50 is the house look. */
  intensity: number;
  /** The pattern in the text colour, or in the accent. */
  ink: BackdropInk;
  glow: BackdropGlow;
  /** Glow strength, 0 to 100. */
  glowIntensity: number;
  /** Where the pattern shows: dissolving down the page, framing it, or everywhere. */
  fade: BackdropFade;
  vignette: boolean;
  grain: boolean;
  /** The uploaded photo (/api/league-backdrop?v=...), or none. */
  imageUrl: string | null;
  /** How far the photo sinks into the ground colour, 0 to 95. */
  imageDim: number;
  /** Photo blur in pixels, 0 to 24. */
  imageBlur: number;
}

export const DEFAULT_BACKDROP: Backdrop = {
  intensity: 50, ink: 'neutral', glow: 'none', glowIntensity: 50, fade: 'top',
  vignette: false, grain: false, imageUrl: null, imageDim: 78, imageBlur: 0,
};

// ─── Patterns ────────────────────────────────────────────────────────────

/** An SVG as a CSS url(). Patterns are drawn in black and used as masks, so the ink can be any token. */
const svg = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;

interface PatternDef {
  label: string;
  hint: string;
  /** Mask layers, top first. */
  mask: string[];
  size: string[];
  position?: string[];
  repeat?: string[];
  /** Layer opacity at intensity 50 in dark mode. */
  strength: number;
}

const FIELD = (() => {
  // A slice of field from above: a yard line every 120px, hash marks every 24px in two columns.
  const hashes = [24, 48, 72, 96].flatMap(y => [`<rect x='150' y='${y}' width='14' height='1.5'/>`, `<rect x='316' y='${y}' width='14' height='1.5'/>`]);
  return svg(480, 120, `<rect x='0' y='0' width='480' height='2'/>${hashes.join('')}`);
})();

const HEX = svg(56, 100, `<path d='M28 66L0 50L0 16L28 0L56 16L56 50L28 66L28 100' fill='none' stroke='black' stroke-width='1.2'/>`);

const PLAYBOOK = (() => {
  const o = (x: number, y: number) => `<circle cx='${x}' cy='${y}' r='7'/>`;
  const x = (cx: number, cy: number) => `<path d='M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}'/>`;
  const arrow = (tx: number, ty: number, a: number) => {
    const p = (d: number, s: number) => `${(tx + Math.cos(a + s) * d).toFixed(1)} ${(ty + Math.sin(a + s) * d).toFixed(1)}`;
    return `<path d='M${p(9, Math.PI - 0.45)}L${tx} ${ty}L${p(9, Math.PI + 0.45)}'/>`;
  };
  return svg(320, 320, `<g fill='none' stroke='black' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'>`
    + o(46, 80) + o(76, 80) + o(106, 80) + o(136, 80) + x(62, 48) + x(122, 48) + x(92, 30)
    + `<path d='M136 88 Q150 150 214 128' stroke-dasharray='5 6'/>` + arrow(214, 128, -0.33)
    + `<path d='M46 88 L42 150 L92 168'/><path d='M92 160 L92 176'/>`
    + o(222, 232) + x(252, 200) + x(198, 196)
    + `<path d='M222 240 C214 290 270 292 286 262' stroke-dasharray='5 6'/>` + arrow(286, 262, -1.05)
    + `<path d='M20 272 L120 272' stroke-dasharray='2 7'/>`
    + `</g>`);
})();

export const PATTERNS: Record<Exclude<BackgroundStyle, 'particles' | 'plain'>, PatternDef> = {
  grid: {
    label: 'Grid', hint: 'Fine lines',
    mask: ['linear-gradient(to right, #000 1px, transparent 1px)', 'linear-gradient(to bottom, #000 1px, transparent 1px)'],
    size: ['64px 64px', '64px 64px'], strength: 0.05,
  },
  field: { label: 'Yard lines', hint: 'The field from above', mask: [FIELD], size: ['480px 120px'], strength: 0.08 },
  playbook: { label: 'Playbook', hint: "X's and O's", mask: [PLAYBOOK], size: ['320px 320px'], strength: 0.075 },
  hex: { label: 'Honeycomb', hint: 'Hex mesh', mask: [HEX], size: ['56px 100px'], strength: 0.06 },
  dots: {
    label: 'Scoreboard', hint: 'Bulb matrix',
    mask: ['radial-gradient(circle at center, #000 0 1.3px, transparent 1.9px)'], size: ['20px 20px'], strength: 0.12,
  },
  pinstripe: {
    label: 'Pinstripe', hint: 'Jersey stripes',
    mask: ['repeating-linear-gradient(to right, #000 0 1px, transparent 1px 22px)'], size: ['auto'], strength: 0.05,
  },
  turf: {
    label: 'Mowed turf', hint: 'Broad bands',
    mask: ['repeating-linear-gradient(to bottom, #000 0 84px, transparent 84px 168px)'], size: ['auto'], strength: 0.022,
  },
  radar: {
    label: 'Radar', hint: 'Rings and a crosshair',
    mask: [
      'linear-gradient(to right, transparent calc(50% - 0.5px), #000 calc(50% - 0.5px) calc(50% + 0.5px), transparent calc(50% + 0.5px))',
      'linear-gradient(to bottom, transparent calc(32% - 0.5px), #000 calc(32% - 0.5px) calc(32% + 0.5px), transparent calc(32% + 0.5px))',
      'repeating-radial-gradient(circle at 50% 32%, transparent 0 71px, #000 71px 72px)',
    ],
    size: ['100% 100%', '100% 100%', '100% 100%'], repeat: ['no-repeat', 'no-repeat', 'no-repeat'], strength: 0.06,
  },
  broadcast: {
    label: 'Broadcast', hint: 'Scanlines',
    mask: ['repeating-linear-gradient(to bottom, #000 0 1px, transparent 1px 4px)'], size: ['auto'], strength: 0.06,
  },
};

/** Every backdrop pattern, in the order the editor shows them. */
export const BACKGROUND_OPTIONS: { id: BackgroundStyle; label: string; hint: string }[] = [
  ...(Object.entries(PATTERNS) as [BackgroundStyle, PatternDef][]).map(([id, p]) => ({ id, label: p.label, hint: p.hint })),
  { id: 'particles', label: 'Particles', hint: 'Drifting, linked points' },
  { id: 'plain', label: 'None', hint: 'Just the ground' },
];

export const GLOW_OPTIONS: { id: BackdropGlow; label: string; hint: string }[] = [
  { id: 'none', label: 'None', hint: 'No light' },
  { id: 'spotlight', label: 'Spotlight', hint: 'From above' },
  { id: 'stadium', label: 'Stadium', hint: 'Light banks' },
  { id: 'aurora', label: 'Aurora', hint: 'Three hues' },
  { id: 'horizon', label: 'Horizon', hint: 'Rising from below' },
  { id: 'duotone', label: 'Duotone', hint: 'Corner to corner' },
];

/** One-tap combinations. */
export const BACKDROP_SCENES: { id: string; label: string; background: BackgroundStyle; backdrop: Partial<Backdrop> }[] = [
  { id: 'night', label: 'Night game', background: 'field', backdrop: { glow: 'stadium', glowIntensity: 60, vignette: true, grain: false, fade: 'top', ink: 'neutral', intensity: 55 } },
  { id: 'film', label: 'Film room', background: 'broadcast', backdrop: { glow: 'spotlight', glowIntensity: 45, vignette: true, grain: true, fade: 'full', ink: 'neutral', intensity: 50 } },
  { id: 'war', label: 'War room', background: 'playbook', backdrop: { glow: 'none', vignette: false, grain: true, fade: 'edges', ink: 'neutral', intensity: 60 } },
  { id: 'draft', label: 'Draft night', background: 'dots', backdrop: { glow: 'aurora', glowIntensity: 55, vignette: false, grain: false, fade: 'top', ink: 'accent', intensity: 45 } },
  { id: 'sunday', label: 'Sunday turf', background: 'turf', backdrop: { glow: 'horizon', glowIntensity: 45, vignette: true, grain: true, fade: 'full', ink: 'accent', intensity: 55 } },
  { id: 'clean', label: 'Clean', background: 'plain', backdrop: { glow: 'none', vignette: false, grain: false } },
];

/** Where every league starts: the War room scene. */
export const WAR_ROOM: { background: BackgroundStyle; backdrop: Backdrop } = (() => {
  const s = BACKDROP_SCENES.find(x => x.id === 'war')!;
  return { background: s.background, backdrop: { ...DEFAULT_BACKDROP, ...s.backdrop } };
})();

// ─── CSS ─────────────────────────────────────────────────────────────────

const clamp = (n: unknown, lo: number, hi: number, d: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
};
const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const IMAGE_URL = /^\/api\/league-backdrop\?v=[a-f0-9]{6,40}$/;

/** A saved backdrop, checked: anything out of range or unknown falls back to the default. */
export function cleanBackdrop(b: Partial<Backdrop> | null | undefined): Backdrop {
  const d = DEFAULT_BACKDROP;
  const s = b ?? {};
  return {
    intensity: clamp(s.intensity, 0, 100, d.intensity),
    ink: pick(s.ink, ['neutral', 'accent'] as const, d.ink),
    glow: pick(s.glow, GLOW_OPTIONS.map(g => g.id), d.glow),
    glowIntensity: clamp(s.glowIntensity, 0, 100, d.glowIntensity),
    fade: pick(s.fade, ['top', 'edges', 'full'] as const, d.fade),
    vignette: s.vignette === true,
    grain: s.grain === true,
    imageUrl: typeof s.imageUrl === 'string' && IMAGE_URL.test(s.imageUrl) ? s.imageUrl : null,
    imageDim: clamp(s.imageDim, 0, 95, d.imageDim),
    imageBlur: clamp(s.imageBlur, 0, 24, d.imageBlur),
  };
}

/** Intensity to a multiplier: 50 is 1, 100 is 4, so the top of the slider is bold rather than merely more. */
const curve = (i: number) => (i / 50) ** 2;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

const FADES: Record<BackdropFade, string | null> = {
  top: 'linear-gradient(to bottom, #000 0%, #000 58%, rgb(0 0 0 / 0.35) 82%, transparent 100%)',
  edges: 'radial-gradient(ellipse 75% 70% at 50% 45%, transparent 30%, #000 92%)',
  full: null,
};

const GRAIN = svg(180, 180, `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.2 -0.1'/></filter><rect width='180' height='180' filter='url(#n)'/>`);

/** The glow's gradients, for an accent hue. `k` is the strength multiplier. */
function glowLayers(glow: BackdropGlow, hue: number, sat: number, k: number, dark: boolean): string | null {
  const a = (x: number) => r3(Math.min(0.9, x * k));
  const acc = (x: number, dh = 0, l = dark ? 55 : 50) => `hsl(${(hue + dh + 360) % 360} ${Math.min(sat, 90)}% ${l}% / ${a(x)})`;
  switch (glow) {
    case 'spotlight':
      return `radial-gradient(ellipse 70% 48% at 50% -6%, ${acc(dark ? 0.28 : 0.18)}, transparent 72%)`;
    case 'stadium': {
      const lamp = dark ? `hsl(45 60% 92% / ${a(0.11)})` : acc(0.1);
      return [
        `radial-gradient(ellipse 38% 60% at 4% -4%, ${lamp}, transparent 70%)`,
        `radial-gradient(ellipse 38% 60% at 96% -4%, ${lamp}, transparent 70%)`,
        `radial-gradient(ellipse 60% 30% at 50% 108%, ${acc(dark ? 0.08 : 0.06)}, transparent 70%)`,
      ].join(', ');
    }
    case 'aurora':
      return [
        `radial-gradient(ellipse 55% 45% at 12% 8%, ${acc(dark ? 0.18 : 0.12)}, transparent 70%)`,
        `radial-gradient(ellipse 50% 42% at 88% 18%, ${acc(dark ? 0.14 : 0.09, 70)}, transparent 70%)`,
        `radial-gradient(ellipse 70% 40% at 50% 100%, ${acc(dark ? 0.12 : 0.08, -60)}, transparent 70%)`,
      ].join(', ');
    case 'horizon':
      return `radial-gradient(ellipse 95% 55% at 50% 112%, ${acc(dark ? 0.24 : 0.15)}, transparent 72%)`;
    case 'duotone':
      return `linear-gradient(135deg, ${acc(dark ? 0.16 : 0.1)} 0%, transparent 45%, transparent 55%, ${acc(dark ? 0.14 : 0.09, 150)} 100%)`;
    default:
      return null;
  }
}

export interface BackdropInput {
  background: BackgroundStyle;
  backdrop?: Partial<Backdrop> | null;
  /** The accent, dark and light. */
  accent: { h: number; s: number };
  accentLight: { h: number; s: number };
}

/** The stylesheet for the backdrop layers (`.lp-bd`). Shared by the injector and the editor's preview. */
export function buildBackdropCss(input: BackdropInput): string {
  const b = cleanBackdrop(input.backdrop);
  const p = PATTERNS[input.background as keyof typeof PATTERNS];
  const out: string[] = [];

  // Photo, sunk into the ground colour so text stays readable on any picture.
  if (b.imageUrl) {
    const blur = b.imageBlur;
    out.push(`.lp-bd-photo{display:block;background:url("${b.imageUrl}") center/cover no-repeat;${blur ? `filter:blur(${blur}px);inset:${-blur * 2}px;` : ''}}`);
    out.push(`.lp-bd-dim{display:block;background:hsl(var(--background) / ${r3(b.imageDim / 100)})}`);
  }

  // Glow, per mode.
  const k = curve(b.glowIntensity);
  const gd = glowLayers(b.glow, input.accent.h, input.accent.s, k, true);
  const gl = glowLayers(b.glow, input.accentLight.h, input.accentLight.s, k, false);
  if (gd && gl) out.push(`.lp-bd-glow{display:block;background:${gl}}`, `.dark .lp-bd-glow{background:${gd}}`);

  // Pattern: the fade on the layer, the pattern itself on its ::before, so the two masks compose.
  if (p && b.intensity > 0) {
    const ink = b.ink === 'accent' ? 'hsl(var(--primary))' : 'hsl(var(--foreground))';
    const op = (dark: boolean) => r3(Math.min(1, p.strength * curve(b.intensity) * (b.ink === 'accent' ? 1.6 : 1) * (dark ? 1 : 0.8)));
    const fade = FADES[b.fade];
    const m = (prop: string, v: string) => `-webkit-${prop}:${v};${prop}:${v};`;
    out.push(`.lp-bd-pattern{display:block;opacity:${op(false)};${fade ? m('mask-image', fade) : ''}}`);
    out.push(`.dark .lp-bd-pattern{opacity:${op(true)}}`);
    out.push(`.lp-bd-pattern::before{content:'';position:absolute;inset:0;background:${ink};`
      + m('mask-image', p.mask.join(','))
      + m('mask-size', p.size.join(','))
      + (p.position ? m('mask-position', p.position.join(',')) : '')
      + m('mask-repeat', (p.repeat ?? p.mask.map(() => 'repeat')).join(','))
      + '}');
  }

  if (b.vignette) {
    out.push(`.lp-bd-vignette{display:block;background:radial-gradient(ellipse 85% 80% at 50% 42%, transparent 52%, rgb(0 0 0 / 0.07) 100%)}`);
    out.push(`.dark .lp-bd-vignette{background:radial-gradient(ellipse 85% 80% at 50% 42%, transparent 48%, rgb(0 0 0 / 0.55) 100%)}`);
  }
  if (b.grain) {
    out.push(`.lp-bd-grain{display:block;background-image:${GRAIN};background-size:180px 180px;opacity:0.05}`);
    out.push(`.dark .lp-bd-grain{opacity:0.07}`);
  }
  return out.join('\n');
}

/**
 * Inline styles for a pattern's swatch in the editor: the same mask, made strong enough to see in a
 * small tile.
 */
export function patternSwatchStyle(id: BackgroundStyle, ink: BackdropInk): Record<string, string> | null {
  const p = PATTERNS[id as keyof typeof PATTERNS];
  if (!p) return null;
  const mask = p.mask.join(',');
  const size = p.size.join(',');
  const repeat = (p.repeat ?? p.mask.map(() => 'repeat')).join(',');
  return {
    background: ink === 'accent' ? 'hsl(var(--primary))' : 'hsl(var(--foreground))',
    WebkitMaskImage: mask, maskImage: mask, WebkitMaskSize: size, maskSize: size,
    WebkitMaskRepeat: repeat, maskRepeat: repeat,
    ...(p.position ? { WebkitMaskPosition: p.position.join(','), maskPosition: p.position.join(',') } : {}),
    opacity: String(Math.min(0.55, p.strength * 6)),
  };
}

/** A glow's swatch: its gradients at full strength, for the given mode. */
export function glowSwatch(glow: BackdropGlow, accent: { h: number; s: number }, dark: boolean): string | null {
  return glowLayers(glow, accent.h, accent.s, 2.2, dark);
}
