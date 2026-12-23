"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { SceneId } from "@/lib/types";
import type { RoomContent } from "./content";
import { RoomStill } from "./RoomStill";

export type RoomProps = {
  content: RoomContent;
  /** In story order. Stop i is reached at progress i / (stops.length - 1). */
  stops: SceneId[];
  /** 0 to 1 over the whole story. */
  progressRef: RefObject<number>;
  /** The top repo sign stays dark while its quiz is open. */
  secretRef?: RefObject<boolean>;
  /** Everything is in the room from the start. */
  full?: boolean;
  /** Called once, when the first frame is on screen. */
  onReady?: () => void;
  className?: string;
};

// three.js is only downloaded where the scene can really run.
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });

let webgl: boolean | undefined;
function hasWebgl() {
  if (webgl === undefined) {
    const context = document.createElement("canvas").getContext("webgl2");
    webgl = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
}
const never = () => () => {};

class Guard extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Room({ className, ...props }: RoomProps) {
  // null on the server: we do not know yet, so nothing is drawn rather than the wrong thing.
  const supported = useSyncExternalStore<boolean | null>(never, hasWebgl, () => null);
  const [failed, setFailed] = useState(false);

  if (supported === false || failed) return <StillFallback {...props} className={className} />;
  return (
    <div className={className} aria-hidden="true" data-room="3d">
      {supported && (
        <Guard onFail={() => setFailed(true)}>
          <RoomScene {...props} onLost={() => setFailed(true)} />
        </Guard>
      )}
    </div>
  );
}

/** Without WebGL the flat drawing fills up from card to card instead of moving. */
function StillFallback({ content, stops, progressRef, secretRef, full, onReady, className }: RoomProps) {
  const [stop, setStop] = useState(0);
  const [secret, setSecret] = useState(true);
  useEffect(() => {
    onReady?.();
    const timer = setInterval(() => {
      setStop(Math.round((progressRef.current ?? 0) * (stops.length - 1)));
      setSecret(secretRef?.current ?? false);
    }, 250);
    return () => clearInterval(timer);
    // onReady is told once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressRef, secretRef, stops.length]);
  const shown = stops.slice(0, stop + 1).filter((id) => id !== "repo" || !secret || stop > stops.indexOf("repo"));
  return (
    <div className={className} data-room="still">
      <RoomStill content={content} shown={full ? undefined : shown} focus={full ? undefined : stops[stop]} className="still" />
    </div>
  );
}
