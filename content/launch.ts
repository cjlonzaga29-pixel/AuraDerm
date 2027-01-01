import type { DeliveryTerms } from "@/lib/checkout/delivery";

/** One part of a policy: an optional subheading and its paragraphs. */
export type PolicySection = { title?: string; paragraphs: string[] };

/**
 * Owner-confirmed terms for real cash-on-delivery (COD) orders. An entry
 * is null until the owner confirms it; nothing here may be guessed. Public
 * ordering stays closed while any entry is null or any product lacks a confirmed
 * `priceMinor` in content/site.ts (see launchBlockers in lib/checkout/launch.ts),
 * whatever the environment says.
 */
export type LaunchTerms = {
  /** Delivery is part of the product price; `areas` says where it is offered. */
  delivery: DeliveryTerms;
  /** The delivery policy, in order; shown on /terms. */
  deliveryTerms: PolicySection[] | null;
  /** The returns and refunds policy, in order; shown on /terms. */
  returnsTerms: PolicySection[] | null;
  /** How customers reach the store about an order or their information. */
  contact: { label: string; href: string } | null;
};

export const launchTerms: LaunchTerms = {
  // Confirmed (P4-P38): included in the displayed price, no fee added.
  // Areas: nationwide through J&T Express, subject to courier serviceability.
  delivery: { included: true, areas: "all" },
  // The owner's delivery policy, word for word.
  deliveryTerms: [
    {
      paragraphs: [
        "We deliver across the Philippines through J&T Express, subject to courier serviceability.",
        "Delivery is included in the displayed product price. No additional delivery charge is added at checkout.",
      ],
    },
    {
      title: "Payment",
      paragraphs: [
        "All orders are Cash on Delivery. Pay the total shown in your order confirmation when your parcel is delivered.",
      ],
    },
    {
      title: "Processing",
      paragraphs: [
        // OWNER REVIEW (proposed commitment): 1–2 business days to prepare an order.
        "We aim to prepare confirmed orders within 1–2 business days. Processing may take longer during holidays, promotions or unexpected disruptions. We will inform you if your order requires additional time.",
      ],
    },
    {
      title: "Estimated delivery",
      paragraphs: [
        // OWNER REVIEW (proposed estimate): 3–10 business days after dispatch.
        "Please allow approximately 3–10 business days after dispatch. This is an estimate, not a guaranteed delivery date.",
        "Remote and island destinations, severe weather, transport disruptions and peak periods may require additional time.",
      ],
    },
    {
      title: "Tracking",
      paragraphs: [
        "Once dispatched, your parcel can be tracked using its J&T tracking number. Please contact AuraDerm if tracking shows a problem or your parcel has not arrived within the estimated period.",
      ],
    },
    {
      title: "Unsuccessful delivery",
      paragraphs: [
        "Provide a complete address and an active mobile number, and ensure someone is available to receive and pay for the parcel.",
        "If delivery is unsuccessful, contact us so we can coordinate with J&T. Redelivery depends on courier availability. Any proposed additional redelivery charge will be explained and agreed with you beforehand.",
      ],
    },
    {
      title: "Cancellations",
      paragraphs: [
        "Request cancellation as soon as possible before dispatch. Once the parcel is with the courier, contact us for assistance. Your rights concerning damaged, defective or incorrect goods remain unaffected.",
      ],
    },
  ],
  // The owner's returns and refunds policy, word for word. Lines marked OWNER
  // REVIEW here and above are proposed commitments to check before ordering opens.
  returnsTerms: [
    {
      paragraphs: ["We want you to receive the correct AuraDerm products in good condition."],
    },
    {
      title: "Damaged, defective or incorrect products",
      paragraphs: [
        "Contact us if your order arrives damaged, leaking, defective, expired, incorrect or with missing items.",
        // OWNER REVIEW (proposed): 7-day preferred reporting period, not a cut-off.
        "Please report visible delivery problems as soon as possible, preferably within 7 days of receipt, so we can investigate promptly. This requested reporting period does not limit rights relating to hidden defects or other rights under Philippine law.",
      ],
    },
    {
      title: "What to provide",
      paragraphs: [
        "Send your order number, a description of the issue and clear photos, if available. Keep the product, packaging and shipping label where possible.",
        "An unboxing video may help, but it is not a mandatory condition for requesting assistance, replacement or refund.",
      ],
    },
    {
      title: "Resolution",
      paragraphs: [
        "Depending on the issue and your applicable rights, we will arrange an appropriate replacement, refund or other remedy.",
        // OWNER REVIEW (proposed commitment): AuraDerm pays return shipping on accepted claims.
        "For an accepted claim involving defective, damaged or incorrect goods, AuraDerm will cover necessary return shipping. Contact us for return instructions before sending an item back.",
      ],
    },
    {
      title: "Opened products",
      paragraphs: [
        "Opening a product does not automatically disqualify a genuine defect claim. For hygiene reasons, we do not accept change-of-mind returns of opened or used personal-care products.",
      ],
    },
    {
      title: "Change of mind",
      paragraphs: [
        "We do not offer returns or exchanges solely because of a change of mind, a preference for a different scent or texture, or ordering the wrong item, when the product supplied is correct and free from defects.",
      ],
    },
    {
      title: "Refunds for COD purchases",
      paragraphs: [
        "Approved refunds will be returned through a mutually agreed bank transfer or e-wallet method. We will not require store credit instead of a refund where a monetary refund is due.",
        // OWNER REVIEW (proposed commitment): refunds issued within 5–7 business days.
        "We aim to issue approved refunds within 5–7 business days after completing the necessary verification and receiving any reasonably required return. Your bank or e-wallet may take additional time to credit the funds.",
      ],
    },
    {
      title: "Product reactions",
      paragraphs: [
        "Stop using the product if irritation occurs and contact us with the details. We will review the concern. This does not exclude remedies where the product is defective, unsafe or otherwise fails applicable requirements.",
      ],
    },
    {
      title: "Consumer rights",
      paragraphs: ["This policy does not limit your rights under applicable Philippine consumer-protection laws."],
    },
  ],
  contact: null,
};
