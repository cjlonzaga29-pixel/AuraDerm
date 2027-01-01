import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createOrder,
  getOrderStatus,
  handlePayMongoWebhook,
  processSheetOutbox,
  quoteOrder,
  type CheckoutDeps,
} from "@/lib/server/checkout";
import { resolveCheckoutConfig } from "@/lib/server/config";
import { orderAccess } from "@/lib/server/storefront";
import { PayMongoError, signPayload, type CheckoutSession, type PayMongoClient } from "@/lib/server/paymongo";
import { SheetsError, type CodSheetPayload, type SheetsClient } from "@/lib/server/sheets";
import { site } from "@/content/site";
import type { LaunchTerms } from "@/content/launch";
import { getShopProducts, toShopProduct } from "@/lib/catalog";
import { countsTowardSold } from "@/lib/checkout/sold";
import { MemoryOrderRepository } from "../support/memory-repo";

// Mocked adapter tests: an in-memory repository, a fake PayMongo and a fake
// Sheets client. They exercise the checkout logic only — no database,
// PayMongo sandbox or Google Sheet is contacted.

const WEBHOOK_SECRET = "whsk_test_secret";
const ENV = {
  CHECKOUT_MODE: "test",
  SUPABASE_URL: "https://brrydhnpwkfejehksdkn.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-test",
  PAYMONGO_SECRET_KEY: "sk_test_fake",
  PAYMONGO_WEBHOOK_SECRET: WEBHOOK_SECRET,
  COD_SHEET_APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbTestDeploymentId0123456789/exec",
  COD_SHEET_SIGNING_SECRET: "test-signing-secret-0123456789abcdef",
};

class FakePayMongo implements PayMongoClient {
  sessions = new Map<string, CheckoutSession & { amount: number }>();
  failCreate: "none" | "definite" | "uncertain" = "none";
  creates = 0;

  async createCheckoutSession(input: Parameters<PayMongoClient["createCheckoutSession"]>[0]) {
    this.creates += 1;
    if (this.failCreate === "definite") throw new PayMongoError("PayMongo HTTP 400", false, 400);
    if (this.failCreate === "uncertain") throw new PayMongoError("PayMongo unreachable: TimeoutError", true, null);
    const id = `cs_${this.creates}`;
    const session = {
      id,
      checkoutUrl: `https://checkout.paymongo.test/${id}`,
      livemode: false,
      status: "active",
      referenceNumber: input.referenceNumber,
      paidPayment: null,
      amount: input.lineItems.reduce((sum, l) => sum + l.amount * l.quantity, 0),
    };
    this.sessions.set(id, session);
    return session;
  }

  async retrieveCheckoutSession(id: string) {
    const session = this.sessions.get(id);
    if (!session) throw new PayMongoError("PayMongo HTTP 404", false, 404);
    return session;
  }

  pay(id: string, amount?: number) {
    const session = this.sessions.get(id)!;
    session.paidPayment = { id: "pay_1", amountMinor: amount ?? session.amount, currency: "PHP" };
  }
}

// Stands in for the Apps Script receiver: one row per order ID.
class FakeSheets implements SheetsClient {
  rows: CodSheetPayload[] = [];
  failDeliveries = 0;
  async deliver(payload: CodSheetPayload) {
    if (this.failDeliveries > 0) {
      this.failDeliveries -= 1;
      throw new SheetsError("Apps Script timed out");
    }
    const existing = this.rows.findIndex((r) => r.orderId === payload.orderId);
    if (existing >= 0) return { orderId: payload.orderId, result: "duplicate" as const, row: existing + 2 };
    this.rows.push(payload);
    return { orderId: payload.orderId, result: "created" as const, row: this.rows.length + 1 };
  }
}

const CUSTOMER = {
  fullName: "Maria Santos",
  phone: "09171234567",
  email: "maria@example.com",
  address: { line1: "=HYPERLINK(\"http://evil\")", barangay: "San Isidro", city: "Quezon City", province: "Metro Manila", postalCode: "1100", notes: "" },
};

let repo: MemoryOrderRepository;
let paymongo: FakePayMongo;
let sheets: FakeSheets;
let deps: CheckoutDeps;
const logs: string[] = [];

