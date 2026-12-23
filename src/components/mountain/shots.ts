import type { SceneId } from "@/lib/types";
import type { Terrain } from "@/lib/terrain";

export type Stop = { id: SceneId; week: number };

/** Where the camera stands: turn and tilt in degrees around a target, and how far away. */
type Shot = { turn: number; tilt: number; far: number; lift: number };
type Frame = { x: number; y: number; z: number; turn: number; tilt: number; far: number; storm: number; wide: number; week: number };

const WIDE: Record<SceneId, Shot> = {
  hello: { turn: -40, tilt: -1, far: 21, lift: 3 },
  repo: { turn: 20, tilt: 12, far: 16, lift: 1.9 },
  mix: { turn: -26, tilt: 26, far: 17, lift: 1 },
  reviews: { turn: -14, tilt: 6, far: 12, lift: 1.5 },
  opensource: { turn: 18, tilt: 20, far: 24, lift: 1.5 },
  // Low and looking up, so the sky fills the picture.
  stars: { turn: -30, tilt: -1, far: 15, lift: 3 },
  language: { turn: 14, tilt: 24, far: 15, lift: 1 },
  busiest: { turn: -24, tilt: 10, far: 15, lift: 1.7 },
  clock: { turn: 22, tilt: 5, far: 14, lift: 2 },
  words: { turn: -20, tilt: 18, far: 14, lift: 1.2 },
  merge: { turn: 10, tilt: 8, far: 13, lift: 1.7 },
  lines: { turn: -28, tilt: 30, far: 20, lift: 1 },
  bestie: { turn: 16, tilt: 7, far: 11, lift: 1.4 },
  fame: { turn: -22, tilt: 3, far: 17, lift: 2.2 },
  title: { turn: -35, tilt: 14, far: 52, lift: 0 },
};
/** Phones look more along the range, and keep the lantern high so the card fits below it. */
const TALL: Partial<Record<SceneId, Partial<Shot>>> = {
  hello: { turn: -46, far: 27 },
  repo: { far: 21, lift: 0.1 },
  mix: { far: 21, lift: 0 },
  reviews: { far: 15, lift: 0.4 },
  opensource: { far: 28, lift: 0 },
  stars: { far: 19, lift: 1.5 },
  language: { far: 20, lift: 0 },
  busiest: { far: 19, lift: 0.6 },
  clock: { far: 18, lift: 0.3 },
  words: { far: 18, lift: 0 },
  merge: { far: 17, lift: 0.2 },
  lines: { far: 24, lift: -0.4 },
  bestie: { far: 15, lift: 0.2 },
  fame: { far: 21, lift: 0.5 },
  title: { turn: -63, tilt: 20, far: 92 },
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
    const shot = { ...WIDE[stop.id], ...(tall ? TALL[stop.id] : undefined) };
    const p = terrain.trailAt(stop.week);
    const summit = stop.id === "title";
    return {
      x: summit ? 0 : p.x,
      y: (summit ? terrain.peak * 0.32 : p.y) + shot.lift,
      z: summit ? 0 : p.z,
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
    const t = ease(clamp(at - i));
    const mix = (key: keyof Frame) => lerp(a[key], b[key], t);
    const week = mix("week");
    // Between stops the camera follows the trail itself, not a straight line through the rock.
    const here = terrain.trailAt(week);
    const from = terrain.trailAt(a.week);
    const to = terrain.trailAt(b.week);
    return {
      week,
      x: here.x + lerp(a.x - from.x, b.x - to.x, t),
      y: here.y + lerp(a.y - from.y, b.y - to.y, t),
      z: here.z + lerp(a.z - from.z, b.z - to.z, t),
      turn: mix("turn"),
      tilt: mix("tilt"),
      far: mix("far") + Math.sin(t * Math.PI) * 2.5,
      storm: mix("storm"),
      wide: mix("wide"),
    };
  };

  /** Raises the camera until nothing stands between it and the lantern. */
  const clearTilt = (f: Frame) => {
    const target = terrain.trailAt(f.week);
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

export type Journey = ReturnType<typeof planJourney>;
