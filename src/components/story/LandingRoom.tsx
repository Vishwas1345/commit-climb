"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { EXAMPLE_ROOM } from "@/components/room/content";
import { RoomStill } from "@/components/room/RoomStill";
import type { SceneId } from "@/lib/types";
import { useReducedMotion } from "./use-reduced-motion";

const Room = dynamic(() => import("@/components/room/Room").then((module) => module.Room), { ssr: false });

const STOPS: SceneId[] = ["hello", "busiest"];

/** The setting for the landing page: an example room, with the camera slowly moving in and out. */
export function LandingRoom() {
  const reduced = useReducedMotion();
  const progressRef = useRef(0);

  useGSAP(
    () => {
      if (reduced) return;
      gsap.fromTo(progressRef, { current: 0 }, { current: 0.45, duration: 24, ease: "sine.inOut", yoyo: true, repeat: -1 });
    },
    { dependencies: [reduced] },
  );

  return (
    <div className="story-stage" aria-hidden="true">
      <RoomStill content={EXAMPLE_ROOM} className="still" />
      {!reduced && <Room content={EXAMPLE_ROOM} stops={STOPS} progressRef={progressRef} full className="room" />}
    </div>
  );
}
