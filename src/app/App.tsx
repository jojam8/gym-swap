'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { AppliedSwap, ExerciseTemplate, Gym, Routine, RoutineSet } from '@/lib/types';
import { InboxCards, KitSheet, SuggestSheet, TravelSheet } from './features';
import { api, ago, cap, ExerciseBlock, I, ORIGINAL, Roll, Sheet, SheetBar, Tabs, Thumb, useCascade, useToast, type Place, type PublicUser } from './ui';

type SheetState =
  | { kind: 'exercise'; original: string; originalTitle: string; back?: boolean }
  | { kind: 'picker'; original: string; originalTitle: string; gym: Gym }
  | { kind: 'addGym' }
  | { kind: 'gym'; gym: Gym }
  | { kind: 'suggest'; gym: Gym }
  | { kind: 'travel' }
  | { kind: 'automation' }
  | { kind: 'account' };

// ---------------------------------------------------------------- app

export default function App() {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [templates, setTemplates] = useState<ExerciseTemplate[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const { say, node: toast } = useToast();

  const loadRoutines = useCallback(async () => {
    const r = await api<{ routines: Routine[] }>('/api/routines');
    setRoutines(r.routines);
  }, []);

  useEffect(() => {
    const err = new URLSearchParams(location.search).get('error');
    if (err) {
      say(err, true);
      history.replaceState(null, '', '/');
    }
    api<{ user: PublicUser | null }>('/api/me').then(({ user }) => {
      setUser(user);
      if (!user) return;
      loadRoutines().catch((e) => say(e.message, true));
      api<{ templates: ExerciseTemplate[] }>('/api/templates').then((t) => setTemplates(t.templates)).catch((e) => say(e.message, true));
    });
  }, [loadRoutines, say]);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const tById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);

  async function switchTo(gymId: string | null) {
    setPending(gymId ?? ORIGINAL);
    try {
      const r = await api<{ result: { summary: string }; user: PublicUser }>('/api/switch', { method: 'POST', body: JSON.stringify({ gymId }) });
      await loadRoutines();
      setUser(r.user);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setPending(null);
    }
  }

  function detect() {
    if (!navigator.geolocation) return say('Location isn’t available on this device.', true);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const text = await api<string>('/api/arrive', { method: 'POST', body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }) });
          await loadRoutines();
          setUser((await api<{ user: PublicUser }>('/api/me')).user);
          say(text);
        } catch (e) {
          say((e as Error).message, true);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        say('Allow location access to find your gym.', true);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function endTrip() {
    setPending(ORIGINAL);
    try {
      const r = await api<{ user: PublicUser }>('/api/travel', { method: 'DELETE' });
      await loadRoutines();
      setUser(r.user);
      say('Trip ended. Your routines are back.');
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setPending(null);
    }
  }

  async function trySample() {
    setPending('sample');
    try {
      const r = await api<{ user: PublicUser; swaps: number }>('/api/sample', { method: 'POST' });
      await loadRoutines();
      setUser(r.user);
      say(`Sample ready with ${r.swaps} swap${r.swaps === 1 ? '' : 's'} for the hotel gym`);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setPending(null);
    }
  }

  async function removeSample() {
    setPending(ORIGINAL);
    try {
      const r = await api<{ user: PublicUser }>('/api/sample', { method: 'DELETE' });
      await loadRoutines();
      setUser(r.user);
      say('Sample gyms removed. Delete the sample routine in Hevy when you’re done.');
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setPending(null);
    }
  }

  async function actOnInbox(id: string, action: 'remove' | 'use' | 'dismiss') {
    try {
      const r = await api<{ user: PublicUser }>('/api/inbox', { method: 'POST', body: JSON.stringify({ id, action }) });
      setUser(r.user);
      if (action !== 'dismiss') await loadRoutines();
    } catch (e) {
      say((e as Error).message, true);
    }
  }

  if (user === undefined) return <main className="page" aria-busy="true" />;
  if (!user) return <Landing toast={toast} />;

  const activeId = pending ?? user.activeGymId ?? ORIGINAL;
  const active = user.gyms.find((g) => g.id === user.activeGymId);
  const last = user.log[0];
  const trip = user.gyms.find((g) => g.travel);
  const swapCount = Object.values(user.alternates).reduce((n, a) => n + Object.keys(a).length, 0);

  return (
    <main className="page">
      <nav className={`nav ${scrolled ? 'scrolled' : ''}`}>
        <div className="nav-left">
          <button className="circle-btn" onClick={() => setSheet({ kind: 'account' })} aria-label="Account and settings">
            {user.profilePic ? <img src={user.profilePic} alt="" /> : user.username.charAt(0).toUpperCase()}
          </button>
        </div>
        <div className="nav-title">Gym Swap</div>
        <div className="nav-right">
          {user.gyms.length > 0 && (
            <button className={`pill ${locating ? 'locating' : ''}`} onClick={detect} disabled={locating || !!pending}>
              {I.locate} {locating ? 'Finding' : 'Find gym'}
            </button>
          )}
        </div>
      </nav>

      <div className="stats">
        <div><div className="stat-label">Set for</div><div className="stat-value blue"><Roll text={active?.name ?? 'Original'} /></div></div>
        <div><div className="stat-label">Swaps</div><div className="stat-value">{swapCount}</div></div>
        <div><div className="stat-label">Routines</div><div className="stat-value">{routines?.length ?? '–'}</div></div>
      </div>

      {user.gyms.length > 0 ? (
        <>
          <Tabs
            label="Gym"
            items={[...user.gyms.map((g) => ({ id: g.id, label: g.name })), { id: ORIGINAL, label: 'Original' }]}
            value={activeId}
            busy={!!pending}
            onChange={(id) => !pending && switchTo(id === ORIGINAL ? null : id)}
          />
          <div className="status" aria-live="polite">
            {pending ? 'Updating your routines in Hevy…' : last ? `${last.summary.replace(/^[^:]+: /, '')}, ${ago(last.at)}` : 'Tap a gym to set your routines for it.'}
          </div>
          {trip?.travel && (
            <div className="banner">
              {I.plane}
              <span style={{ flex: 1 }}>Travelling until {new Date(trip.travel.until).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}. Your routines switch back after that.</span>
              <button onClick={endTrip}>End</button>
            </div>
          )}
          {user.sample && (
            <div className="banner">
              {I.wand}
              <span style={{ flex: 1 }}>Sample routine added to your Hevy. Tap <b>Hotel gym</b> above to watch it swap.</span>
              <button onClick={removeSample}>Remove</button>
            </div>
          )}
          <InboxCards items={user.inbox ?? []} onAct={actOnInbox} />
        </>
      ) : (
        <div className="empty">
          <h3>Add the gyms you train at</h3>
          <p>Then choose what to do instead of each exercise a gym can’t do.</p>
          <button className="btn primary" onClick={() => setSheet({ kind: 'addGym' })}>{I.plus} Add Gym</button>
          <button className="btn" style={{ marginTop: 10 }} onClick={trySample} disabled={!!pending}>{pending === 'sample' ? 'Adding a sample routine…' : 'Try it with a sample routine'}</button>
          <p className="hint" style={{ marginTop: 10 }}>Adds a short routine to your Hevy and two example gyms, so you can see a swap straight away.</p>
        </div>
      )}

      {user.gyms.length > 0 && (
        <>
          {!routines ? (
            <><div className="band" /><div className="skeleton" /><div className="skeleton" /></>
          ) : routines.length === 0 ? (
            <><div className="band" /><div className="empty"><p>Your Hevy account has no routines yet. Make one in Hevy, then come back.</p></div></>
          ) : (
            routines.map((r) => (
              <RoutineSection
                key={r.id}
                routine={r}
                user={user}
                applied={user.applied[r.id] ?? []}
                tById={tById}
                onOpen={(original, originalTitle) => setSheet({ kind: 'exercise', original, originalTitle })}
              />
            ))
          )}

          <div className="band" />
          <div className="section-title"><h2>Gyms</h2></div>
          <div className="list">
            {user.gyms.map((g) => {
              const n = Object.values(user.alternates).filter((a) => a[g.id]).length;
              return (
                <button key={g.id} className="row" onClick={() => setSheet({ kind: 'gym', gym: g })}>
                  <span className="row-main">
                    <span className="row-title">{g.name}</span>
                    <span className="row-sub">{n === 0 ? 'No swaps yet' : `${n} swap${n === 1 ? '' : 's'}`}, {g.travel ? 'travel' : g.demo ? 'sample' : g.publicId ? 'shared kit list' : 'private'}</span>
                  </span>
                  <span className="row-end">{I.chevron}</span>
                </button>
              );
            })}
          </div>
          <div className="pad" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => setSheet({ kind: 'addGym' })}>{I.plus} Add Gym</button>
          </div>
          <p className="foot">Gym Swap only edits your routines in Hevy, never logged workouts.</p>
        </>
      )}

      <Sheet open={!!sheet} onClose={() => setSheet(null)} label="Gym Swap" tall={sheet?.kind === 'picker'}>
        {sheet?.kind === 'exercise' && (
          <ExerciseSheet
            key={`ex-${sheet.original}`}
            back={sheet.back}
            original={sheet.original}
            originalTitle={sheet.originalTitle}
            user={user}
            onPick={(gym) => setSheet({ kind: 'picker', original: sheet.original, originalTitle: sheet.originalTitle, gym })}
          />
        )}
        {sheet?.kind === 'picker' && (
          <PickerSheet
            key={`pick-${sheet.original}-${sheet.gym.id}`}
            original={sheet.original}
            originalTitle={sheet.originalTitle}
            gym={sheet.gym}
            templates={templates}
            current={user.alternates[sheet.original]?.[sheet.gym.id]?.templateId}
            onBack={() => setSheet({ kind: 'exercise', original: sheet.original, originalTitle: sheet.originalTitle, back: true })}
            onSave={async (alt) => {
              try {
                const r = await api<{ user: PublicUser }>('/api/alternates', { method: 'PUT', body: JSON.stringify({ original: sheet.original, originalTitle: sheet.originalTitle, gymId: sheet.gym.id, alt }) });
                setUser(r.user);
                setSheet(null);
                if (user.activeGymId === sheet.gym.id) await switchTo(sheet.gym.id);
                else say(alt ? `Swap saved for ${sheet.gym.name}` : 'Swap removed');
              } catch (e) {
                say((e as Error).message, true);
              }
            }}
          />
        )}
        {sheet?.kind === 'addGym' && (
          <AddGymSheet
            onSaved={(u, gym) => { setUser(u); setSheet({ kind: 'gym', gym }); say(`Added ${gym.name}. Mark what it’s missing.`); }}
            onTravel={() => setSheet({ kind: 'travel' })}
            say={say}
          />
        )}
        {sheet?.kind === 'gym' && (
          <KitSheet
            key={sheet.gym.id}
            gym={sheet.gym}
            user={user}
            onSuggest={() => setSheet({ kind: 'suggest', gym: sheet.gym })}
            onRemoved={(u) => { setUser(u); setSheet(null); loadRoutines(); }}
            onEndTrip={() => { setSheet(null); endTrip(); }}
            say={say}
          />
        )}
        {sheet?.kind === 'suggest' && (
          <SuggestSheet
            gym={sheet.gym}
            onBack={() => setSheet({ kind: 'gym', gym: sheet.gym })}
            onApplied={async (u, summary) => { setUser(u); setSheet(null); await loadRoutines(); say(summary); }}
            say={say}
          />
        )}
        {sheet?.kind === 'travel' && (
          <TravelSheet
            onBack={() => setSheet({ kind: 'addGym' })}
            onStarted={async (u, summary) => { setUser(u); setSheet(null); await loadRoutines(); say(summary); }}
            say={say}
          />
        )}
        {sheet?.kind === 'automation' && <AutomationSheet user={user} setUser={setUser} onClose={() => setSheet(null)} say={say} />}
        {sheet?.kind === 'account' && (
          <AccountSheet
            user={user}
            setUser={setUser}
            onAutomation={() => setSheet({ kind: 'automation' })}
            say={say}
          />
        )}
      </Sheet>

      {toast}
    </main>
  );
}

