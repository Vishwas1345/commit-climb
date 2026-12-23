// Turns weekly heights into one paper mountain range. Pure: the 3D scene, the flat
// stills and the poster all read the same field, so they always show the same place.
//
// World axes: x runs along the year, z towards the viewer, y up.

export type Point = { x: number; z: number };
export type Ring = Point[];
/** One cut piece of paper: an outline and the holes cut out of it. */
export type Piece = { outline: Ring; holes: Ring[] };
/** One sheet of the stack. It fills the space from `bottom` to `top`. */
export type Sheet = { index: number; bottom: number; top: number; pieces: Piece[] };
export type Grid = { cols: number; rows: number; cell: number; x0: number; z0: number; data: Float32Array };
export type TrailPoint = { x: number; y: number; z: number };

export type Terrain = {
  sheets: Sheet[];
  grid: Grid;
  /** Thickness of one sheet. */
  step: number;
  /** Top of the highest sheet. */
  peak: number;
  /** Land height before it is cut into sheets. */
  heightAt: (x: number, z: number) => number;
  /** Height of the sheet you would stand on. */
  surfaceAt: (x: number, z: number) => number;
  /** Where the trail is at a week. Fractions fall between two weeks. */
  trailAt: (week: number) => TrailPoint;
  weeks: number;
};

export const LAND = { width: 58, depth: 28, x0: -29, z0: -15.5 } as const;
export const TRAIL_LENGTH = 41;

const FLOOR = 0.7;
const RISE = 5.6;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- noise ---------- */

function hash(ix: number, iz: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Gradient noise, about -1 to 1. */
export function noise(x: number, z: number, seed: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const corner = (cx: number, cz: number) => {
    const angle = hash(ix + cx, iz + cz, seed) * Math.PI * 2;
    return Math.cos(angle) * (fx - cx) + Math.sin(angle) * (fz - cz);
  };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  return 1.5 * lerp(lerp(corner(0, 0), corner(1, 0), u), lerp(corner(0, 1), corner(1, 1), u), v);
}

/** Sharp crests with smooth valleys, 0 to 1. */
function ridges(x: number, z: number, seed: number) {
  let sum = 0;
  let amp = 0.62;
  let carry = 1;
  for (let i = 0; i < 3; i++) {
    const n = 1 - Math.abs(noise(x, z, seed + i * 17));
    const r = n * n * carry;
    sum += r * amp;
    carry = clamp(r * 1.4, 0, 1);
    x = x * 2.1 + 5.3;
    z = z * 2.1 - 2.7;
    amp *= 0.45;
  }
  return clamp(sum, 0, 1);
}

/* ---------- the land ---------- */

function cleanHeights(heights: readonly number[]) {
  const clean = heights.map((h) => (Number.isFinite(h) ? clamp(h, 0, 1) : 0));
  return clean.length ? clean : [0];
}

function blur(values: number[], sigma: number) {
  const reach = Math.ceil(sigma * 3);
  return values.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-(k * k) / (2 * sigma * sigma));
      sum += w * values[clamp(i + k, 0, values.length - 1)];
      weight += w;
    }
    return sum / weight;
  });
}

function sample(values: number[], at: number) {
  const p = clamp(at, 0, values.length - 1);
  const i = Math.min(Math.floor(p), values.length - 2);
  if (i < 0) return values[0];
  return lerp(values[i], values[i + 1], smooth(0, 1, p - i));
}

type Field = { height: (x: number, z: number) => number; trail: (week: number) => TrailPoint; weeks: number };

