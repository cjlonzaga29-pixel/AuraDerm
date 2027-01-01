"use client";

import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/site/Logo";
import { useCart } from "@/hooks/useCart";

// Checkout's own header: the official crest home and a way back to the bag, with
// no marketing navigation while paying. Its footer is site/SimpleFooter.

export function CheckoutHeader() {
  const { openCart } = useCart();
  return (
    <header className="border-b border-hairline">
      <div className="mx-auto flex h-16 max-w-290 items-center justify-between gap-4 px-4 sm:px-6 lg:h-20">
        <Logo />
        {/* Opens the bag sheet over the checkout, so the form keeps its state. */}
        <button
          type="button"
          onClick={openCart}
          className="inline-flex h-11 items-center gap-2 rounded-full px-3 font-sans text-base text-cream transition-colors duration-150 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to bag
        </button>
      </div>
    </header>
  );
}
