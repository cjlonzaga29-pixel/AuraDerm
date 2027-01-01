import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CheckoutForm, type PublicCheckoutStatus } from "@/components/checkout/CheckoutForm";
import { CartProvider } from "@/context/CartContext";

// Static rendering has no App Router mounted.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const CLOSED: PublicCheckoutStatus = {
  channel: "live",
  open: false,
  preview: false,
  owner: false,
  testPathAvailable: false,
};
const TEST: PublicCheckoutStatus = { ...CLOSED, channel: "test", open: true };
const LIVE: PublicCheckoutStatus = { ...CLOSED, open: true };
const PREVIEW: PublicCheckoutStatus = { ...LIVE, preview: true };
const OWNER: PublicCheckoutStatus = { ...LIVE, owner: true };

// Buy now renders the form on the server (the bag is not needed for it).
const render = (status: PublicCheckoutStatus) =>
  renderToStaticMarkup(
    <CartProvider>
      <CheckoutForm status={status} buyNow={{ handle: "hair-fall-defense-shampoo", quantity: 1 }} />
    </CartProvider>,
  );

describe("CheckoutForm states", () => {
  it("every state offers cash on delivery only, with no method to choose", () => {
    for (const status of [CLOSED, TEST, LIVE, PREVIEW, OWNER]) {
      const html = render(status);
      expect(html).toContain("Cash on delivery");
      expect(html).toContain("Pay when your order is delivered.");
      expect(html).not.toMatch(/PayMongo|online|card|e-wallet|QR Ph|type="radio"|role="radio/i);
      expect(html).not.toMatch(/\bFree\b/);
    }
  });

  it("closed: one banner before the form, fields previewable, submission disabled", () => {
    const html = render(CLOSED);
    expect(html.indexOf("Ordering is not open yet")).toBeLessThan(html.indexOf("<form"));
    expect(html).toContain("nothing you enter is sent or saved");
    expect(html).not.toMatch(/delivery fee/i);
    expect(html).not.toContain("/checkout/test");
    // Fields are live for preview: the fieldset is only disabled while submitting.
    expect(html).not.toMatch(/<fieldset[^>]*disabled/);
    expect(html).toContain("Checkout unavailable");
    expect(html).toMatch(/<button[^>]*disabled[^>]*data-testid="place-order"/);
    expect(html).not.toContain('id="checkout-ack"');
  });

  it("closed with the test path on: links to it with the same item", () => {
    expect(render({ ...CLOSED, testPathAvailable: true })).toContain(
      'href="/checkout/test?buy=hair-fall-defense-shampoo&amp;qty=1"',
    );
  });

  it("test path: marked as a test and requires the acknowledgement", () => {
    const html = render(TEST);
    expect(html).toContain("Test checkout: not a real order");
    expect(html).toContain('id="checkout-ack"');
    expect(html).toContain("Tick the test-order confirmation to continue.");
    expect(html).toContain("Place test COD order");
    expect(html).toContain("Calculating your total…");
  });

  it("live: no test wording or acknowledgement, and the button places a COD order", () => {
    const html = render(LIVE);
    expect(html).toContain("Place COD order");
    expect(html).not.toMatch(/\btest\b|sample|preview|not open/i);
    expect(html).not.toContain('id="checkout-ack"');
    expect(html).not.toContain('id="checkout-status"');
  });

  it("owner orders: says the order is real, with no test wording or acknowledgement", () => {
    const html = render(OWNER);
    expect(html.indexOf("This form creates a real order")).toBeLessThan(html.indexOf("<form"));
    expect(html).toContain("Place COD order");
    expect(html).toContain("Delivery is included in the price.");
    expect(html).not.toMatch(/\btest\b|DO NOT FULFILL|made-up|sample|preview/i);
    expect(html).not.toContain('id="checkout-ack"');
    for (const name of ["fullName", "phone", "email", "line1", "barangay", "city", "province", "postalCode", "notes"]) {
      expect(html).toContain(`name="${name}"`);
    }
  });

  it("owner preview: the real form, with a banner saying its orders are tests", () => {
    const html = render(PREVIEW);
    expect(html).toContain("Owner preview: closed to the public");
    expect(html).toContain("test orders, not for delivery");
    expect(html).toContain("TEST — DO NOT FULFILL");
    expect(html).toContain("Place test COD order");
    expect(html).not.toContain('id="checkout-ack"');
  });
});
