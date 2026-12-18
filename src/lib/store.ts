// Key-value JSON store. Netlify Blobs when deployed; a local folder (.data/) in `next dev`.
import { promises as fs } from 'node:fs';
import path from 'node:path';

const onNetlify = !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY_SITE_ID);
const DIR = path.join(process.cwd(), '.data');

async function blobs() {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name: 'gym-swap', consistency: 'strong' });
}

const file = (key: string) => path.join(DIR, encodeURIComponent(key) + '.json');

export async function getJSON<T>(key: string): Promise<T | null> {
  if (onNetlify) return ((await (await blobs()).get(key, { type: 'json' })) as T | null) ?? null;
  try {
    return JSON.parse(await fs.readFile(file(key), 'utf8')) as T;
  } catch {
    return null;
  }
}

export async function setJSON(key: string, value: unknown): Promise<void> {
  if (onNetlify) return void (await (await blobs()).setJSON(key, value));
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file(key), JSON.stringify(value, null, 2));
}

export async function del(key: string): Promise<void> {
  if (onNetlify) return void (await (await blobs()).delete(key));
  await fs.rm(file(key), { force: true });
}
