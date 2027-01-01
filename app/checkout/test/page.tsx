import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { publicCheckoutStatus, resolveCheckoutConfig } from "@/lib/server/config";

export const metadata: Metadata = {
  title: "Test checkout · AuraDerm Botanicals",
  robots: { index: false, follow: false },
};

// Test orders only, clearly marked. Exists only while CHECKOUT_MODE=test.
export default async function Page(props: PageProps<"/checkout/test">) {
  const searchParams = await props.searchParams;
  const status = publicCheckoutStatus(resolveCheckoutConfig(), "test");
  if (!status.open) notFound();
  return <CheckoutPage status={status} searchParams={searchParams} />;
}
