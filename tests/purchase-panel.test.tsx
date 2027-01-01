import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PurchasePanel } from "@/components/shop/PurchasePanel";
import { CartProvider } from "@/context/CartContext";
import { StorefrontProvider } from "@/context/StorefrontContext";
import { getShopProduct, toShopProduct } from "@/lib/catalog";
import { site } from "@/content/site";
import type { ShopProduct } from "@/lib/catalog";

// Static rendering has no App Router mounted.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const render = (product: ShopProduct, comingSoon = false) =>
  renderToStaticMarkup(
    <CartProvider>
      <StorefrontProvider comingSoon={comingSoon}>
        <PurchasePanel name={product.name} price={product.price} cartProduct={product.cartProduct} />
      </StorefrontProvider>
    </CartProvider>,
  );

describe("PurchasePanel", () => {
  it("offers quantity, Add to bag and Buy now with delivery included in the price", () => {
    const html = render(getShopProduct("hair-fall-defense-scalp-vitamin-serum")!);
    expect(html).toContain("₱1,299.00");
    expect(html).not.toContain("Sample price");
    expect(html).toContain("Add to bag");
    expect(html).toContain("Buy now");
    expect(html).toContain('aria-label="Quantity"');
    expect(html).not.toContain("Price coming soon");
    expect(html).not.toMatch(/place order|pay now/i);
    // The sticky bar only appears once the main controls scroll away.
    expect(html).not.toContain("sticky-purchase-bar");
  });

  it("while Coming Soon, keeps the confirmed price but has no buy controls", () => {
    const html = render(getShopProduct("hair-fall-defense-scalp-vitamin-serum")!, true);
    expect(html).toContain("₱1,299.00");
    expect(html).toContain("Coming soon");
    expect(html).toContain("not available to order yet");
    expect(html).not.toMatch(/<button|Add to bag|Buy now|aria-label="Quantity"/);
  });

  it("keeps the unpriced fallback with no buy controls", () => {
    const html = render(toShopProduct({ ...site.products[0], priceMinor: null }));
    expect(html).toContain("Price coming soon");
    expect(html).toContain("Purchasing will be available once pricing is confirmed.");
    expect(html).not.toContain("Add to bag");
    expect(html).not.toContain("Buy now");
    expect(html).not.toContain('aria-label="Quantity"');
    expect(html).not.toContain("Sample price");
  });
});
