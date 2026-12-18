'use client';

// Kit lists, suggested swaps, travel mode and post-workout checks.
import { useEffect, useMemo, useState } from 'react';
import type { Gym, InboxItem } from '@/lib/types';
import { api, cap, I, SheetBar, Thumb, type PublicUser } from './ui';

type Vote = 'has' | 'missing';
interface Row { state: Vote | 'unknown'; has: number; missing: number; seen: number; mine?: Vote }
interface KitData {
  shared: boolean;
  publicId: string | null;
  contributors: number;
  equipment: (Row & { id: string; label: string })[];
  exercises: (Row & { id: string; title: string; equipment: string; thumbnail: string | null })[];
}

function crowd(r: Row, shared: boolean): string {
  if (!shared) return '';
  const parts = [];
  if (r.has) parts.push(`${r.has} ${r.seen ? (r.has === 1 ? 'has logged it or says yes' : 'have logged it or say yes') : r.has === 1 ? 'says yes' : 'say yes'}`);
  if (r.missing) parts.push(`${r.missing} ${r.missing === 1 ? 'says' : 'say'} it’s missing`);
  return parts.join(', ');
}

function HasToggle({ value, onChange, label }: { value: Vote | 'unknown'; onChange: (v: Vote | null) => void; label: string }) {
  return (
    <span className="has-toggle" role="group" aria-label={label}>
      <button aria-pressed={value === 'has'} className="yes" onClick={() => onChange(value === 'has' ? null : 'has')}>Has</button>
      <button aria-pressed={value === 'missing'} className="no" onClick={() => onChange(value === 'missing' ? null : 'missing')}>Missing</button>
    </span>
  );
}

