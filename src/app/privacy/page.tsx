export const metadata = { title: 'Privacy · Gym Swap for Hevy' };

export default function Privacy() {
  return (
    <main className="page">
      <nav className="nav">
        <div className="nav-left"><a href="/" className="text-btn">Back</a></div>
        <div className="nav-title">Privacy</div>
        <div className="nav-right" />
      </nav>
      <div className="pad prose">
      <p className="muted">Last updated 17 December 2026.</p>
      <h2>What Gym Swap reads and changes</h2>
      <p>With your permission through Hevy, Gym Swap reads your routines, your exercise list and your workouts. It changes only your routines: the exercises you set swaps for, and a short note when it estimates a starting weight. If you tap “Try it with a sample routine” it also creates one routine and one routine folder. It never changes or deletes logged workouts.</p>
      <h2>What it stores about you</h2>
      <p>Your Hevy user id, username and profile picture link; Hevy access tokens; your gyms (name, map point, radius); your swaps; the sets and notes of exercises while they are swapped out, so they can be put back; checks from recent workouts; and your last 20 gym switches. Your location is used only at the moment you ask Gym Swap to find a gym, and is not stored.</p>
      <h2>Shared gym kit lists</h2>
      <p>When sharing is on (Account → Share Gym Kit Anonymously), Gym Swap adds to a public kit list for each real gym you save: the gym’s name and map point, your has/missing marks, which exercises you log there, and which swaps you use there. These are stored against a one-way code, not your name, username or Hevy id, and the public pages show counts only. Turn sharing off at any time; new gyms you add then stay private.</p>
      <h2>Where</h2>
      <p>Stored with Netlify (Netlify Blobs). Not sold, shared for advertising, or used to train AI models.</p>
      <h2>Deleting it</h2>
      <p>Use “Delete My Data” in Account. It puts your routines back to how you wrote them, then deletes everything stored about you. Anonymous counts already added to public kit lists can’t be traced back to you and stay. You can also remove Gym Swap’s access in your Hevy account at any time.</p>
      <p className="muted">Gym Swap is an independent app that works with Hevy. It isn’t made or endorsed by Hevy.</p>
      </div>
    </main>
  );
}
