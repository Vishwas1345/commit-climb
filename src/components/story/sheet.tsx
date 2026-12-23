import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { RoomContent } from "@/components/room/content";
import { RoomStill, SIGN } from "@/components/room/RoomStill";
import type { Wrap, YearFacts } from "@/lib/types";

// Shared by the poster and the share image. Both are drawn by next/og, which reads .woff but not .woff2.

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

type PictureProps = { content: RoomContent; width: number; height: number; box: [number, number, number, number] };

/** The flat room for next/og, which cannot draw words inside a drawing: the sign's name goes on top. */
export function RoomPicture({ content, width, height, box }: PictureProps) {
  const scale = width / box[2];
  const repo = content.repo && drawable(content.repo) ? content.repo : undefined;
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      <RoomStill content={{ ...content, repo }} sheet={{ width, height, box }} />
      {repo && (
        <div
          style={{
            display: "flex",
            position: "absolute",
            justifyContent: "center",
            alignItems: "center",
            left: (SIGN.x - SIGN.width / 2 - box[0]) * scale,
            top: (SIGN.y - SIGN.height / 2 - box[1]) * scale,
            width: SIGN.width * scale,
            height: SIGN.height * scale,
            color: "#fff6dc",
            fontFamily: "Round, RoundExt",
            fontSize: Math.min(52, 360 / (0.57 * repo.length)) * scale,
          }}
        >
          {repo}
        </div>
      )}
    </div>
  );
}
