import "server-only";

const MAX_FORM_CHARS = 2048;

/** Reads a small URL-encoded form body; null when it is too large. */
export async function readForm(request: Request): Promise<URLSearchParams | null> {
  const text = await request.text();
  return text.length > MAX_FORM_CHARS ? null : new URLSearchParams(text);
}
