import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutConfig, Env } from "@/lib/server/config";

// The storefront launch gate. It is separate from CHECKOUT_MODE: that setting
// says what kind of orders the backend takes, this one says who may reach the
// store at all. The store is closed unless STOREFRONT is exactly "open", so a
// missing or mistyped value shows Coming Soon.
//
// While it is closed, only a signed-in previewer gets past: the owner enters
// STORE_PREVIEW_SECRET at /preview and receives an expiring, signed, HttpOnly
// cookie. No query parameter or browser-side flag opens anything.
//
// proxy.ts applies the gate to every route, and the checkout handlers check it
// again themselves. This module is also loaded by proxy.ts, so it reads only
// the environment and never imports the database or sheet code.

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

const sign = (secret: string, expires: string) =>
  createHmac("sha256", secret).update(`store-preview:${expires}`).digest("base64url");

/** The cookie value for a correct secret, otherwise null. */
export function issuePreviewToken(given: unknown, env: Env = process.env, now = Date.now()): string | null {
  const secret = previewSecret(env);
  if (!secret || typeof given !== "string" || !same(given.trim(), secret)) return null;
  const expires = String(Math.floor(now / 1000) + PREVIEW_MAX_AGE_SECONDS);
  return `${expires}.${sign(secret, expires)}`;
}

export function isPreviewToken(token: string | undefined, env: Env = process.env, now = Date.now()): boolean {
  const secret = previewSecret(env);
  const match = token ? /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token) : null;
  if (!secret || !match) return false;
  return same(match[2], sign(secret, match[1])) && Number(match[1]) > Math.floor(now / 1000);
}

export function visitorFor(previewCookie: string | undefined, env: Env = process.env): Visitor {
  return { open: storefrontOpen(env), preview: isPreviewToken(previewCookie, env) };
}

export function requestVisitor(request: Request, env: Env = process.env): Visitor {
  const pair = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${PREVIEW_COOKIE}=`));
  return visitorFor(pair?.slice(PREVIEW_COOKIE.length + 1), env);
}

export const canSeeStore = (visitor: Visitor) => visitor.open || visitor.preview;

// Everything not listed is closed, so a new route is gated by default. The
// internal and webhook endpoints authenticate every call themselves.
const ALWAYS_PUBLIC = new Set([
  "/coming-soon",
  "/privacy",
  "/terms",
  "/preview",
  "/api/preview",
  "/api/internal/sheet-sync",
  "/api/paymongo/webhook",
]);

export type GateDecision = "pass" | "coming_soon" | "home" | "api_closed";

export function gateDecision(pathname: string, visitor: Visitor): GateDecision {
  if (visitor.open && pathname === "/coming-soon") return "home";
  if (canSeeStore(visitor) || ALWAYS_PUBLIC.has(pathname)) return "pass";
  if (pathname === "/") return "coming_soon";
  return pathname === "/api" || pathname.startsWith("/api/") ? "api_closed" : "home";
}

/** Who may place an order right now: everyone, a previewer only, or nobody. */
export type OrderAccess = "public" | "preview" | "closed";

export function orderAccess(config: Pick<CheckoutConfig, "mode" | "launchBlockers">, visitor: Visitor): OrderAccess {
  if (config.mode === "disabled") return "closed";
  // Opening the store is not enough for real orders: every launch value must
  // be confirmed too. Test orders don't depend on them.
  if (visitor.open && (config.mode === "test" || config.launchBlockers.length === 0)) return "public";
  return visitor.preview ? "preview" : "closed";
}

/** What public pages (footer, policies, questions) may say about ordering. */
export function publicCheckoutMode(
  config: Pick<CheckoutConfig, "mode" | "launchBlockers">,
  open = storefrontOpen(),
): CheckoutConfig["mode"] {
  return orderAccess(config, { open, preview: false }) === "public" ? config.mode : "disabled";
}

export const STORE_CLOSED = {
  ok: false,
  error: "store_not_open",
  message: "The store is not open yet, so no order was placed.",
};
