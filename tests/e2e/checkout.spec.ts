import { expect, test } from "@playwright/test";

// The e2e server runs with no checkout configuration (no database, PayMongo
// or Google credentials), so these tests cover the honest unavailable state
// and the server's input guards. Sandbox payment flows are not exercised here.

const SERUM = "hair-fall-defense-scalp-vitamin-serum";
const SHAMPOO = "hair-fall-defense-shampoo";
const SCALP_BALANCE = "scalp-balance-daily-shampoo";
const CONDITIONER = "hair-fall-defense-conditioner";

test.describe("product gallery", () => {
  test("Hair Fall Defense Conditioner: eight images in order, image 1 main; enlarge dialog keeps the square ratio and returns focus", async ({ page }) => {
    const srcs = Array.from({ length: 8 }, (_, i) => `/images/products/${CONDITIONER}-0${i + 1}.webp`);
    await page.goto(`/shop/${CONDITIONER}`);
    const gallery = page.getByTestId("product-gallery");
    const main = gallery.getByTestId("product-image").locator("img");
    await expect(main).toHaveAttribute("src", srcs[0]);
    const thumbs = gallery.getByRole("group", { name: /images$/ }).getByRole("button");
    const thumbImgs = thumbs.locator("img");
    expect(await thumbImgs.evaluateAll((els) => els.map((el) => el.getAttribute("src")))).toEqual(srcs);
    for (const img of await thumbImgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1254, 1254]);
    }
    for (const i of [4, 7, 0]) {
      await thumbs.nth(i).click();
      await expect(main).toHaveAttribute("src", srcs[i]);
      await expect(thumbs.nth(i)).toHaveAttribute("aria-pressed", "true");
    }

    const enlarge = gallery.getByRole("button", { name: /^Enlarge image/ });
    await enlarge.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: /Hair Fall Defense Conditioner/ });
    await expect(dialog).toBeVisible();
    const img = dialog.locator("img");
    await expect(img).toHaveAttribute("src", srcs[0]);
    await expect(img).toHaveCSS("object-fit", "contain");
    await expect(dialog.getByText("Illustrative packaging", { exact: true })).toHaveCount(0);
    const box = (await img.boundingBox())!;
    expect(Math.abs(box.width / box.height - 1)).toBeLessThan(0.02);
    const viewport = page.viewportSize()!;
    expect(box.height).toBeLessThanOrEqual(viewport.height);
    expect(box.width).toBeLessThanOrEqual(viewport.width);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(enlarge).toBeFocused();
  });

  test("Hair Fall Defense Shampoo: eight images in order, image 1 main, thumbnails select", async ({ page }) => {
    const srcs = Array.from({ length: 8 }, (_, i) => `/images/products/${SHAMPOO}-0${i + 1}.webp`);
    await page.goto(`/shop/${SHAMPOO}`);
    const gallery = page.getByTestId("product-gallery");
    const main = gallery.getByTestId("product-image").locator("img");
    await expect(main).toHaveAttribute("src", srcs[0]);
    const thumbs = gallery.getByRole("group", { name: /images$/ }).getByRole("button");
    const thumbImgs = thumbs.locator("img");
    expect(await thumbImgs.evaluateAll((els) => els.map((el) => el.getAttribute("src")))).toEqual(srcs);
    for (const img of await thumbImgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1254, 1254]);
    }
    for (const i of [4, 7, 0]) {
      await thumbs.nth(i).click();
      await expect(main).toHaveAttribute("src", srcs[i]);
      await expect(thumbs.nth(i)).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("Scalp Balance Daily Shampoo: eight images in order, image 1 main, thumbnails select", async ({ page }) => {
    const srcs = Array.from({ length: 8 }, (_, i) => `/images/products/${SCALP_BALANCE}-0${i + 1}.webp`);
    await page.goto(`/shop/${SCALP_BALANCE}`);
    const gallery = page.getByTestId("product-gallery");
    const main = gallery.getByTestId("product-image").locator("img");
    await expect(main).toHaveAttribute("src", srcs[0]);
    const thumbs = gallery.getByRole("group", { name: /images$/ }).getByRole("button");
    const thumbImgs = thumbs.locator("img");
    expect(await thumbImgs.evaluateAll((els) => els.map((el) => el.getAttribute("src")))).toEqual(srcs);
    for (const img of await thumbImgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1254, 1254]);
    }
    for (const i of [4, 7, 0]) {
      await thumbs.nth(i).click();
      await expect(main).toHaveAttribute("src", srcs[i]);
      await expect(thumbs.nth(i)).toHaveAttribute("aria-pressed", "true");
    }
  });

  test("Follivance serum: eight images in order, thumbnails, previous/next and keyboard dialog", async ({ page }) => {
    const srcs = Array.from(
      { length: 8 },
      (_, i) => `/images/products/follivance-hair-density-serum-0${i + 1}.webp`,
    );
    await page.goto(`/shop/${SERUM}`);
    const gallery = page.getByTestId("product-gallery");
    const main = gallery.getByTestId("product-image").locator("img");
    await expect(main).toHaveAttribute("src", srcs[0]);
    await expect(main).toHaveCSS("object-fit", "contain");

    const thumbs = gallery.getByRole("group", { name: /images$/ }).getByRole("button");
    await expect(thumbs).toHaveCount(8);
    const thumbImgs = thumbs.locator("img");
    expect(await thumbImgs.evaluateAll((els) => els.map((el) => el.getAttribute("src")))).toEqual(srcs);
    // Every view loads (no 404), at its native square size.
    for (const img of await thumbImgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveJSProperty("complete", true);
      expect(await img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1254, 1254]);
    }

    // Thumbnails select their own image and show the selection.
    for (const i of [2, 7, 0]) {
      await thumbs.nth(i).click();
      await expect(main).toHaveAttribute("src", srcs[i]);
      await expect(thumbs.nth(i)).toHaveAttribute("aria-pressed", "true");
      await expect(gallery.locator('[aria-pressed="true"]')).toHaveCount(1);
    }

    // Previous/next wrap around the eight views.
    await gallery.getByRole("button", { name: "Previous image" }).click();
    await expect(main).toHaveAttribute("src", srcs[7]);
    await gallery.getByRole("button", { name: "Next image" }).click();
    await expect(main).toHaveAttribute("src", srcs[0]);
    await gallery.getByRole("button", { name: "Next image" }).click();
    await expect(main).toHaveAttribute("src", srcs[1]);

    // Dialog: arrow keys step through the views; Escape returns focus.
    const enlarge = gallery.getByRole("button", { name: /^Enlarge image/ });
    await enlarge.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: /Scalp Vitamin Serum/ });
    await expect(dialog).toBeVisible();
    const zoomed = dialog.locator("img");
    await expect(zoomed).toHaveAttribute("src", srcs[1]);
    await expect(dialog.getByText("Styled · Image 2 of 8", { exact: true })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(zoomed).toHaveAttribute("src", srcs[2]);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(zoomed).toHaveAttribute("src", srcs[0]);
    await expect(zoomed).toHaveCSS("object-fit", "contain");
    const box = (await zoomed.boundingBox())!;
    expect(Math.abs(box.width / box.height - 1)).toBeLessThan(0.02);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(enlarge).toBeFocused();
    await expect(main).toHaveAttribute("src", srcs[0]);
  });
});