beforeEach(() => {
  repo = new MemoryOrderRepository();
  paymongo = new FakePayMongo();
  sheets = new FakeSheets();
  logs.length = 0;
  // Online payment is switched off in the real configuration; it is turned on
  // here only so the retained PayMongo code keeps its coverage.
  deps = { config: { ...resolveCheckoutConfig(ENV), onlineEnabled: true }, repo, paymongo, sheets, log: (m) => logs.push(m) };
});

// Delivery is included, so the expected total is the subtotal unless a test
// says otherwise.
const order = (overrides: Record<string, unknown> = {}) => ({
  idempotencyKey: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
  mode: "test",
  acknowledgeTestMode: true,
  expectedTotalMinor: overrides.expectedSubtotalMinor ?? 259800,
  paymentMethod: "cod",
  lines: [{ handle: "hair-fall-defense-shampoo", quantity: 2 }],
  expectedSubtotalMinor: 259800,
  customer: CUSTOMER,
  ...overrides,
});
const ctx = { clientIp: "203.0.113.5", origin: "https://auraderm.test", access: "public" as const };

const webhook = (event: Record<string, unknown>) => {
  const raw = JSON.stringify({ data: { id: event.id, attributes: { type: event.type, livemode: event.livemode ?? false, data: { id: event.sessionId } } } });
  const t = "1700000000";
  return { raw, header: `t=${t},te=${signPayload(WEBHOOK_SECRET, t, raw)},li=` };
};

describe("quote", () => {
  it("returns server-calculated totals with delivery included: nothing is added", () => {
    const result = quoteOrder({ lines: [{ handle: "hair-fall-defense-shampoo", quantity: 2 }, { handle: "scalp-balance-daily-shampoo", quantity: 1 }] }, deps);
    expect(result.body).toMatchObject({ ok: true, subtotalMinor: 389700, shippingMinor: 0, totalMinor: 389700, usesSamplePrices: false });
  });
});

