import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/site/LegalPage";
import { launchTerms } from "@/content/launch";
import { resolveCheckoutConfig } from "@/lib/server/config";

export const metadata: Metadata = {
  title: "Terms & Conditions · AuraDerm Botanicals",
};

// Follows the checkout mode (lib/server/config). Until real cash-on-delivery
// orders open, these are preview terms. Delivery and returns terms come only
// from the owner-confirmed text in content/launch.ts; none are invented here.
export default function TermsPage() {
  const { mode } = resolveCheckoutConfig();
  const live = mode === "live";
  const { deliveryTerms, returnsTerms, contact } = launchTerms;

  return (
    <LegalPage
      title="Terms & Conditions"
      draftNotice={
        live ? undefined : (
          <>
            <strong className="font-medium text-gold">Preview terms.</strong> These terms cover the
            website as a design preview. Terms of sale — including delivery, returns and refunds — will be
            added and reviewed before the store accepts real orders.
          </>
        )
      }
      intro={
        <p>
          These terms apply when you use the AuraDerm Botanicals website. Please read them together with
          our <Link href="/privacy">Privacy Policy</Link>. By using the website you agree to use it as
          described here.
        </p>
      }
    >
      <LegalSection id="the-website" title="About this website">
        <p>
          This website presents the AuraDerm Botanicals hair and scalp care range.{" "}
          {live
            ? "You can browse products, read product information and order with cash on delivery."
            : "It is currently a design preview of the store: you can browse products, read product information and try the bag, but the store is not yet selling products."}
        </p>
      </LegalSection>

      <LegalSection id="product-information" title="Product information">
        <p>
          We aim to describe each product accurately, including its ingredients, directions and
          cautions. Always read the label on the product you use, and follow its directions and cautions.
          Product information on this website is general and is not medical advice; if you have a scalp
          condition or concern, speak to a qualified health professional.
        </p>
        <p>
          Net contents are not shown yet because they have not been confirmed, and product details may be
          updated.
        </p>
      </LegalSection>

      <LegalSection id="packaging-and-prices" title={live ? "Illustrative packaging and prices" : "Illustrative packaging and sample prices"}>
        <ul>
          <li>
            Product images show <strong>illustrative packaging</strong>. They are design visuals, not
            photographs of the final products, and the final packaging may differ.
          </li>
          <li>
            {live ? (
              "Prices shown in the shop are in Philippine pesos and do not include the delivery fee, which is shown with the total at checkout before you place an order."
            ) : (
              <>
                Prices shown in the shop are <strong>sample prices</strong>, used only to test the bag and
                checkout. They are not retail prices or offers to sell at that price.
              </>
            )}
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="bag-and-checkout" title="Bag and checkout">
        <p>
          The bag lets you see how an order would come together. Adding products to it does not reserve
          stock or create an order.
        </p>
        {live ? (
          <>
            <p>
              Payment is <strong>cash on delivery</strong>: you pay the total shown at checkout when your
              order is delivered. Online payment is not available.
            </p>
            <p>
              After you place an order you get an order reference. The order then waits for the store to
              confirm it. Please give a mobile number and address where you can be reached.
            </p>
          </>
        ) : mode === "test" ? (
          <p>
            Real orders are not open yet. A separate <strong>test checkout</strong> is switched on for trying
            out the ordering process. Test orders are not purchases: nothing is delivered and nothing is
            charged.
          </p>
        ) : (
          <p>
            <strong>Checkout is switched off</strong>, so orders cannot be placed and no payment can be
            made on this website.
          </p>
        )}
        {live ? null : (
          <p>
            Delivery pricing has not been set, and no delivery, return or refund terms apply yet because no
            sales are being made.
          </p>
        )}
      </LegalSection>

      {live ? (
        <>
          <LegalSection id="delivery" title="Delivery">
            {deliveryTerms?.map((text) => <p key={text}>{text}</p>)}
          </LegalSection>
          <LegalSection id="returns" title="Returns and refunds">
            {returnsTerms?.map((text) => <p key={text}>{text}</p>)}
            <p>These terms do not take away any rights you have under consumer law.</p>
          </LegalSection>
          {contact ? (
            <LegalSection id="contact" title="Contact">
              <p>
                For questions about an order, contact us at <a href={contact.href}>{contact.label}</a>.
              </p>
            </LegalSection>
          ) : null}
        </>
      ) : (
        <LegalSection id="future-orders" title="Future orders">
          <p>
            When the store opens, orders will be paid by cash on delivery and will be subject to the
            confirmed retail prices, delivery charges and store policies shown at that time. Those terms of
            sale will be published on this website before any real order can be placed, and will not take
            away any rights you have under consumer law.
          </p>
        </LegalSection>
      )}

      <LegalSection id="intellectual-property" title="Intellectual property">
        <p>
          The AuraDerm Botanicals name, logo, product names, images, text and website design belong to
          AuraDerm Botanicals or are used with permission. You may view and share pages of this website
          for personal, non-commercial purposes, but please do not copy, modify or reuse its content or
          branding without permission.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="Acceptable use">
        <p>When using this website, please do not:</p>
        <ul>
          <li>attempt to interfere with its operation, security or checkout;</li>
          <li>submit false orders or other people&rsquo;s details;</li>
          <li>use automated tools to place orders or collect its content in bulk;</li>
          <li>use it in any unlawful way.</li>
        </ul>
      </LegalSection>

      <LegalSection id="changes" title="Changes to these terms">
        <p>
          These terms will be updated as the store develops, in particular before online payment opens.
          The date at the top of this page shows when they last changed. Changes apply from the date they
          are published here.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
