import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { launchTerms } from "@/content/launch";

const state = vi.hoisted(() => ({ live: false }));
vi.mock("@/lib/server/storefront", () => ({
  publicCheckoutMode: () => (state.live ? "live" : "disabled"),
  storefrontOpen: () => state.live,
}));
// The frame reads the request's cookies; only the page's own content is under test.
vi.mock("@/components/site/LegalPage", () => ({
  LegalPage: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  LegalSection: ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
    <section id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}));
import TermsPage from "@/app/terms/page";

const NOTE = "These policies apply to orders placed once ordering opens.";

// React's own escaping of a text, so "J&T" is looked for the way it is written
// in the markup instead of as raw text.
const asMarkup = (text: string) => renderToStaticMarkup(<>{text}</>);

const section = (id: string) => {
  const html = renderToStaticMarkup(<TermsPage />);
  const start = html.indexOf(`<section id="${id}"`);
  expect(start, id).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf("</section>", start));
};

describe.each([false, true])("policies on the terms page with ordering open: %s", (live) => {
  beforeEach(() => {
    state.live = live;
  });

  it.each([
    ["delivery", launchTerms.deliveryTerms],
    ["returns", launchTerms.returnsTerms],
  ])("shows the whole %s policy, noting when it applies only while closed", (id, sections) => {
    const html = section(id);
    for (const { title, paragraphs } of sections!) {
      if (title) expect(html).toContain(`>${asMarkup(title)}</h3>`);
      for (const text of paragraphs) expect(html).toContain(`<p>${asMarkup(text)}</p>`);
    }
    expect(html.includes(NOTE)).toBe(!live);
  });

  it("says the contact is still to come instead of inventing one", () => {
    expect(launchTerms.contact).toBeNull();
    expect(section("contact")).toContain("have not been published yet");
    expect(section("contact")).not.toContain("href");
  });
});
