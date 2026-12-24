import type { SceneId } from "@/lib/types";
import type { Terrain } from "@/lib/terrain";
import type { Stop } from "./route";

/** Where the camera stands: turn and tilt in degrees around a target, and how far away. */
type Shot = { turn: number; tilt: number; far: number; lift: number };
type Frame = { x: number; y: number; z: number; turn: number; tilt: number; far: number; storm: number; wide: number; week: number };

const WIDE: Record<SceneId, Shot> = {
  hello: { turn: -20, tilt: 3, far: 10, lift: 1.5 },
  repo: { turn: 16, tilt: 9, far: 9.5, lift: 1.1 },
  language: { turn: -14, tilt: 12, far: 9, lift: 1 },
  mix: { turn: 18, tilt: 8, far: 9.5, lift: 1.1 },
  clock: { turn: -20, tilt: 6, far: 9, lift: 1.1 },
  words: { turn: 10, tilt: 7, far: 10, lift: 1.4 },
  merge: { turn: -16, tilt: 9, far: 11, lift: 1.1 },
  lines: { turn: 14, tilt: 13, far: 11, lift: 0.9 },
  bestie: { turn: -18, tilt: 7, far: 9, lift: 1 },
  reviews: { turn: 14, tilt: 8, far: 9, lift: 1.1 },
  busiest: { turn: -20, tilt: 10, far: 11.5, lift: 1.3 },
  opensource: { turn: 16, tilt: 8, far: 9.5, lift: 1.2 },
  // Low and looking up, so the sky fills the picture.
  stars: { turn: -22, tilt: 1, far: 10, lift: 1.7 },
  fame: { turn: 12, tilt: 7, far: 9.5, lift: 1.1 },
  title: { turn: -38, tilt: 9, far: 40, lift: 0 },
};
/** Phones are narrow, so the camera stands further back and the card fits below. */
const TALL_BACK = 1.38;
const TALL: Partial<Record<SceneId, Partial<Shot>>> = {
  title: { turn: -58, tilt: 14, far: 66 },
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const RAD = Math.PI / 180;
/** Steps of the camera path between two cards. */
const STEPS_EACH = 28;

/** The whole camera journey, worked out once. `at` reads it for any progress from 0 to 1. */
export function planJourney(terrain: Terrain, stops: Stop[], tall: boolean) {
  const last = Math.max(0, stops.length - 1);
  const STEPS = Math.max(1, last) * STEPS_EACH;
  const keys = stops.map((stop): Frame => {
    const wide = WIDE[stop.id];
    const shot = { ...wide, ...(tall ? { far: wide.far * TALL_BACK, ...TALL[stop.id] } : undefined) };
    const p = terrain.pathAt(stop.week);
    const summit = stop.id === "title";
    return {
      x: summit ? p.x - (tall ? 7 : 13) : p.x,
      y: (summit ? p.y * 0.62 : p.y) + shot.lift,
      z: summit ? p.z - 1 : p.z,
      turn: shot.turn,
      tilt: shot.tilt,
      far: shot.far,
      storm: stop.id === "busiest" ? 1 : 0,
      wide: summit ? 1 : 0,
      week: stop.week,
    };
  });

  const frameAt = (progress: number): Frame => {
    const at = clamp(progress) * last;
    const i = Math.min(Math.floor(at), Math.max(0, last - 1));
    const a = keys[i];
    const b = keys[Math.min(i + 1, last)];
    // On the last leg you reach the top first, and only then the camera flies back to show it all.
    const summit = b.wide > 0 && last > 0;
    const t = ease(clamp(summit ? (at - i - 0.42) / 0.58 : at - i));
    const mix = (key: keyof Frame) => lerp(a[key], b[key], t);
    const week = lerp(a.week, b.week, summit ? ease(clamp((at - i) / 0.5)) : t);
    // Between stops the camera follows the trail itself, not a straight line through the rock.
    const here = terrain.pathAt(week);
    const from = terrain.pathAt(a.week);
    const to = terrain.pathAt(b.week);
    return {
      week,
      x: here.x + lerp(a.x - from.x, b.x - to.x, t),
      y: here.y + lerp(a.y - from.y, b.y - to.y, t),
      z: here.z + lerp(a.z - from.z, b.z - to.z, t),
      turn: mix("turn"),
      tilt: mix("tilt"),
      far: mix("far") + Math.sin(t * Math.PI) * 1.6,
      storm: mix("storm"),
      wide: mix("wide"),
    };
  };

  /** Raises the camera until nothing stands between it and the lantern. */
  const clearTilt = (f: Frame) => {
    const target = terrain.pathAt(f.week);
    for (let tilt = f.tilt; tilt < 62; tilt += 2) {
      const eye = eyeOf(f, tilt);
      let clear = true;
      const far = Math.hypot(eye.x - target.x, eye.y - target.y, eye.z - target.z);
      for (let gone = 0.8; gone < far && clear; gone += 0.4) {
        const s = gone / far;
        const x = lerp(target.x, eye.x, s);
        const z = lerp(target.z, eye.z, s);
        const y = lerp(target.y + 0.75, eye.y, s);
        if (y > terrain.peak + 0.3) break;
        clear = terrain.heightAt(x, z) + 0.1 < y;
      }
      if (clear) return tilt;
    }
    return 62;
  };

  const frames = Array.from({ length: STEPS + 1 }, (_, i) => frameAt(i / STEPS));
  const tilts = frames.map(clearTilt);
  // Spread every correction over its neighbours so the camera never jerks.
  const reach = 7;
  const highest = tilts.map((_, i) => Math.max(...tilts.slice(Math.max(0, i - reach), i + reach + 1)));
  frames.forEach((frame, i) => {
    const around = highest.slice(Math.max(0, i - reach), i + reach + 1);
    frame.tilt = around.reduce((a, b) => a + b, 0) / around.length;
  });

  return (progress: number) => {
    const at = clamp(progress) * STEPS;
    const i = Math.min(Math.floor(at), STEPS - 1);
    const t = at - i;
    const a = frames[i];
    const b = frames[i + 1];
    const frame = {} as Frame;
    for (const key of Object.keys(a) as (keyof Frame)[]) frame[key] = lerp(a[key], b[key], t);
    return { ...frame, eye: eyeOf(frame, frame.tilt), walked: frame.week / Math.max(1, terrain.weeks - 1) };
  };
}

function eyeOf(f: Frame, tilt: number) {
  const flat = Math.cos(tilt * RAD) * f.far;
  return {
    x: f.x + Math.sin(f.turn * RAD) * flat,
    y: f.y + Math.sin(tilt * RAD) * f.far,
    z: f.z + Math.cos(f.turn * RAD) * flat,
  };
}

/** Which way the camera looks at a stop, so signs can face it. */
export const turnAt = (stop: Stop) => WIDE[stop.id].turn;

export type Journey = ReturnType<typeof planJourney>;
