import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { FooterGate } from "@/components/site/FooterGate";
import { CartSheet } from "@/components/store/CartSheet";
import { StorefrontProvider } from "@/context/StorefrontContext";
import { productsComingSoon } from "@/lib/server/visitor";

// Until launch the public can browse these pages with products marked Coming
// Soon; checkout stays closed (proxy.ts). Reading the visitor here makes the
// group render per request, so the state always matches the running gate.
export default async function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <StorefrontProvider comingSoon={await productsComingSoon()}>
      {children}
      <FooterGate>
        <Footer />
      </FooterGate>
      <CartSheet />
    </StorefrontProvider>
  );
}