function RoutineSection({ routine, user, applied, tById, onOpen }: {
  routine: Routine; user: PublicUser; applied: AppliedSwap[]; tById: Map<string, ExerciseTemplate>;
  onOpen: (original: string, originalTitle: string) => void;
}) {
  const c = useCascade(routine.exercises.map((e) => e.exercise_template_id), 90);
  return (
    <section>
      <div className="band" />
      <div className="section-title"><h2>{routine.title}</h2><span>{routine.exercises.length} exercises</span></div>
      {routine.exercises.map((e, i) => {
        const swap = applied.find((a) => a.alt === e.exercise_template_id);
        const original = swap ? swap.original : e.exercise_template_id;
        const originalTitle = swap ? swap.originalTitle : e.title;
        const elsewhere = user.gyms.filter((g) => user.alternates[original]?.[g.id] && g.id !== user.activeGymId).map((g) => g.name);
        const chip = swap ? `Instead of ${swap.originalTitle}` : elsewhere.length ? `Swap at ${elsewhere.join(', ')}` : 'Add swap';
        return (
          <ExerciseBlock
            key={i}
            title={e.title}
            thumbId={e.exercise_template_id}
            thumb={tById.get(e.exercise_template_id)?.thumbnail_url}
            sets={e.sets}
            chip={chip}
            chipOn={!!swap}
            animate={c.hot[i] !== undefined}
            delay={c.hot[i]}
            stamp={c.stamp}
            onOpen={() => onOpen(original, originalTitle)}
          />
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------- sheets

function ExerciseSheet({ original, originalTitle, user, onPick, back }: {
  original: string; originalTitle: string; user: PublicUser; back?: boolean; onPick: (g: Gym) => void;
}) {
  return (
    <div className={`sheet-view ${back ? 'pop' : ''}`}>
      <SheetBar title="Swaps" sub={originalTitle} />
      <div className="sheet-body">
        <div className="opts">
          {user.gyms.map((g) => {
            const alt = user.alternates[original]?.[g.id];
            return (
              <button key={g.id} className="opt" onClick={() => onPick(g)}>
                {I.pin}
                <span>
                  <span className="t">{g.name}</span>
                  <span className={`s ${alt ? 'blue' : ''}`}>{alt ? alt.title : 'Same exercise'}</span>
                </span>
                <span className="end" style={{ color: 'var(--text-2)' }}>{I.chevron}</span>
              </button>
            );
          })}
        </div>
        <p className="hint">Gyms without a swap keep {originalTitle}.</p>
      </div>
    </div>
  );
}

function PickerSheet({ original, originalTitle, gym, templates, current, onBack, onSave }: {
  original: string; originalTitle: string; gym: Gym; templates: ExerciseTemplate[]; current?: string;
  onBack: () => void; onSave: (alt: { templateId: string; title: string } | null) => Promise<void>;
}) {
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const orig = templates.find((t) => t.id === original);

  const suggested = useMemo(() => {
    if (!orig) return [];
    const score = (t: ExerciseTemplate) => (t.equipment !== orig.equipment ? 2 : 0) + t.secondary_muscle_groups.filter((m) => orig.secondary_muscle_groups.includes(m)).length;
    return templates
      .filter((t) => t.id !== orig.id && t.primary_muscle_group === orig.primary_muscle_group && t.type === orig.type)
      .sort((a, b) => score(b) - score(a) || a.title.localeCompare(b.title))
      .slice(0, 20);
  }, [templates, orig]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return null;
    const words = s.split(/\s+/);
    return templates.filter((t) => t.id !== original && words.every((w) => t.title.toLowerCase().includes(w))).slice(0, 50);
  }, [q, templates, original]);

  const pick = async (alt: { templateId: string; title: string } | null) => {
    setSaving(alt?.templateId ?? 'remove');
    await onSave(alt);
    setSaving(null);
  };
  const list = results ?? suggested;

  return (
    <div className="sheet-view push">
      <SheetBar title={`Swap at ${gym.name}`} sub={`Instead of ${originalTitle}`} left={<button className="text-btn" onClick={onBack} aria-label="Back">{I.back}</button>} />
      <div className="sheet-body">
        <label className="search">
          {I.search}
          <span className="sr">Search exercise</span>
          <input placeholder="Search exercise" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        </label>
        {!templates.length && <div className="skeleton" style={{ margin: 0 }} />}
        {templates.length > 0 && (
          <>
            <div className="pick-label">{results ? `${results.length} result${results.length === 1 ? '' : 's'}` : orig ? `Also works ${cap(orig.primary_muscle_group)}` : 'Exercises'}</div>
            {list.map((t) => (
              <button key={t.id} className={`pick ${t.id === current ? 'on' : ''}`} disabled={!!saving} onClick={() => pick({ templateId: t.id, title: t.title })}>
                <Thumb id={t.id} src={t.thumbnail_url} title={t.title} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="t">{t.title}</span>
                  <span className="s">{cap(t.primary_muscle_group)}{t.equipment && t.equipment !== 'none' ? `, ${cap(t.equipment)}` : ''}</span>
                </span>
                {t.id === current && <span style={{ color: 'var(--blue)' }}>{I.check}</span>}
              </button>
            ))}
            {list.length === 0 && <p className="hint">No exercises match “{q}”.</p>}
          </>
        )}
        {current && (
          <div className="opts" style={{ marginTop: 16 }}>
            <button className="opt danger" disabled={!!saving} onClick={() => pick(null)}>
              {I.trash}<span className="t">Remove Swap</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type Nearby = { id: string; name: string; distanceM: number };

function AddGymSheet({ onSaved, onTravel, say }: { onSaved: (u: PublicUser, gym: Gym) => void; onTravel: () => void; say: (t: string, e?: boolean) => void }) {
  const [nearby, setNearby] = useState<Nearby[]>([]);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<Place | null>(null);
  const [name, setName] = useState('');
  const [radius, setRadius] = useState(150);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (q.trim().length < 3) return setPlaces([]);
    const t = setTimeout(() => {
      api<{ places: Place[] }>(`/api/places?q=${encodeURIComponent(q)}`).then((r) => setPlaces(r.places)).catch(() => setPlaces([]));
    }, 500);
    return () => clearTimeout(t);
  }, [q]);

  function here() {
    setLocating(true);
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        setLocating(false);
        setChosen({ name: '', address: 'Your current location', lat: p.coords.latitude, lng: p.coords.longitude });
        api<{ gyms: Nearby[] }>(`/api/public/gyms?lat=${p.coords.latitude}&lng=${p.coords.longitude}`).then((r) => setNearby(r.gyms.filter((g) => g.distanceM <= 400))).catch(() => {});
      },
      () => {
        setLocating(false);
        say('Allow location access to use where you are.', true);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function save() {
    if (!chosen) return;
    const n = name || chosen.name;
    setSaving(true);
    try {
      const r = await api<{ user: PublicUser }>('/api/gyms', { method: 'POST', body: JSON.stringify({ name: n, lat: chosen.lat, lng: chosen.lng, radiusM: radius, osm: chosen.osm ?? null, publicId: linkTo }) });
      onSaved(r.user, r.user.gyms[r.user.gyms.length - 1]);
    } catch (e) {
      say((e as Error).message, true);
      setSaving(false);
    }
  }

  if (chosen)
    return (
      <div className="sheet-view push">
        <SheetBar title="New Gym" sub={chosen.address} left={<button className="text-btn" onClick={() => setChosen(null)} aria-label="Back">{I.back}</button>} />
        <div className="sheet-body">
          {nearby.length > 0 && (
            <>
              <div className="kit-head" style={{ marginTop: 0 }}>Already on Gym Swap nearby</div>
              <div className="opts" style={{ marginBottom: 16 }}>
                {nearby.map((g) => (
                  <button key={g.id} className="opt" aria-pressed={linkTo === g.id} onClick={() => { const on = linkTo !== g.id; setLinkTo(on ? g.id : null); if (on) setName(g.name); }}>
                    {I.people}
                    <span style={{ flex: 1 }}><span className="t">{g.name}</span><span className="s">{g.distanceM} m away. Use its shared kit list.</span></span>
                    {linkTo === g.id && <span className="end">{I.check}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
          <input className="field" placeholder="Gym name" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Gym name" />
          <p className="hint" style={{ marginTop: 16 }}>Counts as arrived within</p>
          <div className="radius">
            {[100, 150, 250, 500].map((r) => (
              <button key={r} aria-pressed={radius === r} onClick={() => setRadius(r)}>{r} m</button>
            ))}
          </div>
          <p className="hint">Use a bigger radius for large sites or weak GPS indoors.</p>
        </div>
        <div className="sheet-foot">
          <button className="btn primary" disabled={saving || !(name || chosen.name)} onClick={save}>{saving ? 'Saving…' : 'Save Gym'}</button>
        </div>
      </div>
    );

  return (
    <div className="sheet-view">
      <SheetBar title="Add Gym" />
      <div className="sheet-body">
        <label className="search">
          {I.search}
          <span className="sr">Search for a gym</span>
          <input placeholder="Search for a gym" value={q} onChange={(e) => setQ(e.target.value)} autoFocus enterKeyHint="search" />
        </label>
        <div className="opts">
          <button className="opt" onClick={here} disabled={locating}>
            <span style={{ color: 'var(--blue)', display: 'grid' }}>{I.pin}</span>
            <span><span className="t" style={{ color: 'var(--blue)' }}>{locating ? 'Finding you…' : 'Use my current location'}</span></span>
          </button>
          {places.map((p) => (
            <button key={`${p.lat},${p.lng}`} className="opt" onClick={() => { setChosen(p); setName(p.name); }}>
              {I.pin}
              <span style={{ minWidth: 0 }}>
                <span className="t">{p.name}</span>
                <span className="s" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.address}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="hint">Search results from OpenStreetMap.</p>
        <div className="opts" style={{ marginTop: 16 }}>
          <button className="opt" onClick={onTravel}>
            {I.plane}
            <span style={{ flex: 1 }}><span className="t">Travel Mode</span><span className="s">Going away? Swap everything for a hotel gym, then switch back.</span></span>
            <span className="end" style={{ color: 'var(--text-2)' }}>{I.chevron}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AccountSheet({ user, setUser, onAutomation, say }: { user: PublicUser; setUser: (u: PublicUser) => void; onAutomation: () => void; say: (t: string, e?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="sheet-view">
      <SheetBar title={user.username} sub="Connected to Hevy" />
      <div className="sheet-body">
        <div className="opts">
          <button className="opt" onClick={onAutomation}>
            {I.bolt}
            <span><span className="t">Switch on Arrival</span><span className="s">Your iPhone switches gyms when you walk in.</span></span>
            <span className="end" style={{ color: 'var(--text-2)' }}>{user.shortcutToken ? 'On' : I.chevron}</span>
          </button>
          <div className="opt" style={{ alignItems: 'center' }}>
            {I.people}
            <span style={{ flex: 1 }}><span className="t">Share Gym Kit Anonymously</span><span className="s">Your kit votes and swaps help others at the same gym. Never your name.</span></span>
            <button
              className="switch"
              role="switch"
              aria-checked={user.shareKit !== false}
              aria-label="Share gym kit anonymously"
              onClick={async () => {
                try {
                  const r = await api<{ user: PublicUser }>('/api/settings', { method: 'PUT', body: JSON.stringify({ shareKit: user.shareKit === false }) });
                  setUser(r.user);
                } catch (e) {
                  say((e as Error).message, true);
                }
              }}
            />
          </div>
          <a className="opt" href="/gyms" style={{ color: 'inherit' }}>
            {I.pin}
            <span><span className="t">Public Gym Kit Lists</span><span className="s">Browse what gyms have, from everyone’s data.</span></span>
          </a>
          <a className="opt" href="/privacy" style={{ color: 'inherit' }}>
            {I.lock}
            <span><span className="t">Privacy</span><span className="s">What Gym Swap reads, stores and changes.</span></span>
          </a>
          <button className="opt" onClick={async () => { await api('/api/auth/logout', { method: 'POST' }); location.reload(); }}>
            {I.out}<span className="t">Log Out</span>
          </button>
        </div>
        <div className="opts">
          <button
            className="opt danger"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm('Put your routines back to the originals and delete everything Gym Swap stores about you?')) return;
              setBusy(true);
              try {
                await api('/api/me', { method: 'DELETE' });
                location.href = '/';
              } catch (e) {
                say((e as Error).message, true);
                setBusy(false);
              }
            }}
          >
            {I.trash}
            <span><span className="t">{busy ? 'Restoring and deleting…' : 'Delete My Data'}</span><span className="s">Puts every routine back first.</span></span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AutomationSheet({ user, setUser, onClose, say }: { user: PublicUser; setUser: (u: PublicUser) => void; onClose: () => void; say: (t: string, e?: boolean) => void }) {
  const [token, setToken] = useState(user.shortcutToken);
  const endpoint = typeof location !== 'undefined' ? `${location.origin}/api/arrive` : '/api/arrive';
  async function make() {
    if (token && !window.confirm('Make a new token? Shortcuts using the old one stop working.')) return;
    const r = await api<{ token: string }>('/api/shortcut', { method: 'POST' });
    setToken(r.token);
    setUser({ ...user, shortcutToken: r.token });
  }
  const copy = (v: string, what: string) => navigator.clipboard.writeText(v).then(() => say(`Copied ${what}`));
  return (
    <div className="sheet-view push">
      <SheetBar title="Switch on Arrival" sub="With the Shortcuts app" />
      <div className="sheet-body">
        {!token ? (
          <p className="hint" style={{ margin: '0 4px 4px' }}>When you walk into a gym, your iPhone tells Gym Swap, and your routines are ready before you open Hevy.</p>
        ) : (
          <>
            <ol className="how">
              <li>Shortcuts → Automation → <b>+</b> → <b>Arrive</b>. Pick the gym and choose <b>Run Immediately</b>.</li>
              <li>Add <b>Get Contents of URL</b> with the address below, method <b>POST</b>.</li>
              <li>Add header <b>Authorization</b> with your token, and a JSON body with <b>gymId</b>.</li>
            </ol>
            <div className="opts">
              <button className="opt" onClick={() => copy(endpoint, 'address')}>
                <span style={{ minWidth: 0 }}><span className="s">Address</span><code className="copy-val">{endpoint}</code></span>
                <span className="end">Copy</span>
              </button>
              <button className="opt" onClick={() => copy(`Bearer ${token}`, 'token')}>
                <span style={{ minWidth: 0 }}><span className="s">Authorization</span><code className="copy-val">Bearer {token.slice(0, 8)}…</code></span>
                <span className="end">Copy</span>
              </button>
              {user.gyms.map((g) => (
                <button key={g.id} className="opt" onClick={() => copy(g.id, `${g.name} id`)}>
                  <span style={{ minWidth: 0 }}><span className="s">gymId for {g.name}</span><code className="copy-val">{g.id}</code></span>
                  <span className="end">Copy</span>
                </button>
              ))}
            </div>
            <p className="hint">One button instead? Send <b>lat</b> and <b>lng</b> from Get Current Location in place of gymId, and put it on your Action button.</p>
          </>
        )}
      </div>
      <div className="sheet-foot">
        {!token ? <button className="btn primary" onClick={make}>Turn On</button> : <button className="btn primary" onClick={onClose}>Done</button>}
        {token && <button className="btn" style={{ marginTop: 8, color: 'var(--red)' }} onClick={make}>Make New Token</button>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- landing

type DemoEx = { id: string; title: string; sets: RoutineSet[] };
const S = (type: RoutineSet['type'], kg: number | null, reps: number): RoutineSet => ({ type, weight_kg: kg, reps, distance_meters: null, duration_seconds: null, custom_metric: null });
const DEMO: { gym: string; rows: DemoEx[] }[] = [
  {
    gym: 'Uni gym',
    rows: [
      { id: 'tbar', title: 'T Bar Row', sets: [S('warmup', 15, 12), S('normal', 25, 12), S('failure', 25, 10)] },
      { id: 'pulldown', title: 'Lat Pulldown (Cable)', sets: [S('normal', 59, 7), S('failure', 59, 5)] },
    ],
  },
  {
    gym: 'Home',
    rows: [
      { id: 'dbrow', title: 'Dumbbell Row', sets: [S('warmup', 12, 12), S('normal', 22.5, 10), S('failure', 22.5, 8)] },
      { id: 'pullup', title: 'Pull Up (Band)', sets: [S('normal', null, 8), S('failure', null, 6)] },
    ],
  },
];

function Demo() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((x) => 1 - x), 3400);
    return () => clearInterval(t);
  }, [auto]);
  const set = DEMO[i];
  const c = useCascade(set.rows.map((r) => r.id), 110);
  return (
    <div className="demo-card" aria-label="Example: the same routine at two gyms">
      <Tabs label="Example gym" items={DEMO.map((d, k) => ({ id: String(k), label: d.gym }))} value={String(i)} onChange={(v) => { setAuto(false); setI(Number(v)); }} />
      <div className="demo-title"><strong>Pull</strong></div>
      {set.rows.map((r, k) => (
        <ExerciseBlock
          key={k}
          title={r.title}
          thumbId={r.id}
          sets={r.sets}
          chip={i === 0 ? `Swap at Home` : `Instead of ${DEMO[0].rows[k].title}`}
          chipOn={i === 1}
          animate={c.hot[k] !== undefined}
          delay={c.hot[k]}
          stamp={c.stamp}
          onOpen={() => { setAuto(false); setI(1 - i); }}
        />
      ))}
    </div>
  );
}

function Landing({ toast }: { toast: ReactNode }) {
  return (
    <main className="page">
      <nav className="nav">
        <div className="nav-left" style={{ color: 'var(--blue)' }}>{I.logo}</div>
        <div className="nav-title">Gym Swap</div>
        <div className="nav-right"><a className="pill" href="/api/auth/login">Connect</a></div>
      </nav>
      <div className="intro">
        <h1>Your Hevy routines, set up for whichever gym you’re in</h1>
        <p>Pick a swap for anything a gym doesn’t have. When you switch gym, every routine updates with the weights you last used.</p>
      </div>
      <Demo />
      <div className="pad" style={{ marginTop: 16 }}>
        <a className="btn primary" href="/api/auth/login">Connect Hevy</a>
      </div>
      <ol className="steps">
        <li><span className="n">1</span><span><b>Add your gyms.</b> Search for them or save where you’re standing.</span></li>
        <li><span className="n">2</span><span><b>Pick swaps.</b> Only for exercises a gym is missing.</span></li>
        <li><span className="n">3</span><span><b>Walk in.</b> Your iPhone switches your routines on arrival, or tap the gym.</span></li>
      </ol>
      <p className="foot" style={{ marginTop: 18 }}>
        Gym Swap is an independent app that works with Hevy. It isn’t made or endorsed by Hevy. It only edits your routines, never logged workouts. <a href="/privacy">Privacy</a>
      </p>
      {toast}
    </main>
  );
}
