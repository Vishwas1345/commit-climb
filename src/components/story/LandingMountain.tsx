"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { MountainStill } from "@/components/mountain/MountainStill";
import type { SceneId } from "@/lib/types";
import { EXAMPLE_HEIGHTS } from "./example-year";
import { useReducedMotion } from "./use-reduced-motion";

const Mountain = dynamic(() => import("@/components/mountain/Mountain").then((module) => module.Mountain), { ssr: false });

const STOPS: { id: SceneId; week: number }[] = [
  // Views that look down at the land: the moon is nearly the colour of the type and must not sit behind it.
  { id: "repo", week: 12 },
  { id: "mix", week: 34 },
];

/** The setting for the landing page: an example year, with the lantern slowly on its way up. */
export function LandingMountain() {
  const reduced = useReducedMotion();
  const progressRef = useRef(0);

  useGSAP(
    () => {
      if (reduced) return;
      gsap.fromTo(progressRef, { current: 0 }, { current: 1, duration: 90, ease: "sine.inOut", yoyo: true, repeat: -1 });
    },
    { dependencies: [reduced] },
  );

  return (
    <div className="story-stage" aria-hidden="true">
      <MountainStill heights={EXAMPLE_HEIGHTS} week={18} className="still" />
      {!reduced && <Mountain heights={EXAMPLE_HEIGHTS} stops={STOPS} progressRef={progressRef} className="mountain" />}
    </div>
  );
}
