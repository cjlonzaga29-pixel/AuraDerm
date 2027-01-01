import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/site/LegalPage";
import { launchTerms } from "@/content/launch";
import { resolveCheckoutConfig } from "@/lib/server/config";
import { publicCheckoutMode, storefrontOpen } from "@/lib/server/storefront";

export const metadata: Metadata = {
  title: "Privacy Policy · AuraDerm Botanicals",
};

// Every statement here describes the code as built: the bag in localStorage
// (context/CartContext), the checkout (lib/server, docs/checkout-setup.md)
// and its server-only configuration. The checkout status line comes from the
// same configuration the checkout page uses, so it cannot drift from it.
export default function PrivacyPage() {
  const config = resolveCheckoutConfig();
  const mode = publicCheckoutMode(config);
  const live = mode === "live";
  const checkoutOn = mode !== "disabled";
  // Closed to visitors, but signed-in store staff can enter real orders.
  const staffOrders = !checkoutOn && config.ownerOrders;
  const storeOpen = storefrontOpen();
  const { contact } = launchTerms;

  return (
    <LegalPage
      title="Privacy Policy"
      draftNotice={
        live ? undefined : (
          <>
            <strong className="font-medium text-gold">Preview policy.</strong> The AuraDerm
            Botanicals store is not open for public orders yet. This policy describes how the site works today. It
            will be completed with the business&rsquo;s registered details and a privacy contact, and
            reviewed, before the store opens to the public.
          </>
        )
      }
      intro={
        <p>
          This policy explains what information this website handles, where it goes and why. In short:
          browsing the site does not require you to share any personal information, and your bag is
          kept in your own browser.
        </p>
      }
    >
      <LegalSection id="current-status" title="Checkout status on this website">
        {live ? (
          <p>
            <strong>Checkout is open for cash-on-delivery orders.</strong> The details you enter are used
            to confirm and deliver your order. Online payment is not available.
          </p>
        ) : checkoutOn ? (
          <p>
            Real orders are not open yet. A separate <strong>test checkout</strong> is switched on. It records test orders only:
            no payment is taken and test orders are not sales. Please do not
            enter details you do not want stored while the store is in testing.
          </p>
        ) : (
          <p>
            {storeOpen ? null : "The store is coming soon: you can browse its products, but they cannot be ordered yet. "}
            <strong>Checkout is switched off on this website{staffOrders ? " for visitors" : ""}.</strong> {staffOrders ? "Visitors cannot submit" : "No"} order, contact or delivery
            details{staffOrders ? ". Store staff can enter a cash-on-delivery order for a customer, and its details are handled as described below. " : " can be submitted, so none are collected. "}The sections below on the bag and
            checkout describe how information is handled when they are used.
          </p>
        )}
      </LegalSection>

      <LegalSection id="information-you-provide" title="Information you provide">
        <p>
          You can browse the website, read product information and use the bag without giving us any
          personal information. There are no accounts, sign-up forms or newsletter forms.
        </p>
        <p>Placing an order, when checkout is open, asks for:</p>
        <ul>
          <li>the recipient&rsquo;s full name, a Philippine mobile number and an email address;</li>
          <li>
            a delivery address (house number and street, barangay, city or municipality, province and,
            optionally, postal code) and any delivery notes you add;
          </li>
          <li>the products and quantities you are ordering. Payment is cash on delivery.</li>
        </ul>
      </LegalSection>

      <LegalSection id="bag-and-browser-storage" title="Your bag and browser storage">
        <p>
          The contents of your bag (product, quantity and the price shown) are saved in your
          browser&rsquo;s local storage so they are still there when you return. They are not sent to us
          while you browse. You can remove them by emptying the bag or clearing this site&rsquo;s data
          in your browser.
        </p>
        <p>
          While you place an order, your browser&rsquo;s session storage holds a random code and a one-way
          coded form of the order, so that submitting again after an interruption does not create a second
          order. It does not contain your details in readable form. It is removed once the order is
          accepted, and your browser clears it when you close the tab.
        </p>
      </LegalSection>

      <LegalSection id="cookies-and-analytics" title="Cookies and analytics">
        <p>
          This website does not set cookies for visitors. Store staff who sign in to preview the store get
          one cookie that keeps them signed in for up to 8 hours. The website does not use analytics, advertising or
          social-media tracking tools. Fonts are served from this website rather than loaded from a
          third party.
        </p>
      </LegalSection>

      <LegalSection id="how-information-is-used" title="How information is used">
        <p>Order information is used to:</p>
        <ul>
          <li>record the order and calculate its price on our server from the current catalog;</li>
          <li>record it as a cash-on-delivery order and confirm it with you;</li>
          <li>show you the status of your order on its confirmation page;</li>
          <li>prepare and arrange delivery of the order.</li>
        </ul>
        <p>
          To protect the checkout from repeated automated submissions, the server keeps a one-way coded
          form of the connecting IP address with each order and uses it only to limit how often orders
          can be placed. The IP address itself is not stored with the order.
        </p>
        <p>Your information is not sold and is not used for advertising.</p>
      </LegalSection>

      <LegalSection id="service-providers" title="Hosting and service providers">
        <p>
          <strong>Vercel</strong> hosts this website. Like any web host, it processes technical
          information needed to deliver and protect the site, such as your IP address, browser type
          and the pages requested.
        </p>
        <p>
          The following services are used only by the checkout. Their status on this website at the
          time of this update is shown with each.
        </p>
        <ul>
          <li>
            <strong>Supabase</strong> (order database) stores orders, including the details listed
            above.{" "}
            {live ? "In use." : checkoutOn ? "In use for test orders." : staffOrders ? "In use for orders entered by store staff." : "Not in use while checkout is switched off."}
          </li>
          <li>
            <strong>PayMongo</strong> (online payments) is not in use: online payment is switched off and
            no information is sent to it. This policy will be updated before that changes.
          </li>
          <li>
            <strong>Google Sheets</strong> (cash-on-delivery orders) receives a copy of each
            cash-on-delivery order — reference, date, name, mobile number, email, delivery address and
            notes, items, totals and status — through a Google Apps Script run by the store owner, in a
            private spreadsheet the owner controls, so the order can be confirmed and delivered.{" "}
            {checkoutOn && config.sheets
              ? live
                ? "In use."
                : "In use for test orders."
              : staffOrders
                ? "In use for orders entered by store staff."
                : "Not in use on this website at present; any cash-on-delivery order stays in the order database."}
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="security" title="Security">
        <ul>
          <li>Connections to this website are encrypted (HTTPS).</li>
          <li>
            Keys for the database, payment provider and spreadsheet are kept on the server and are never
            sent to your browser.
          </li>
          <li>
            The order database is not publicly accessible; only the website&rsquo;s server can read or
            write orders.
          </li>
          <li>
            An order&rsquo;s status can be viewed only with the private link given when the order is
            placed.
          </li>
          <li>Customer details are kept out of the website&rsquo;s logs.</li>
        </ul>
        <p>No system is perfectly secure, but these measures limit who can reach your information.</p>
      </LegalSection>

      <LegalSection id="retention" title="How long information is kept">
        <p>
          Your bag stays in your browser until you empty it or clear the site&rsquo;s data. Order records
          are kept for as long as they are needed to complete, deliver and account for the order. No fixed
          retention period has been set, and order records are not deleted automatically at present.
        </p>
      </LegalSection>

      <LegalSection id="your-requests" title="Requests about your information">
        <p>
          You may ask to know what information is held about you, to have it corrected, or to have it
          deleted where it is no longer needed.{" "}
          {contact ? (
            <>
              Contact us at <a href={contact.href}>{contact.label}</a>.
            </>
          ) : (
            "A contact for these requests has not been published yet and will be added to this page before the store accepts real orders."
          )}
        </p>
      </LegalSection>

      <LegalSection id="changes" title="Changes to this policy">
        <p>
          This policy will be updated as the store develops, in particular before online payment opens.
          The date at the top of this page shows when it last changed. See also our{" "}
          <Link href="/terms">Terms &amp; Conditions</Link>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