export function KitSheet({ gym, user, onSuggest, onRemoved, onEndTrip, say }: {
  gym: Gym; user: PublicUser; onSuggest: () => void; onRemoved: (u: PublicUser) => void; onEndTrip: () => void; say: (t: string, e?: boolean) => void;
}) {
  const [kit, setKit] = useState<KitData | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<KitData>(`/api/kit?gymId=${gym.id}`).then(setKit).catch((e) => say(e.message, true));
  }, [gym.id, say]);

  async function set(kind: 'equipment' | 'exercise', key: string, value: Vote | null, title?: string) {
    if (!kit) return;
    const patch = (r: Row): Row => ({ ...r, mine: value ?? undefined, state: value ?? (r.has > r.missing ? 'has' : r.missing > r.has ? 'missing' : 'unknown') });
    setKit({
      ...kit,
      equipment: kind === 'equipment' ? kit.equipment.map((e) => (e.id === key ? { ...e, ...patch(e) } : e)) : kit.equipment,
      exercises: kind === 'exercise' ? kit.exercises.map((e) => (e.id === key ? { ...e, ...patch(e) } : e)) : kit.exercises,
    });
    await api('/api/kit', { method: 'PUT', body: JSON.stringify({ gymId: gym.id, kind, key, value, title }) }).catch((e) => say(e.message, true));
  }

  const swaps = Object.values(user.alternates).filter((a) => a[gym.id]).length;
  const missingCount = kit ? kit.exercises.filter((e) => e.state === 'missing' || (e.state === 'unknown' && kit.equipment.find((q) => q.id === e.equipment)?.state === 'missing')).length : 0;
  const sub = gym.travel
    ? `Travel until ${new Date(gym.travel.until).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
    : gym.demo ? 'Sample gym' : kit?.shared ? (kit.contributors ? `Shared kit list from ${kit.contributors} ${kit.contributors === 1 ? 'person' : 'people'}` : 'Shared kit list. You’re the first here.') : 'Private kit list';

  return (
    <div className="sheet-view">
      <SheetBar title={gym.name} sub={sub} />
      <div className="sheet-body">
        <button className="btn primary" onClick={onSuggest} disabled={!kit}>
          {I.wand} {missingCount ? `Suggest swaps for ${missingCount} exercise${missingCount === 1 ? '' : 's'}` : 'Suggest swaps'}
        </button>
        <p className="hint">{swaps ? `${swaps} swap${swaps === 1 ? '' : 's'} set here. ` : ''}Mark what this gym is missing, and Gym Swap picks a swap for every routine.</p>

        <div className="kit-head">Equipment</div>
        <div className="opts">
          {!kit && <div className="skeleton" style={{ margin: 12, height: 120 }} />}
          {kit?.equipment.map((e) => (
            <div key={e.id} className="opt kit-row">
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="t">{e.label}</span>
                {crowd(e, kit.shared) && <span className="s">{crowd(e, kit.shared)}</span>}
              </span>
              <HasToggle label={e.label} value={e.mine ?? e.state} onChange={(v) => set('equipment', e.id, v)} />
            </div>
          ))}
        </div>

        {kit && kit.exercises.length > 0 && (
          <>
            <div className="kit-head">Exercises in your routines</div>
            <div className="opts">
              {kit.exercises.map((e) => (
                <div key={e.id} className="opt kit-row">
                  <Thumb id={e.id} src={e.thumbnail} title={e.title} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="t ellip">{e.title}</span>
                    <span className="s">{(kit.shared && crowd(e, true)) || cap(e.equipment === 'none' ? 'bodyweight' : e.equipment)}</span>
                  </span>
                  <HasToggle label={e.title} value={e.mine ?? e.state} onChange={(v) => set('exercise', e.id, v, e.title)} />
                </div>
              ))}
            </div>
          </>
        )}

        {gym.publicId && (
          <a className="btn" style={{ marginTop: 16 }} href={`/gyms/${gym.publicId}`} target="_blank" rel="noreferrer">{I.people} View the public kit list</a>
        )}

        <div className="opts" style={{ marginTop: 16 }}>
          {gym.travel ? (
            <button className="opt danger" onClick={onEndTrip}>{I.plane}<span className="t">End Trip Now</span></button>
          ) : (
            <button
              className="opt danger"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm(`Delete ${gym.name} and its swaps?`)) return;
                setBusy(true);
                try {
                  const r = await api<{ user: PublicUser }>(`/api/gyms?id=${gym.id}`, { method: 'DELETE' });
                  say(`Deleted ${gym.name}`);
                  onRemoved(r.user);
                } catch (e) {
                  say((e as Error).message, true);
                  setBusy(false);
                }
              }}
            >
              {I.trash}<span className="t">{busy ? 'Deleting…' : 'Delete Gym'}</span>
            </button>
          )}
        </div>
        <p className="hint">{gym.travel ? 'Your routines switch back automatically when the trip ends.' : `If your routines are set for ${gym.name}, they go back to the originals first.`}</p>
      </div>
    </div>
  );
}

interface Suggestion { original: string; originalTitle: string; alt: string; altTitle: string; reason: string; others: { id: string; title: string }[] }

export function SuggestSheet({ gym, onBack, onApplied, say }: { gym: Gym; onBack: () => void; onApplied: (u: PublicUser, summary: string) => void; say: (t: string, e?: boolean) => void }) {
  const [data, setData] = useState<{ suggestions: Suggestion[]; unmatched: { id: string; title: string }[] } | null>(null);
  const [pick, setPick] = useState<Record<string, { id: string; title: string } | null>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api<typeof data>(`/api/suggest?gymId=${gym.id}`)
      .then((d) => {
        setData(d);
        setPick(Object.fromEntries(d!.suggestions.map((s) => [s.original, { id: s.alt, title: s.altTitle }])));
      })
      .catch((e) => say(e.message, true));
  }, [gym.id, say]);
  const chosen = useMemo(() => (data?.suggestions ?? []).filter((s) => pick[s.original]), [data, pick]);

  async function apply() {
    setSaving(true);
    try {
      const r = await api<{ user: PublicUser; summary: string }>('/api/suggest', {
        method: 'POST',
        body: JSON.stringify({ gymId: gym.id, items: chosen.map((s) => ({ original: s.original, originalTitle: s.originalTitle, alt: pick[s.original]!.id, altTitle: pick[s.original]!.title })) }),
      });
      onApplied(r.user, r.summary);
    } catch (e) {
      say((e as Error).message, true);
      setSaving(false);
    }
  }

  return (
    <div className="sheet-view push">
      <SheetBar title="Suggested Swaps" sub={gym.name} left={<button className="text-btn" onClick={onBack} aria-label="Back">{I.back}</button>} />
      <div className="sheet-body">
        {!data && <div className="skeleton" style={{ margin: 0 }} />}
        {data && data.suggestions.length === 0 && (
          <p className="hint" style={{ margin: '4px 4px 0' }}>
            Nothing to swap. Everything in your routines can be done at {gym.name}, or already has a swap. Mark missing kit first if this gym lacks something.
          </p>
        )}
        {data && data.suggestions.length > 0 && (
          <div className="opts">
            {data.suggestions.map((s) => {
              const p = pick[s.original];
              return (
                <div key={s.original} className="opt sug">
                  <button className={`tick ${p ? 'on' : ''}`} aria-pressed={!!p} aria-label={`Use a swap for ${s.originalTitle}`} onClick={() => setPick({ ...pick, [s.original]: p ? null : { id: s.alt, title: s.altTitle } })}>
                    {p && I.check}
                  </button>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="s">Instead of {s.originalTitle}</span>
                    <span className="t" style={{ color: p ? 'var(--blue)' : 'var(--text-2)', fontWeight: 500 }}>{p?.title ?? s.altTitle}</span>
                    <span className="s">{p?.id === s.alt || !p ? s.reason : 'Your choice'}</span>
                    {s.others.length > 0 && (
                      <span className="alt-chips">
                        {[{ id: s.alt, title: s.altTitle }, ...s.others].filter((o) => o.id !== p?.id).slice(0, 3).map((o) => (
                          <button key={o.id} className="chip" onClick={() => setPick({ ...pick, [s.original]: o })}>{o.title}</button>
                        ))}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {data && data.unmatched.length > 0 && (
          <p className="hint">No swap found for {data.unmatched.map((u) => u.title).join(', ')}. You can still pick one by tapping the exercise.</p>
        )}
      </div>
      {data && data.suggestions.length > 0 && (
        <div className="sheet-foot">
          <button className="btn primary" disabled={!chosen.length || saving} onClick={apply}>
            {saving ? 'Saving…' : `Use ${chosen.length} Swap${chosen.length === 1 ? '' : 's'}`}
          </button>
        </div>
      )}
    </div>
  );
}

const PRESETS = [
  { id: 'hotel', label: 'Hotel gym', detail: 'Dumbbells, a cable stack and a couple of machines.' },
  { id: 'dumbbells', label: 'Dumbbells only', detail: 'Dumbbells, a bench and bodyweight.' },
  { id: 'bodyweight', label: 'Bodyweight only', detail: 'No equipment at all.' },
];

export function TravelSheet({ onBack, onStarted, say }: { onBack: () => void; onStarted: (u: PublicUser, summary: string) => void; say: (t: string, e?: boolean) => void }) {
  const [preset, setPreset] = useState('hotel');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    try {
      const r = await api<{ user: PublicUser; summary: string; unmatched: { title: string }[] }>('/api/travel', { method: 'POST', body: JSON.stringify({ preset, days }) });
      onStarted(r.user, r.unmatched.length ? `${r.summary}. No swap for ${r.unmatched.map((u) => u.title).join(', ')}` : r.summary);
    } catch (e) {
      say((e as Error).message, true);
      setBusy(false);
    }
  }
  return (
    <div className="sheet-view push">
      <SheetBar title="Travel Mode" sub="Swaps for a trip, then back to normal" left={<button className="text-btn" onClick={onBack} aria-label="Back">{I.back}</button>} />
      <div className="sheet-body">
        <div className="kit-head" style={{ marginTop: 0 }}>Where you’ll train</div>
        <div className="opts">
          {PRESETS.map((p) => (
            <button key={p.id} className="opt" onClick={() => setPreset(p.id)} aria-pressed={preset === p.id}>
              <span style={{ flex: 1 }}><span className="t">{p.label}</span><span className="s">{p.detail}</span></span>
              {preset === p.id && <span className="end">{I.check}</span>}
            </button>
          ))}
        </div>
        <div className="kit-head">For</div>
        <div className="radius">
          {[3, 7, 14].map((d) => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}
        </div>
        <p className="hint">Gym Swap picks a swap for everything you can’t do there and switches your routines now. When the trip ends, they switch back to the gym you’re set for today.</p>
      </div>
      <div className="sheet-foot">
        <button className="btn primary" disabled={busy} onClick={start}>{busy ? 'Setting up your routines…' : 'Start Trip'}</button>
      </div>
    </div>
  );
}

export function InboxCards({ items, onAct }: { items: InboxItem[]; onAct: (id: string, action: 'remove' | 'use' | 'dismiss') => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!items.length) return null;
  const act = async (id: string, a: 'remove' | 'use' | 'dismiss') => {
    setBusy(id);
    await onAct(id, a);
    setBusy(null);
  };
  return (
    <div className="inbox">
      {items.slice(0, 3).map((i) => (
        <div key={i.id} className="inbox-card">
          <div className="inbox-text">
            {i.kind === 'did-original' ? (
              <>At {i.gymName} you did <b>{i.originalTitle}</b>, not {i.altTitle}. Does {i.gymName} have it after all?</>
            ) : (
              <>At {i.gymName} you did <b>{i.didTitle}</b> instead of {i.altTitle}. Swap to it next time?</>
            )}
          </div>
          <div className="inbox-actions">
            {i.kind === 'did-original' ? (
              <button className="btn primary sm" disabled={busy === i.id} onClick={() => act(i.id, 'remove')}>Yes, remove the swap</button>
            ) : (
              <button className="btn primary sm" disabled={busy === i.id} onClick={() => act(i.id, 'use')}>Use {i.didTitle}</button>
            )}
            <button className="btn sm" disabled={busy === i.id} onClick={() => act(i.id, 'dismiss')}>Keep it</button>
          </div>
        </div>
      ))}
    </div>
  );
}
