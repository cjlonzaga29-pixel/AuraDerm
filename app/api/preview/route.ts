import { NextResponse, type NextRequest } from "next/server";
import { clientIp } from "@/lib/server/deps";
import { readForm } from "@/lib/server/form";
import { endPreviewSession, startPreviewSession } from "@/lib/server/preview-session";
import { PREVIEW_COOKIE, PREVIEW_MAX_AGE_SECONDS, sameOrigin } from "@/lib/server/storefront";

// Relative and fixed, so it stays on whatever host the browser used.
const goTo = (target: "/" | "/preview?error=1" | "/preview?error=limit" | "/preview?error=unavailable") =>
  new NextResponse(null, { status: 303, headers: { Location: target, "Cache-Control": "no-store" } });

// Owner preview sign-in and sign-out (the form at /preview). The key travels in
// the POST body only, never in a URL.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const form = await readForm(request);
  const cookie = {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
  } as const;
  try {
    if (form?.get("action") === "leave") {
      await endPreviewSession(request.cookies.get(PREVIEW_COOKIE)?.value);
      const response = goTo("/");
      response.cookies.set(PREVIEW_COOKIE, "", { ...cookie, maxAge: 0 });
      return response;
    }
    const result = await startPreviewSession(form?.get("key"), clientIp(request));
    if (result.kind !== "ok") return goTo(result.kind === "limited" ? "/preview?error=limit" : "/preview?error=1");
    const response = goTo("/");
    response.cookies.set(PREVIEW_COOKIE, result.token, { ...cookie, maxAge: PREVIEW_MAX_AGE_SECONDS });
    return response;
  } catch (error) {
    // The session store failed. A sign-out must not look done when it is not.
    console.warn(`preview: session store failed: ${(error as Error).name}`);
    return goTo("/preview?error=unavailable");
  }
}
