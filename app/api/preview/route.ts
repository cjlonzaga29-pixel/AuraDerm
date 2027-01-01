import { NextResponse, type NextRequest } from "next/server";
import { readForm } from "@/lib/server/form";
import { PREVIEW_COOKIE, PREVIEW_MAX_AGE_SECONDS, issuePreviewToken } from "@/lib/server/storefront";

// Owner preview sign-in and sign-out (the form at /preview). The key travels in
// the POST body only, never in a URL.
export async function POST(request: NextRequest) {
  const form = await readForm(request);
  const leaving = form?.get("action") === "leave";
  const token = leaving ? null : issuePreviewToken(form?.get("key"));
  const target = leaving || token ? "/" : "/preview?error=1";
  // Relative, so it stays on whatever host the browser used.
  const response = new NextResponse(null, { status: 303, headers: { Location: target, "Cache-Control": "no-store" } });
  if (leaving || token) {
    response.cookies.set(PREVIEW_COOKIE, token ?? "", {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: token ? PREVIEW_MAX_AGE_SECONDS : 0,
    });
  }
  return response;
}
