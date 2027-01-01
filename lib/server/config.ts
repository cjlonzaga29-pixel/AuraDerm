import "server-only";
import { launchTerms, type LaunchTerms } from "@/content/launch";
import { getShopProducts, type ShopProduct } from "@/lib/catalog";
import type { DeliveryTerms } from "@/lib/checkout/delivery";
import { launchBlockers } from "@/lib/checkout/launch";
import type { OrderAccess } from "@/lib/server/storefront";

// Server-side checkout configuration, read from environment variables only.
// Nothing here is exposed to the browser: none of these names use the
// NEXT_PUBLIC_ prefix, and callers only ever pass the derived *status* (never
// a key) to client components.
//
// Checkout is off unless CHECKOUT_MODE is set. "test" opens only the separate
// test path (/checkout/test). "live" makes the backend take real cash on
// delivery at /checkout, but only when every price is confirmed and both the
// database and the order sheet are configured; otherwise checkout stays closed
// (it never falls back to test). It does not open anything to the public: that
// also needs the storefront gate (lib/server/storefront.ts) to be open and no
// launchBlockers left. OWNER_ORDERS=real separately authorizes a signed-in owner
// to place real orders before then. "live" is about cash on delivery only: online payment is
// switched off in code (ONLINE_PAYMENT_ENABLED) in every mode, PayMongo keys
// must still be sk_test_ keys, and there is no fallback to any other key.

/** Owner decision (P4-P37): cash on delivery only until online payment is available. */
export const ONLINE_PAYMENT_ENABLED: boolean = false;

export const AURADERM_SUPABASE_REF = "brrydhnpwkfejehksdkn";
const AURADERM_SUPABASE_HOST = `${AURADERM_SUPABASE_REF}.supabase.co`;

export type Env = Record<string, string | undefined>;

export type SupabaseConfig = { url: string; serviceRoleKey: string };
export type PayMongoConfig = { secretKey: string; webhookSecret: string | null; paymentMethodTypes: string[] };
/** COD order log: the owner's Apps Script web app (its /exec URL) and the shared signing secret. */
export type SheetsConfig = { endpoint: string; signingSecret: string };

export type CheckoutConfig = {
  /** "live": real COD orders; "test": test orders only; otherwise closed. */
  mode: "live" | "test" | "disabled";
  /** Always false today; no PayMongo session can be created while it is. */
  onlineEnabled: boolean;
  /** Orders from a signed-in owner are real ones. While false, they are marked test orders. */
  ownerOrders: boolean;
  /** Human-readable reasons checkout (or a payment method) is unavailable. */
  issues: string[];
  supabase: SupabaseConfig | null;
  paymongo: PayMongoConfig | null;
  sheets: SheetsConfig | null;
  delivery: DeliveryTerms;
  /** What the owner must still confirm before the public can place real orders. */
  launchBlockers: string[];
  siteUrl: string | null;
  cronSecret: string | null;
};

export const DEFAULT_PAYMENT_METHOD_TYPES = ["qrph", "card", "gcash", "paymaya"];

export function readSupabaseConfig(env: Env, issues: string[]): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    issues.push("The order database is not configured (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).");
    return null;
  }
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    issues.push("SUPABASE_URL is not a valid URL.");
    return null;
  }
  // Only the AuraDerm project may receive orders.
  if (host !== AURADERM_SUPABASE_HOST) {
    issues.push(`SUPABASE_URL must point at the AuraDerm project (${AURADERM_SUPABASE_HOST}).`);
    return null;
  }
  return { url: `https://${AURADERM_SUPABASE_HOST}`, serviceRoleKey: key };
}

