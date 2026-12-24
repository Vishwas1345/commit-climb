"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { buildTerrain } from "@/lib/terrain";
import type { MountainProps } from "./Mountain";
import { routeOf, spaceStops, type Stop } from "./route";
import { planJourney } from "./shots";
import { createWorld } from "./world";

type SceneProps = Omit<MountainProps, "className"> & { onLost: () => void };

export default function MountainScene(props: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(true);
  // Small screens get fewer, thicker sheets and a smaller shadow map.
  const [small] = useState(() => Math.min(window.innerWidth, window.innerHeight) < 600);
  const { onLost } = props;

  useEffect(() => {
    let onScreen = true;
    const update = () => setAwake(onScreen && !document.hidden);
    const watcher = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    if (box.current) watcher.observe(box.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <div ref={box} style={{ width: "100%", height: "100%" }}>
      <Canvas
        frameloop={awake ? "always" : "never"}
        dpr={[1, small ? 1.6 : 1.75]}
        shadows="percentage"
        flat
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 33, near: 0.5, far: 420 }}
        style={{ opacity: 0, transition: "opacity 1.2s ease" }}
        onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onLost, { once: true })}
      >
        <World {...props} small={small} />
      </Canvas>
    </div>
  );
}

function World({ progressRef, solvedRef, avatarUrl, onReady, small, ...props }: SceneProps & { small: boolean }) {
  // Parents often pass fresh arrays with the same content; only new content rebuilds the model.
  const heightsKey = JSON.stringify(props.heights);
  const stopsKey = JSON.stringify(props.stops);
  const heights = useMemo<number[]>(() => JSON.parse(heightsKey), [heightsKey]);
  const stops = useMemo<Stop[]>(() => spaceStops(JSON.parse(stopsKey), heights.length), [stopsKey, heights]);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const setDpr = useThree((state) => state.setDpr);
  const tall = height > width * 1.05;

  const terrain = useMemo(
    () => buildTerrain(heights, { route: routeOf(stops), ...(small ? { step: 0.27, cols: 480, tolerance: 0.02 } : { step: 0.19, cols: 720, tolerance: 0.013 }) }),
    [heights, stops, small],
  );
  const world = useMemo(
    () => createWorld({ terrain, stops, small, tall, avatarUrl }),
    [terrain, stops, small, tall, avatarUrl],
  );
  const journey = useMemo(() => planJourney(terrain, stops, tall), [terrain, stops, tall]);
  useEffect(() => () => world.dispose(), [world]);

  const frame = useRef({ count: 0, slow: 0, progress: -1, eased: false });
  useFrame(({ camera, gl }, rawDelta) => {
    const f = frame.current;
    const delta = Math.min(rawDelta, 0.05);
    const wanted = Math.min(1, Math.max(0, progressRef.current ?? 0));
    f.progress = f.progress < 0 ? wanted : THREE.MathUtils.damp(f.progress, wanted, 5, delta);
    world.update(journey(f.progress), camera as THREE.PerspectiveCamera, { width, height, tall }, delta, solvedRef?.current ?? true);

    f.count++;
    if (f.count === 3) {
      (gl.domElement.parentElement?.parentElement as HTMLElement).style.opacity = "1";
      onReady?.();
    }
    // One step down in sharpness if this device cannot keep up; never a loop of changes.
    if (f.count > 60 && !f.eased) {
      f.slow = f.slow * 0.97 + rawDelta * 0.03;
      if (f.count > 160 && f.slow > 1 / 38) {
        f.eased = true;
        setDpr(1);
      }
    }
  });

  return <primitive object={world.root} />;
}
