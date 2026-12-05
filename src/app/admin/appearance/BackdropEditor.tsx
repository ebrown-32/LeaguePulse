'use client';

/**
 * The Appearance panel's backdrop section: scenes, the pattern, its light, the league's photo and
 * the finishing touches. Every change previews live behind the whole page (the editor injects the
 * same stylesheet the site ships), so the page itself is the preview.
 */

import { useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import type { ThemeConfig } from '@/lib/themeConfig';
import {
  BACKDROP_SCENES, BACKGROUND_OPTIONS, GLOW_OPTIONS, cleanBackdrop, glowSwatch, patternSwatchStyle,
  type Backdrop, type BackdropFade, type BackdropInk, type BackgroundStyle,
} from '@/lib/backdrop';
import { fileToBackdropDataUri } from '@/lib/backdropClient';
import { InfoTip } from '@/components/ui/Hint';
import { cn } from '@/lib/utils';

type SetTheme = (f: (t: ThemeConfig) => ThemeConfig) => void;

const FADES: { id: BackdropFade; label: string }[] = [
  { id: 'top', label: 'Fades down' }, { id: 'edges', label: 'Frames the page' }, { id: 'full', label: 'Edge to edge' },
];

export default function BackdropEditor({ theme, setTheme, password }: { theme: ThemeConfig; setTheme: SetTheme; password: string }) {
  const b = cleanBackdrop(theme.backdrop);
  const dark = useTheme().resolvedTheme !== 'light';
  const accent = dark ? { h: theme.primaryH, s: theme.primaryS } : { h: theme.primaryHLight, s: theme.primarySLight };
  const set = (patch: Partial<Backdrop>) => setTheme(t => ({ ...t, backdrop: { ...cleanBackdrop(t.backdrop), ...patch } }));
  const setPattern = (id: BackgroundStyle) => setTheme(t => ({ ...t, background: id }));
  const hasPattern = theme.background !== 'plain' && theme.background !== 'particles';

  const scene = BACKDROP_SCENES.find(s => s.background === theme.background
    && (Object.entries(s.backdrop) as [keyof Backdrop, unknown][]).every(([k, v]) => b[k] === v));

  return (
    <section className="rounded-lg border border-border bg-card p-6 space-y-6">
      <div className="flex items-center gap-1.5">
        <h2 className="font-display text-base font-semibold text-foreground">Backdrop</h2>
        <InfoTip label="About the backdrop">What sits behind every page. This page shows your changes live; Save puts them on the site.</InfoTip>
      </div>

      {/* Scenes */}
      <div>
        <Label>Scenes</Label>
        <div className="flex flex-wrap gap-2">
          {BACKDROP_SCENES.map(s => (
            <button key={s.id} type="button"
              onClick={() => setTheme(t => ({ ...t, background: s.background, backdrop: { ...cleanBackdrop(t.backdrop), ...s.backdrop } }))}
              className={cn('rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors',
                scene?.id === s.id ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-foreground hover:border-primary/50')}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pattern */}
      <div>
        <Label>Pattern</Label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {BACKGROUND_OPTIONS.map(o => {
            const swatch = patternSwatchStyle(o.id, b.ink);
            const on = theme.background === o.id;
            return (
              <button key={o.id} type="button" onClick={() => setPattern(o.id)} title={o.hint}
                className={cn('group overflow-hidden rounded-md border text-left', on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50')}>
                <div className="relative h-16 overflow-hidden bg-background">
                  {swatch && <div className="absolute inset-0" style={swatch} />}
                  {o.id === 'particles' && <ParticleSwatch />}
                </div>
                <div className={cn('border-t border-border px-2 py-1.5 text-[11.5px] font-semibold', on ? 'bg-primary/10 text-primary' : 'bg-card text-foreground')}>
                  {o.label}
                  {o.id === 'particles' && on && <InfoTip label="About particles" className="ml-1">Drawn on its own canvas, so it appears once you save.</InfoTip>}
                </div>
              </button>
            );
          })}
        </div>

        {hasPattern && (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Slider label="Strength" value={b.intensity} onChange={v => set({ intensity: v })} />
            <div>
              <Label>Ink</Label>
              <Segment<BackdropInk> value={b.ink} onChange={v => set({ ink: v })} options={[{ id: 'neutral', label: 'Neutral' }, { id: 'accent', label: 'Accent' }]} />
            </div>
            <div>
              <Label>Reach</Label>
              <Segment<BackdropFade> value={b.fade} onChange={v => set({ fade: v })} options={FADES.map(f => ({ id: f.id, label: f.label.split(' ')[0] }))} titles={FADES.map(f => f.label)} />
            </div>
          </div>
        )}
      </div>

      {/* Light */}
      <div>
        <Label>Light</Label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {GLOW_OPTIONS.map(g => {
            const bg = glowSwatch(g.id, accent, dark);
            const on = b.glow === g.id;
            return (
              <button key={g.id} type="button" onClick={() => set({ glow: g.id })} title={g.hint}
                className={cn('overflow-hidden rounded-md border text-left', on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50')}>
                <div className="h-14 bg-background" style={bg ? { backgroundImage: bg } : undefined} />
                <div className={cn('border-t border-border px-2 py-1.5 text-[11.5px] font-semibold', on ? 'bg-primary/10 text-primary' : 'bg-card text-foreground')}>{g.label}</div>
              </button>
            );
          })}
        </div>
        {b.glow !== 'none' && (
          <div className="mt-4 max-w-xs"><Slider label="Brightness" value={b.glowIntensity} onChange={v => set({ glowIntensity: v })} /></div>
        )}
      </div>

      {/* Photo */}
      <PhotoControls b={b} set={set} password={password} />

      {/* Finish */}
      <div>
        <Label>Finish</Label>
        <div className="flex flex-wrap gap-2">
          <Toggle on={b.vignette} onClick={() => set({ vignette: !b.vignette })} label="Vignette" />
          <Toggle on={b.grain} onClick={() => set({ grain: !b.grain })} label="Film grain" />
        </div>
      </div>
    </section>
  );
}

function PhotoControls({ b, set, password }: { b: Backdrop; set: (p: Partial<Backdrop>) => void; password: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(method: 'PUT' | 'DELETE', body?: string) {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/admin/backdrop', { method, headers: { 'content-type': 'application/json', 'x-admin-password': password }, body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Upload failed.');
      set({ imageUrl: json.imageUrl ?? null });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    try { await send('PUT', JSON.stringify({ dataUri: await fileToBackdropDataUri(file) })); }
    catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { if (input.current) input.current.value = ''; }
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Photo</span>
        <InfoTip label="About the photo">Your stadium, your trophy, last year&apos;s draft party. It sits under the pattern and light, sunk into the page colour so text stays readable.</InfoTip>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          className="relative h-20 w-32 shrink-0 overflow-hidden rounded-md border border-dashed border-border bg-background text-[12px] font-semibold text-muted-foreground hover:border-primary/60 hover:text-foreground disabled:opacity-60">
          {b.imageUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-background/80 py-0.5 text-center text-[11px]">{busy ? 'Saving' : 'Replace'}</span>
            </>
          ) : (busy ? 'Saving' : 'Upload a photo')}
        </button>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={e => pick(e.target.files?.[0])} />
        {b.imageUrl && (
          <div className="grid min-w-[14rem] flex-1 gap-3 sm:grid-cols-2">
            <Slider label="Dim" value={b.imageDim} max={95} onChange={v => set({ imageDim: v })} />
            <Slider label="Blur" value={b.imageBlur} max={24} unit="px" onChange={v => set({ imageBlur: v })} />
            <button type="button" disabled={busy} onClick={() => send('DELETE')}
              className="justify-self-start text-[12px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50">Remove photo</button>
          </div>
        )}
      </div>
      {error && <p className="mt-2 text-[12px] text-destructive">{error}</p>}
    </div>
  );
}

// ─── Small controls ──────────────────────────────────────────────────────

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-2 block text-xs font-medium text-muted-foreground">{children}</span>;
}

function Slider({ label, value, onChange, max = 100, unit = '' }: { label: string; value: number; onChange: (v: number) => void; max?: number; unit?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
        {label}<span className="font-mono tabular-nums text-foreground">{value}{unit}</span>
      </span>
      <input type="range" min={0} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-[hsl(var(--primary))]" />
    </label>
  );
}

function Segment<T extends string>({ value, onChange, options, titles }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; titles?: string[] }) {
  return (
    <div className="flex rounded-md border border-border bg-background p-0.5">
      {options.map((o, i) => (
        <button key={o.id} type="button" title={titles?.[i]} onClick={() => onChange(o.id)}
          className={cn('flex-1 rounded px-2 py-1.5 text-[12px] font-semibold', value === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick}
      className={cn('flex items-center gap-2 rounded-md border px-3 py-2 text-[12.5px] font-semibold', on ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-foreground hover:border-primary/50')}>
      <span className={cn('relative h-4 w-7 rounded-full transition-colors', on ? 'bg-primary' : 'bg-muted')}>
        <span className={cn('absolute top-0.5 h-3 w-3 rounded-full bg-background transition-all', on ? 'left-3.5' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

/** A still impression of the particle field: a few linked points in the accent. */
function ParticleSwatch() {
  const pts = [[14, 20], [38, 44], [60, 16], [82, 50], [104, 28], [128, 46], [150, 18]];
  return (
    <svg className="absolute inset-0 h-full w-full text-primary" viewBox="0 0 160 64" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {pts.slice(1).map(([x, y], i) => <line key={i} x1={pts[i][0]} y1={pts[i][1]} x2={x} y2={y} stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />)}
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="currentColor" fillOpacity="0.8" />)}
    </svg>
  );
}
