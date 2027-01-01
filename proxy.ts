import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE, STORE_CLOSED, gateDecision, visitorFor } from "@/lib/server/storefront";

// The launch gate (lib/server/storefront.ts). While the store is closed, "/"
// shows Coming Soon, other pages lead there and the store's API refuses.
export function proxy(request: NextRequest) {
  const visitor = visitorFor(request.cookies.get(PREVIEW_COOKIE)?.value);
  switch (gateDecision(request.nextUrl.pathname, visitor)) {
    case "pass":
      return NextResponse.next();
    case "coming_soon":
      return NextResponse.rewrite(new URL("/coming-soon", request.url));
    case "home":
      // Temporary, and without the original query string.
      return NextResponse.redirect(new URL("/", request.url), 307);
    case "api_closed":
      return NextResponse.json(STORE_CLOSED, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

// Only build output and public image/video folders skip the gate.
export const config = {
  matcher: ["/((?!_next/static/|_next/image|brand/|images/|stage/|favicon\\.ico$).*)"],
};
