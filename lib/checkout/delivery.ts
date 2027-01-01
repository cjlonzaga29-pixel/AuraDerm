// Delivery pricing. The rule itself is owner-confirmed data (content/launch.ts);
// with no rule the fee is unknown, never zero and never "free".

export type DeliveryZone = {
  name: string;
  /** Province names served at this fee, or "all" for every address. */
  provinces: string[] | "all";
  feeMinor: number;
};

export type DeliveryRule = { zones: DeliveryZone[] };

export type DeliveryQuote =
  | { kind: "unconfigured" }
  /** The fee depends on the province, which has not been given yet. */
  | { kind: "needs_province" }
  | { kind: "not_served" }
  | { kind: "priced"; feeMinor: number; zone: string };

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

/** True when the fee cannot be known before the customer gives a province. */
export function feeDependsOnProvince(rule: DeliveryRule | null): boolean {
  return rule !== null && !(rule.zones.length === 1 && rule.zones[0].provinces === "all");
}

export function quoteDelivery(rule: DeliveryRule | null, province: string | null): DeliveryQuote {
  if (!rule) return { kind: "unconfigured" };
  const name = province ? normalizeProvince(province) : "";
  if (!name && feeDependsOnProvince(rule)) return { kind: "needs_province" };
  // A named province wins over a catch-all zone, whatever their order.
  const zone =
    rule.zones.find((z) => z.provinces !== "all" && z.provinces.some((p) => normalizeProvince(p) === name)) ??
    rule.zones.find((z) => z.provinces === "all");
  return zone ? { kind: "priced", feeMinor: zone.feeMinor, zone: zone.name } : { kind: "not_served" };
}

export function isValidDeliveryRule(rule: DeliveryRule): boolean {
  return (
    rule.zones.length > 0 &&
    rule.zones.every((z) => Number.isInteger(z.feeMinor) && z.feeMinor >= 0 && (z.provinces === "all" || z.provinces.length > 0))
  );
}
