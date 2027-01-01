import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { publicCheckoutStatus, resolveCheckoutConfig } from "@/lib/server/config";
import { canSeeStore, orderAccess } from "@/lib/server/storefront";
import { pageVisitor } from "@/lib/server/visitor";

export const metadata: Metadata = {
  title: "Checkout · AuraDerm Botanicals",
};

// Real cash-on-delivery orders. Who may place one is decided by
// lib/server/storefront.ts (orderAccess), on top of lib/server/config.ts.
export default async function Page(props: PageProps<"/checkout">) {
  const visitor = await pageVisitor();
  if (!canSeeStore(visitor)) redirect("/");
  const config = resolveCheckoutConfig();
  return (
    <CheckoutPage
      status={publicCheckoutStatus(config, "live", orderAccess(config, visitor))}
      searchParams={await props.searchParams}
    />
  );
}
