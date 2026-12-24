"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { MountainStill } from "./MountainStill";
import type { Stop } from "./route";

export type MountainProps = {
  heights: number[];
  /** In story order. Stop i is reached at progress i / (stops.length - 1). */
  stops: Stop[];
  /** 0 to 1 over the whole story. */
  progressRef: RefObject<number>;
  /** Turns true when the guess about the top repo is made; the name stays hidden until then. */
  solvedRef?: RefObject<boolean>;
  /** For the flag. */
  avatarUrl?: string;
  /** Called once, when the first frame is on screen. */
  onReady?: () => void;
  className?: string;
};

// three.js is only downloaded where the scene can really run.
const MountainScene = dynamic(() => import("./MountainScene"), { ssr: false });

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

export function Mountain({ heights, stops, progressRef, solvedRef, avatarUrl, onReady, className }: MountainProps) {
  // null on the server: we do not know yet, so nothing is drawn rather than the wrong thing.
  const supported = useSyncExternalStore<boolean | null>(never, hasWebgl, () => null);
  const [failed, setFailed] = useState(false);

  if (supported === false || failed) {
    return <StillFallback heights={heights} stops={stops} progressRef={progressRef} onReady={onReady} className={className} />;
  }
  return (
    <div className={className} aria-hidden="true" data-mountain="3d">
      {supported && (
        <Guard onFail={() => setFailed(true)}>
          <MountainScene
            heights={heights}
            stops={stops}
            progressRef={progressRef}
            solvedRef={solvedRef}
            avatarUrl={avatarUrl}
            onReady={onReady}
            onLost={() => setFailed(true)}
          />
        </Guard>
      )}
    </div>
  );
}

/** Without WebGL the flat drawing changes from stop to stop instead of moving. */
function StillFallback({ heights, stops, progressRef, onReady, className }: MountainProps) {
  const [stop, setStop] = useState(0);
  useEffect(() => {
    onReady?.();
    const timer = setInterval(() => setStop(Math.round((progressRef.current ?? 0) * (stops.length - 1))), 250);
    return () => clearInterval(timer);
    // onReady is told once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressRef, stops.length]);
  return (
    <div className={className} data-mountain="still">
      <MountainStill heights={heights} week={stops[stop]?.week ?? 0} fill />
    </div>
  );
}
