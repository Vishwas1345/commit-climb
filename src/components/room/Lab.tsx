"use client";

import { useEffect, useRef } from "react";
import type { SceneId } from "@/lib/types";
import type { RoomContent } from "./content";
import { Room } from "./Room";

export function Lab({ content, stops }: { content: RoomContent; stops: SceneId[] }) {
  const progressRef = useRef(0);
  useEffect(() => {
    const read = () => {
      progressRef.current = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);

  return (
    <div style={{ height: `${stops.length * 160}svh` }}>
      <Room content={content} stops={stops} progressRef={progressRef} onReady={() => document.body.setAttribute("data-ready", "")} className="fixed inset-0" />
    </div>
  );
}
