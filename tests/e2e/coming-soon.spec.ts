import { expect, test, type Page } from "@playwright/test";
import { launchTerms } from "../../content/launch";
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

const PRODUCT_PAGE = `/shop/${SHAMPOO}`;

// Scrolls through the page so lazy images load, then reports every image with
// the blur actually applied to it or to anything around it.
const images = async (page: Page) => {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  return page.locator("img, video").evaluateAll((els) =>
    els.map((el) => {
      let blurred = false;
      for (let node: Element | null = el; node; node = node.parentElement) blurred ||= getComputedStyle(node).filter.includes("blur");
      const product = Boolean(el.closest("[data-testid=product-image], [data-testid=thumbnail-strip]"));
      const clipped = getComputedStyle(el.parentElement!).overflow === "hidden";
      return { src: el.getAttribute("src"), product, blurred, clipped };
    }),
  );
};

test.describe("public visitors", () => {
  for (const width of WIDTHS) {
    for (const [path, labels] of [["/", 5], ["/shop", 4], [PRODUCT_PAGE, 4]] as const) {
      test(`${path} can be browsed, with only product imagery blurred, at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        expect((await page.goto(path))?.status(), path).toBe(200);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
        const found = await images(page);
        expect(found.filter((i) => i.product).length, path).toBeGreaterThanOrEqual(labels);
        for (const image of found) {
          expect(image.blurred, `${path} ${image.src}`).toBe(image.product);
          if (image.product) expect(image.clipped, `${path} ${image.src}`).toBe(true);
        }

        const label = page.getByTestId("coming-soon-label");
        await expect(label).toHaveCount(labels);
        for (const one of await label.all()) {
          await expect(one).toHaveText("Coming soon");
          const offset = await one.evaluate((el) => {
            let sharp = true;
            for (let node: Element | null = el; node; node = node.parentElement) sharp &&= !getComputedStyle(node).filter.includes("blur");
            const a = el.getBoundingClientRect();
            const b = el.closest("figure")!.getBoundingClientRect();
            return { sharp, x: a.x + a.width / 2 - b.x - b.width / 2, y: a.y + a.height / 2 - b.y - b.height / 2 };
          });
          expect(offset.sharp).toBe(true);
          expect(Math.abs(offset.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(offset.y)).toBeLessThanOrEqual(1);
        }
        await expect(page.locator("footer").getByRole("link", { name: "Privacy Policy" })).toBeVisible();
        await expect(page.getByRole("button", { name: /add to bag|buy now|quantity/i })).toHaveCount(0);
        await expect(page.locator('a[href^="/checkout"]')).toHaveCount(0);
        await noOverflow(page, `${path} at ${width}`);
        if (path !== "/") return;
        await expect(page.getByTestId("stage-video-a")).toBeVisible();
        for (const id of ["collection", "care", "formula", "ingredients", "routine", "questions", "closing"]) await expect(page.locator(`#${id}`)).toHaveCount(1);
      });
    }
  }

  test("a product page has its price and information, and no way to a sharp image", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PRODUCT_PAGE);
    await expect(page.getByTestId("purchase-panel").getByTestId("price")).toHaveText("₱1,299.00");
    await expect(page.getByTestId("availability")).toContainText("Coming soon");
    for (const name of ["Key ingredients", "How to use", "Questions & answers"]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tabpanel", { name })).toBeVisible();
    }

    const main = page.getByTestId("product-gallery").getByTestId("product-image");
    await main.hover();
    await expect(page.getByTestId("magnifier-preview")).toHaveCount(0);
    await expect(main.locator("img")).toHaveCSS("filter", /blur/);
    await main.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Enlarge image/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Next image" }).click();
    await expect(main.locator("img")).toHaveAttribute("src", /-02\.webp$/);
    await expect(main.locator("img")).toHaveCSS("filter", /blur/);

    // Client-side navigation keeps the state.
    const related = page.locator("section[aria-labelledby='related-heading'] [data-testid=product-card]").first();
    await related.hover();
    await expect(related.locator("img")).toHaveCSS("filter", /blur/);
    await related.getByRole("link").click();
    await expect(page).not.toHaveURL(new RegExp(PRODUCT_PAGE));
    await expect(page.getByTestId("availability")).toContainText("Coming soon");
  });

  test("a saved bag is kept, says its products are not available and has no checkout", async ({ page }) => {
    const saved = JSON.stringify([
      { productId: `prod_${SHAMPOO}`, handle: SHAMPOO, title: "x", priceMinor: 129900, priceKind: "confirmed", quantity: 2, volume: "", image: "" },
    ]);
    await page.goto("/");
    await page.evaluate((value) => localStorage.setItem("auraderm_cart_v2", value), saved);
    for (const path of ["/shop", "/privacy"]) {
      await page.goto(path);
      await page.getByTestId("bag-button").click();
      const bag = page.getByRole("dialog", { name: "Your Bag" });
      await expect(bag.getByTestId("bag-coming-soon")).toContainText("not available to order yet");
      await expect(bag.getByTestId("cart-subtotal")).toHaveText("₱2,598.00");
      await expect(bag.locator("li img")).toHaveCSS("filter", /blur/);
      await expect(bag.getByRole("link")).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem("auraderm_cart_v2"))).toBe(saved);
    }
  });

  test("reduced motion gets the still poster", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("stage-poster")).toBeVisible();
    await expect(page.locator("video")).toHaveCount(0);
  });

  test("checkout and unlisted URLs lead home, whatever is added to them", async ({ request }) => {
    for (const path of [
      "/checkout", `/checkout?buy=${SHAMPOO}&qty=1`, "/checkout/test", "/checkout/result?ref=AD-L-ABCDEFGH&token=x",
      "/coming-soon", "/styleguide", "/checkout?preview=1", "/checkout?auraderm_preview=1", "/%63heckout", "/no-such-page",
    ]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(307);
      expect(new URL(response.headers().location, "http://x").pathname, path).toBe("/");
    }
    // Headers and cookies a visitor can make up, and client-side navigation requests.
    const attempts: Record<string, string>[] = [
      { cookie: "auraderm_preview=1" }, { cookie: "auraderm_preview=9999999999.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
      { "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" }, { RSC: "1" }, { "x-middleware-rewrite": "/checkout", "x-matched-path": "/checkout" },
    ];
    for (const headers of attempts) {
      const response = await request.get("/checkout", { headers, maxRedirects: 0 });
      expect(response.status(), JSON.stringify(headers)).toBe(307);
      const shop = await request.get("/shop", { headers });
      // The page's own state flag, as HTML or as a client-navigation payload.
      expect((await shop.text()).replaceAll("\\", ""), JSON.stringify(headers)).toContain('"comingSoon":true');
    }
    expect((await request.get("/shop/not-a-real-product")).status()).toBe(404);
  });

  test("the store API refuses, and nothing is ordered", async ({ request }) => {
    for (const mode of ["live", "owner", "preview"]) {
      const response = await request.post("/api/checkout/orders?preview=1", { data: { ...order("Maria Santos"), mode, owner: true } });
      expect(response.status()).toBe(503);
      expect(await response.json()).toMatchObject({ ok: false, error: "store_not_open" });
    }
    expect((await request.post("/api/checkout/quote", { data: { lines: [{ handle: SHAMPOO, quantity: 1 }] } })).status()).toBe(503);
    expect((await request.get("/api/checkout/status?ref=AD-L-ABCDEFGH&token=x")).status()).toBe(503);
    // These authenticate their own callers.
    expect((await request.post("/api/internal/sheet-sync")).status()).toBe(401);
    expect((await request.post("/api/paymongo/webhook", { data: "{}" })).status()).toBe(503);
  });

  test("privacy and terms stay readable, match the closed store and offer no checkout", async ({ page }) => {
    for (const path of ["/privacy", "/terms"]) {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        expect((await page.goto(path))?.status()).toBe(200);
        await noOverflow(page, `${path} at ${width}`);
      }
      await expect(page.locator("main")).toContainText("The store is coming soon");
      await expect(page.locator("main")).not.toContainText(/sample price|design preview/i);
      await expect(page.locator('a[href^="/checkout"]')).toHaveCount(0);
    }
    await expect(page.locator("#packaging-and-prices")).toContainText("include delivery");
    await page.goto("/privacy");
    await expect(page.locator("#current-status")).toContainText("Visitors cannot submit order, contact or delivery details. Store staff can enter");
  });

  for (const width of WIDTHS) {
    test(`the delivery and returns policies are readable in full at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/terms");
      for (const [id, sections] of [["delivery", launchTerms.deliveryTerms], ["returns", launchTerms.returnsTerms]] as const) {
        const policy = page.locator(`#${id}`);
        await expect(policy).toContainText("These policies apply to orders placed once ordering opens.");
        // textContent is the text a reader gets, so "J&T" compares as written.
        expect(await policy.locator("h3").allTextContents()).toEqual(sections!.flatMap((s) => s.title ?? []));
        expect(await policy.locator("div > div > p").allTextContents()).toEqual(sections!.flatMap((s) => s.paragraphs));
        await policy.screenshot({ path: `test-results/policy-${id}-${width}.png` });
      }
      // No contact is invented while the owner has not supplied one.
      await expect(page.locator("#contact")).toContainText("have not been published yet");
      await expect(page.locator('a[href^="mailto:"], a[href^="tel:"]')).toHaveCount(0);
      await noOverflow(page, `/terms at ${width}`);
    });
  }
});

