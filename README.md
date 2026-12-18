# Gym Swap for Hevy

Your Hevy routines swap exercises to match the gym you're at. Pick a swap for each exercise a gym
can't do (T-bar row → seated cable row at the uni gym). When you arrive, or tap the gym in the
app, every routine is rewritten in Hevy. Each exercise keeps its own weights and notes, so
switching back restores everything.

## Run it on your laptop

1. In your Hevy OAuth app (developers.hevy.com → OAuth apps), make sure it has:
   - Redirect URI `http://localhost:3000/api/auth/hevy/callback`
   - Scopes `modify-routine`, `read-workout`, `read-exercise` (this app needs only these three)
2. `cp .env.example .env.local`, then fill in:
   - `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET` from the OAuth app
   - `SESSION_SECRET`: any random 32+ characters (`openssl rand -base64 48`)
3. `npm install`, then `npm run dev`, then open http://localhost:3000 and press **Connect Hevy**.

Needs Node 18.18 or newer. Locally, data is kept in `.data/`.

## Put it online (needed for the iPhone automation)

Your phone can't reach `localhost`, so the arrival automation and "Detect my gym" need the live site.

1. Push this folder to GitHub and import it on Netlify (or `npx netlify deploy --build --prod`).
2. In Netlify → Site configuration → Environment variables, add `HEVY_CLIENT_ID`,
   `HEVY_CLIENT_SECRET`, `SESSION_SECRET` and `APP_URL` (e.g. `https://gym-swap.netlify.app`).
3. In the Hevy OAuth app, add the redirect URI `https://<your-site>.netlify.app/api/auth/hevy/callback`.
4. Open the site on your iPhone → Share → **Add to Home Screen**.

Data is stored in Netlify Blobs automatically. No database to set up.

## iPhone automation

In the app, press **Set up iPhone automation**. It shows the URL, your token and each gym's id. Then:

- **One automation per gym:** Shortcuts → Automation → Arrive → that gym → Run Immediately →
  Get Contents of URL (POST, header `Authorization: Bearer <token>`, JSON body `gymId`).
- **Or one button:** a Shortcut that does Get Current Location and sends `lat` and `lng` instead.

The reply is a sentence like "Uni gym: 2 exercises swapped in 1 routine", which you can show with
Show Notification.

## Features

- **Gym-aware routines.** Pick a swap per exercise per gym. Switch by tapping the gym, "Find gym" (location) or an iPhone arrival automation.
- **Kit lists, public.** Mark what a gym has or is missing. Real gyms share one kit list built from everyone's marks, logged workouts and swaps (anonymous, counts only). Browse at `/gyms`, JSON at `/api/public/gyms` and `/api/public/gyms/{id}`.
- **Suggested swaps.** One tap picks a swap for every exercise a gym can't do, ranked by what people at that gym actually do, then kit and muscle match.
- **Starting weights.** A swap you've never logged gets a cautious estimate (85%, or 70% when the kit changes) from the exercise it replaces, with a pinned note in Hevy saying so.
- **Travel mode.** Hotel gym, dumbbells only or bodyweight only, for 3, 7 or 14 days. Switches back when the trip ends.
- **Sample routine.** One tap adds a short routine and two example gyms so anyone (judges included) can see a swap straight away.
- **Post-workout check.** Hevy's webhook tells Gym Swap when you save a workout. If you did the original exercise, or something else, where a swap was set, it asks whether to fix the swap.

## Hevy OAuth app settings

- Redirect URIs: `https://gym-swap-hevy.netlify.app/api/auth/hevy/callback` and `http://localhost:3000/api/auth/hevy/callback`
- Scopes: `read-workout`, `modify-routine`, `read-exercise`
- Webhook URL: `https://gym-swap-hevy.netlify.app/api/hevy-webhook` (signed with your client secret; local addresses aren't allowed, so it only works on the live site)

## How swaps work

- Only exercises with a swap for that gym change. Everything else is untouched.
- When an exercise is swapped out, its sets and notes are kept ("parked"). When it comes back,
  they're restored. Weights you log on the swap-in are kept for next time too.
- The first time a swap-in is used, its sets come from your latest workout with that exercise.
  If you've never done it, set count and reps are copied with blank weights.
- Arriving at the same gym twice changes nothing. Removing a gym puts routines back first.
- It only edits routines, never logged workouts.

## Checks

- `npm test`: 22 tests covering swaps, kit votes, suggestions, weight estimates, the post-workout check and webhook signatures.
- End-to-end run against a fake Hevy server: sign-in, add gyms, set swaps, switch gyms in the app,
  detect the gym by location, and the Shortcut endpoint with a good token, a bad token, an unknown
  place and a repeat arrival.

## Layout

| Path | What |
| --- | --- |
| `src/lib/swap.ts` | Swap and restore logic (pure, tested) |
| `src/lib/switch.ts` | Applies a gym to every routine in Hevy |
| `src/lib/hevy.ts` | OAuth (code exchange, one-time refresh tokens) and API calls |
| `src/lib/store.ts` | Netlify Blobs when deployed, `.data/` locally |
| `src/app/api/*` | Sign-in, gyms, swaps, switch, arrive (Shortcut), place search |
| `src/app/App.tsx` | The whole mobile UI |

Gym Swap is an independent companion app for Hevy, not made or endorsed by Hevy.
