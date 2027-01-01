import { quoteOrder } from "@/lib/server/checkout";
import { readJson } from "@/lib/server/deps";
import { STORE_CLOSED, canShop } from "@/lib/server/storefront";
import { requestVisitor } from "@/lib/server/visitor";

// Server-calculated totals for the checkout summary. Accepts only product
// handles and quantities; prices always come from the catalog.
export async function POST(request: Request) {
  if (!canShop(await requestVisitor(request))) return Response.json(STORE_CLOSED, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body = await readJson(request);
  if (body === null) return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  const result = quoteOrder(body);
  return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
