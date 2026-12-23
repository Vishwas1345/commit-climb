// Small handmade things that stand on or hang above the model.
import * as THREE from "three";
import type { Terrain } from "@/lib/terrain";
import { randomFrom } from "./groves";

/** Joins plain geometries that all have position and normal and no index. */
export function join(parts: THREE.BufferGeometry[]) {
  const merged = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const arrays = parts.map((part) => (part.index ? part.toNonIndexed() : part).getAttribute(name).array as Float32Array);
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of arrays) {
      all.set(a, at);
      at += a.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  parts.forEach((part) => part.dispose());
  return merged;
}

/** The whole stack as one mesh: a flat top and a visible cut edge for every sheet. */
export function stackGeometry(terrain: Terrain) {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const low = new THREE.Color("#5d7590");
  const high = new THREE.Color("#f3eadb");
  const tint = new THREE.Color();
  const random = randomFrom(5);
  // Highest sheets first, so hidden paper below is skipped early by the depth test.
  for (const sheet of [...terrain.sheets].reverse()) {
    const t = Math.pow(sheet.index / Math.max(10, terrain.sheets.length - 1), 0.6);
    tint.copy(low).lerp(high, t).multiplyScalar(0.96 + random() * 0.08);
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
      position.push(x, y, z);
      normal.push(nx, ny, nz);
      color.push(tint.r, tint.g, tint.b);
    };
    for (const piece of sheet.pieces) {
      const outline = piece.outline.map((p) => new THREE.Vector2(p.x, p.z));
      const holes = piece.holes.map((hole) => hole.map((p) => new THREE.Vector2(p.x, p.z)));
      const flat = [...outline, ...holes.flat()];
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outline, holes)) {
        const p = flat[a];
        const q = flat[b];
        const r = flat[c];
        const up = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) < 0;
        for (const v of up ? [p, q, r] : [p, r, q]) push(v.x, sheet.top, v.y, 0, 1, 0);
      }
      for (const ring of [piece.outline, ...piece.holes]) {
        // Land is always on the same side of a ring, so one rule gives the outward side.
        const sides = ring.map((a, i) => {
          const b = ring[(i + 1) % ring.length];
          const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          return { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
        });
        // Card bends round a gentle curve and only creases at a real corner.
        const bend = (own: { x: number; z: number }, other: { x: number; z: number }) => {
          if (own.x * other.x + own.z * other.z < 0.45) return own;
          const length = Math.hypot(own.x + other.x, own.z + other.z);
          return { x: (own.x + other.x) / length, z: (own.z + other.z) / length };
        };
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          const na = bend(sides[i], sides[(i + ring.length - 1) % ring.length]);
          const nb = bend(sides[i], sides[(i + 1) % ring.length]);
          const quad = [
            [a, sheet.bottom], [a, sheet.top], [b, sheet.top],
            [a, sheet.bottom], [b, sheet.top], [b, sheet.bottom],
          ] as const;
          for (const [p, y] of quad) push(p.x, y, p.z, (p === a ? na : nb).x, 0, (p === a ? na : nb).z);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  return geometry;
}

/** A pine folded from three paper cones. */
export function treeGeometry() {
  return join(
    [
      [0.2, 0.34, 0.24],
      [0.155, 0.3, 0.42],
      [0.105, 0.26, 0.6],
    ].map(([r, h, y], i) => new THREE.ConeGeometry(r, h, 6, 1, true).rotateY(i * 0.5).translate(0, y, 0)),
  );
}

/** A folded ridge tent for base camp. */
export function tentGeometry() {
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const faces = [
    [p(-0.34, 0, 0.36), p(0.34, 0, 0.36), p(0.34, 0.42, 0)],
    [p(-0.34, 0, 0.36), p(0.34, 0.42, 0), p(-0.34, 0.42, 0)],
    [p(0.34, 0, -0.36), p(-0.34, 0, -0.36), p(-0.34, 0.42, 0)],
    [p(0.34, 0, -0.36), p(-0.34, 0.42, 0), p(0.34, 0.42, 0)],
    [p(-0.33, 0, -0.35), p(-0.33, 0, 0.06), p(-0.33, 0.41, 0)],
  ];
  const geometry = new THREE.BufferGeometry().setFromPoints(faces.flat());
  geometry.computeVertexNormals();
  return geometry;
}

/** A flat cloud with a scalloped top, cut from one sheet. */
export function cloudGeometry(width: number, seed: number) {
  const random = randomFrom(seed);
  const lobes = Array.from({ length: 5 }, (_, i) => ({
    x: ((i - 2) / 2) * width * 0.36,
    r: width * (i === 0 || i === 4 ? 0.13 : 0.19 + random() * 0.09),
  }));
  const shape = new THREE.Shape();
  const half = width * 0.52;
  shape.moveTo(-half, 0);
  const points = 72;
  for (let i = 1; i < points; i++) {
    const x = -half + (i / points) * half * 2;
    let y = 0.02 * width;
    for (const lobe of lobes) {
      const dx = (x - lobe.x) / lobe.r;
      if (Math.abs(dx) < 1) y = Math.max(y, lobe.r * (0.35 + Math.sqrt(1 - dx * dx)));
    }
    shape.lineTo(x, y);
  }
  shape.lineTo(half, 0);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 1 });
}

/** The climber: a folded paper cloak, a hood and a pack, facing along +x. */
export function climberGeometry() {
  return join([
    new THREE.ConeGeometry(0.15, 0.47, 7, 1, true).translate(0, 0.235, 0),
    new THREE.IcosahedronGeometry(0.056, 0).translate(0.02, 0.385, 0),
    new THREE.ConeGeometry(0.088, 0.19, 7, 1, true).rotateZ(0.2).translate(-0.005, 0.445, 0),
    new THREE.BoxGeometry(0.085, 0.15, 0.13).rotateZ(-0.28).translate(-0.095, 0.25, 0),
  ]);
}
