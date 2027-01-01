import { after } from "next/server";
import { createOrder, processSheetOutbox } from "@/lib/server/checkout";
import { checkoutDeps, clientIp, readJson } from "@/lib/server/deps";
import { orderAccess } from "@/lib/server/storefront";
import { requestVisitor } from "@/lib/server/visitor";

// Creates an order: real or test, as configured (lib/server/config.ts), and only
// for visitors the launch gate lets in (lib/server/storefront.ts). The order is
// written durably first; a COD order's sheet row is synced after the response from the durable outbox (failures
// stay queued for the retry endpoint).
export async function POST(request: Request) {
  const body = await readJson(request);
  if (body === null) {
    return Response.json({ ok: false, error: "invalid_request", message: "The order could not be read." }, { status: 400 });
  }
  const deps = checkoutDeps();
  const access = orderAccess(deps.config, await requestVisitor(request));
  const result = await createOrder(body, { clientIp: clientIp(request), origin: new URL(request.url).origin, access }, deps);
  if (result.syncSheets) {
    after(async () => {
      try {
        await processSheetOutbox(deps, 5);
      } catch (error) {
        deps.log?.(`sheets: background sync failed: ${(error as Error).message}`);
      }
    });
  }
  return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