describe("order creation", () => {
  it("refuses everything when checkout is not configured", async () => {
    const off = { ...deps, config: resolveCheckoutConfig({}), repo: null };
    const result = await createOrder(order(), ctx, off);
    expect(result.status).toBe(503);
    expect(result.body.ok).toBe(false);
  });

  it("requires the test-mode acknowledgment", async () => {
    const result = await createOrder(order({ acknowledgeTestMode: false }), ctx, deps);
    expect(result.body.error).toBe("test_mode_not_acknowledged");
    expect(repo.orders).toHaveLength(0);
  });

  it("rejects tampered prices, totals that differ from the server, bad quantities and unknown products", async () => {
    const tampered = await createOrder(order({ lines: [{ handle: "hair-fall-defense-shampoo", quantity: 2, priceMinor: 100 }] }), ctx, deps);
    expect(tampered.body.error).toBe("client_price_rejected");
    const cheap = await createOrder(order({ expectedSubtotalMinor: 200 }), ctx, deps);
    expect(cheap.status).toBe(409);
    expect(cheap.body).toMatchObject({ error: "price_changed", subtotalMinor: 259800 });
    expect((await createOrder(order({ lines: [{ handle: "hair-fall-defense-shampoo", quantity: 0 }] }), ctx, deps)).body.error).toBe("invalid_quantity");
    expect((await createOrder(order({ lines: [{ handle: "fake", quantity: 1 }] }), ctx, deps)).body.error).toBe("unknown_product");
    expect(repo.orders).toHaveLength(0);
  });

  it("records a COD test order as unpaid, awaiting confirmation, with item snapshots and an outbox job", async () => {
    const result = await createOrder(order(), ctx, deps);
    expect(result.status).toBe(201);
    expect(result.syncSheets).toBe(true);
    const stored = repo.byReference(String(result.body.reference))!;
    expect(stored.reference).toMatch(/^AD-T-[A-Z0-9]{8}$/);
    expect(stored).toMatchObject({ mode: "test", paymentStatus: "cod_pending", fulfillmentStatus: "awaiting_confirmation", subtotalMinor: 259800, shippingMinor: 0, totalMinor: 259800 });
    expect(stored.input.lines).toEqual([
      expect.objectContaining({ handle: "hair-fall-defense-shampoo", unitPriceMinor: 129900, quantity: 2, lineTotalMinor: 259800, priceKind: "confirmed" }),
    ]);
    expect(stored.input.usesSamplePrices).toBe(false);
    expect(stored.input.clientFingerprint).not.toContain("203.0.113.5");
    expect(repo.jobs).toHaveLength(1);
    expect(logs.join("\n")).not.toMatch(/Maria|0917|maria@|Mabini|HYPERLINK/);
  });

  it("turns a duplicate submission into the same order, and a reused key with new details into a conflict", async () => {
    const first = await createOrder(order(), ctx, deps);
    const again = await createOrder(order(), ctx, deps);
    expect(again.status).toBe(200);
    expect(again.body.reference).toBe(first.body.reference);
    expect(again.body.token).toBe(first.body.token);
    expect(repo.orders).toHaveLength(1);
    expect(repo.jobs).toHaveLength(1);

    const changed = await createOrder(order({ lines: [{ handle: "hair-fall-defense-shampoo", quantity: 3 }], expectedSubtotalMinor: 389700 }), ctx, deps);
    expect(changed.body.error).toBe("idempotency_conflict");
    expect(repo.orders).toHaveLength(1);
  });

  it("applies a per-client submission limit", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await createOrder(order({ idempotencyKey: `key-${i}-aaaaaaaaaaaaaaaa` }), ctx, deps);
      expect(r.status).toBe(201);
    }
    const blocked = await createOrder(order({ idempotencyKey: "key-6-aaaaaaaaaaaaaaaa" }), ctx, deps);
    expect(blocked.status).toBe(429);
  });

  it("never reports success when the order write fails", async () => {
    repo.failCreates = 2;
    const result = await createOrder(order(), ctx, deps);
    expect(result.status).toBe(503);
    expect(result.body).toMatchObject({ ok: false, error: "order_not_confirmed" });
    expect(result.body.message).not.toMatch(/nothing was placed/i);
    expect(repo.orders).toHaveLength(0);
  });

  it("recovers the saved order when the database response is lost, without a second one", async () => {
    repo.loseNextResponse = true;
    const result = await createOrder(order(), ctx, deps);
    expect(result.body.ok).toBe(true);
    expect(repo.orders).toHaveLength(1);
    expect(repo.jobs).toHaveLength(1);
    expect(repo.orders[0].reference).toBe(result.body.reference);
  });

  it("online: persists the order before creating the session, then attaches the session", async () => {
    const result = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ next: "redirect", checkoutUrl: "https://checkout.paymongo.test/cs_1" });
    const stored = repo.byReference(String(result.body.reference))!;
    expect(stored).toMatchObject({ paymentStatus: "awaiting_payment", providerSessionId: "cs_1" });
    expect(paymongo.sessions.get("cs_1")!.amount).toBe(259800);
    expect(paymongo.sessions.get("cs_1")!.referenceNumber).toBe(stored.reference);
    expect(repo.jobs).toHaveLength(0);
  });

  it("online: a retried submission reuses the existing session instead of creating another", async () => {
    await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    const again = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    expect(again.body.checkoutUrl).toBe("https://checkout.paymongo.test/cs_1");
    expect(paymongo.creates).toBe(1);
  });

  it("online: a failed or uncertain session start keeps the order and can be retried", async () => {
    paymongo.failCreate = "definite";
    const failed = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    expect(failed.status).toBe(502);
    expect(failed.body.reference).toBeTruthy();
    expect(repo.byReference(String(failed.body.reference))!.paymentStatus).toBe("session_failed");

    paymongo.failCreate = "uncertain";
    const uncertain = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    expect(uncertain.status).toBe(502);
    expect(uncertain.body.message).toMatch(/could not confirm/);

    paymongo.failCreate = "none";
    const retried = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    expect(retried.body.next).toBe("redirect");
    expect(repo.orders).toHaveLength(1);
    expect(repo.orders[0]).toMatchObject({ paymentStatus: "awaiting_payment", providerSessionId: "cs_3" });
  });

  it("online is refused by the real configuration even with PayMongo keys set; COD still works", async () => {
    const noPay = { ...deps, config: resolveCheckoutConfig(ENV) };
    expect(noPay.config.onlineEnabled).toBe(false);
    expect((await createOrder(order({ paymentMethod: "online" }), ctx, noPay)).status).toBe(503);
    expect(paymongo.creates).toBe(0);
    expect(repo.orders).toHaveLength(0);
    expect((await createOrder(order(), ctx, noPay)).status).toBe(201);
  });
});

