import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackdropCss, cleanBackdrop, DEFAULT_BACKDROP, BACKGROUND_OPTIONS, BACKDROP_SCENES } from '../src/lib/backdrop.ts';

const accent = { h: 154, s: 62 };
const css = (background: any, backdrop: any = {}) => buildBackdropCss({ background, backdrop, accent, accentLight: accent });

test('the house look: a grid that fades down the page, and nothing else', () => {
  const out = css('grid', DEFAULT_BACKDROP);
  assert.match(out, /\.lp-bd-pattern\{display:block/);
  assert.match(out, /mask-image:linear-gradient\(to bottom/);
  assert.doesNotMatch(out, /lp-bd-glow|lp-bd-photo|lp-bd-grain|lp-bd-vignette/);
});

test('no pattern for particles or none, and none at zero strength', () => {
  assert.doesNotMatch(css('plain'), /lp-bd-pattern/);
  assert.doesNotMatch(css('particles'), /lp-bd-pattern/);
  assert.doesNotMatch(css('grid', { intensity: 0 }), /lp-bd-pattern/);
});

test('every pattern and every glow produces its layer, for both modes', () => {
  for (const o of BACKGROUND_OPTIONS) {
    if (o.id === 'particles' || o.id === 'plain') continue;
    const out = css(o.id, { glow: 'aurora' });
    assert.match(out, /\.lp-bd-pattern::before\{/, o.id);
    assert.match(out, /\.dark \.lp-bd-glow\{/, o.id);
  }
});

test('only the uploaded photo route can reach the stylesheet', () => {
  assert.equal(cleanBackdrop({ imageUrl: '/api/league-backdrop?v=abc123def0' }).imageUrl, '/api/league-backdrop?v=abc123def0');
  for (const bad of ['https://evil.example/x.png', '/api/league-backdrop?v=abc"){}body{display:none', 'javascript:alert(1)']) {
    assert.equal(cleanBackdrop({ imageUrl: bad }).imageUrl, null, bad);
    assert.doesNotMatch(css('grid', { imageUrl: bad }), /lp-bd-photo/);
  }
});

test('out of range and unknown values fall back', () => {
  const b = cleanBackdrop({ intensity: 900, glow: 'lasers' as any, fade: '}' as any, imageDim: -4, imageBlur: 'x' as any, vignette: 'yes' as any });
  assert.equal(b.intensity, 100);
  assert.equal(b.glow, 'none');
  assert.equal(b.fade, 'top');
  assert.equal(b.imageDim, 0);
  assert.equal(b.imageBlur, DEFAULT_BACKDROP.imageBlur);
  assert.equal(b.vignette, false);
});

test('a blurred photo bleeds past the edges so the blur has no rim', () => {
  const out = css('plain', { imageUrl: '/api/league-backdrop?v=abc123def0', imageBlur: 10, imageDim: 80 });
  assert.match(out, /filter:blur\(10px\);inset:-20px/);
  assert.match(out, /hsl\(var\(--background\) \/ 0\.8\)/);
});

test('every scene is a valid backdrop', () => {
  for (const s of BACKDROP_SCENES) {
    const clean = cleanBackdrop({ ...DEFAULT_BACKDROP, ...s.backdrop });
    for (const [k, v] of Object.entries(s.backdrop)) assert.equal((clean as any)[k], v, `${s.id}.${k}`);
  }
});