test.describe("owner preview", () => {
  test("a wrong key stays out; the right one unlocks the store in this browser until sign-out", async ({ page, context, request }) => {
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
    await expect(page.getByTestId("product-card")).toHaveCount(4);
    await expect(page.getByTestId("coming-soon-label")).toHaveCount(0);
    expect((await page.request.get("/checkout", { maxRedirects: 0 })).status()).toBe(200);
    // Everyone else still sees Coming Soon and no checkout.
    expect(await (await request.get("/shop")).text()).toContain("coming-soon-label");
    expect((await request.get("/checkout", { maxRedirects: 0 })).status()).toBe(307);

    await page.goto("/preview");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByTestId("coming-soon-label")).toHaveCount(5);
    await page.goto("/checkout");
    await expect(page).toHaveURL(/\/$/);

    // A copy of the signed-out cookie is refused too.
    const headers = { cookie: `${cookie.name}=${cookie.value}` };
    expect(await (await request.get("/shop", { headers })).text()).toContain("coming-soon-label");
    expect((await request.get("/checkout", { headers, maxRedirects: 0 })).status()).toBe(307);
    for (const response of [
      await request.post("/api/checkout/orders", { headers, data: { ...order("TEST"), mode: "owner" } }),
      await request.post("/api/checkout/quote", { headers, data: { lines: [{ handle: SHAMPOO, quantity: 1 }] } }),
    ]) {
      expect(response.status()).toBe(503);
      expect(await response.json()).toMatchObject({ error: "store_not_open" });
    }
  });

  test("sign-in refuses other sites, and every key after repeated wrong ones", async ({ request, baseURL }) => {
    const attempt = (key: string, origin?: string) =>
      request.post("/api/preview", {
        form: { key },
        headers: { "x-forwarded-for": "203.0.113.50", ...(origin ? { origin } : {}) },
        maxRedirects: 0,
      });
    for (const origin of [undefined, "https://evil.example"]) {
      const response = await attempt(PREVIEW_KEY, origin);
      expect(response.status()).toBe(403);
      expect(response.headers()["set-cookie"]).toBeUndefined();
    }
    for (let i = 0; i < 10; i++) expect((await attempt("wrong", baseURL)).headers().location).toBe("/preview?error=1");
    const limited = await attempt(PREVIEW_KEY, baseURL);
    expect(limited.headers().location).toBe("/preview?error=limit");
    expect(limited.headers()["set-cookie"]).toBeUndefined();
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
      await expect(page.getByRole("heading", { name: "This form creates a real order" })).toBeVisible();
      await expect(page.getByTestId("checkout-total")).toHaveText("₱2,598.00");
      await expect(page.getByTestId("checkout-delivery")).toHaveText("Included");
      await expect(page.getByTestId("place-order")).toHaveText("Place COD order");
      await expect(page.getByTestId("place-order")).toBeEnabled();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText(/sample|PayMongo|pay online|\btest\b|DO NOT FULFILL|made-up/i);
      await noOverflow(page, `checkout at ${width}`);
      await page.screenshot({ path: `test-results/preview-checkout-${width}.png`, fullPage: true });
    });
  }

  test("sends the details as typed, once, as an owner order", async ({ page }) => {
    await signIn(page);
    // Answered here, so nothing reaches the server.
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/checkout/orders", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { ok: true, reference: "AD-L-ABCDEFGH", token: "x", paymentMethod: "cod", next: "status" } });
    });
    await page.route("**/api/checkout/status?*", (route) =>
      route.fulfill({
        json: {
          ok: true, reference: "AD-L-ABCDEFGH", mode: "live", paymentMethod: "cod", paymentStatus: "cod_pending", fulfillmentStatus: "awaiting_confirmation",
          items: [], subtotalMinor: 259800, shippingMinor: 0, totalMinor: 259800, storeNotified: true,
        },
      }),
    );
    await page.goto(`/checkout?buy=${SHAMPOO}&qty=2`);
    const { customer } = order("Maria Santos");
    const fields = { ...customer, ...customer.address, phone: "09171234567", notes: "Blue gate", postalCode: "1100" };
    for (const name of ["fullName", "phone", "email", "line1", "barangay", "city", "province", "postalCode", "notes"] as const) {
      await page.locator(`#checkout-${name}`).fill(fields[name]);
    }
    await page.getByTestId("place-order").dblclick();
    await expect(page.getByTestId("order-result")).toContainText("AD-L-ABCDEFGH");
    await expect(page.getByTestId("order-result")).toContainText("Unpaid: pay on delivery");
    await expect(page.getByTestId("order-result")).not.toContainText(/test/i);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      mode: "owner", paymentMethod: "cod", expectedTotalMinor: 259800,
      customer: { fullName: "Maria Santos", phone: "09171234567", email: customer.email, address: { city: "Example", notes: "Blue gate" } },
    });
  });

  test("refuses tampered owner orders and other kinds at the API", async ({ page }) => {
    await signIn(page);
    const tampered = { ...order("Maria Santos"), mode: "owner" };
    for (const data of [{ ...tampered, expectedTotalMinor: 1 }, { ...tampered, paymentMethod: "online" }, { ...tampered, mode: "test" }, { ...tampered, mode: "live" }, { ...tampered, mode: "preview" }]) {
      const response = await page.request.post("/api/checkout/orders", { data });
      expect(response.ok()).toBe(false);
    }
    // The test checkout does not exist while the backend takes real orders.
    expect((await page.request.get("/checkout/test")).status()).toBe(404);
  });
});
