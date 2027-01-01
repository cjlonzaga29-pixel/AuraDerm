import "server-only";
import { cookies } from "next/headers";
import { PREVIEW_COOKIE, canShop, visitorFor, type Visitor } from "@/lib/server/storefront";

/** The current page request's visitor. Makes the page render per request. */
export async function pageVisitor(): Promise<Visitor> {
  return visitorFor((await cookies()).get(PREVIEW_COOKIE)?.value);
}

/** Whether products are shown to this visitor as Coming Soon. */
export async function productsComingSoon(): Promise<boolean> {
  return !canShop(await pageVisitor());
}