test.describe("buy now", () => {
  test("checks out only this product and quantity, leaving the bag untouched", async ({ page }) => {
    await page.goto(`/shop/${SHAMPOO}`);
    await page.getByRole("button", { name: "Add to bag" }).click();
    await page.keyboard.press("Escape");
    const before = await page.evaluate(() => localStorage.getItem("auraderm_cart_v2"));

    await page.goto(`/shop/${SERUM}`);
    await page.getByRole("button", { name: /Increase quantity of/ }).click();
    await page.getByRole("button", { name: "Buy now" }).click();
    await expect(page).toHaveURL(new RegExp(`/checkout\\?buy=${SERUM}&qty=2$`));

    const summary = page.getByTestId("order-summary");
    await expect(summary).toContainText("Hair Fall Defense Scalp Vitamin Serum");
    await expect(summary).not.toContainText("Hair Fall Defense Shampoo");
    await expect(page.getByTestId("checkout-subtotal")).toHaveText("₱2,598.00");
    expect(await page.evaluate(() => localStorage.getItem("auraderm_cart_v2"))).toBe(before);
  });
});

test.describe("checkout without configuration", () => {
  test("bag checkout shows server totals, delivery not configured, and cannot submit", async ({ page }, testInfo) => {
    await page.goto(`/shop/${SHAMPOO}`);
    await page.getByRole("button", { name: /Increase quantity of/ }).click();
    await page.getByRole("button", { name: "Add to bag" }).click();
    await page.keyboard.press("Escape");
    await page.goto(`/shop/${SERUM}`);
    await page.getByRole("button", { name: "Add to bag" }).click();
    await page.getByRole("dialog", { name: "Your Bag" }).getByRole("link", { name: "Go to checkout" }).click();

    await expect(page).toHaveURL(/\/checkout$/);
    // One status banner, before the form, says orders cannot be submitted.
    const banner = page.locator("#checkout-status");
    await expect(banner.getByRole("heading", { name: "Ordering is not open yet" })).toBeVisible();
    await expect(banner).toContainText("nothing you enter is sent or saved");
    await expect(banner).toContainText("The delivery fee is not confirmed yet");
    await expect(page.getByTestId("checkout-subtotal")).toHaveText("₱3,897.00");
    await expect(page.getByTestId("checkout-total")).toHaveText("₱3,897.00");
    await expect(page.getByTestId("checkout-delivery")).toHaveText("Not confirmed yet");
    await expect(page.locator("main")).not.toContainText(/\bFree\b/);

    // Every order line shows its catalog image, loaded and contained.
    const thumbs = page.getByTestId("order-line").locator("img");
    await expect(thumbs).toHaveCount(2);
    for (const img of await thumbs.all()) {
      await expect(img).toHaveJSProperty("complete", true);
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(img).toHaveCSS("object-fit", "contain");
    }

    if (testInfo.project.name === "mobile") {
      // The summary starts collapsed behind a toggle that shows the total.
      const toggle = page.getByRole("button", { name: /Order summary/ });
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toContainText("₱3,897.00");
      await expect(page.getByTestId("order-summary")).toBeHidden();
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.getByTestId("order-summary")).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: /Order summary/ })).toBeHidden();
      await expect(page.getByTestId("order-summary")).toBeVisible();
    }
    await expect(page.getByText("Total (before delivery)").first()).toBeVisible();

    // The form stays available to preview; payment and submission do not.
    await expect(page.getByLabel("Full name")).toBeEnabled();
    await expect(page.getByLabel("Full name")).toHaveAttribute("autocomplete", "name");
    await expect(page.getByLabel("Mobile number")).toHaveAttribute("inputmode", "tel");
    await expect(page.getByText("Pay when your order is delivered.")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/PayMongo|pay online|e-wallet/i);
    await expect(page.getByTestId("place-order")).toBeDisabled();
    await expect(page.getByTestId("place-order")).toHaveText("Checkout unavailable");
    await expect(page.locator("main")).not.toContainText(/SUPABASE|PAYMONGO|GOOGLE_|COD_SHEET|script\.google|sk_test/);

    // Checkout chrome: its own header and compact footer, no marketing nav.
    await expect(page.locator("header")).toHaveCount(1);
    await expect(page.locator("footer")).toHaveCount(1);
    await expect(page.locator("header").getByRole("link", { name: "AuraDerm Botanicals home" })).toHaveAttribute("href", "/");
    await expect(page.locator("header").getByRole("link", { name: "Shop" })).toHaveCount(0);
    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    await expect(footer.getByRole("link", { name: "Terms & Conditions" })).toHaveAttribute("href", "/terms");
    await expect(footer).toContainText(`© ${new Date().getFullYear()} AuraDerm Botanicals`);
    await expect(footer.getByRole("navigation", { name: "Explore" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

    // Back to bag opens the bag over checkout; typed details survive editing it.
    await page.getByLabel("Full name").fill("Preview Name");
    await page.getByRole("button", { name: "Back to bag" }).click();
    const bag = page.getByRole("dialog", { name: "Your Bag" });
    await bag.getByRole("button", { name: /Increase quantity of Aura Derm Hair Fall Defense Scalp/ }).click();
    await bag.getByRole("link", { name: "Go to checkout" }).click();
    await expect(bag).toBeHidden();
    await expect(page.getByTestId("checkout-subtotal")).toHaveText("₱5,196.00");
    await expect(page.getByLabel("Full name")).toHaveValue("Preview Name");

    // Nothing typed is persisted, and the bag survives a reload.
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain("Preview Name");
    await page.reload();
    await expect(page.getByTestId("checkout-subtotal")).toHaveText("₱5,196.00");
    await expect(page.getByLabel("Full name")).toHaveValue("");
  });

  test("the test checkout does not exist while test mode is off", async ({ request }) => {
    expect((await request.get(`/checkout/test?buy=${SHAMPOO}&qty=1`)).status()).toBe(404);
  });

  test("other routes keep the full site footer", async ({ page }) => {
    await page.goto("/shop");
    await expect(page.locator("footer")).toHaveCount(1);
    await expect(page.locator("footer").getByRole("navigation", { name: "Explore" })).toBeVisible();
  });

  test("empty bag shows an empty state", async ({ page }) => {
    await page.goto("/checkout");
    await expect(page.getByText("Your bag is empty.")).toBeVisible();
  });

  test("result page never shows success for an unknown order", async ({ page }) => {
    await page.goto("/checkout/result?ref=AD-T-ABCDEFGH&token=x");
    // Unconfigured here, so the status service is unavailable; never a success state.
    await expect(page.getByText(/not available|temporarily unavailable|could not find/)).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/confirmed|recorded/i);
  });
});

