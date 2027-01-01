import type { Metadata } from "next";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { publicCheckoutStatus, resolveCheckoutConfig } from "@/lib/server/config";

export const metadata: Metadata = {
  title: "Checkout · AuraDerm Botanicals",
};

// Real cash-on-delivery orders. Closed until every launch value is confirmed
// and CHECKOUT_MODE=live (lib/server/config.ts).
export default async function Page(props: PageProps<"/checkout">) {
  return (
    <CheckoutPage status={publicCheckoutStatus(resolveCheckoutConfig(), "live")} searchParams={await props.searchParams} />
  );
}
