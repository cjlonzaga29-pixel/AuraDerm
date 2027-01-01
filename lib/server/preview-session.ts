import "server-only";
import { getCache } from "@vercel/functions";
import type { Env } from "@/lib/server/config";
import {
  PREVIEW_MAX_AGE_SECONDS,
  issuePreviewToken,
  previewSessionId,
  storefrontOpen,
  type Visitor,
} from "@/lib/server/storefront";

// Owner-preview sessions on the server. The signed cookie alone is not enough:
// its session must also still be listed here, and signing out removes it, so a
// copied cookie stops working too. Only live sessions are listed: if an entry
// is missing, evicted or unreadable, the visitor is simply signed out.
//
// On Vercel the list is the Runtime Cache, shared by the function instances of
// a region (this project runs in one). Elsewhere it is this process's memory.

export interface PreviewStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

type Entry = { value: unknown; expires: number };
const shared = globalThis as typeof globalThis & { __auradermPreview?: Map<string, Entry> };

const memoryStore: PreviewStore = {
  async get(key) {
    const entry = shared.__auradermPreview?.get(key);
    return entry && entry.expires > Date.now() ? entry.value : null;
  },
  async set(key, value, ttlSeconds) {
    (shared.__auradermPreview ??= new Map()).set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  },
  async delete(key) {
    shared.__auradermPreview?.delete(key);
  },
};

const vercelStore: PreviewStore = {
  get: (key) => getCache({ namespace: "owner-preview" }).get(key),
  // The name is what Vercel's dashboard shows: never a session ID or address.
  set: (key, value, ttl) => getCache({ namespace: "owner-preview" }).set(key, value, { ttl, name: "owner-preview" }),
  delete: (key) => getCache({ namespace: "owner-preview" }).delete(key),
};

const defaultStore = () => (process.env.VERCEL ? vercelStore : memoryStore);

const sessionKey = (id: string) => `session:${id}`;

/** The visitor behind a cookie value, checked against the live sessions. */
export async function visitorForCookie(
  cookie: string | undefined,
  env: Env = process.env,
  store: PreviewStore = defaultStore(),
): Promise<Visitor> {
  const open = storefrontOpen(env);
  const id = previewSessionId(cookie, env);
  if (!id) return { open, preview: false };
  try {
    return { open, preview: (await store.get(sessionKey(id))) === true };
  } catch {
    return { open, preview: false };
  }
}

/** Ends the session, so its cookie is refused wherever it is used. */
export async function endPreviewSession(
  cookie: string | undefined,
  env: Env = process.env,
  store: PreviewStore = defaultStore(),
): Promise<void> {
  const id = previewSessionId(cookie, env);
  if (id) await store.delete(sessionKey(id));
}

export const SIGN_IN_FAILURE_LIMIT = 10;
export const SIGN_IN_WINDOW_SECONDS = 15 * 60;

export type SignIn = { kind: "ok"; token: string } | { kind: "wrong_key" } | { kind: "limited" };

/**
 * Checks a key and starts a session. After too many wrong keys from one
 * address, even the right key is refused until the window ends. The count is
 * not atomic, so simultaneous guesses may slip past it; the key's length is
 * what makes guessing hopeless.
 */
export async function startPreviewSession(
  key: unknown,
  clientIp: string | null,
  env: Env = process.env,
  store: PreviewStore = defaultStore(),
): Promise<SignIn> {
  const failuresKey = `failures:${clientIp ?? "unknown"}`;
  const now = Date.now();
  const saved = (await store.get(failuresKey)) as { count: number; until: number } | null | undefined;
  const failures = saved && saved.until > now ? saved : { count: 0, until: now + SIGN_IN_WINDOW_SECONDS * 1000 };
  if (failures.count >= SIGN_IN_FAILURE_LIMIT) return { kind: "limited" };

  const token = issuePreviewToken(key, env);
  const id = previewSessionId(token ?? undefined, env);
  if (!token || !id) {
    await store.set(failuresKey, { ...failures, count: failures.count + 1 }, Math.ceil((failures.until - now) / 1000));
    return { kind: "wrong_key" };
  }
  await store.set(sessionKey(id), true, PREVIEW_MAX_AGE_SECONDS);
  return { kind: "ok", token };
}