test.describe("COD order result (status API mocked in the browser)", () => {
  test("says when the store's order list has not been updated yet, and when it has", async ({ page }) => {
    let storeNotified = false;
    await page.route("**/api/checkout/status?*", (route) =>
      route.fulfill({
        json: {
          ok: true,
          reference: "AD-T-ABCDEFGH",
          mode: "test",
          paymentMethod: "cod",
          paymentStatus: "cod_pending",
          fulfillmentStatus: "awaiting_confirmation",
          totalMinor: 259800,
          subtotalMinor: 259800,
          shippingMinor: null,
          currency: "PHP",
          storeNotified,
          items: [{ name: "Aura Derm Hair Fall Defense Shampoo", quantity: 2, unitPriceMinor: 129900, lineTotalMinor: 259800 }],
        },
      }),
    );
    await page.goto("/checkout/result?ref=AD-T-ABCDEFGH&token=t");
    const result = page.getByTestId("order-result");
    await expect(result).toHaveAttribute("data-store-notified", "false");
    await expect(result.getByRole("status")).toHaveText("Test order saved");
    await expect(result).toContainText("Awaiting confirmation");
    await expect(result).toContainText("Unpaid: pay on delivery");
    await expect(result).toContainText("2 × Aura Derm Hair Fall Defense Shampoo");
    await expect(result).toContainText("has not reached the store’s order list yet.");
    await expect(result).toContainText("please don’t order again");
    await expect(result).toContainText("Total (before delivery)");
    await expect(result).not.toContainText(/Payment confirmed|\bFree\b/);

    storeNotified = true;
    await result.getByRole("button", { name: "Check again" }).click();
    await expect(result).toHaveAttribute("data-store-notified", "true");
    await expect(result).toContainText("The store has received your order details.");
    await expect(result.getByRole("button", { name: "Check again" })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test.describe("checkout API guards", () => {
  test("quote recalculates on the server and rejects tampering", async ({ request }) => {
    const ok = await request.post("/api/checkout/quote", {
      data: { lines: [{ handle: SHAMPOO, quantity: 2 }, { handle: SERUM, quantity: 1 }] },
    });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({ subtotalMinor: 389700, shippingMinor: null, totalMinor: 389700 });

    const tampered = await request.post("/api/checkout/quote", {
      data: { lines: [{ handle: SHAMPOO, quantity: 2, priceMinor: 1 }] },
    });
    expect(tampered.status()).toBe(400);
    expect((await tampered.json()).error).toBe("client_price_rejected");

    for (const lines of [[{ handle: SHAMPOO, quantity: 0 }], [{ handle: SHAMPOO, quantity: 99 }], [{ handle: "nope", quantity: 1 }]]) {
      expect((await request.post("/api/checkout/quote", { data: { lines } })).status()).toBe(400);
    }
  });

  test("orders, status, webhook and sync endpoints refuse to act without configuration", async ({ request }) => {
    const order = await request.post("/api/checkout/orders", {
      data: { idempotencyKey: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0", mode: "test", acknowledgeTestMode: true, paymentMethod: "cod", lines: [{ handle: SHAMPOO, quantity: 1 }], expectedSubtotalMinor: 129900, customer: {} },
    });
    expect(order.status()).toBe(503);
    expect(await order.json()).toMatchObject({ ok: false, error: "checkout_unavailable" });

    expect((await request.get("/api/checkout/status?ref=AD-T-ABCDEFGH&token=x")).status()).toBe(503);
    expect((await request.post("/api/paymongo/webhook", { data: "{}", headers: { "paymongo-signature": "t=1,te=00,li=" } })).status()).toBe(503);
    expect((await request.post("/api/internal/sheet-sync")).status()).toBe(401);
  });
});

test.describe("mobile sticky purchase bar", () => {
  test("appears only after the purchase controls scroll away, reserves space and hides under the bag", async ({ page }, testInfo) => {
    await page.goto(`/shop/${SHAMPOO}`);
    const bar = page.getByTestId("sticky-purchase-bar");
    await expect(bar).toHaveCount(0);

    if (testInfo.project.name !== "mobile") {
      // Desktop keeps the purchase panel beside the gallery: no sticky bar.
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(300);
      await expect(bar).toBeHidden();
      expect(await page.evaluate(() => getComputedStyle(document.body).paddingBottom)).toBe("0px");
      return;
    }

    await page.getByRole("heading", { name: "More from the collection" }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 600);
    await expect(bar).toBeVisible();
    expect(await page.evaluate(() => document.body.dataset.stickyPurchase)).toBe("on");

    // At the very bottom the footer stays fully above the bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    const barBox = (await bar.boundingBox())!;
    const footerBox = (await page.locator("footer").last().boundingBox())!;
    expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(barBox.y + 1);

    await bar.getByRole("button", { name: "Add to bag" }).click();
    const bag = page.getByRole("dialog", { name: "Your Bag" });
    await expect(bag).toBeVisible();
    await expect(bar).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(bar).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
