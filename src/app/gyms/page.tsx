import { searchGyms } from '@/lib/publicdb';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Gym kit lists · Gym Swap' };

export default async function Gyms({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const gyms = await searchGyms(q, 60);
  return (
    <main className="page">
      <nav className="nav">
        <div className="nav-left"><a href="/" className="text-btn">Back</a></div>
        <div className="nav-title">Gym Kit Lists</div>
        <div className="nav-right" />
      </nav>
      <div className="intro" style={{ paddingTop: 8 }}>
        <p>What each gym has, built from Gym Swap users’ kit votes, logged workouts and swaps. Anonymous, and free for anyone to read.</p>
      </div>
      <form className="pad" style={{ marginTop: 14 }}>
        <label className="search">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="sr">Search gyms</span>
          <input name="q" defaultValue={q} placeholder="Search gyms" enterKeyHint="search" />
        </label>
      </form>
      <div className="list">
        {gyms.map((g) => (
          <a key={g.id} className="row" href={`/gyms/${g.id}`}>
            <span className="row-main"><span className="row-title">{g.name}</span></span>
            <span className="row-end">
              <svg width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m1 1 6 6-6 6" /></svg>
            </span>
          </a>
        ))}
        {gyms.length === 0 && <div className="empty"><p>{q ? `No gyms match “${q}” yet.` : 'No gyms yet.'} Add yours in Gym Swap and it appears here.</p></div>}
      </div>
    </main>
  );
}
