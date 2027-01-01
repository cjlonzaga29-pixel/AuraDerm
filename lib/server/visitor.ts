import "server-only";
import { cookies } from "next/headers";
import { PREVIEW_COOKIE, visitorFor, type Visitor } from "@/lib/server/storefront";

/** The current page request's visitor. Makes the page render per request. */
export async function pageVisitor(): Promise<Visitor> {
  return visitorFor((await cookies()).get(PREVIEW_COOKIE)?.value);
}
