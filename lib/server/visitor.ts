import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { visitorForCookie } from "@/lib/server/preview-session";
import { PREVIEW_COOKIE, canShop, cookieValue, type Visitor } from "@/lib/server/storefront";

/** The current page request's visitor. Makes the page render per request. */
export const pageVisitor = cache(
  async (): Promise<Visitor> => visitorForCookie((await cookies()).get(PREVIEW_COOKIE)?.value),
);

/** The visitor behind an API request. */
export const requestVisitor = (request: Request): Promise<Visitor> => visitorForCookie(cookieValue(request));

/** Whether products are shown to this visitor as Coming Soon. */
export async function productsComingSoon(): Promise<boolean> {
  return !canShop(await pageVisitor());
}