describe("payment confirmation", () => {
  async function placeOnline() {
    const result = await createOrder(order({ paymentMethod: "online" }), ctx, deps);
    return { reference: String(result.body.reference), token: String(result.body.token) };
  }

  it("a success redirect alone never marks the order paid", async () => {
    const { reference, token } = await placeOnline();
    const status = await getOrderStatus({ reference, token }, deps);
    expect(status.body.paymentStatus).toBe("awaiting_payment");
    expect(repo.byReference(reference)!.paymentStatus).toBe("awaiting_payment");
  });

  it("a verified webhook marks it paid once; repeated deliveries are no-ops", async () => {
    const { reference } = await placeOnline();
    paymongo.pay("cs_1");
    const { raw, header } = webhook({ id: "evt_1", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(raw, header, deps)).body).toMatchObject({ outcome: "applied" });
    expect(repo.byReference(reference)!.paymentStatus).toBe("paid");
    expect((await handlePayMongoWebhook(raw, header, deps)).body).toMatchObject({ duplicate: true });
    const second = webhook({ id: "evt_2", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(second.raw, second.header, deps)).body).toMatchObject({ outcome: "applied" });
    expect(repo.events.get("evt_2")!.detail).toBe("already_paid");
  });

  it("rejects unsigned, live, unpaid and wrong-amount events without marking paid", async () => {
    const { reference } = await placeOnline();
    const { raw } = webhook({ id: "evt_x", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(raw, "t=1,te=deadbeef,li=", deps)).status).toBe(400);

    const live = webhook({ id: "evt_live", type: "checkout_session.payment.paid", sessionId: "cs_1", livemode: true });
    expect((await handlePayMongoWebhook(live.raw, live.header, deps)).body).toMatchObject({ outcome: "rejected" });

    const unpaid = webhook({ id: "evt_unpaid", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(unpaid.raw, unpaid.header, deps)).body).toMatchObject({ outcome: "rejected" });

    paymongo.pay("cs_1", 100);
    const short = webhook({ id: "evt_short", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(short.raw, short.header, deps)).body).toMatchObject({ outcome: "rejected" });
    expect(repo.events.get("evt_short")!.detail).toBe("amount_mismatch");
    expect(repo.byReference(reference)!.paymentStatus).toBe("awaiting_payment");
  });

  it("ignores unrelated event types", async () => {
    const other = webhook({ id: "evt_other", type: "payment.failed", sessionId: "pay_1" });
    expect((await handlePayMongoWebhook(other.raw, other.header, deps)).body).toMatchObject({ outcome: "ignored" });
  });

  it("a transient failure leaves the event retryable", async () => {
    await placeOnline();
    paymongo.pay("cs_1");
    const original = paymongo.retrieveCheckoutSession.bind(paymongo);
    paymongo.retrieveCheckoutSession = vi.fn().mockRejectedValueOnce(new PayMongoError("PayMongo HTTP 503", false, 503));
    const { raw, header } = webhook({ id: "evt_r", type: "checkout_session.payment.paid", sessionId: "cs_1" });
    expect((await handlePayMongoWebhook(raw, header, deps)).status).toBe(500);
    paymongo.retrieveCheckoutSession = original;
    expect((await handlePayMongoWebhook(raw, header, deps)).body).toMatchObject({ outcome: "applied" });
  });

  it("status reconciliation marks paid only from a server-side PayMongo lookup", async () => {
    const { reference, token } = await placeOnline();
    paymongo.pay("cs_1");
    const status = await getOrderStatus({ reference, token }, deps);
    expect(status.body.paymentStatus).toBe("paid");
    expect(repo.byReference(reference)!.paymentStatus).toBe("paid");
  });

  it("status requires the matching token and never lists orders", async () => {
    const { reference } = await placeOnline();
    expect((await getOrderStatus({ reference, token: "wrong" }, deps)).status).toBe(404);
    expect((await getOrderStatus({ reference: null, token: null }, deps)).status).toBe(404);
  });
});

