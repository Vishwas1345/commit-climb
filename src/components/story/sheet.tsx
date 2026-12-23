import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { contourPaths, trailPoint } from "@/lib/terrain";
import type { Wrap, YearFacts } from "@/lib/types";

// Shared by the poster and the share image. Both are drawn by next/og, which reads .woff but not .woff2.

const INK = "#0e1a2b";
/** Low land to high land. */
const LAND = ["#15263a", "#1b2f46", "#243b55", "#324b66", "#4a617a", "#6d8092", "#97a09f", "#bdb8a9", "#d8d0be", "#e9e1d0"];

const [round, roundExt, sans, sansExt, sansBold] = await Promise.all([
  readFile(join(process.cwd(), "node_modules/@fontsource/fredoka/files/fredoka-latin-600-normal.woff")),
  readFile(join(process.cwd(), "node_modules/@fontsource/fredoka/files/fredoka-latin-ext-600-normal.woff")),
  readFile(join(process.cwd(), "node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-400-normal.woff")),
  readFile(join(process.cwd(), "node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-ext-400-normal.woff")),
  readFile(join(process.cwd(), "node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-600-normal.woff")),
]);

export const sheetFonts = [
  { name: "Round", data: round, weight: 600 as const, style: "normal" as const },
  { name: "RoundExt", data: roundExt, weight: 600 as const, style: "normal" as const },
  { name: "Sans", data: sans, weight: 400 as const, style: "normal" as const },
  { name: "Sans", data: sansBold, weight: 600 as const, style: "normal" as const },
  { name: "SansExt", data: sansExt, weight: 400 as const, style: "normal" as const },
];

/**
 * Letters our fonts can draw. For anything else next/og would send the text to an outside
 * font or emoji service, so those strings are left out instead.
 */
export const drawable = (text: string) => /^[\u0020-\u007e\u00a0-\u00ac\u00ae-\u017e‘’“”–…]+$/.test(text);

export const sheetName = (facts: YearFacts) =>
  facts.name && facts.name.length <= 40 && drawable(facts.name) ? facts.name : facts.login;

export const titleOf = ({ story }: Wrap) => {
  const title = story.scenes.find((scene) => scene.id === "title")?.big ?? "";
  return drawable(title) ? title : "Commit Climber";
};

/** The numbers worth showing off, without the zeros. */
export function tilesOf({ facts }: Wrap, most: number): { value: string; label: string }[] {
  const of = (id: string, key: string) => Number(facts.facts.find((fact) => fact.id === id)?.values[key] ?? 0);
  const tiles: [number, string, string][] = [
    [of("hello", "total"), "contribution", "contributions"],
    [of("mix", "commits"), "commit", "commits"],
    [of("mix", "pullRequests"), "pull request", "pull requests"],
    [of("reviews", "total"), "review", "reviews"],
    [of("stars", "total"), "repo starred", "repos starred"],
    [of("hello", "streak"), "day streak", "day streak"],
    [of("opensource", "projects"), "project helped", "projects helped"],
  ];
  return tiles
    .filter(([value]) => value > 0)
    .slice(0, most)
    .map(([value, one, many]) => ({ value: value.toLocaleString("en-US"), label: value === 1 ? one : many }));
}

/** The largest type, up to `most`, at which the text fits in two rows of this width. */
export function twoRowSize(text: string, width: number, most: number): number {
  const rows = (perRow: number) => {
    let count = 1;
    let used = 0;
    for (const { length } of text.split(" ")) {
      if (length > perRow) return Infinity;
      if (used && used + 1 + length > perRow) {
        count++;
        used = length;
      } else used += (used ? 1 : 0) + length;
    }
    return count;
  };
  let size = most;
  // Fredoka's letters are a little over half as wide as they are tall.
  while (size > 24 && rows(Math.floor(width / (0.57 * size))) > 2) size -= 2;
  return size;
}

type MapProps = { heights: number[]; width: number; height: number; lantern: number; camps?: number[]; scale?: number };

/** The year seen from above: filled contours, the walked trail and the lantern. */
export function ContourMap({ heights, width, height, lantern, camps = [], scale = 1 }: MapProps) {
  const size = { width, height };
  const trail = Array.from({ length: (heights.length - 1) * 4 + 1 }, (_, i) => trailPoint(heights, i / 4, size));
  const line = trail.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
  const light = trailPoint(heights, lantern, size);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {contourPaths(heights, size).map(({ d, level }) => (
        <path
          key={level}
          d={d}
          fill={LAND[Math.round(level * (LAND.length - 1))]}
          fillRule="evenodd"
          stroke={INK}
          strokeWidth={1.1 * scale}
        />
      ))}
      <path d={line} fill="none" stroke={INK} strokeWidth={7 * scale} strokeLinecap="round" strokeLinejoin="round" opacity={0.55} />
      <path d={line} fill="none" stroke="#ffb454" strokeWidth={3.4 * scale} strokeLinecap="round" strokeLinejoin="round" />
      {camps.map((week) => {
        const { x, y } = trailPoint(heights, week, size);
        return <circle key={week} cx={x} cy={y} r={6 * scale} fill={INK} stroke="#ffb454" strokeWidth={3 * scale} />;
      })}
      <circle cx={light.x} cy={light.y} r={30 * scale} fill="#ffb454" opacity={0.14} />
      <circle cx={light.x} cy={light.y} r={19 * scale} fill="#ffb454" opacity={0.28} />
      <circle cx={light.x} cy={light.y} r={10 * scale} fill="#ffb454" stroke={INK} strokeWidth={2.5 * scale} />
    </svg>
  );
}
