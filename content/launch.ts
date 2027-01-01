import type { DeliveryRule } from "@/lib/checkout/delivery";

/**
 * Owner-confirmed terms for real cash-on-delivery (COD) orders. Everything is
 * null until the owner confirms it; nothing here may be guessed. Real ordering
 * stays closed while any entry is null or any product lacks a confirmed
 * `priceMinor` in content/site.ts (see launchBlockers in lib/checkout/launch.ts),
 * whatever the environment says.
 */
export type LaunchTerms = {
  /** Delivery fee per area, and which areas are served. */
  delivery: DeliveryRule | null;
  /** Delivery terms, one paragraph each; shown on /terms. */
  deliveryTerms: string[] | null;
  /** Returns and refunds terms, one paragraph each; shown on /terms. */
  returnsTerms: string[] | null;
  /** How customers reach the store about an order or their information. */
  contact: { label: string; href: string } | null;
};

export const launchTerms: LaunchTerms = {
  delivery: null,
  deliveryTerms: null,
  returnsTerms: null,
  contact: null,
};