describe("COD → Google Sheets outbox", () => {
  it("keeps the order when the sheet fails, retries, and delivers exactly one row", async () => {
    const placed = await createOrder(order(), ctx, deps);
    const reference = String(placed.body.reference);
    sheets.failDeliveries = 2;

    const first = await processSheetOutbox(deps);
    expect(first).toMatchObject({ claimed: 1, synced: 0, failed: 1 });
    expect(repo.byReference(reference)!.sheetSyncStatus).toBe("failed");
    expect(repo.byReference(reference)!.paymentStatus).toBe("cod_pending");
    expect(repo.jobs[0].error).toBe("Apps Script timed out");
    const pending = await getOrderStatus({ reference, token: String(placed.body.token) }, deps);
    expect(pending.body).toMatchObject({ paymentStatus: "cod_pending", storeNotified: false });

    expect(await processSheetOutbox(deps)).toMatchObject({ failed: 1 });
    expect(await processSheetOutbox(deps)).toMatchObject({ synced: 1, failed: 0 });
    expect(await processSheetOutbox(deps)).toMatchObject({ claimed: 0 });
    expect(sheets.rows).toHaveLength(1);
    expect(repo.jobs[0].range).toBe("created: row 2");
    expect(repo.byReference(reference)!.sheetSyncStatus).toBe("synced");
    const notified = await getOrderStatus({ reference, token: String(placed.body.token) }, deps);
    expect(notified.body).toMatchObject({ paymentStatus: "cod_pending", storeNotified: true });
  });

  it("sends server totals and fields only, with delivery included at no charge", async () => {
    await createOrder(order({ lines: [{ handle: "hair-fall-defense-shampoo", quantity: 2 }, { handle: "scalp-balance-daily-shampoo", quantity: 1 }], expectedSubtotalMinor: 389700 }), ctx, deps);
    await processSheetOutbox(deps);
    const [row] = sheets.rows;
    expect(row).toMatchObject({
      mode: "test",
      orderStatus: "awaiting_confirmation",
      paymentMethod: "cod",
      paymentStatus: "cod_pending",
      customer: { name: "Maria Santos", mobile: "09171234567", email: "maria@example.com" },
      totalQuantity: 3,
      currency: "PHP",
      subtotal: "3897.00",
      deliveryFee: "0.00",
      total: "3897.00",
    });
    expect(row.items).toEqual([
      { name: expect.any(String), quantity: 2, unitPrice: "1299.00", lineTotal: "2598.00" },
      { name: expect.any(String), quantity: 1, unitPrice: "1299.00", lineTotal: "1299.00" },
    ]);
    expect(row.address.street).toBe('=HYPERLINK("http://evil")');
    expect(Object.keys(row)).not.toContain("clientFingerprint");
    expect(JSON.stringify(row)).not.toMatch(/fingerprint|access_token|idempotency|request_hash/i);
  });

  it("an acknowledged duplicate completes the job without a second row", async () => {
    const placed = await createOrder(order(), ctx, deps);
    sheets.rows.push({ orderId: String(placed.body.reference) } as CodSheetPayload);
    expect(await processSheetOutbox(deps)).toMatchObject({ synced: 1 });
    expect(sheets.rows).toHaveLength(1);
    expect(repo.jobs[0].range).toBe("duplicate: row 2");
  });

  it("leaves jobs queued when the sheet is not configured", async () => {
    const noSheet = { ...deps, config: resolveCheckoutConfig({ ...ENV, COD_SHEET_APPS_SCRIPT_URL: "" }), sheets: null };
    await createOrder(order(), ctx, noSheet);
    expect(await processSheetOutbox(noSheet)).toMatchObject({ skipped: "sheet_not_configured" });
    expect(repo.jobs[0].status).toBe("pending");
  });
});

