"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { RoomProps } from "./Room";
import { createRoom } from "./build";
import { font } from "./labels";

type SceneProps = Omit<RoomProps, "className"> & { onLost: () => void };

export default function RoomScene(props: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(true);
  const [ready, setReady] = useState(false);
  // Small screens get simpler shapes and a smaller shadow map.
  const [small] = useState(() => Math.min(window.innerWidth, window.innerHeight) < 600);
  const { onLost } = props;

  useEffect(() => {
    // The words in the room are painted once, so their font has to be here first.
    let live = true;
    const go = () => live && setReady(true);
    document.fonts.load(font(40)).then(go, go);
    const late = setTimeout(go, 2000);
    return () => {
      live = false;
      clearTimeout(late);
    };
  }, []);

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
      {ready && (
        <Canvas
          frameloop={awake ? "always" : "never"}
          dpr={[1, small ? 1.6 : 1.75]}
          shadows="percentage"
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
          camera={{ fov: 30, near: 0.3, far: 90 }}
          style={{ opacity: 0, transition: "opacity 0.9s ease" }}
          onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onLost, { once: true })}
        >
          <color attach="background" args={["#0e1a2b"]} />
          <Things {...props} small={small} />
        </Canvas>
      )}
    </div>
  );
}

function Things({ progressRef, secretRef, onReady, small, full = false, ...props }: SceneProps & { small: boolean }) {
  // Parents often pass fresh objects with the same content; only new content rebuilds the room.
  const contentKey = JSON.stringify(props.content);
  const stopsKey = JSON.stringify(props.stops);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const setDpr = useThree((state) => state.setDpr);
  const room = useMemo(
    () => createRoom(JSON.parse(contentKey), { stops: JSON.parse(stopsKey), small, full }),
    [contentKey, stopsKey, small, full],
  );
  useEffect(() => () => room.dispose(), [room]);

  const frame = useRef({ count: 0, slow: 0, progress: -1, eased: false });
  useFrame(({ camera, gl }, rawDelta) => {
    const f = frame.current;
    const delta = Math.min(rawDelta, 0.034);
    const wanted = Math.min(1, Math.max(0, progressRef.current ?? 0));
    f.progress = f.progress < 0 ? wanted : THREE.MathUtils.damp(f.progress, wanted, 5, delta);
    room.update(f.progress, secretRef?.current ?? false, camera as THREE.PerspectiveCamera, { width, height }, delta);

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

  return <primitive object={room.root} />;
}
