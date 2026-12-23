// What stands in the room. Pure, so the 3D room, the flat drawing and the tests share it.
import type { SceneId, YearFacts } from "@/lib/types";

/** Anything left out is not in the room. */
export type RoomContent = {
  year: number;
  /** 0 to 1 per week, for the year board. */
  heights: number[];
  repo?: string;
  language?: string;
  mix?: { commits: number; pulls: number };
  /** 0 to 23. Without it, it is night outside. */
  hour?: number;
  note?: string;
  merge?: string;
  /** Lines of code, added and deleted. */
  lines?: number;
  bestie?: { name: string; avatarUrl: string };
  reviews?: number;
  opensource?: number;
  stars?: number;
  fame?: number;
  busiest?: boolean;
  /** The person with the trophy. */
  title?: boolean;
  /** Their profile picture, worn on the hoodie. */
  avatarUrl?: string;
};

const SHORT: Record<string, string> = { second: "s", minute: "m", hour: "h", day: "d" };

export function contentOf(facts: YearFacts): RoomContent {
  const of = (id: SceneId) => facts.facts.find((fact) => fact.id === id)?.values;
  const [repo, language, mix, clock, words] = (["repo", "language", "mix", "clock", "words"] as const).map(of);
  const [merge, lines, bestie, reviews, open, stars, fame] = (["merge", "lines", "bestie", "reviews", "opensource", "stars", "fame"] as const).map(of);
  return {
    year: facts.year,
    heights: facts.heights,
    repo: repo && String(repo.repo).split("/").pop(),
    language: language && String(language.language),
    mix: mix && { commits: Number(mix.commits), pulls: Number(mix.pullRequests) },
    hour: clock && Number(clock.at),
    note: words && String(words.message || words.word),
    merge: merge && `${merge.value}${SHORT[String(merge.unit)] ?? ""}`,
    lines: lines && Number(lines.added) + Number(lines.deleted),
    bestie: bestie && { name: String(bestie.buddy), avatarUrl: String(bestie.avatarUrl) },
    reviews: reviews && Number(reviews.total),
    opensource: open && Number(open.projects),
    stars: stars && Number(stars.total),
    fame: fame && Number(fame.stars),
    busiest: !!of("busiest"),
    title: !!of("title"),
    avatarUrl: of("title") && facts.avatarUrl,
  };
}

/** An invented room for the landing and message pages. It is nobody's data. */
export const EXAMPLE_ROOM: RoomContent = {
  year: 2026,
  heights: Array.from({ length: 52 }, (_, i) => Math.abs(Math.sin(i * 0.37) * Math.cos(i * 1.7))),
  repo: "side-project",
  language: "TypeScript",
  mix: { commits: 700, pulls: 160 },
  hour: 23,
  note: "fix it for real this time",
  merge: "41s",
  lines: 40_000,
  reviews: 38,
  opensource: 6,
  stars: 14,
  busiest: false,
  title: true,
};

/** 0 to 1 on a scale where ten times more is one step up, so small and huge years both look right. */
export const step = (value: number, most: number) => Math.min(1, Math.log10(1 + Math.max(0, value)) / Math.log10(1 + most));

export const MOST_STARS = 24;

/** 0 at night, 1 in full daylight. */
export const daylight = (hour: number) => Math.min(1, Math.max(0, Math.sin(((hour - 5.5) / 14) * Math.PI) * 1.6));

/** Sky colours, top and bottom, for the hour outside the window. */
export function skyAt(hour = 23): [string, string] {
  if (hour < 5 || hour >= 21) return ["#0d1b3d", "#34508a"];
  if (hour < 8) return ["#5a78b8", "#ffb48a"];
  if (hour < 17) return ["#4fa3e0", "#c4e8f7"];
  return ["#46508f", "#ff9a6b"];
}
