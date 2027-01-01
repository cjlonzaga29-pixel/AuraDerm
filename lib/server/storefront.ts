import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CheckoutConfig, Env } from "@/lib/server/config";

// The storefront launch gate. It is separate from CHECKOUT_MODE: that setting
// says what kind of orders the backend takes, this one says who may shop at
// all. The store is closed unless STOREFRONT is exactly "open", so a missing or
// mistyped value shows Coming Soon.
//
// While it is closed, everyone can browse the site with its products marked
// Coming Soon, but the bag's checkout and the store API are shut. Only a
// signed-in previewer gets past that: the owner enters
// STORE_PREVIEW_SECRET at /preview and receives an expiring, signed, HttpOnly
// cookie. No query parameter or browser-side flag opens anything.
//
// proxy.ts applies the gate to every route by the cookie's signature. Pages and
// API handlers then check it again themselves, including that the session was
// not signed out (lib/server/preview-session.ts). This module is also loaded by
// proxy.ts, so it reads only the environment and never imports the database or
// sheet code.

export const PREVIEW_COOKIE = "auraderm_preview";
export const PREVIEW_MAX_AGE_SECONDS = 8 * 60 * 60;
export const MIN_PREVIEW_SECRET_LENGTH = 32;

export type Visitor = {
  /** The store is open to everyone. */
  open: boolean;
  /** This request carries a valid preview sign-in. */
  preview: boolean;
};

export function storefrontOpen(env: Env = process.env): boolean {
  return env.STOREFRONT?.trim().toLowerCase() === "open";
}

/** null (preview unavailable) when the secret is missing or too short. */
function previewSecret(env: Env): string | null {
  const secret = env.STORE_PREVIEW_SECRET?.trim() ?? "";
  return secret.length >= MIN_PREVIEW_SECRET_LENGTH ? secret : null;
}

export const previewConfigured = (env: Env = process.env) => previewSecret(env) !== null;

// Hashing first gives equal lengths, so the comparison is constant-time.
const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const sign = (secret: string, session: string) =>
  createHmac("sha256", secret).update(`store-preview:${session}`).digest("base64url");

/** The cookie value (expiry, random session ID, signature) for a correct secret, otherwise null. */
export function issuePreviewToken(given: unknown, env: Env = process.env, now = Date.now()): string | null {
  const secret = previewSecret(env);
  if (!secret || typeof given !== "string" || !same(given.trim(), secret)) return null;
  const session = `${Math.floor(now / 1000) + PREVIEW_MAX_AGE_SECONDS}.${randomBytes(16).toString("base64url")}`;
  return `${session}.${sign(secret, session)}`;
}

/**
 * The session ID in a correctly signed, unexpired cookie, otherwise null. This
 * does not say the session still exists; lib/server/preview-session.ts does.
 */
export function previewSessionId(token: string | undefined, env: Env = process.env, now = Date.now()): string | null {
  const secret = previewSecret(env);
  const match = token ? /^((\d{10})\.([A-Za-z0-9_-]{22}))\.([A-Za-z0-9_-]{43})$/.exec(token) : null;
  if (!secret || !match) return null;
  return same(match[4], sign(secret, match[1])) && Number(match[2]) > Math.floor(now / 1000) ? match[3] : null;
}

/** For proxy.ts only: trusts the signature without checking for a sign-out. */
export function signedVisitor(previewCookie: string | undefined, env: Env = process.env): Visitor {
  return { open: storefrontOpen(env), preview: previewSessionId(previewCookie, env) !== null };
}

/** The preview cookie of an API request. Nothing else in a request counts. */
export function cookieValue(request: Request): string | undefined {
  const pair = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${PREVIEW_COOKIE}=`));
  return pair?.slice(PREVIEW_COOKIE.length + 1);
}

/** Whether a form was posted by this site's own page (browsers always say). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin)) return false;
  return new URL(origin).host === request.headers.get("host");
}

/** May use checkout and its API. While false, products show as Coming Soon. */
export const canShop = (visitor: Visitor) => visitor.open || visitor.preview;

// Everything not listed is closed, so a new route is gated by default. Pages
// here are for browsing only; none of them can place an order. The
// internal and webhook endpoints authenticate every call themselves.
const ALWAYS_PUBLIC = new Set([
  "/",
  "/shop",
  "/about",
  "/privacy",
  "/terms",
  "/preview",
  "/api/preview",
  "/api/internal/sheet-sync",
  "/api/paymongo/webhook",
]);

// One product page; an unknown handle gets the shop's own 404.
const PRODUCT_PAGE = /^\/shop\/[a-z0-9-]+$/;

export type GateDecision = "pass" | "home" | "api_closed";

export function gateDecision(pathname: string, visitor: Visitor): GateDecision {
  if (canShop(visitor) || ALWAYS_PUBLIC.has(pathname) || PRODUCT_PAGE.test(pathname)) return "pass";
  return pathname === "/api" || pathname.startsWith("/api/") ? "api_closed" : "home";
}

/**
 * Who may place an order right now: everyone ("public"), only a signed-in owner
 * placing real orders ("owner") or test orders ("preview"), or nobody. Signing
 * in alone never makes orders real: OWNER_ORDERS on the server decides that.
 */
export type OrderAccess = "public" | "owner" | "preview" | "closed";

export function orderAccess(
  config: Pick<CheckoutConfig, "mode" | "launchBlockers" | "ownerOrders">,
  visitor: Visitor,
): OrderAccess {
  if (config.mode === "disabled") return "closed";
  // Opening the store is not enough for real orders: every launch value must
  // be confirmed too. Test orders don't depend on them.
  if (visitor.open && (config.mode === "test" || config.launchBlockers.length === 0)) return "public";
  if (!visitor.preview) return "closed";
  return config.mode === "live" && config.ownerOrders ? "owner" : "preview";
}

/** What public pages (footer, policies, questions) may say about ordering. */
export function publicCheckoutMode(
  config: Pick<CheckoutConfig, "mode" | "launchBlockers" | "ownerOrders">,
  open = storefrontOpen(),
): CheckoutConfig["mode"] {
  return orderAccess(config, { open, preview: false }) === "public" ? config.mode : "disabled";
}

export const STORE_CLOSED = {
  ok: false,
  error: "store_not_open",
  message: "The store is not open yet, so no order was placed.",
};
