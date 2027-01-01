import { formatMoney } from "@/lib/money";
import type { PriceState } from "@/lib/catalog";

// The price is what the customer pays: delivery is included in it.
export function PriceTag({ price, size = "sm" }: { price: PriceState; size?: "sm" | "lg" }) {
  if (price.kind === "unavailable") {
    const unavailableClass = size === "lg" ? "text-xl text-cream" : "text-sm text-sage-muted";
    return <p className={`font-sans ${unavailableClass}`}>Price coming soon</p>;
  }

  return (
    <div className="flex flex-col gap-1 font-sans">
      <p
        className={`text-cream ${size === "lg" ? "text-3xl font-medium tracking-tight" : "text-base"}`}
        data-testid="price"
      >
        {formatMoney(price.priceMinor)}
      </p>
      <p className="text-sm text-sage-muted">Delivery included</p>
    </div>
  );
}
