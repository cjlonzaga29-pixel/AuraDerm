// Delivery terms. Owner decision (P4-P38): delivery is included in the product
// price, so an order's delivery fee is always zero and its total is the sum of
// its items. Only the served areas vary; they are owner-confirmed data in
// content/launch.ts.

export type DeliveryTerms = {
  included: true;
  /** Province names served, "all" for every address, or null until confirmed. */
  areas: string[] | "all" | null;
};

/** What delivery adds to an order, in minor units. */
export const DELIVERY_FEE_MINOR = 0;

const METRO_MANILA = new Set(["metro manila", "metropolitan manila", "ncr", "national capital region", "manila"]);

/** Case, accents, punctuation and the usual Metro Manila names don't matter. */
export function normalizeProvince(value: string): string {
  const name = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^province of | province$/g, "")
    .trim();
  return METRO_MANILA.has(name) ? "metro manila" : name;
}

export const areasConfirmed = ({ areas }: DeliveryTerms) => areas === "all" || (areas !== null && areas.length > 0);

/** False only when the served areas are known and do not include the province. */
export function servesProvince({ areas }: DeliveryTerms, province: string): boolean {
  if (areas === "all" || areas === null) return true;
  const name = normalizeProvince(province);
  return areas.some((area) => normalizeProvince(area) === name);
}
