'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { AnimatePresence, motion } from 'framer-motion';
import { Streamdown } from 'streamdown';
import { lockScroll } from '@/lib/scrollLock';
import { X, ArrowUp, ArrowUpRight, Maximize2, Minimize2, Eraser, BarChart3 } from '@/components/icons';
import ChartView from '@/components/analytics/ChartView';
import { encodeShare } from '@/lib/analytics/client';
import type { QuerySpec } from '@/lib/analytics/schema';
import type { Result } from '@/lib/analytics/engine';
import PulseBubble from './PulseBubble';
import { cn } from '@/lib/utils';

/**
 * "Ask me anything about your league."
 *
 * Streams UI messages from /api/chat. Besides words, an answer can carry:
 *
 *   a chart     from the report engine, drawn with the Analytics page's own chart, with the way
 *               into Analytics to take it further
 *   a page      the assistant opens the page that answers the question, and says so in a chip
 *
 * While it looks things up, the step it's on shows in a line ("Reading the roster").
 */

const MAX_INPUT = 2000;

const SUGGESTIONS = [
  'Who has the most points in league history?',
  'Chart every team’s wins by season',
  'Take me to this week’s matchups',
];

/** What the assistant is doing, per tool, in a few words. */
const STEPS: Record<string, string> = {
  listTeams: 'Looking up the teams', getRoster: 'Reading the roster', getMatchups: 'Pulling up the matchups',
  getHeadToHead: 'Checking the head to head', getTransactions: 'Going through the transactions',
  getHistory: 'Opening the history books', getTeamMetrics: 'Crunching team metrics',
  getExpertRankings: 'Checking expert rankings', web_search: 'Searching the web',
  chartLeague: 'Building a chart', openPage: 'Finding the page',
};

type Part = UIMessage['parts'][number];
/** A tool's part of a message, read loosely: its output is checked where it's used. */
interface ToolPart { type: string; toolCallId: string; state: string; input?: any; output?: any }
const asTool = (p: Part): ToolPart | null => (typeof (p as any).toolCallId === 'string' ? (p as unknown as ToolPart) : null);
const toolName = (p: ToolPart) => p.type.replace(/^tool-/, '');

function Working({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-0.5 text-[12px] text-muted-foreground">
      <PulseBubble motion="thinking" className="h-4 w-4 text-primary" />
      <span>{label}</span>
      <span className="inline-flex gap-0.5">
        {[0, 1, 2].map(d => (
          <motion.span key={d} className="h-1 w-1 rounded-full bg-primary/70"
            animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />
        ))}
      </span>
    </div>
  );
}

function ChartCard({ spec, result, full }: { spec: QuerySpec; result: Result; full: boolean }) {
  if (!result.rows.length) return <p className="text-[12px] text-muted-foreground">Nothing in the record matches that.</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <p className="flex min-w-0 items-center gap-1.5 text-[12px] font-bold text-foreground">
          <BarChart3 className="h-3.5 w-3.5 shrink-0 text-primary" /><span className="truncate">{spec.title}</span>
        </p>
        <Link href={`/analytics?q=${encodeShare(spec)}`} className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-muted-foreground hover:text-primary">
          Analytics<ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="p-2"><ChartView spec={spec} result={result} height={full ? 300 : 200} /></div>
    </div>
  );
}

function PageChip({ path, title, here }: { path: string; title: string; here: boolean }) {
  return (
    <Link href={path} className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11.5px] font-semibold text-primary hover:bg-primary/15">
      <ArrowUpRight className="h-3 w-3" />{here ? `On ${title}` : `Opened ${title}`}
    </Link>
  );
}

