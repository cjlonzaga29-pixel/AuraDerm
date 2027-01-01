import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { publicCheckoutStatus, resolveCheckoutConfig } from "@/lib/server/config";
import { orderAccess } from "@/lib/server/storefront";
import { pageVisitor } from "@/lib/server/visitor";

export const metadata: Metadata = {
  title: "Test checkout · AuraDerm Botanicals",
  robots: { index: false, follow: false },
};

// Test orders only, clearly marked. Exists only while CHECKOUT_MODE=test.
export default async function Page(props: PageProps<"/checkout/test">) {
  const searchParams = await props.searchParams;
  const config = resolveCheckoutConfig();
  const status = publicCheckoutStatus(config, "test", orderAccess(config, await pageVisitor()));
  if (!status.open) notFound();
  return <CheckoutPage status={status} searchParams={searchParams} />;
}
