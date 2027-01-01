"use client";

import { createContext, useContext, type ReactNode } from "react";

// Whether products are shown as Coming Soon to this visitor: imagery blurred
// under a label, no way to buy. Decided on the server (lib/server/visitor.ts).
// Presentation only: orders are refused on the server whatever this says, and
// the blur does not hide the public image files.
const ComingSoonContext = createContext(false);

export function StorefrontProvider({ comingSoon, children }: { comingSoon: boolean; children: ReactNode }) {
  return <ComingSoonContext.Provider value={comingSoon}>{children}</ComingSoonContext.Provider>;
}

export const useComingSoon = () => useContext(ComingSoonContext);

/** Put on the frame directly around a product <img>; styled in globals.css. */
export const SOON_FRAME = "product-soon";
