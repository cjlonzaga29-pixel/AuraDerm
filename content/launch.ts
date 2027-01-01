import type { DeliveryTerms } from "@/lib/checkout/delivery";

/**
 * Owner-confirmed terms for real cash-on-delivery (COD) orders. An entry
 * is null until the owner confirms it; nothing here may be guessed. Public
 * ordering stays closed while any entry is null or any product lacks a confirmed
 * `priceMinor` in content/site.ts (see launchBlockers in lib/checkout/launch.ts),
 * whatever the environment says.
 */
export type LaunchTerms = {
  /** Delivery is part of the product price; `areas` says where it is offered. */
  delivery: DeliveryTerms;
  /** Delivery terms, one paragraph each; shown on /terms. */
  deliveryTerms: string[] | null;
  /** Returns and refunds terms, one paragraph each; shown on /terms. */
  returnsTerms: string[] | null;
  /** How customers reach the store about an order or their information. */
  contact: { label: string; href: string } | null;
};

export const launchTerms: LaunchTerms = {
  // Confirmed (P4-P38): included in the displayed price, no fee added.
  // Served areas are still to be confirmed.
  delivery: { included: true, areas: null },
  deliveryTerms: null,
  returnsTerms: null,
  contact: null,
};
