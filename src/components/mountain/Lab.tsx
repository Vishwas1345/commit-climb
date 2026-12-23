"use client";

import { useEffect, useRef } from "react";
import { Mountain } from "./Mountain";
import { MountainStill } from "./MountainStill";
import type { Stop } from "./shots";

export function Lab({ heights, stops, still }: { heights: number[]; stops: Stop[]; still: boolean }) {
  const progressRef = useRef(0);
  useEffect(() => {
    const read = () => {
      progressRef.current = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);

  if (still) {
    return stops.map((stop) => (
      <div key={stop.id} id={`still-${stop.id}`} style={{ height: "100svh" }}>
        <MountainStill heights={heights} week={stop.week} fill />
      </div>
    ));
  }
  return (
    <div style={{ height: `${stops.length * 160}svh` }}>
      <Mountain
        heights={heights}
        stops={stops}
        progressRef={progressRef}
        onReady={() => document.body.setAttribute("data-ready", "")}
        className="fixed inset-0"
      />
    </div>
  );
}