describe("live cash on delivery", () => {
  // Made-up launch values: they prove the mechanism and are not store terms.
  const TERMS: LaunchTerms = {
    delivery: { included: true, areas: ["Metro Manila", "Cavite"] },
    deliveryTerms: [{ paragraphs: ["Example delivery terms."] }],
    returnsTerms: [{ paragraphs: ["Example returns terms."] }],
    contact: { label: "store@example.invalid", href: "mailto:store@example.invalid" },
  };
  const LIVE_ENV = { ...ENV, CHECKOUT_MODE: "live" };
  const priced = getShopProducts();
  const sampled = toShopProduct({ ...site.products[0], priceMinor: null, samplePrice: { priceMinor: 129900, currency: "PHP" } });
  const OWNER_ENV = { ...LIVE_ENV, OWNER_ORDERS: "real" };
  const live = (terms = TERMS, products = priced, env: Record<string, string> = LIVE_ENV): CheckoutDeps => ({
    ...deps,
    config: resolveCheckoutConfig(env, terms, products),
    products,
  });
  const liveOrder = (overrides: Record<string, unknown> = {}) => order({ mode: "live", acknowledgeTestMode: undefined, ...overrides });
  const OPEN = { open: true, preview: false };
  const PREVIEWER = { open: false, preview: true };
  const PUBLIC = { open: false, preview: false };

  it("needs confirmed prices, the database and the sheet", () => {
    expect(resolveCheckoutConfig(LIVE_ENV).mode).toBe("live");
    expect(resolveCheckoutConfig(LIVE_ENV, TERMS, [sampled, ...priced.slice(1)]).mode).toBe("disabled");
    expect(resolveCheckoutConfig(LIVE_ENV, TERMS, []).mode).toBe("disabled");
    expect(resolveCheckoutConfig({ ...LIVE_ENV, COD_SHEET_SIGNING_SECRET: "" }, TERMS).mode).toBe("disabled");
    expect(resolveCheckoutConfig({ ...LIVE_ENV, SUPABASE_URL: "" }, TERMS).mode).toBe("disabled");
    expect(resolveCheckoutConfig(ENV, TERMS).mode).toBe("test");
  });

  it("lets the public order only when the store is open and every launch value is confirmed", () => {
    const access = (terms: LaunchTerms, visitor: typeof OPEN) => orderAccess(resolveCheckoutConfig(LIVE_ENV, terms), visitor);
    expect(access(TERMS, OPEN)).toBe("public");
    // Neither setting opens ordering by itself.
    expect(access(TERMS, PUBLIC)).toBe("closed");
    expect(orderAccess(resolveCheckoutConfig({}, TERMS), OPEN)).toBe("closed");
    for (const key of ["deliveryTerms", "returnsTerms", "contact"] as const) {
      expect(access({ ...TERMS, [key]: null }, OPEN), key).toBe("closed");
    }
    for (const areas of [null, []]) expect(access({ ...TERMS, delivery: { included: true, areas } }, OPEN)).toBe("closed");
    // As committed: the owner still has to supply a contact.
    const today = resolveCheckoutConfig(LIVE_ENV);
    expect(today.launchBlockers).toEqual(["Store contact not confirmed."]);
    expect(orderAccess(today, OPEN)).toBe("closed");
    expect(orderAccess(today, PREVIEWER)).toBe("preview");
  });

  it("refuses an order from behind the gate before reading or saving anything", async () => {
    const result = await createOrder(liveOrder(), { ...ctx, access: "closed" }, live());
    expect(result).toMatchObject({ status: 503, body: { ok: false, error: "store_not_open" } });
    expect(result.syncSheets).toBeUndefined();
    expect(repo.orders).toHaveLength(0);
  });

  it("always records an owner-preview order as a marked test order, whatever name is typed", async () => {
    const preview = { ...ctx, access: "preview" as const };
    for (const [n, [typed, saved]] of Object.entries([
      ["Maria Santos", "TEST — DO NOT FULFILL — Maria Santos"],
      ["TEST — DO NOT FULFILL", "TEST — DO NOT FULFILL"],
      ["M".repeat(100), `TEST — DO NOT FULFILL — ${"M".repeat(76)}`],
    ])) {
      const body = liveOrder({ mode: "preview", idempotencyKey: `preview-order-key-${n}`, customer: { ...CUSTOMER, fullName: typed } });
      const result = await createOrder(body, preview, live());
      expect(result.status).toBe(201);
      const again = await createOrder(body, preview, live());
      expect(again).toMatchObject({ status: 200, body: { reference: result.body.reference } });
      const stored = repo.byReference(String(result.body.reference))!;
      expect(stored.reference).toMatch(/^AD-T-/);
      expect(stored).toMatchObject({ mode: "test", paymentStatus: "cod_pending", fulfillmentStatus: "awaiting_confirmation", totalMinor: 259800 });
      expect(countsTowardSold({ ...stored, fulfillmentStatus: "delivered" })).toBe(false);
      await processSheetOutbox(live());
      expect(sheets.rows.at(-1)).toMatchObject({ mode: "test", customer: { name: saved } });
    }
    expect(repo.orders).toHaveLength(3);
    expect(sheets.rows).toHaveLength(3);
  });

  it("an owner-preview page cannot place a real order, or a previewer a live one", async () => {
    expect((await createOrder(liveOrder({ mode: "preview" }), ctx, live())).body.error).toBe("checkout_mode_mismatch");
    expect((await createOrder(liveOrder(), { ...ctx, access: "preview" }, live())).body.error).toBe("checkout_mode_mismatch");
    expect((await createOrder(liveOrder({ mode: "preview", paymentMethod: "online" }), { ...ctx, access: "preview" }, live())).body.error).toBe("online_unavailable");
    expect(repo.orders).toHaveLength(0);
  });

  it("OWNER_ORDERS=real makes only a signed-in owner's orders real, and opens nothing to the public", () => {
    // As committed: the public launch is still blocked by the missing contact.
    const access = (env: Record<string, string>, visitor: typeof OPEN) => orderAccess(resolveCheckoutConfig(env), visitor);
    expect(access(OWNER_ENV, PREVIEWER)).toBe("owner");
    expect(access(OWNER_ENV, PUBLIC)).toBe("closed");
    expect(access(OWNER_ENV, OPEN)).toBe("closed");
    for (const value of ["", "true", "live", "1"]) expect(access({ ...LIVE_ENV, OWNER_ORDERS: value }, PREVIEWER), value).toBe("preview");
    // The test backend never takes real orders.
    expect(access({ ...OWNER_ENV, CHECKOUT_MODE: "test" }, PREVIEWER)).toBe("preview");
  });

  it("records an owner order as a real one with the name as typed, in the live tab only", async () => {
    const owner = { ...ctx, access: "owner" as const };
    const real = live(undefined, undefined, OWNER_ENV);
    const body = liveOrder({ mode: "owner" });
    const result = await createOrder(body, owner, real);
    expect(result).toMatchObject({ status: 201, syncSheets: true });
    expect(await createOrder(body, owner, real)).toMatchObject({ status: 200, body: { reference: result.body.reference } });
    const stored = repo.byReference(String(result.body.reference))!;
    expect(stored.reference).toMatch(/^AD-L-/);
    expect(stored).toMatchObject({ mode: "live", paymentStatus: "cod_pending", fulfillmentStatus: "awaiting_confirmation", totalMinor: 259800, paidAt: null });
    await processSheetOutbox(real);
    await processSheetOutbox(real);
    expect(repo.orders).toHaveLength(1);
    expect(sheets.rows).toHaveLength(1);
    expect(sheets.rows[0]).toMatchObject({
      mode: "live", orderId: stored.reference, total: "2598.00", paymentStatus: "cod_pending",
      customer: { name: "Maria Santos", mobile: "09171234567", email: "maria@example.com" },
      address: { barangay: "San Isidro", city: "Quezon City", province: "Metro Manila", postalCode: "1100" },
    });
  });

  it("a claimed mode never decides what an order is", async () => {
    const real = live(undefined, undefined, OWNER_ENV);
    const as = (access: "closed" | "public" | "preview" | "owner", mode: string) => createOrder(liveOrder({ mode }), { ...ctx, access }, real);
    expect((await as("closed", "owner")).body.error).toBe("store_not_open");
    for (const [access, mode] of [["public", "owner"], ["preview", "owner"], ["owner", "preview"], ["owner", "live"], ["owner", "test"]] as const) {
      expect((await as(access, mode)).body.error, `${access} ${mode}`).toBe("checkout_mode_mismatch");
    }
    expect((await createOrder(liveOrder({ mode: "owner", paymentMethod: "online" }), { ...ctx, access: "owner" }, real)).body.error).toBe("online_unavailable");
    expect((await createOrder(liveOrder({ mode: "owner", expectedTotalMinor: 1 }), { ...ctx, access: "owner" }, real)).body.error).toBe("price_changed");
    expect(repo.orders).toHaveLength(0);
  });

  it("an existing test order stays a test order: its key cannot be reused for a real one", async () => {
    const test = await createOrder(liveOrder({ mode: "preview" }), { ...ctx, access: "preview" }, live());
    const real = await createOrder(liveOrder({ mode: "owner" }), { ...ctx, access: "owner" }, live(undefined, undefined, OWNER_ENV));
    expect(real.body.error).toBe("idempotency_conflict");
    expect(repo.orders).toHaveLength(1);
    expect(repo.byReference(String(test.body.reference))).toMatchObject({ mode: "test" });
  });

  it("records an unpaid order awaiting confirmation whose total is the product prices", async () => {
    const result = await createOrder(liveOrder(), ctx, live());
    expect(result.status).toBe(201);
    const stored = repo.byReference(String(result.body.reference))!;
    expect(stored.reference).toMatch(/^AD-L-[A-Z0-9]{8}$/);
    expect(stored).toMatchObject({
      mode: "live", paymentMethod: "cod", paymentStatus: "cod_pending", fulfillmentStatus: "awaiting_confirmation",
      subtotalMinor: 259800, shippingMinor: 0, totalMinor: 259800, paidAt: null,
    });
    expect(stored.input.usesSamplePrices).toBe(false);
    expect(countsTowardSold(stored)).toBe(false);

    await processSheetOutbox(live());
    expect(sheets.rows[0]).toMatchObject({ mode: "live", subtotal: "2598.00", deliveryFee: "0.00", total: "2598.00" });
    const status = await getOrderStatus({ reference: stored.reference, token: String(result.body.token) }, live());
    expect(status.body).toMatchObject({
      mode: "live", storeNotified: true, totalMinor: 259800,
      items: [{ name: expect.stringContaining("Shampoo"), quantity: 2, unitPriceMinor: 129900, lineTotalMinor: 259800 }],
    });
    expect(JSON.stringify(status.body)).not.toMatch(/Maria|0917|example\.com|San Isidro|HYPERLINK/);
  });

  it("refuses an unserved province, a stale total and a sample price", async () => {
    const to = (province: string) => ({ customer: { ...CUSTOMER, address: { ...CUSTOMER.address, province } } });
    expect((await createOrder(liveOrder(to("Batanes")), ctx, live())).body).toMatchObject({ fieldErrors: { province: expect.any(String) } });
    expect((await createOrder(liveOrder({ expectedTotalMinor: 269800 }), ctx, live())).body).toMatchObject({ error: "price_changed", totalMinor: 259800 });
    expect((await createOrder(liveOrder({ expectedTotalMinor: undefined }), ctx, live())).status).toBe(409);
    const unconfirmed = { ...live(), products: [sampled] };
    expect((await createOrder(liveOrder({ lines: [{ handle: sampled.handle, quantity: 2 }] }), ctx, unconfirmed)).status).toBe(503);
    expect(repo.orders).toHaveLength(0);
    expect((await createOrder(liveOrder(to("NCR")), ctx, live())).status).toBe(201);
  });

  it("never creates a PayMongo session, even if online payment were switched on", async () => {
    const forced = live();
    forced.config = { ...forced.config, onlineEnabled: true };
    expect((await createOrder(liveOrder({ paymentMethod: "online" }), ctx, forced)).body.error).toBe("online_unavailable");
    expect(paymongo.creates).toBe(0);
    // A live PayMongo key is still refused outright.
    expect(resolveCheckoutConfig({ ...LIVE_ENV, PAYMONGO_SECRET_KEY: "sk_live_x" }, TERMS, priced).paymongo).toBeNull();
  });

  it("a test page cannot place a real order, or a real page a test order", async () => {
    expect((await createOrder(order(), ctx, live())).body.error).toBe("checkout_mode_mismatch");
    expect((await createOrder(liveOrder(), ctx, deps)).body.error).toBe("checkout_mode_mismatch");
    expect(repo.orders).toHaveLength(0);
  });

  it("a double submission is one order and one sheet row", async () => {
    const [a, b] = await Promise.all([createOrder(liveOrder(), ctx, live()), createOrder(liveOrder(), ctx, live())]);
    expect(a.body.reference).toBe(b.body.reference);
    await processSheetOutbox(live());
    await processSheetOutbox(live());
    expect(repo.orders).toHaveLength(1);
    expect(sheets.rows).toHaveLength(1);
  });
});
