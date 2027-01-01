import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SimpleFooter, SimpleHeader } from "@/components/site/SimpleFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveCheckoutConfig } from "@/lib/server/config";
import { orderAccess, previewConfigured } from "@/lib/server/storefront";
import { pageVisitor } from "@/lib/server/visitor";

export const metadata: Metadata = {
  title: "Store preview · AuraDerm Botanicals",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  "1": "That key was not accepted.",
  limit: "Too many wrong keys. Please wait 15 minutes, then try again.",
  unavailable: "That did not work just now. Please try again.",
};

// Owner sign-in to use the store before launch. Plain forms: no script needed.
export default async function PreviewPage(props: PageProps<"/preview">) {
  const { error: code } = await props.searchParams;
  const error = typeof code === "string" && Object.hasOwn(ERRORS, code) ? ERRORS[code] : null;
  const visitor = await pageVisitor();
  const { preview } = visitor;
  const realOrders = orderAccess(resolveCheckoutConfig(), visitor) === "owner";
  if (!previewConfigured()) redirect("/");

  return (
    <>
      <SimpleHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <form
          action="/api/preview"
          method="post"
          className="flex w-full max-w-md flex-col gap-5 rounded-card border border-hairline bg-forest-panel p-6 font-sans sm:p-8"
        >
          <h1 className="font-heading text-3xl font-medium text-cream">Store preview</h1>
          {preview ? (
            <>
              <p className="text-base leading-relaxed text-sage-muted">
                You are signed in. In this browser only, for up to 8 hours, products show without the Coming Soon treatment and checkout is open.{" "}
                {realOrders
                  ? "Orders placed here are real cash on delivery orders, sent to the store for delivery. Sign out when you are done."
                  : "Orders placed here are test orders, not for delivery."}
              </p>
              {error ? (
                <p role="alert" className="text-base text-cream">
                  {error}
                </p>
              ) : null}
              <Button variant="primary" size="cta" href="/shop" className="justify-center">
                Choose products
              </Button>
              <Button type="submit" name="action" value="leave" variant="quiet" size="cta" className="justify-center">
                Sign out
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="preview-key" className="text-base text-cream">
                  Preview key
                </Label>
                <Input
                  id="preview-key"
                  name="key"
                  type="password"
                  autoComplete="current-password"
                  required
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "preview-error" : undefined}
                  className="h-12 text-base text-cream"
                />
                {error ? (
                  <p id="preview-error" role="alert" className="text-base text-cream">
                    {error}
                  </p>
                ) : null}
              </div>
              <Button type="submit" variant="primary" size="cta" className="justify-center">
                Sign in
              </Button>
            </>
          )}
        </form>
      </main>
      <SimpleFooter />
    </>
  );
}