function createField(heights: readonly number[]): Field {
  const raw = cleanHeights(heights);
  const weeks = raw.length;
  // The person's own year decides the small ridges, so no two mountains share them.
  const seed = raw.reduce((h, v, i) => (Math.imul(h, 31) + Math.round(v * 997) + i) | 0, 7) & 0xffff;

  // Close to the trail the land follows each week. Further away it only remembers the season,
  // which is what makes spurs and shoulders instead of a row of bars.
  const near = blur(raw, 0.78);
  const mid = blur(raw, 1.9);
  const far = blur(raw, 4.2);

  const span = Math.max(1, weeks - 1);
  const weekAt = (x: number) => (weeks === 1 ? 0 : (x / TRAIL_LENGTH + 0.5) * span);
  const trailX = (week: number) => (weeks === 1 ? 0 : (clamp(week, 0, span) / span - 0.5) * TRAIL_LENGTH);
  const trailZ = (x: number) =>
    1.4 + 2.3 * Math.sin(x * 0.235 + 0.5) + 0.95 * Math.sin(x * 0.61 + 2.1) + 0.28 * Math.sin(x * 1.55 + 1);

  const height = (x: number, z: number) => {
    const side = z - trailZ(x);
    const away = Math.abs(side);
    const loose = smooth(0.35, 3.4, away);
    // Bend the land more the further it is from the trail.
    const bend = loose * (2.6 * noise(x * 0.17 + 9, z * 0.17, seed) + 0.9 * noise(x * 0.46, z * 0.46 + 4, seed + 3));
    const week = weekAt(x + bend);
    const season = lerp(
      lerp(sample(near, week), sample(mid, week), smooth(0.2, 2.2, away)),
      sample(far, week),
      smooth(2, 7, away),
    );
    const ridgeHeight = RISE * Math.pow(season, 1.12);

    // The crest stands a little behind the trail, so the path crosses the face we look at.
    const crest = 1.35 + 0.55 * noise(x * 0.3, 7.7, seed + 5);
    const width = (side < -crest ? 2.5 : 3.1) + ridgeHeight * 0.42;
    const fall = (d: number) => Math.exp(-Math.pow(d / width, 1.3));
    const profile = fall(Math.abs(side + crest)) / fall(crest);

    const spur = ridges(x * 0.21 + 3, z * 0.17 + 8, seed + 11);
    const carve = lerp(1, 0.5 + 0.95 * spur, smooth(0.3, 2.6, away));
    const hills =
      loose * (0.95 * ridges(x * 0.13 + 20, z * 0.15, seed + 23) - 0.1 + 0.35 * noise(x * 0.4, z * 0.4, seed + 31));

    // The model ends in an uneven torn shore, never at a straight edge.
    const shore = 1 + 0.16 * noise(x * 0.16, z * 0.16, seed + 41) + 0.05 * noise(x * 0.6, z * 0.6, seed + 43);
    const ex = Math.abs(x) / (LAND.width / 2 - 0.8);
    const ez = Math.abs(z - (LAND.z0 + LAND.depth / 2)) / (LAND.depth / 2 - 0.6);
    const edge = Math.pow(Math.pow(ex, 3.4) + Math.pow(ez, 3.4), 1 / 3.4) * shore;
    const inland = 1 - smooth(0.74, 1, edge);

    return (FLOOR * lerp(1, 0.75, loose) + ridgeHeight * profile * carve + hills) * inland - 0.35 * (1 - inland);
  };

  return {
    height,
    weeks,
    trail: (week) => {
      const x = trailX(week);
      const z = trailZ(x);
      return { x, y: height(x, z), z };
    },
  };
}

/* ---------- cutting the sheets ---------- */

function sampleGrid(field: Field, cols: number): Grid {
  const cell = LAND.width / (cols - 1);
  const rows = Math.round(LAND.depth / cell) + 1;
  const data = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rim = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
      data[r * cols + c] = rim ? -1 : field.height(LAND.x0 + c * cell, LAND.z0 + r * cell);
    }
  }
  return { cols, rows, cell, x0: LAND.x0, z0: LAND.z0, data };
}

