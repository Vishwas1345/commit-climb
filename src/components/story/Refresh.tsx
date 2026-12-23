"use client";

import { useEffect } from "react";

/** Asks for today's wrap so the next visit has it. The page being read stays as it is. */
export function Refresh({ login }: { login: string }) {
  useEffect(() => {
    // One tick later, so React's development double-mount sends one request.
    const timer = setTimeout(() => {
      fetch("/api/wraps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ login }),
      }).catch(() => {}); // The saved wrap is already on screen, so there is nothing to tell the visitor.
    }, 0);
    return () => clearTimeout(timer);
  }, [login]);
  return null;
}
