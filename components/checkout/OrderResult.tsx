"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";

type Status = {
  reference: string;
  mode: "test" | "live";
  paymentMethod: "online" | "cod";
  paymentStatus: string;
  fulfillmentStatus: string;
  /** null when the items could not be read just now; the order itself stands. */
  items: { name: string; quantity: number; lineTotalMinor: number }[] | null;
  subtotalMinor: number;
  totalMinor: number;
  shippingMinor: number | null;
  storeNotified: boolean | null;
};

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; status: Status };

// Shows what the server says about one order. "Paid" appears only when the
// server recorded a verified payment; a redirect from PayMongo alone shows a
// pending state.
export function OrderResult({
  reference,
  token,
  cancelled,
}: {
  reference: string | null;
  token: string | null;
  cancelled: boolean;
}) {
  const [state, setState] = useState<State>(reference && token ? { kind: "loading" } : { kind: "missing" });

  const load = useCallback(async () => {
    if (!reference || !token) return;
    setState({ kind: "loading" });
    try {
      const response = await fetch(`/api/checkout/status?${new URLSearchParams({ ref: reference, token })}`, {
        cache: "no-store",
      });
      const body = await response.json();
      if (response.status === 404) return setState({ kind: "missing" });
      if (!response.ok || !body.ok) {
        return setState({ kind: "error", message: body.message ?? "Order status is unavailable right now." });
      }
      setState({ kind: "ready", status: body as Status });
    } catch {
      setState({ kind: "error", message: "Order status could not be loaded. Check your connection and try again." });
    }
  }, [reference, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const panel = "flex flex-col gap-4 rounded-card border border-hairline bg-forest-panel p-6 font-sans text-base sm:p-8";

  if (state.kind === "loading") {
    return (
      <p role="status" className="flex items-center gap-2 font-sans text-base text-sage-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Checking your order…
      </p>
    );
  }
  if (state.kind === "missing") {
    return (
      <div className={panel}>
        <p className="text-cream">We could not find that order.</p>
        <Button variant="primary" size="cta" href="/shop" className="self-start">
          Back to the shop
        </Button>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className={panel} role="alert">
        <p className="text-cream">{state.message}</p>
        <Button variant="quiet" size="cta" onClick={() => void load()} className="self-start">
          Try again
        </Button>
      </div>
    );
  }

  const { status } = state;
  const test = status.mode === "test";
  let heading: string;
  let detail: string;
  if (status.paymentMethod === "cod") {
    heading = test ? "Test order saved" : "Thank you. Your order is saved.";
    detail =
      (status.storeNotified
        ? "The store has received your order details."
        : "Your order is saved, but it has not reached the store’s order list yet. It will be sent again automatically, so please don’t order again.") +
      (test ? " This is a test order: it will not be delivered and nothing is charged." : " Keep your order reference.");
  } else if (status.paymentStatus === "paid") {
    heading = test ? "Test payment confirmed" : "Payment confirmed";
    detail = test ? "PayMongo confirmed the test payment. No real money was charged and nothing will be shipped." : "";
  } else if (status.paymentStatus === "session_failed") {
    heading = "Payment was not started";
    detail = "Nothing was charged. You can return to checkout and try again.";
  } else if (cancelled) {
    heading = "Payment cancelled";
    detail = "Nothing was charged and your bag is unchanged.";
  } else {
    heading = "Waiting for payment confirmation";
    detail =
      "We have not received confirmation from PayMongo yet. This page only shows a payment once it is verified.";
  }

  return (
    <div
      className={panel}
      data-testid="order-result"
      data-payment-status={status.paymentStatus}
      data-store-notified={status.storeNotified === null ? undefined : String(status.storeNotified)}
    >
      <h2 className="font-heading text-2xl font-medium text-cream" role="status">
        {heading}
      </h2>
      {detail ? <p className="leading-relaxed text-sage-muted">{detail}</p> : null}
      <dl className="flex flex-col gap-2">
        <Row label="Order reference" value={status.reference} strong />
        {status.paymentMethod === "cod" ? (
          <>
            <Row label="Payment" value="Cash on delivery" />
            {status.paymentStatus === "cod_pending" ? <Row label="Payment status" value="Unpaid: pay on delivery" /> : null}
            {status.fulfillmentStatus === "awaiting_confirmation" ? (
              <Row label="Order status" value="Awaiting confirmation" />
            ) : null}
          </>
        ) : null}
      </dl>
      {status.items?.length ? (
        <ul aria-label="Ordered items" className="flex flex-col gap-2 border-t border-hairline pt-4">
          {status.items.map((item) => (
            <li key={item.name} className="flex justify-between gap-4">
              <span className="text-cream">
                {item.quantity} × {item.name}
              </span>
              <span className="shrink-0 text-cream tabular-nums">{formatMoney(item.lineTotalMinor)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <dl className="flex flex-col gap-2 border-t border-hairline pt-4">
        <Row label="Subtotal" value={formatMoney(status.subtotalMinor)} />
        <Row label="Delivery" value={status.shippingMinor === null ? "Not confirmed yet" : status.shippingMinor === 0 ? "Included" : formatMoney(status.shippingMinor)} />
        <Row
          label={status.shippingMinor === null ? "Total (before delivery)" : "Total"}
          value={formatMoney(status.totalMinor)}
          strong
        />
      </dl>
      <div className="flex flex-wrap gap-3">
        {(status.paymentMethod === "online" && status.paymentStatus === "awaiting_payment" && !cancelled) ||
        (status.paymentMethod === "cod" && !status.storeNotified) ? (
          <Button variant="quiet" size="cta" onClick={() => void load()}>
            Check again
          </Button>
        ) : null}
        {status.paymentMethod === "online" && status.paymentStatus !== "paid" ? (
          <Button variant="quiet" size="cta" href="/checkout">
            Back to checkout
          </Button>
        ) : null}
        <Button variant="primary" size="cta" href="/shop">
          Continue shopping
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-sage-muted">{label}</dt>
      <dd className={`text-right text-cream tabular-nums ${strong ? "font-medium" : ""}`}>{value}</dd>
    </div>
  );
}