/** Closed outlines of the land at or above `level`. Land is always on the same side. */
function trace(grid: Grid, level: number): Ring[] {
  const { cols, rows, cell, x0, z0, data } = grid;
  const next = new Map<number, number>();
  const points = new Map<number, Point>();
  const cross = (c: number, r: number, vertical: boolean) => {
    const id = (r * cols + c) * 2 + (vertical ? 1 : 0);
    if (!points.has(id)) {
      const a = data[r * cols + c];
      const b = vertical ? data[(r + 1) * cols + c] : data[r * cols + c + 1];
      const t = clamp((level - a) / (b - a), 0.001, 0.999);
      points.set(id, { x: x0 + (c + (vertical ? 0 : t)) * cell, z: z0 + (r + (vertical ? t : 0)) * cell });
    }
    return id;
  };

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = data[r * cols + c];
      const b = data[r * cols + c + 1];
      const d = data[(r + 1) * cols + c];
      const e = data[(r + 1) * cols + c + 1];
      const code = (a >= level ? 1 : 0) | (b >= level ? 2 : 0) | (e >= level ? 4 : 0) | (d >= level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const top = () => cross(c, r, false);
      const right = () => cross(c + 1, r, true);
      const bottom = () => cross(c, r + 1, false);
      const left = () => cross(c, r, true);
      const link = (from: number, to: number) => next.set(from, to);
      switch (code) {
        case 1: link(top(), left()); break;
        case 2: link(right(), top()); break;
        case 3: link(right(), left()); break;
        case 4: link(bottom(), right()); break;
        case 6: link(bottom(), top()); break;
        case 7: link(bottom(), left()); break;
        case 8: link(left(), bottom()); break;
        case 9: link(top(), bottom()); break;
        case 11: link(right(), bottom()); break;
        case 12: link(left(), right()); break;
        case 13: link(top(), right()); break;
        case 14: link(left(), top()); break;
        default: {
          const joined = (a + b + d + e) / 4 >= level;
          if (code === 5) {
            link(top(), joined ? right() : left());
            link(bottom(), joined ? left() : right());
          } else {
            link(right(), joined ? bottom() : top());
            link(left(), joined ? top() : bottom());
          }
        }
      }
    }
  }

  const rings: Ring[] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const ring: Ring = [];
    let at: number | undefined = start;
    while (at !== undefined && next.has(at)) {
      ring.push(points.get(at) as Point);
      const to: number = next.get(at) as number;
      next.delete(at);
      at = to;
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

function area(ring: Ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j].x - ring[i].x) * (ring[j].z + ring[i].z);
  }
  return sum / 2;
}

