import { describe, expect, it } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import { routeOf, spaceStops, type Values } from "@/components/mountain/route";
import type { SceneId } from "@/lib/types";
import { buildTerrain, LAND, type Terrain } from "@/lib/terrain";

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
      expect(p.x).toBeGreaterThanOrEqual(LAND.x0);
      expect(p.x).toBeLessThanOrEqual(LAND.x0 + LAND.width);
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

  it.each(Object.entries(years))("%s only ever goes up", (_, heights) => {
    const t = buildTerrain(heights, { cols: 120 });
    for (let w = 1; w < heights.length; w++) expect(t.trailAt(w).y).toBeGreaterThan(t.trailAt(w - 1).y);
  });

  it.each(Object.entries(years))("%s keeps the view of the trail free", (_, heights) => {
    const t = buildTerrain(heights, { cols: 160 });
    for (let w = 0; w < heights.length; w++) {
      const p = t.trailAt(w);
      for (const near of [1, 2, 3, 5]) expect(t.heightAt(p.x, p.z + near)).toBeLessThan(p.y + 0.3);
    }
  });

  it("climbs faster in a busy week than in a quiet one", () => {
    const t = buildTerrain(year(52, (i) => (i > 25 && i < 35 ? 1 : 0.05)), { cols: 120 });
    const gained = (w: number) => t.trailAt(w + 1).y - t.trailAt(w).y;
    expect(gained(30)).toBeGreaterThan(gained(10) * 2);
  });

  it("makes flat ledges to stop on and gaps to cross", () => {
    const facts = new Map(sample.facts.facts.map((fact) => [fact.id, fact.values]));
    const stops = spaceStops(
      sample.facts.scenes.map(({ id, week }) => ({ id: id as SceneId, week, values: facts.get(id) as unknown as Values })),
      52,
    );
    const route = routeOf(stops);
    const t = buildTerrain(sample.facts.heights, { cols: 300, route });
    for (const { week } of stops) expect(t.trailAt(week + 0.8).y - t.trailAt(week - 0.8).y).toBeLessThan(0.1);
    expect(route.gaps.map((gap) => gap.id)).toEqual(["merge", "lines"]);
    for (const { from, to } of route.gaps) {
      const middle = (from + to) / 2;
      expect(t.pathAt(middle).y - t.trailAt(middle).y).toBeGreaterThan(2);
    }
  });

  it("keeps stops in order and apart, also when the busiest week shares a week with another card", () => {
    const at = [0, 4, 8, 12, 16, 20, 24, 27, 31, 35, 35, 39, 43, 47, 51];
    const weeks = spaceStops(sample.facts.scenes.map(({ id }, i) => ({ id: id as SceneId, week: at[i], values: {} })), 52).map((s) => s.week);
    expect([weeks[0], weeks.at(-1)]).toEqual([0, 51]);
    for (let i = 1; i < weeks.length; i++) expect(weeks[i] - weeks[i - 1]).toBeGreaterThan(2.5);
  });

  it("moves forward through the year", () => {
    const t = buildTerrain(years["53-week year"], { cols: 120 });
    for (let w = 1; w < 53; w++) expect(t.trailAt(w).x).toBeGreaterThan(t.trailAt(w - 1).x);
  });

  it("gives the same output on every call", () => {
    const h = sample.facts.heights;
    expect(buildTerrain(h, { cols: 160 }).sheets).toEqual(buildTerrain(h, { cols: 160 }).sheets);
  });
});
