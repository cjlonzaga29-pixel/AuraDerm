import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attemptKeyFor, clearAttempt } from "@/lib/checkout/attempt";

// A Map-backed sessionStorage. Every call reads storage again, so a second
// call stands for the same tab after a refresh.
let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkout attempt key", () => {
  it("is reused for the same order, and new for a changed one or after acceptance", async () => {
    const first = await attemptKeyFor("order A, Maria, 0917");
    expect(first).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(await attemptKeyFor("order A, Maria, 0917")).toBe(first);
    expect(await attemptKeyFor("order B, Maria, 0917")).not.toBe(first);

    const again = await attemptKeyFor("order A, Maria, 0917");
    clearAttempt();
    expect(await attemptKeyFor("order A, Maria, 0917")).not.toBe(again);
  });

  it("stores no readable details, and still works without storage", async () => {
    await attemptKeyFor("order A, Maria, 0917");
    expect([...store.values()].join()).not.toMatch(/Maria|0917|order A/);
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("sessionStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(await attemptKeyFor("x")).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(() => clearAttempt()).not.toThrow();
  });
});
