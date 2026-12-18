// Hevy OAuth + API calls. Docs: developers.hevy.com/authentication
import type { ExerciseTemplate, HistorySet, Routine, RoutineUpdate, UserData, Workout } from './types';
import { getJSON, setJSON } from './store';

export const HEVY_AUTHORIZE = process.env.HEVY_AUTHORIZE_URL ?? 'https://hevy.com/oauth/authorize';
export const HEVY_TOKEN = process.env.HEVY_TOKEN_URL ?? 'https://hevy.com/api/token';
export const HEVY_API = process.env.HEVY_API_URL ?? 'https://api.hevyapp.com';

/** Must match a redirect URI saved on the Hevy OAuth app exactly. */
export const redirectUri = (req: Request) => `${process.env.APP_URL ?? new URL(req.url).origin}/api/auth/hevy/callback`;

export function clientCreds() {
  const id = process.env.HEVY_CLIENT_ID;
  const secret = process.env.HEVY_CLIENT_SECRET;
  if (!id || !secret) throw new Error('HEVY_CLIENT_ID and HEVY_CLIENT_SECRET must be set.');
  return { id, secret };
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  user_id?: string;
  username?: string;
  profile_pic?: string | null;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const { id, secret } = clientCreds();
  const res = await fetch(HEVY_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: id, client_secret: secret }),
  });
  if (!res.ok) throw new Error(`Hevy token ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export const exchangeCode = (code: string) => tokenRequest({ grant_type: 'authorization_code', code });

// Refresh tokens work once, so never refresh the same user twice at the same time.
const inflight = new Map<string, Promise<UserData>>();

async function freshUser(user: UserData): Promise<UserData> {
  if (user.tokens.expiresAt - Date.now() > 60_000) return user;
  const running = inflight.get(user.id);
  if (running) return running;
  const p = (async () => {
    // another instance may already have refreshed: re-read before spending the token
    const latest = (await getJSON<UserData>(`user/${user.id}`)) ?? user;
    if (latest.tokens.expiresAt - Date.now() > 60_000) return latest;
    const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: latest.tokens.refresh });
    const next = { ...latest, tokens: { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 } };
    await setJSON(`user/${user.id}`, next); // save the new refresh token before using the access token
    return next;
  })().finally(() => inflight.delete(user.id));
  inflight.set(user.id, p);
  return p;
}

export class HevyError extends Error {
  constructor(public status: number, public body: string, public path: string) {
    super(`Hevy ${status} on ${path}: ${body.slice(0, 200)}`);
  }
}

/** API client bound to one user; refreshes the token when needed. */
export function hevyFor(initial: UserData) {
  let user = initial;
  async function call<T>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
    user = await freshUser(user);
    const res = await fetch(HEVY_API + path, {
      method,
      headers: {
        authorization: `Bearer ${user.tokens.access}`,
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
      return call<T>(method, path, body, attempt + 1);
    }
    if (!res.ok) throw new HevyError(res.status, await res.text(), path);
    return res.json() as Promise<T>;
  }

  return {
    get user() {
      return user;
    },
    async routines(): Promise<Routine[]> {
      const out: Routine[] = [];
      for (let page = 1; ; page++) {
        const r = await call<{ page: number; page_count: number; routines: Routine[] }>('GET', `/v1/routines?page=${page}&pageSize=10`);
        out.push(...r.routines);
        if (page >= r.page_count) return out;
      }
    },
    async routine(id: string): Promise<Routine> {
      return (await call<{ routine: Routine }>('GET', `/v1/routines/${id}`)).routine;
    },
    async updateRoutine(id: string, routine: RoutineUpdate): Promise<Routine> {
      const r = await call<{ routine: Routine | Routine[] }>('PUT', `/v1/routines/${id}`, { routine });
      return Array.isArray(r.routine) ? r.routine[0] : r.routine;
    },
    async workout(id: string): Promise<Workout> {
      const r = await call<{ workout: Workout } | Workout>('GET', `/v1/workouts/${encodeURIComponent(id)}`);
      return 'workout' in r ? r.workout : r;
    },
    async createFolder(title: string): Promise<{ id: number }> {
      const r = await call<{ routine_folder: { id: number } } | { id: number }>('POST', '/v1/routine_folders', { routine_folder: { title } });
      return 'routine_folder' in r ? r.routine_folder : r;
    },
    async createRoutine(routine: RoutineUpdate): Promise<Routine> {
      const r = await call<{ routine: Routine | Routine[] }>('POST', '/v1/routines', { routine });
      return Array.isArray(r.routine) ? r.routine[0] : r.routine;
    },
    async templates(): Promise<ExerciseTemplate[]> {
      const out: ExerciseTemplate[] = [];
      for (let page = 1; ; page++) {
        const r = await call<{ page: number; page_count: number; exercise_templates: ExerciseTemplate[] }>('GET', `/v1/exercise_templates?page=${page}&pageSize=100`);
        out.push(...r.exercise_templates);
        if (page >= r.page_count) return out;
      }
    },
    async history(templateId: string): Promise<HistorySet[]> {
      try {
        return (await call<{ exercise_history: HistorySet[] }>('GET', `/v1/exercise_history/${encodeURIComponent(templateId)}`)).exercise_history;
      } catch (e) {
        if (e instanceof HevyError && e.status === 404) return [];
        throw e;
      }
    },
  };
}
export type Hevy = ReturnType<typeof hevyFor>;
