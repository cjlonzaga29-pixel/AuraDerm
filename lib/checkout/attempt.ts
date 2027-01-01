// One checkout attempt = one idempotency key. The key is kept for the tab, so
// submitting the same order again after a refresh reuses it and the server
// returns the order it already has. Only a SHA-256 of the order is stored
// beside the key, never the details typed into the form.

const STORAGE_KEY = "auraderm_checkout_attempt";

type Attempt = { digest: string; key: string };

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

async function digestOf(text: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

function read(): Attempt | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    const { digest, key } = (stored ?? {}) as Partial<Attempt>;
    return typeof digest === "string" && typeof key === "string" ? { digest, key } : null;
  } catch {
    return null;
  }
}

/** The key for this exact order: the saved one if it matches, otherwise new. */
export async function attemptKeyFor(signature: string): Promise<string> {
  const digest = await digestOf(signature);
  const saved = read();
  if (digest && saved?.digest === digest) return saved.key;
  const key = newKey();
  if (digest) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ digest, key }));
    } catch {
      // Without storage the key still covers retries on this page.
    }
  }
  return key;
}

/** Call once the order is accepted, so a later identical order is a new one. */
export function clearAttempt() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}
