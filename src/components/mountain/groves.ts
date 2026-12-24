import { LAND, type Terrain } from "@/lib/terrain";

export type Tree = { x: number; y: number; z: number; size: number; tall: number; turn: number };

/** Repeatable random numbers from 0 to 1. */
export function randomFrom(seed: number) {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/** Where the pines stand: in small groves on the lower sheets, clear of the trail. */
export function plantTrees(terrain: Terrain, count: number): Tree[] {
  const random = randomFrom(97);
  const trail = Array.from({ length: 161 }, (_, k) => terrain.trailAt((k / 160) * (terrain.weeks - 1)));
  const trees: Tree[] = [];
  for (let tries = 0; trees.length < count && tries < count * 14; tries++) {
    const cx = LAND.x0 + random() * LAND.width;
    const cz = LAND.z0 + random() * LAND.depth;
    if (terrain.heightAt(cx, cz) < 0.4) continue;
    const grove = 3 + Math.floor(random() * 9);
    for (let i = 0; i < grove && trees.length < count; i++) {
      const x = cx + (random() + random() - 1) * 1.7;
      const z = cz + (random() + random() - 1) * 1.7;
      const h = terrain.heightAt(x, z);
      const y = terrain.surfaceAt(x, z);
      if (h < 0.3 || h > 4.6 + 2 * random()) continue;
      const foot = 0.14;
      const level = [[foot, 0], [-foot, 0], [0, foot], [0, -foot]].every(([a, b]) => terrain.surfaceAt(x + a, z + b) === y);
      if (!level || Math.hypot(trail[0].x - x, trail[0].z - z) < 2 || trail.some((p) => Math.hypot(p.x - x, p.z - z) < (z > p.z ? 1.9 : 1.5))) continue;
      const size = 0.62 + random() * 0.65;
      trees.push({ x, y, z, size, tall: size * (0.9 + random() * 0.4), turn: random() * Math.PI });
    }
  }
  return trees;
}
