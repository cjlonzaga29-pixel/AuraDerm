import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { FooterGate } from "@/components/site/FooterGate";
import { CartSheet } from "@/components/store/CartSheet";

// Everything in this group is closed to the public until launch (proxy.ts).
export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FooterGate>
        <Footer />
      </FooterGate>
      <CartSheet />
    </>
  );
}