function contains(ring: Ring, p: Point) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Straightens a ring into short knife cuts: the facets a hand with a scalpel leaves. */
function knifeCut(ring: Ring, tolerance: number): Ring {
  const n = ring.length;
  let opposite = 0;
  let best = -1;
  for (let i = 1; i < n; i++) {
    const d = (ring[i].x - ring[0].x) ** 2 + (ring[i].z - ring[0].z) ** 2;
    if (d > best) {
      best = d;
      opposite = i;
    }
  }
  const keep = new Uint8Array(n + 1);
  keep[0] = keep[opposite] = keep[n] = 1;
  const stack: [number, number][] = [[0, opposite], [opposite, n]];
  while (stack.length) {
    const [from, to] = stack.pop() as [number, number];
    const a = ring[from];
    const b = ring[to % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9;
    let far = tolerance;
    let split = -1;
    for (let i = from + 1; i < to; i++) {
      const d = Math.abs((b.x - a.x) * (a.z - ring[i].z) - (a.x - ring[i].x) * (b.z - a.z)) / len;
      if (d > far) {
        far = d;
        split = i;
      }
    }
    if (split > 0) {
      keep[split] = 1;
      stack.push([from, split], [split, to]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

function cutSheet(grid: Grid, level: number, tolerance: number, scrap: number): Piece[] {
  const rings = trace(grid, level)
    .filter((ring) => Math.abs(area(ring)) > scrap)
    .map((ring) => knifeCut(ring, tolerance))
    .filter((ring) => ring.length > 2);
  const outlines = rings.filter((ring) => area(ring) > 0).sort((a, b) => area(a) - area(b));
  const pieces: Piece[] = outlines.map((outline) => ({ outline, holes: [] }));
  for (const hole of rings) {
    if (area(hole) > 0) continue;
    pieces.find((piece) => contains(piece.outline, hole[0]))?.holes.push(hole);
  }
  return pieces;
}

function readGrid(grid: Grid, x: number, z: number) {
  const cx = clamp((x - grid.x0) / grid.cell, 0, grid.cols - 1.001);
  const cz = clamp((z - grid.z0) / grid.cell, 0, grid.rows - 1.001);
  const c = Math.floor(cx);
  const r = Math.floor(cz);
  const i = r * grid.cols + c;
  const { data, cols } = grid;
  return lerp(lerp(data[i], data[i + 1], cx - c), lerp(data[i + cols], data[i + cols + 1], cx - c), cz - r);
}

export function buildTerrain(
  heights: readonly number[],
  { step = 0.25, cols = 400, tolerance = 0.028 }: { step?: number; cols?: number; tolerance?: number } = {},
): Terrain {
  const field = createField(heights);
  const grid = sampleGrid(field, cols);
  const top = grid.data.reduce((a, b) => Math.max(a, b), 0);
  const sheets: Sheet[] = [];
  // Sheet k is cut half a step above its own base, so its top is the nearest step to the land.
  for (let k = 0; (k + 0.5) * step < top; k++) {
    const pieces = cutSheet(grid, (k + 0.5) * step, tolerance, 0.07);
    if (!pieces.length) break;
    sheets.push({ index: k, bottom: k * step, top: (k + 1) * step, pieces });
  }
  const heightAt = (x: number, z: number) => readGrid(grid, x, z);
  return {
    sheets,
    grid,
    step,
    peak: sheets.length * step,
    heightAt,
    surfaceAt: (x, z) => clamp(Math.round(heightAt(x, z) / step), 0, sheets.length) * step,
    trailAt: field.trail,
    weeks: field.weeks,
  };
}

/* ---------- flat drawings ---------- */

export type Size = { width: number; height: number };

/** Map view, seen from above. A tall drawing turns the map so the year climbs from bottom to top. */
function mapTo({ width, height }: Size) {
  const tall = height > width;
  const across = tall ? LAND.depth : LAND.width;
  const down = tall ? LAND.width : LAND.depth;
  const scale = Math.min(width / across, height / down);
  const left = (width - across * scale) / 2;
  const up = (height - down * scale) / 2;
  return (p: Point) =>
    tall
      ? { x: left + (p.z - LAND.z0) * scale, y: up + (LAND.x0 + LAND.width - p.x) * scale }
      : { x: left + (p.x - LAND.x0) * scale, y: up + (p.z - LAND.z0) * scale };
}

export function ringPath(ring: Ring, project: (p: Point) => { x: number; y: number }) {
  return (
    ring
      .map((p, i) => {
        const q = project(p);
        return `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      })
      .join("") + "Z"
  );
}

/**
 * The mountain as a contour map, lowest sheet first. `level` runs from 0 (lowest) to 1 (highest).
 * Each path is closed and can be filled, stroked or both; holes work with either fill rule.
 */
export function contourPaths(heights: readonly number[], size: Size): { d: string; level: number }[] {
  const { sheets } = buildTerrain(heights, { step: 0.42, cols: 220, tolerance: 0.02 });
  const project = mapTo(size);
  return sheets.map((sheet, i) => ({
    d: sheet.pieces
      .flatMap((piece) => [piece.outline, ...piece.holes])
      .map((ring) => ringPath(ring, project))
      .join(""),
    level: sheets.length > 1 ? i / (sheets.length - 1) : 0,
  }));
}

/** Where a week of the trail falls on the drawing made by `contourPaths` at the same size. */
export function trailPoint(heights: readonly number[], week: number, size: Size): { x: number; y: number } {
  return mapTo(size)(createField(heights).trail(week));
}