export default function ChatWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [input, setInput] = useState('');
  const [isDesktop, setIsDesktop] = useState(true);
  const [keyboard, setKeyboard] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  /** Pages already opened, by tool call, so a re-render never navigates twice. */
  const opened = useRef(new Set<string>());

  const transport = useMemo(() => new DefaultChatTransport({ api: '/api/chat' }), []);
  const { messages, sendMessage, status, error, setMessages, stop, clearError } = useChat({ transport });
  const busy = status === 'submitted' || status === 'streaming';

  // Take the visitor to a page the moment the assistant opens it. On a phone the sheet steps aside
  // so the page can be seen; the conversation is still there when they open it again.
  useEffect(() => {
    for (const m of messages) {
      if (m.role !== 'assistant') continue;
      for (const part of m.parts) {
        const p = asTool(part);
        if (!p || toolName(p) !== 'openPage' || p.state !== 'output-available') continue;
        const path = p.output?.path as string | undefined;
        if (!path || opened.current.has(p.toolCallId)) continue;
        opened.current.add(p.toolCallId);
        if (path !== pathname) router.push(path);
        if (!isDesktop) setOpen(false);
      }
    }
  }, [messages, pathname, router, isDesktop]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // iOS keeps the layout viewport when the keyboard opens; lift the sheet above it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !open) return;
    const sync = () => setKeyboard(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => { vv.removeEventListener('resize', sync); vv.removeEventListener('scroll', sync); };
  }, [open]);

  // WebKit scales to a focused field in a fixed container; pin the scale while the sheet is open.
  useEffect(() => {
    if (!open || isDesktop) return;
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const original = meta.getAttribute('content') ?? '';
    meta.setAttribute('content', `${original}, maximum-scale=1, user-scalable=no`);
    return () => { meta.setAttribute('content', original); };
  }, [open, isDesktop]);

  useEffect(() => { if (open && !isDesktop) return lockScroll(); }, [open, isDesktop]);
  useEffect(() => { if (!open) setFull(false); }, [open]);
  useEffect(() => { if (open && isDesktop) inputRef.current?.focus(); }, [open, full, isDesktop]);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, status]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (full) setFull(false); else setOpen(false); } };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (full || panelRef.current?.contains(t) || t.closest?.('[data-chat-launcher]')) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [open, full]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    clearError();
    setInput('');
    sendMessage({ text: q.slice(0, MAX_INPUT) });
  };

  const last = messages[messages.length - 1];
  /** The step in progress, if the assistant is between words. */
  const step = (() => {
    if (!busy) return null;
    if (status === 'submitted' || last?.role !== 'assistant') return 'Thinking';
    const running = [...last.parts].reverse().map(asTool).find(p => p && p.state !== 'output-available' && p.state !== 'output-error');
    if (running) return STEPS[toolName(running)] ?? 'Looking that up';
    const tail = last.parts[last.parts.length - 1];
    return tail && tail.type === 'text' && (tail as any).text ? null : 'Thinking';
  })();

  return (
    <>
      <motion.button
        data-chat-launcher
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close' : 'Ask me anything about your league'}
        whileTap={{ scale: 0.92 }}
        className={cn(
          'group fixed bottom-4 right-4 z-[72] flex h-14 w-14 items-center justify-center rounded-full sm:h-12 sm:w-12',
          'bg-gradient-to-br from-primary to-primary/80 text-primary-foreground ring-1 ring-inset ring-white/20 shadow-lg shadow-primary/30',
          'transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary/40',
          open && !isDesktop && 'hidden',
        )}
      >
        {!open && <span aria-hidden className="lp-chat-halo pointer-events-none absolute inset-0 rounded-full bg-primary/25" />}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={open ? 'x' : 'spark'} className="relative"
            initial={{ rotate: -90, opacity: 0, scale: 0.7 }} animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 90, opacity: 0, scale: 0.7 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}>
            {open ? <X className="h-5 w-5" /> : <PulseBubble motion="idle" className="h-7 w-7 transition-transform duration-300 group-hover:scale-110 sm:h-6 sm:w-6" />}
          </motion.span>
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {open && full && (
          <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setOpen(false)} className="fixed inset-0 z-[69] bg-black/60 backdrop-blur-sm" />
        )}

        {open && (
          <motion.div
            key="panel"
            ref={panelRef}
            role="dialog"
            aria-label="Ask me anything about your league"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            style={keyboard && !isDesktop && !full ? { bottom: keyboard, height: `calc(80dvh - ${keyboard}px)` } : undefined}
            className={cn(
              'fixed z-[70] flex flex-col overflow-hidden border border-border bg-card shadow-2xl',
              full
                ? 'inset-0 rounded-none sm:inset-8 sm:rounded-2xl lg:inset-x-[14vw] lg:inset-y-10'
                : cn('inset-x-0 bottom-0 h-[80dvh] rounded-t-2xl border-x-0 border-b-0',
                    'sm:inset-x-auto sm:bottom-20 sm:right-4 sm:h-[min(40rem,calc(100dvh-7rem))] sm:w-[26rem] sm:rounded-2xl sm:border'),
            )}
          >
            {/* Header: what it is, and the three controls. */}
            <div className="relative flex items-center gap-2 border-b border-border px-3 py-3 sm:py-2.5">
              {!full && !isDesktop && <span aria-hidden className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-muted-foreground/30" />}
              <PulseBubble className="h-5 w-5 text-primary" />
              <span className="truncate text-[13px] font-bold text-foreground">Ask anything</span>
              <div className="ml-auto flex items-center gap-0.5">
                {messages.length > 0 && (
                  <IconButton label="Start over" onClick={() => { stop(); setMessages([]); clearError(); opened.current.clear(); }}><Eraser className="h-3.5 w-3.5" /></IconButton>
                )}
                <IconButton label={full ? 'Exit full screen' : 'Full screen'} onClick={() => setFull(f => !f)}>
                  {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </IconButton>
                <IconButton label="Close" onClick={() => setOpen(false)}><X className="h-3.5 w-3.5" /></IconButton>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
              <div className={cn('space-y-4', full && 'mx-auto w-full max-w-2xl')}>
                {!messages.length && (
                  <div className="flex min-h-[16rem] flex-col justify-end gap-4 pt-6">
                    <div>
                      <PulseBubble motion="idle" className="h-9 w-9 text-primary" />
                      <p className="mt-3 font-display text-[22px] font-black leading-tight text-foreground">Ask me anything about your league.</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTIONS.map(s => (
                        <button key={s} type="button" onClick={() => send(s)}
                          className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-[12.5px] text-foreground transition-colors hover:border-primary/50 hover:text-primary">
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, i) => m.role === 'user' ? (
                  <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-[13.5px] text-primary-foreground sm:text-[13px]">
                    {m.parts.map(p => (p.type === 'text' ? p.text : '')).join('')}
                  </motion.div>
                ) : (
                  <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-2.5">
                    {m.parts.map((part, j) => {
                      if (part.type === 'text') {
                        const p = part;
                        return p.text ? (
                          <div key={j} className="chat-md text-[13.5px] leading-relaxed text-foreground sm:text-[13px]">
                            <Streamdown isAnimating={busy && i === messages.length - 1}>{p.text}</Streamdown>
                          </div>
                        ) : null;
                      }
                      const p = asTool(part);
                      if (!p || p.state !== 'output-available' || !p.output || p.output.error) return null;
                      const name = toolName(p);
                      if (name === 'chartLeague') return <ChartCard key={j} spec={p.output.spec} result={p.output.result} full={full} />;
                      if (name === 'openPage') return <div key={j}><PageChip path={p.output.path} title={p.output.title} here={pathname === p.output.path} /></div>;
                      return null;
                    })}
                  </motion.div>
                ))}

                {step && <Working label={step} />}

                {error && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-[12px] text-red-600 dark:text-red-400">
                    {friendly(error)}
                  </p>
                )}
              </div>
            </div>

            <div className="border-t border-border p-2">
              <form className={cn('flex items-end gap-2', full && 'mx-auto w-full max-w-2xl')} onSubmit={e => { e.preventDefault(); send(input); }}>
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
                  rows={1}
                  maxLength={MAX_INPUT}
                  placeholder="Ask me anything about your league"
                  enterKeyHint="send"
                  autoComplete="off"
                  className={cn(
                    'max-h-32 min-h-[2.75rem] flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-base sm:min-h-[2.5rem] sm:text-[13px]',
                    'text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none',
                  )}
                />
                <button type="submit" disabled={busy || !input.trim()} aria-label="Send"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-opacity disabled:opacity-40 sm:h-10 sm:w-10">
                  <ArrowUp className="h-5 w-5 sm:h-4 sm:w-4" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-7 sm:w-7">
      {children}
    </button>
  );
}

/** An error, in a line a visitor can act on. The route sends its own words for limits. */
function friendly(e: Error): string {
  const raw = e.message ?? '';
  try {
    const j = JSON.parse(raw);
    if (typeof j?.error === 'string') return j.error;
  } catch { /* not JSON */ }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'You appear to be offline.';
  if (/limit/i.test(raw)) return raw;
  return 'Couldn’t answer that right now. Try again in a moment.';
}
