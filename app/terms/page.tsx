import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/site/LegalPage";
import { launchTerms, type PolicySection } from "@/content/launch";
import { resolveCheckoutConfig } from "@/lib/server/config";
import { publicCheckoutMode, storefrontOpen } from "@/lib/server/storefront";

export const metadata: Metadata = {
  title: "Terms & Conditions · AuraDerm Botanicals",
};

// A policy's text comes only from content/launch.ts; none is invented here.
function Policy({ sections, live }: { sections: PolicySection[] | null; live: boolean }) {
  return (
    <>
      {live ? null : (
        <p>
          <strong>These policies apply to orders placed once ordering opens.</strong>
        </p>
      )}
      {sections ? (
        sections.map(({ title, paragraphs }) => (
          <div key={title ?? "overview"} className="flex flex-col gap-2">
            {title ? <h3 className="font-sans text-base font-medium text-cream">{title}</h3> : null}
            {paragraphs.map((text) => <p key={text}>{text}</p>)}
          </div>
        ))
      ) : (
        <p>This policy will be published here before the store accepts real orders.</p>
      )}
    </>
  );
}

// Follows the checkout mode (lib/server/config). Until real cash-on-delivery
// orders open, these are preview terms. The delivery and returns policies are
// always readable, marked as applying once ordering opens until it does.
export default function TermsPage() {
  const mode = publicCheckoutMode(resolveCheckoutConfig());
  const storeOpen = storefrontOpen();
  const live = mode === "live";
  const { deliveryTerms, returnsTerms, contact } = launchTerms;

  return (
    <LegalPage
      title="Terms & Conditions"
      draftNotice={
        live ? undefined : (
          <>
            <strong className="font-medium text-gold">Preview terms.</strong> The store is not
            taking orders yet. The delivery and returns policies below can be read now and will be
            reviewed before the store accepts real orders.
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
            : storeOpen
              ? "You can browse products, read product information and try the bag, but the store is not yet selling products."
              : "The store is coming soon: you can browse products and read product information, but products cannot be ordered yet."}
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

      <LegalSection id="packaging-and-prices" title="Illustrative packaging and prices">
        <ul>
          <li>
            Product images show <strong>illustrative packaging</strong>. They are design visuals, not
            photographs of the final products, and the final packaging may differ.
          </li>
          <li>
            Prices shown in the shop are in Philippine pesos and <strong>include delivery</strong>. No
            delivery fee is added at checkout.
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
      </LegalSection>

      <LegalSection id="delivery" title="Delivery Policy">
        <Policy sections={deliveryTerms} live={live} />
      </LegalSection>

      <LegalSection id="returns" title="Returns & Refunds Policy">
        <Policy sections={returnsTerms} live={live} />
      </LegalSection>

      <LegalSection id="contact" title="Contact">
        {contact ? (
          <p>
            For questions about an order, contact us at <a href={contact.href}>{contact.label}</a>.
          </p>
        ) : (
          <p>
            Store contact details have not been published yet. They will be added here before the store
            accepts real orders.
          </p>
        )}
      </LegalSection>

      {live ? null : (
        <LegalSection id="future-orders" title="Future orders">
          <p>
            When the store opens, orders will be paid by cash on delivery and will be subject to the
            prices, which include delivery, and the store policies shown at that time. They will not take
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
