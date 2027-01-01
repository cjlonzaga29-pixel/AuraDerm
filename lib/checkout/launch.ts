import type { LaunchTerms } from "@/content/launch";
import type { ShopProduct } from "@/lib/catalog";
import { isValidDeliveryRule } from "@/lib/checkout/delivery";

/** What the owner still has to confirm before real orders can be accepted. */
export function launchBlockers(terms: LaunchTerms, products: ShopProduct[]): string[] {
  const blockers: string[] = [];
  const unpriced = products.filter((p) => p.price.kind !== "confirmed").map((p) => p.handle);
  if (products.length === 0 || unpriced.length > 0) {
    blockers.push(`Retail price not confirmed: ${unpriced.join(", ") || "no products"}.`);
  }
  if (!terms.delivery || !isValidDeliveryRule(terms.delivery)) blockers.push("Delivery fee and areas not confirmed.");
  if (!terms.deliveryTerms?.length) blockers.push("Delivery terms not confirmed.");
  if (!terms.returnsTerms?.length) blockers.push("Returns and refunds terms not confirmed.");
  if (!terms.contact) blockers.push("Store contact not confirmed.");
  return blockers;
}
