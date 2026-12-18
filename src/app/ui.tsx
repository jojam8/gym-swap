'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { RoutineSet, UserData } from '@/lib/types';

export type PublicUser = Omit<UserData, 'tokens' | 'parked'>;
export type Place = { name: string; address: string; lat: number; lng: number; osm?: string | null };
export const ORIGINAL = '__original';

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  const text = await res.text();
  const data = text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
  if (!res.ok) throw new Error(typeof data === 'string' ? data : data?.error ?? `Error ${res.status}`);
  return data as T;
}

export function ago(iso: string): string {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
export const cap = (s: string) => {
  const t = s.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// ---------------------------------------------------------------- icons (line icons, Hevy weight)
export const I = {
  locate: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.7 2.3a1 1 0 0 0-1.06-.23l-18 7a1 1 0 0 0 .07 1.89l7.4 2.32 2.32 7.4a1 1 0 0 0 1.89.07l7-18a1 1 0 0 0-.22-1.06Z" /></svg>,
  chevron: <svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m1 1 6 6-6 6" /></svg>,
  back: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5m6-7-7 7 7 7" /></svg>,
  search: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>,
  check: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 12.5 5 5L20 6.5" /></svg>,
  swap: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h14l-4-4M20 16H6l4 4" /></svg>,
  dots: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>,
  pin: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>,
  trash: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>,
  plus: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>,
  bolt: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M13 3 4 14h7l-1 7 9-11h-7l1-7Z" /></svg>,
  lock: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  out: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" /></svg>,
  plane: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" /></svg>,
  people: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></svg>,
  wand: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 20 11-11M14 4l.8 2.2L17 7l-2.2.8L14 10l-.8-2.2L11 7l2.2-.8zM19 11l.5 1.5L21 13l-1.5.5L19 15l-.5-1.5L17 13l1.5-.5z" /></svg>,
  logo: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h14l-4-4M20 16H6l4 4" /></svg>,
};

// ---------------------------------------------------------------- motion

/** Text that rolls up to its new value when it changes. Static on first render. */
export function Roll({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const [cur, setCur] = useState(text);
  const [prev, setPrev] = useState<string | null>(null);
  useEffect(() => {
    if (text === cur) return;
    setPrev(cur);
    setCur(text);
    const t = setTimeout(() => setPrev(null), 520 + delay);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className={`roll ${className ?? ''}`} style={{ '--d': `${delay}ms` } as CSSProperties}>
      {prev !== null && <span key={`o-${prev}`} className="roll-out" aria-hidden>{prev}</span>}
      <span key={`i-${cur}`} className={prev !== null ? 'roll-in' : undefined}>{cur}</span>
    </span>
  );
}

export function Thumb({ id, src, title, animate, delay = 0 }: { id: string; src?: string | null; title: string; animate?: boolean; delay?: number }) {
  return (
    <span key={id} className={`thumb ${src ? '' : 'mono'} ${animate ? 'swap-in' : ''}`} style={{ '--d': `${delay}ms` } as CSSProperties}>
      {src ? <img src={src} alt="" /> : title.charAt(0)}
    </span>
  );
}

/** Positions in a list that changed since the last render, with a stagger delay each. */
export function useCascade(ids: string[], step = 70) {
  const key = ids.join('|');
  const m = useRef({ key, ids, hot: {} as Record<number, number>, stamp: 0 });
  if (key !== m.current.key) {
    const hot: Record<number, number> = {};
    let n = 0;
    ids.forEach((id, i) => {
      if (m.current.ids[i] !== undefined && m.current.ids[i] !== id) hot[i] = n++ * step;
    });
    m.current = { key, ids, hot, stamp: Date.now() };
  }
  return m.current;
}

/** Hevy-style tabs with a sliding blue underline. */
export function Tabs({ items, value, busy, onChange, label }: {
  items: { id: string; label: string }[]; value: string; busy?: boolean; onChange: (id: string) => void; label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  const measure = useCallback(() => {
    const el = track.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(value)}"]`);
    if (!el) return;
    const pad = 12;
    setBar({ x: el.offsetLeft + pad, w: el.offsetWidth - pad * 2 });
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [value]);
  useLayoutEffect(measure, [measure, items.map((i) => i.label).join('|')]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  return (
    <div className="tabs" ref={track} role="tablist" aria-label={label}>
      {items.map((i) => (
        <button key={i.id} data-id={i.id} role="tab" aria-selected={i.id === value} onClick={() => i.id !== value && onChange(i.id)}>
          {i.label}
        </button>
      ))}
      {bar && <span className={`tabs-bar ${busy ? 'busy' : ''}`} style={{ transform: `translateX(${bar.x}px)`, width: bar.w }} aria-hidden />}
    </div>
  );
}

export const SheetDragContext = createContext<Record<string, unknown>>({});

export function Sheet({ open, onClose, label, tall, children }: { open: boolean; onClose: () => void; label: string; tall?: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      setDy(0);
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
        setDy(0);
      }, 260);
      return () => clearTimeout(t);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mounted, onClose]);

  if (!mounted) return null;
  const drag = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return;
      start.current = e.clientY;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => start.current !== null && setDy(Math.max(0, e.clientY - start.current)),
    onPointerUp: () => {
      if (start.current === null) return;
      start.current = null;
      if (dy > 110) onClose();
      else setDy(0);
    },
  };
  return (
    <div className={`scrim ${closing ? 'out' : ''}`} onClick={onClose}>
      <div
        className={`sheet ${tall ? 'tall' : ''} ${closing ? 'out' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
      >
        <div className="grab" {...drag}><span /></div>
        <SheetDragContext.Provider value={drag}>{children}</SheetDragContext.Provider>
      </div>
    </div>
  );
}

export function SheetBar({ title, sub, left, right }: { title: string; sub?: string; left?: ReactNode; right?: ReactNode }) {
  const drag = useContext(SheetDragContext);
  return (
    <div className="sheet-bar" {...drag}>
      <div className="left">{left}</div>
      <div className="sheet-title"><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
      <div className="right">{right}</div>
    </div>
  );
}

export function useToast() {
  const [toast, setToast] = useState<{ text: string; err?: boolean; out?: boolean } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const say = useCallback((text: string, err = false) => {
    timers.current.forEach(clearTimeout);
    setToast({ text, err });
    const life = err ? 6000 : 3200;
    timers.current = [setTimeout(() => setToast((t) => (t ? { ...t, out: true } : t)), life), setTimeout(() => setToast(null), life + 300)];
  }, []);
  const node = toast && <div className={`toast ${toast.err ? 'err' : ''} ${toast.out ? 'out' : ''}`} role="status" aria-live="polite">{toast.text}</div>;
  return { say, node };
}

// ---------------------------------------------------------------- exercise block (Hevy's routine layout)

export function setLabels(sets: Pick<RoutineSet, 'type'>[]) {
  let n = 0;
  return sets.map((s) => (s.type === 'warmup' ? 'W' : s.type === 'failure' ? 'F' : s.type === 'dropset' ? 'D' : String(++n)));
}

export function SetTable({ sets, delay }: { sets: RoutineSet[]; delay?: number }) {
  const labels = setLabels(sets);
  const hasRange = sets.some((s) => s.rep_range && (s.rep_range.start != null || s.rep_range.end != null));
  const d = delay ?? 0;
  return (
    <div className="sets">
      <div className="sets-head"><span>SET</span><span>KG</span><span>{hasRange ? 'REP RANGE' : 'REPS'}</span></div>
      {sets.map((s, i) => {
        const reps = s.rep_range && (s.rep_range.start != null || s.rep_range.end != null) ? `${s.rep_range.start ?? '-'} to ${s.rep_range.end ?? '-'}` : s.reps ?? (s.duration_seconds ? `${s.duration_seconds}s` : s.distance_meters ? `${s.distance_meters}m` : '-');
        return (
          <div className="set-row" key={i}>
            <span className={`badge ${s.type}`}>{labels[i]}</span>
            <span className={s.weight_kg == null ? 'muted' : ''}><Roll text={s.weight_kg == null ? '-' : String(s.weight_kg)} delay={d + 40 + i * 25} /></span>
            <span><Roll text={String(reps)} delay={d + 60 + i * 25} /></span>
          </div>
        );
      })}
    </div>
  );
}

export function ExerciseBlock({ title, thumbId, thumb, sets, chip, chipOn, animate, delay, stamp, onOpen }: {
  title: string; thumbId: string; thumb?: string | null; sets: RoutineSet[]; chip: string; chipOn?: boolean;
  animate?: boolean; delay?: number; stamp?: number; onOpen: () => void;
}) {
  return (
    <div className="exercise">
      {animate && <span key={stamp} className="flash" style={{ '--d': `${delay}ms` } as CSSProperties} aria-hidden />}
      <div className="ex-head">
        <Thumb id={thumbId} src={thumb} title={title} animate={animate} delay={delay} />
        <button className="ex-name" onClick={onOpen}><Roll text={title} delay={delay ?? 0} /></button>
        <button className="dots" onClick={onOpen} aria-label={`Swaps for ${title}`}>{I.dots}</button>
      </div>
      <div className="chips">
        <button className={`chip ${chipOn ? 'on' : ''}`} onClick={onOpen}>{I.swap}<span>{chip}</span></button>
      </div>
      <SetTable sets={sets} delay={animate ? delay : undefined} />
    </div>
  );
}

