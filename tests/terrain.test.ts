import { describe, expect, it } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import { buildTerrain, contourPaths, LAND, trailPoint, type Terrain } from "@/lib/terrain";

const year = (n: number, at: (i: number) => number) => Array.from({ length: n }, (_, i) => at(i));
const years: Record<string, number[]> = {
  "all-zero year": year(52, () => 0),
  "single-week year": [1],
  "one active week": year(52, (i) => (i === 20 ? 1 : 0)),
  "53-week year": year(53, (i) => Math.abs(Math.sin(i))),
  "empty year": [],
  "year with bad numbers": [0.2, NaN, Infinity, -3, 9],
  "sample year": sample.facts.heights,
};

const points = (t: Terrain) => t.sheets.flatMap((s) => s.pieces.flatMap((p) => [p.outline, ...p.holes])).flat();

describe("terrain", () => {
  it.each(Object.entries(years))("%s gives valid finite sheets", (_, heights) => {
    const t = buildTerrain(heights, { cols: 200 });
    expect(t.sheets.length).toBeGreaterThan(1);
    expect(t.grid.data.every(Number.isFinite)).toBe(true);
    for (const p of points(t)) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(LAND.width / 2);
    }
    for (const sheet of t.sheets) {
      expect(sheet.top).toBeGreaterThan(sheet.bottom);
      for (const piece of sheet.pieces) expect(piece.outline.length).toBeGreaterThan(2);
    }
    for (let w = 0; w < Math.max(1, heights.length); w++) {
      const p = t.trailAt(w);
      expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true);
      // The trail lies on the land the sheets are cut from.
      expect(Math.abs(t.heightAt(p.x, p.z) - p.y)).toBeLessThan(0.5);
    }
  });

  it("stands busier weeks higher along the trail", () => {
    const h = sample.facts.heights;
    const t = buildTerrain(h, { cols: 200 });
    const surface = (w: number) => t.surfaceAt(t.trailAt(w).x, t.trailAt(w).z);
    expect(surface(36)).toBeGreaterThan(surface(23) + 3);
    for (let a = 0; a < h.length; a++)
      for (let b = 0; b < h.length; b++)
        if (h[a] - h[b] > 0.2) expect(t.trailAt(a).y).toBeGreaterThan(t.trailAt(b).y);
  });

  it("moves forward through the year", () => {
    const t = buildTerrain(years["53-week year"], { cols: 120 });
    for (let w = 1; w < 53; w++) expect(t.trailAt(w).x).toBeGreaterThan(t.trailAt(w - 1).x);
  });

  it("gives the same output on every call", () => {
    const h = sample.facts.heights;
    expect(buildTerrain(h, { cols: 160 }).sheets).toEqual(buildTerrain(h, { cols: 160 }).sheets);
    expect(contourPaths(h, { width: 800, height: 500 })).toEqual(contourPaths(h, { width: 800, height: 500 }));
  });

  it.each([{ width: 1200, height: 630 }, { width: 1080, height: 1350 }])("keeps flat drawings inside $width x $height", (size) => {
    for (const heights of Object.values(years)) {
      const paths = contourPaths(heights, size);
      expect(paths.length).toBeGreaterThan(0);
      for (const { d, level } of paths) {
        expect(d).not.toMatch(/NaN|Infinity/);
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
      for (const w of [0, 25, 52]) {
        const p = trailPoint(heights, w, size);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(size.width);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(size.height);
      }
    }
  });
});
