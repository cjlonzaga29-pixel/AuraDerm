import { describe, expect, it } from "vitest";
import {
  PREVIEW_COOKIE,
  PREVIEW_MAX_AGE_SECONDS,
  cookieValue,
  gateDecision,
  issuePreviewToken,
  previewSessionId,
  sameOrigin,
  signedVisitor,
  storefrontOpen,
} from "@/lib/server/storefront";
import {
  SIGN_IN_FAILURE_LIMIT,
  endPreviewSession,
  startPreviewSession,
  visitorForCookie,
  type PreviewStore,
} from "@/lib/server/preview-session";

const KEY = "preview-key-0123456789-abcdefghijkl";
const ENV = { STORE_PREVIEW_SECRET: KEY };
const NOW = 1_800_000_000_000;
const PUBLIC = { open: false, preview: false };

describe("storefront launch gate", () => {
  it("is closed unless STOREFRONT is exactly open; CHECKOUT_MODE never opens it", () => {
    for (const value of [undefined, "", "closed", "true", "1", "opened", "live"]) expect(storefrontOpen({ STOREFRONT: value }), value).toBe(false);
    expect(storefrontOpen({ CHECKOUT_MODE: "live" })).toBe(false);
    expect(storefrontOpen({ STOREFRONT: " Open " })).toBe(true);
  });

  it("while closed, lets everyone browse, and gates checkout, the API and every route not listed as public", () => {
    for (const path of ["/", "/shop", "/shop/hair-fall-defense-shampoo", "/about"]) {
      expect(gateDecision(path, PUBLIC), path).toBe("pass");
    }
    for (const path of ["/coming-soon", "/shop/a/b", "/shop/../checkout", "/checkout", "/checkout/test", "/checkout/result", "/styleguide", "/SHOP", "//shop", "/privacy/x", "/some-future-page"]) {
      expect(gateDecision(path, PUBLIC), path).toBe("home");
    }
    for (const path of ["/api/checkout/orders", "/api/checkout/quote", "/api/checkout/status", "/api/future"]) {
      expect(gateDecision(path, PUBLIC), path).toBe("api_closed");
    }
    for (const path of ["/privacy", "/terms", "/preview", "/api/internal/sheet-sync"]) {
      expect(gateDecision(path, PUBLIC), path).toBe("pass");
    }
  });

  it("lets a previewer, or everyone once open, through", () => {
    for (const visitor of [{ open: true, preview: false }, { open: false, preview: true }]) {
      for (const path of ["/", "/shop", "/checkout", "/api/checkout/orders"]) expect(gateDecision(path, visitor), path).toBe("pass");
    }
  });

  it("signs a preview in with the right key only, until it expires or the key changes", () => {
    const token = issuePreviewToken(KEY, ENV, NOW)!;
    const valid = (value: string | undefined, env: Record<string, string> = ENV, now = NOW) => previewSessionId(value, env, now) !== null;
    expect(valid(token)).toBe(true);
    expect(issuePreviewToken(KEY, ENV, NOW)).not.toBe(token);
    expect(token).not.toContain(KEY);
    expect(valid(token, ENV, NOW + PREVIEW_MAX_AGE_SECONDS * 1000)).toBe(false);
    expect(valid(token, { STORE_PREVIEW_SECRET: `${KEY}-rotated` })).toBe(false);

    for (const wrong of ["", "x", KEY.slice(1), undefined, null, 1]) expect(issuePreviewToken(wrong, ENV, NOW)).toBeNull();
    const [expires, id, signature] = token.split(".");
    for (const forged of [`${Number(expires) + 9999}.${id}.${signature}`, `${expires}.${"A".repeat(22)}.${signature}`, `${expires}.${id}.${"A".repeat(43)}`, `${expires}.${signature}`, "1", "true", undefined]) {
      expect(valid(forged), forged).toBe(false);
    }
  });

  it("has no preview at all without a long enough key", () => {
    for (const secret of [undefined, "", "short"]) {
      expect(issuePreviewToken(secret ?? "", { STORE_PREVIEW_SECRET: secret }, NOW)).toBeNull();
    }
  });

  it("reads the sign-in from the cookie only, never from the query string or other headers", () => {
    const token = issuePreviewToken(KEY, ENV)!;
    const visitor = (url: string, headers: Record<string, string> = {}) => signedVisitor(cookieValue(new Request(url, { headers })), ENV);
    expect(visitor("https://a.test/", { cookie: `x=1; ${PREVIEW_COOKIE}=${token}` }).preview).toBe(true);
    expect(visitor(`https://a.test/?${PREVIEW_COOKIE}=${token}&preview=1`).preview).toBe(false);
    expect(visitor("https://a.test/", { cookie: `${PREVIEW_COOKIE}=1`, "x-preview": token }).preview).toBe(false);
  });
});

describe("owner preview sessions", () => {
  const memory = () => {
    const entries = new Map<string, unknown>();
    const store: PreviewStore = {
      get: async (key) => entries.get(key) ?? null,
      set: async (key, value) => void entries.set(key, value),
      delete: async (key) => void entries.delete(key),
    };
    return { entries, store };
  };
  const signIn = async (store: PreviewStore) => {
    const result = await startPreviewSession(KEY, "203.0.113.1", ENV, store);
    if (result.kind !== "ok") throw new Error(result.kind);
    return result.token;
  };

  it("signing out ends that session for every copy of its cookie, and no other session", async () => {
    const { store } = memory();
    const [token, other] = [await signIn(store), await signIn(store)];
    expect(await visitorForCookie(token, ENV, store)).toEqual({ open: false, preview: true });
    await endPreviewSession(token, ENV, store);
    expect((await visitorForCookie(token, ENV, store)).preview).toBe(false);
    expect((await visitorForCookie(other, ENV, store)).preview).toBe(true);
  });

  it("a signed cookie without a live session, or an unreadable session list, is signed out", async () => {
    const { store } = memory();
    expect((await visitorForCookie(issuePreviewToken(KEY, ENV)!, ENV, store)).preview).toBe(false);
    const token = await signIn(store);
    const broken: PreviewStore = { ...store, get: async () => Promise.reject(new Error("down")) };
    expect((await visitorForCookie(token, ENV, broken)).preview).toBe(false);
  });

  it("refuses even the right key after too many wrong ones, per address", async () => {
    const { store, entries } = memory();
    const attempt = (key: string, ip = "203.0.113.9") => startPreviewSession(key, ip, ENV, store);
    for (let i = 0; i < SIGN_IN_FAILURE_LIMIT; i++) expect((await attempt("wrong")).kind).toBe("wrong_key");
    expect((await attempt(KEY)).kind).toBe("limited");
    expect((await attempt(KEY, "203.0.113.10")).kind).toBe("ok");
    expect(JSON.stringify([...entries])).not.toContain(KEY);
  });

  it("accepts the form only from the site's own pages", () => {
    const from = (origin?: string) =>
      sameOrigin(new Request("https://a.test/api/preview", { method: "POST", headers: { host: "a.test", ...(origin ? { origin } : {}) } }));
    expect(from("https://a.test")).toBe(true);
    for (const origin of [undefined, "null", "https://evil.test", "https://a.test.evil.test"]) expect(from(origin), origin).toBe(false);
  });
});