export function readPayMongoConfig(env: Env, issues: string[]): PayMongoConfig | null {
  const secretKey = env.PAYMONGO_SECRET_KEY?.trim();
  if (!secretKey) {
    issues.push("Online payment is not configured (PAYMONGO_SECRET_KEY).");
    return null;
  }
  if (!secretKey.startsWith("sk_test_")) {
    // Never use a live (or unknown) key, and never fall back to one.
    issues.push("Online payment is disabled: only a PayMongo test secret key (sk_test_…) is accepted.");
    return null;
  }
  const webhookSecret = env.PAYMONGO_WEBHOOK_SECRET?.trim() || null;
  if (!webhookSecret) {
    issues.push("Payment confirmation is not configured (PAYMONGO_WEBHOOK_SECRET).");
    return null;
  }
  const types = (env.PAYMONGO_PAYMENT_METHOD_TYPES ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  return {
    secretKey,
    webhookSecret,
    paymentMethodTypes: types.length > 0 ? types : DEFAULT_PAYMENT_METHOD_TYPES,
  };
}

export const MIN_SIGNING_SECRET_LENGTH = 32;

// Deployed web apps only: https://script.google.com/macros/s/<id>/exec, or the
// Workspace form /a/macros/<domain>/s/<id>/exec. The /dev URL only works for
// the script's editors when signed in, so it is refused.
const APPS_SCRIPT_EXEC = /^\/(?:a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,}\/exec$/;

export function readSheetsConfig(env: Env, issues: string[]): SheetsConfig | null {
  const url = env.COD_SHEET_APPS_SCRIPT_URL?.trim();
  const signingSecret = env.COD_SHEET_SIGNING_SECRET?.trim();
  if (!url || !signingSecret) {
    issues.push(
      "The order sheet is not configured (COD_SHEET_APPS_SCRIPT_URL, COD_SHEET_SIGNING_SECRET); cash-on-delivery orders are kept in the database until it is.",
    );
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    issues.push("COD_SHEET_APPS_SCRIPT_URL is not a valid URL.");
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.host !== "script.google.com" || parsed.search || parsed.hash) {
    issues.push("COD_SHEET_APPS_SCRIPT_URL must be a https://script.google.com web app URL with no query string.");
    return null;
  }
  if (!APPS_SCRIPT_EXEC.test(parsed.pathname)) {
    issues.push("COD_SHEET_APPS_SCRIPT_URL must be the deployed web app URL ending in /exec (not /dev).");
    return null;
  }
  if (signingSecret.length < MIN_SIGNING_SECRET_LENGTH) {
    issues.push(`COD_SHEET_SIGNING_SECRET must be at least ${MIN_SIGNING_SECRET_LENGTH} characters.`);
    return null;
  }
  return { endpoint: parsed.toString(), signingSecret };
}

export function resolveCheckoutConfig(
  env: Env = process.env,
  terms: LaunchTerms = launchTerms,
  products: ShopProduct[] = getShopProducts(),
): CheckoutConfig {
  const issues: string[] = [];
  const requested = env.CHECKOUT_MODE?.trim().toLowerCase();

  const supabase = readSupabaseConfig(env, issues);
  const paymongo = readPayMongoConfig(env, issues);
  const sheets = readSheetsConfig(env, issues);

  const blockers = launchBlockers(terms, products);
  const pricesConfirmed = products.length > 0 && products.every((p) => p.price.kind === "confirmed");
  let mode: CheckoutConfig["mode"] = "disabled";
  if (requested === "test") {
    if (supabase) mode = "test";
  } else if (requested === "live") {
    if (pricesConfirmed && supabase && sheets) mode = "live";
    issues.unshift(...blockers);
  } else {
    issues.unshift("Checkout is not enabled (CHECKOUT_MODE).");
  }

  const siteUrl = env.SITE_URL?.trim().replace(/\/+$/, "") || null;

  return {
    mode,
    onlineEnabled: ONLINE_PAYMENT_ENABLED,
    ownerOrders: mode === "live" && env.OWNER_ORDERS?.trim().toLowerCase() === "real",
    issues,
    supabase,
    paymongo,
    sheets,
    delivery: terms.delivery,
    launchBlockers: blockers,
    siteUrl,
    cronSecret: env.CRON_SECRET?.trim() || null,
  };
}

/** What a checkout page may show the browser: availability, never keys. */
export type PublicCheckoutStatus = {
  /** "live" is /checkout (real orders); "test" is /checkout/test. */
  channel: "live" | "test";
  /** Whether this visitor can place an order of this page's kind right now. */
  open: boolean;
  /** Open only to this signed-in previewer, whose orders are test orders. */
  preview: boolean;
  /** Open only to this signed-in owner, whose orders are real ones. */
  owner: boolean;
  /** /checkout only: real ordering is closed but the test path is available. */
  testPathAvailable: boolean;
};

// Configuration details (variable names, hosts, blockers) stay on the server
// and in the setup guide; the browser only gets plain flags.
export function publicCheckoutStatus(
  config: CheckoutConfig,
  channel: "live" | "test",
  access: OrderAccess,
): PublicCheckoutStatus {
  const open = config.mode === channel && access !== "closed";
  return {
    channel,
    open,
    preview: open && access === "preview",
    owner: open && access === "owner",
    testPathAvailable: channel === "live" && config.mode === "test" && access !== "closed",
  };
}
