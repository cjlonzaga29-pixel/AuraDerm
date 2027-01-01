import { expect, test, type Page } from "@playwright/test";
import { PREVIEW_KEY } from "../support/preview-key";

// Runs against a server with the launch gate closed and the live COD
// configuration on (playwright.config.ts). No test here sends an order that
// passes the server's checks, so no database or sheet is ever contacted.

const SHAMPOO = "hair-fall-defense-shampoo";
const WIDTHS = [390, 768, 1440];

const noOverflow = async (page: Page, label: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), label).toBeLessThanOrEqual(0);

const signIn = async (page: Page) => {
  await page.goto("/preview");
  await page.getByLabel("Preview key").fill(PREVIEW_KEY);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#closing")).toHaveCount(1);
};

const order = (fullName: string) => ({
  idempotencyKey: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
  mode: "live",
  paymentMethod: "cod",
  lines: [{ handle: SHAMPOO, quantity: 2 }],
  expectedSubtotalMinor: 259800,
  expectedTotalMinor: 259800,
  customer: {
    fullName,
    phone: "09000000000",
    email: "test@example.invalid",
    address: { line1: "1 Example St.", barangay: "Example", city: "Example", province: "Example", postalCode: "", notes: "" },
  },
});

test.describe("public visitors", () => {
  for (const width of WIDTHS) {
    test(`/ is a Coming Soon page with no way into the store at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coming soon");
      await expect(page.locator("main")).toContainText("hair and scalp care collection");
      const logo = page.getByAltText("AuraDerm Botanicals");
      await expect(logo).toBeVisible();
      await expect(logo).toHaveJSProperty("complete", true);
      await expect(page.getByTestId("stage-video-a")).toBeVisible();
      expect(await page.locator("a[href]").evaluateAll((els) => els.map((a) => a.getAttribute("href")))).toEqual(["/privacy", "/terms"]);
      await expect(page.locator("form, input, header nav")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(/₱|checkout|preview/i);
      await noOverflow(page, `/ at ${width}`);
      await page.screenshot({ path: `test-results/coming-soon-${width}.png` });
    });
  }

  test("reduced motion gets the still poster", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("stage-poster")).toBeVisible();
    await expect(page.locator("video")).toHaveCount(0);
  });

  test("direct store URLs lead to Coming Soon, whatever is added to them", async ({ request }) => {
    for (const path of [
      "/shop", `/shop/${SHAMPOO}`, "/checkout", `/checkout?buy=${SHAMPOO}&qty=1`, "/checkout/test", "/checkout/result?ref=AD-L-ABCDEFGH&token=x",
      "/about", "/styleguide", "/shop?preview=1", "/shop?auraderm_preview=1", "/%73hop", "/no-such-page",
    ]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(new URL(response.headers().location, "http://x").pathname, path).toBe("/");
    }
    // Headers and cookies a visitor can make up, and client-side navigation requests.
    const attempts: Record<string, string>[] = [
      { cookie: "auraderm_preview=1" }, { cookie: "auraderm_preview=9999999999.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
      { "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" }, { RSC: "1" }, { "x-middleware-rewrite": "/shop", "x-matched-path": "/shop" },
    ];
    for (const headers of attempts) {
      const response = await request.get("/shop", { headers, maxRedirects: 0 });
      expect(response.status(), JSON.stringify(headers)).toBe(307);
      expect(await response.text()).not.toContain("1,299");
    }
  });

  test("the store API refuses, and nothing is ordered", async ({ request }) => {
    for (const fullName of ["Maria Santos", "TEST — DO NOT FULFILL"]) {
      const response = await request.post("/api/checkout/orders?preview=1", { data: order(fullName) });
      expect(response.status()).toBe(503);
      expect(await response.json()).toMatchObject({ ok: false, error: "store_not_open" });
    }
    expect((await request.post("/api/checkout/quote", { data: { lines: [{ handle: SHAMPOO, quantity: 1 }] } })).status()).toBe(503);
    expect((await request.get("/api/checkout/status?ref=AD-L-ABCDEFGH&token=x")).status()).toBe(503);
    // These authenticate their own callers.
    expect((await request.post("/api/internal/sheet-sync")).status()).toBe(401);
    expect((await request.post("/api/paymongo/webhook", { data: "{}" })).status()).toBe(503);
  });

  test("privacy and terms stay readable, match the closed store and link nowhere into it", async ({ page }) => {
    for (const path of ["/privacy", "/terms"]) {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        expect((await page.goto(path))?.status()).toBe(200);
        await noOverflow(page, `${path} at ${width}`);
      }
      await expect(page.locator("main")).toContainText("The store is coming soon");
      await expect(page.locator("main")).not.toContainText(/sample price|design preview/i);
      await expect(page.locator('a[href^="/shop"], a[href^="/checkout"], a[href^="/#"], a[href="/about"]')).toHaveCount(0);
    }
    await expect(page.locator("#packaging-and-prices")).toContainText("include delivery");
  });
});

test.describe("owner preview", () => {
  test("a wrong key stays out; the right one opens the store in this browser until sign-out", async ({ page, context, request }) => {
    await page.goto("/preview");
    await page.getByLabel("Preview key").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That key was not accepted.")).toBeVisible();
    expect(await context.cookies()).toHaveLength(0);

    await signIn(page);
    const [cookie] = await context.cookies();
    expect(cookie).toMatchObject({ name: "auraderm_preview", httpOnly: true, sameSite: "Lax" });
    expect(cookie.value).not.toContain(PREVIEW_KEY);
    expect((await page.goto("/shop"))?.status()).toBe(200);
    await expect(page).toHaveURL(/\/shop$/);
    // Everyone else is still outside.
    expect((await request.get("/shop", { maxRedirects: 0 })).status()).toBe(307);

    await page.goto("/preview");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coming soon");
    await page.goto("/shop");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coming soon");
  });

  for (const width of WIDTHS) {
    test(`shows the real COD checkout with delivery included at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page);
      await page.goto(`/shop/${SHAMPOO}`);
      await expect(page.getByTestId("purchase-panel")).toContainText("₱1,299.00");
      await expect(page.getByTestId("purchase-panel")).toContainText("Delivery included");
      await noOverflow(page, `product at ${width}`);

      await page.goto(`/checkout?buy=${SHAMPOO}&qty=2`);
      await expect(page.getByRole("heading", { name: "Owner preview: closed to the public" })).toBeVisible();
      await expect(page.getByTestId("checkout-total")).toHaveText("₱2,598.00");
      await expect(page.getByTestId("checkout-delivery")).toHaveText("Included");
      await expect(page.getByTestId("place-order")).toHaveText("Place COD order");
      await expect(page.getByTestId("place-order")).toBeEnabled();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText(/sample|test checkout|PayMongo|pay online/i);
      await noOverflow(page, `checkout at ${width}`);
      await page.screenshot({ path: `test-results/preview-checkout-${width}.png`, fullPage: true });
    });
  }

  test("refuses a preview order that is not marked TEST, on the page and at the API", async ({ page }) => {
    await signIn(page);
    await page.goto(`/checkout?buy=${SHAMPOO}&qty=2`);
    const { customer } = order("Maria Santos");
    await page.getByLabel("Full name").fill(customer.fullName);
    await page.getByLabel("Email").fill(customer.email);
    await page.getByLabel("Mobile number").fill(customer.phone.replace("0900", "0917"));
    await page.getByLabel("House no., street, building").fill(customer.address.line1);
    await page.getByLabel("Barangay").fill("Example");
    await page.getByLabel("City / municipality").fill("Example");
    await page.getByLabel("Province").fill("Example");
    await page.getByTestId("place-order").click();
    await expect(page.locator("#checkout-fullName-error")).toContainText("start the full name with TEST");
    await expect(page).toHaveURL(/\/checkout\?/);

    const tampered = order("TEST — DO NOT FULFILL");
    for (const data of [{ ...tampered, expectedTotalMinor: 1 }, { ...tampered, paymentMethod: "online" }, { ...tampered, mode: "test" }]) {
      const response = await page.request.post("/api/checkout/orders", { data });
      expect(response.ok()).toBe(false);
    }
    // The test checkout does not exist while the backend takes real orders.
    expect((await page.request.get("/checkout/test")).status()).toBe(404);
  });
});
