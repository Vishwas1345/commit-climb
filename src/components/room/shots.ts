// Where the camera looks for each card.
import * as THREE from "three";
import type { SceneId } from "@/lib/types";

type Shot = {
  at: [number, number, number];
  /** Degrees around the room, 0 is straight at the back wall. */
  turn: number;
  tilt: number;
  /** Half the height, and on phones half the width, that must be in view. */
  size: number;
  half: number;
};

const shot = (at: Shot["at"], turn: number, tilt: number, size: number, half = size * 0.8): Shot => ({ at, turn, tilt, size, half });

export const WHOLE = shot([0.1, 1.75, -0.2], 38, 22, 3.75, 5.0);

export const SHOTS: Record<SceneId, Shot> = {
  hello: WHOLE,
  repo: shot([1.3, 3.0, -2.8], 12, 5, 1.7, 1.9),
  language: shot([1.3, 2.25, -2.4], 8, 8, 1.25, 1.1),
  mix: shot([-2.55, 1.0, 1.3], 40, 16, 1.75, 1.2),
  clock: shot([-1.55, 2.75, -2.9], 14, 3, 1.6, 1.7),
  words: shot([2.35, 2.36, -2.3], 14, 5, 0.95, 0.75),
  merge: shot([-0.2, 1.75, -2.0], 12, 12, 0.85, 0.6),
  lines: shot([2.9, 0.8, 1.0], 24, 18, 1.7, 1.1),
  bestie: shot([3.0, 1.8, -2.2], 14, 9, 0.9, 0.6),
  reviews: shot([2.25, 1.75, -1.9], 6, 14, 0.85, 0.6),
  opensource: shot([-3.6, 2.65, -2.0], 56, 6, 1.0, 0.7),
  stars: shot([-1.7, 3.45, -0.8], 26, 0, 1.7, 1.6),
  fame: shot([3.45, 2.95, -2.9], 10, 4, 1.05, 0.75),
  busiest: shot([-0.9, 1.6, -0.9], 22, 14, 2.5, 2),
  title: shot([-0.95, 1.9, -0.15], 30, 7, 2.15, 1.1),
};

export type Pose = { at: THREE.Vector3; turn: number; tilt: number; size: number; half: number };

const poseOf = ({ at, ...rest }: Shot): Pose => ({ at: new THREE.Vector3(...at), ...rest });
const mix = THREE.MathUtils.lerp;

function between(a: Pose, b: Pose, t: number): Pose {
  // Steps back a little on the way, so you see where you are going.
  const back = Math.sin(t * Math.PI) * Math.min(1.1, a.at.distanceTo(b.at) * 0.28);
  return {
    at: a.at.clone().lerp(b.at, t),
    turn: mix(a.turn, b.turn, t),
    tilt: mix(a.tilt, b.tilt, t),
    size: mix(a.size, b.size, t) + back,
    half: mix(a.half, b.half, t) + back,
  };
}

/** `at` counts cards: 2.5 is halfway between the third and the fourth. `out` steps back to the whole room. */
export function poseAt(stops: SceneId[], at: number, out: number): Pose {
  const i = Math.min(stops.length - 1, Math.floor(at));
  const from = poseOf(SHOTS[stops[i]]);
  const to = poseOf(SHOTS[stops[Math.min(stops.length - 1, i + 1)]]);
  const pose = between(from, to, THREE.MathUtils.smootherstep(at - i, 0.1, 0.9));
  return out > 0 ? between(pose, poseOf(WHOLE), out) : pose;
}

export function place(camera: THREE.PerspectiveCamera, pose: Pose, view: { width: number; height: number }) {
  const { width, height } = view;
  const tall = height > width * 1.05;
  const size = tall ? Math.max(pose.size * 1.45, pose.half / (width / height)) : Math.max(pose.size, (pose.half * 1.5) / (width / height));
  const far = size / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const turn = THREE.MathUtils.degToRad(pose.turn);
  const tilt = THREE.MathUtils.degToRad(pose.tilt);
  camera.position.set(
    pose.at.x + Math.sin(turn) * Math.cos(tilt) * far,
    pose.at.y + Math.sin(tilt) * far,
    pose.at.z + Math.cos(turn) * Math.cos(tilt) * far,
  );
  camera.lookAt(pose.at);
  // Slides the picture away from the card: right on wide screens, up on phones.
  camera.setViewOffset(width, height, tall ? 0 : -width * 0.16, tall ? height * 0.21 : 0, width, height);
}
