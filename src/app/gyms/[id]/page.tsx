import { notFound } from 'next/navigation';
import { publicSummary } from '@/lib/kit';
import { getKit } from '@/lib/publicdb';

export const dynamic = 'force-dynamic';

const verdict = (t: { state: string; has: number; missing: number }) =>
  t.state === 'has' ? { text: 'Has it', cls: 'yes' } : t.state === 'missing' ? { text: 'Missing', cls: 'no' } : { text: 'Not sure yet', cls: 'unk' };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const kit = await getKit((await params).id);
  return { title: kit ? `${kit.name} kit list · Gym Swap` : 'Gym · Gym Swap' };
}

export default async function GymPage({ params }: { params: Promise<{ id: string }> }) {
  const kit = await getKit((await params).id);
  if (!kit) notFound();
  const s = publicSummary(kit);
  const machines = s.exercises.filter((e) => e.has + e.missing > 0).slice(0, 40);
  return (
    <main className="page">
      <nav className="nav">
        <div className="nav-left"><a href="/gyms" className="text-btn">Gyms</a></div>
        <div className="nav-title">Kit List</div>
        <div className="nav-right"><a className="pill" href="/">Open Gym Swap</a></div>
      </nav>
      <div className="intro" style={{ paddingTop: 8 }}>
        <h1>{s.name}</h1>
        <p>
          From {s.contributors} {s.contributors === 1 ? 'person' : 'people'}. Updated {new Date(s.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.{' '}
          <a href={`https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=17/${s.lat}/${s.lng}`} target="_blank" rel="noreferrer">Map</a>
        </p>
      </div>

      <div className="band" style={{ marginTop: 16 }} />
      <div className="section-title"><h2>Equipment</h2></div>
      <div className="list">
        {Object.entries(s.equipment).map(([id, t]) => {
          const v = verdict(t);
          return (
            <div key={id} className="row">
              <span className="row-main">
                <span className="row-title">{{ barbell: 'Barbells and racks', dumbbell: 'Dumbbells', kettlebell: 'Kettlebells', machine: 'Machines and cables', plate: 'Plate-loaded machines', resistance_band: 'Resistance bands', suspension: 'Suspension trainer' }[id]}</span>
                {t.has + t.missing > 0 && <span className="row-sub">{t.has} yes, {t.missing} no</span>}
              </span>
              <span className={`verdict ${v.cls}`}>{v.text}</span>
            </div>
          );
        })}
      </div>

      {machines.length > 0 && (
        <>
          <div className="band" />
          <div className="section-title"><h2>Exercises and machines</h2><span>{machines.length}</span></div>
          <div className="list">
            {machines.map((e) => {
              const v = verdict(e);
              return (
                <div key={e.id} className="row">
                  <span className="row-main">
                    <span className="row-title">{e.title}</span>
                    <span className="row-sub">{e.seen ? `Logged here by ${e.seen} ${e.seen === 1 ? 'person' : 'people'}` : `${e.has} yes`}{e.missing ? `, ${e.missing} ${e.missing === 1 ? 'says' : 'say'} it’s missing` : ''}</span>
                  </span>
                  <span className={`verdict ${v.cls}`}>{v.text}</span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {s.swaps.length > 0 && (
        <>
          <div className="band" />
          <div className="section-title"><h2>Popular swaps here</h2></div>
          <div className="list">
            {s.swaps.slice(0, 30).map((w) => (
              <div key={`${w.original}-${w.alt}`} className="row">
                <span className="row-main">
                  <span className="row-title" style={{ color: 'var(--blue)', fontWeight: 500 }}>{w.altTitle}</span>
                  <span className="row-sub">Instead of {w.originalTitle}</span>
                </span>
                <span className="row-end">{w.people} {w.people === 1 ? 'person' : 'people'}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="foot">Gym Swap is an independent app that works with Hevy. It isn’t made or endorsed by Hevy. Data: <a href={`/api/public/gyms/${s.id}`}>JSON</a></p>
    </main>
  );
}
