import { describe, expect, it } from "vitest";
import {
  PREVIEW_COOKIE,
  PREVIEW_MAX_AGE_SECONDS,
  gateDecision,
  isPreviewToken,
  issuePreviewToken,
  requestVisitor,
  storefrontOpen,
} from "@/lib/server/storefront";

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
    expect(isPreviewToken(token, ENV, NOW)).toBe(true);
    expect(token).not.toContain(KEY);
    expect(isPreviewToken(token, ENV, NOW + PREVIEW_MAX_AGE_SECONDS * 1000)).toBe(false);
    expect(isPreviewToken(token, { STORE_PREVIEW_SECRET: `${KEY}-rotated` }, NOW)).toBe(false);

    for (const wrong of ["", "x", KEY.slice(1), undefined, null, 1]) expect(issuePreviewToken(wrong, ENV, NOW)).toBeNull();
    const [expires, signature] = token.split(".");
    for (const forged of [`${Number(expires) + 9999}.${signature}`, `${expires}.${"A".repeat(43)}`, "1", "true", undefined]) {
      expect(isPreviewToken(forged, ENV, NOW), forged).toBe(false);
    }
  });

  it("has no preview at all without a long enough key", () => {
    for (const secret of [undefined, "", "short"]) {
      expect(issuePreviewToken(secret ?? "", { STORE_PREVIEW_SECRET: secret }, NOW)).toBeNull();
    }
  });

  it("reads the sign-in from the cookie only, never from the query string or other headers", () => {
    const token = issuePreviewToken(KEY, ENV)!;
    const visitor = (url: string, headers: Record<string, string> = {}) => requestVisitor(new Request(url, { headers }), ENV);
    expect(visitor("https://a.test/", { cookie: `x=1; ${PREVIEW_COOKIE}=${token}` }).preview).toBe(true);
    expect(visitor(`https://a.test/?${PREVIEW_COOKIE}=${token}&preview=1`).preview).toBe(false);
    expect(visitor("https://a.test/", { cookie: `${PREVIEW_COOKIE}=1`, "x-preview": token }).preview).toBe(false);
  });
});
