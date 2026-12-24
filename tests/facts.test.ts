import { describe, expect, it } from "vitest";
import { buildFacts } from "@/lib/facts";
import { TITLES } from "@/lib/titles";
import type { RawCommit, RawPull, RawRepo, RawShare, RawYear } from "@/lib/github";

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** GitHub's shape: a short first week from Thursday 1 January, then Sundays. */
function makeWeeks(totals: Record<number, number>) {
  return Array.from({ length: 53 }, (_, i) => ({
    start: i === 0 ? "2026-01-01" : iso(Date.parse("2026-01-04") + (i - 1) * 7 * DAY),
    total: totals[i] ?? 0,
  }));
}

/** A run of active days, with a day off before and after it. */
function makeDays(length: number) {
  return Array.from({ length: 365 }, (_, i) => ({ date: iso(Date.parse("2026-01-01") + i * DAY), total: i >= 5 && i < 5 + length ? 2 : 0 }));
}

function repo(name: string, days: Record<string, number>, extra: Partial<RawRepo> = {}): RawRepo {
  return {
    name,
    owner: name.split("/")[0],
    url: `https://github.com/${name}`,
    language: null,
    days: Object.entries(days).map(([date, commits]) => ({ date, commits })),
    ...extra,
  };
}

function commits(count: number, date: string, extra: Partial<RawCommit> = {}): RawCommit[] {
  return Array.from({ length: count }, (_, i) => ({
    repo: "ada/maps",
    url: `https://github.com/ada/maps/commit/${i}`,
    headline: "Draw the map",
    date,
    authorName: "Ada",
    ...extra,
  }));
}

function share(name: string, work: Partial<RawShare>): RawShare {
  const [owner] = name.split("/");
  return { name, owner, url: `https://github.com/${name}`, language: null, commits: 0, pullRequests: 0, reviews: 0, issues: 0, ...work };
}

function year(extra: Partial<RawYear>): RawYear {
  const weeks = extra.weeks ?? makeWeeks({ 1: 5 });
  return {
    login: "ada",
    name: "Ada",
    avatarUrl: "https://avatars.githubusercontent.com/u/1",
    through: "2026-12-31",
    weeks,
    publicTotal: weeks.reduce((sum, week) => sum + week.total, 0),
    days: weeks.map((week) => ({ date: week.start, total: week.total })),
    repos: [],
    counts: { commits: 0, pullRequests: 0, reviews: 0, issues: 0 },
    shares: [],
    starred: { count: 0, atLeast: false },
    pulls: [],
    own: [],
    before: null,
    commits: [],
    points: { used: 0, remaining: 5000 },
    ...extra,
  };
}

const fact = (raw: RawYear, id: string) => buildFacts(raw)?.facts.find((item) => item.id === id);
const sceneIds = (raw: RawYear) => buildFacts(raw)?.scenes.map((scene) => scene.id);
const counts = (work: Partial<RawYear["counts"]>) => ({ commits: 0, pullRequests: 0, reviews: 0, issues: 0, ...work });

describe("the whole year", () => {
  it("returns null when nothing is public, even if private counts are shown on the profile", () => {
    expect(buildFacts(year({ weeks: makeWeeks({}) }))).toBeNull();
    expect(buildFacts(year({ weeks: makeWeeks({ 3: 9 }), publicTotal: 0 }))).toBeNull();
  });

  it("gives a very quiet year a hello and a title, and no empty cards", () => {
    expect(sceneIds(year({}))).toEqual(["hello", "title"]);
    expect(fact(year({}), "title")!.values).toEqual({ role: "quiet", amount: 5 });
  });

  it("keeps ordinary weeks visible next to one huge week", () => {
    const heights = buildFacts(year({ weeks: makeWeeks({ 1: 1000, 2: 40 }) }))!.heights;
    expect(heights[1]).toBe(1);
    expect(heights[2]).toBeGreaterThan(0.15);
  });

  it("orders cards by week, so the lantern only moves forward, and keeps the busiest week in its place", () => {
    const facts = buildFacts(
      year({
        weeks: makeWeeks({ 1: 5, 10: 4, 30: 90 }),
        counts: counts({ commits: 9, pullRequests: 2 }),
        shares: [share("ada/maps", { commits: 9, language: "Go" }), share("bob/lamp", { pullRequests: 2, reviews: 1 })],
        starred: { count: 3, atLeast: false },
      }),
    )!;
    const stops = facts.scenes.map((scene) => scene.week);
    expect(stops).toEqual([...stops].sort((a, b) => a - b));
    expect(facts.scenes.find((scene) => scene.id === "busiest")!.week).toBe(30);
    expect(facts.scenes.map((scene) => scene.id).sort()).toEqual(facts.facts.map(({ id }) => id).sort());
  });

  it("counts the longest run of active days", () => {
    const days = [1, 2, 0, 1, 1, 4, 0].map((total, i) => ({ date: `2026-01-0${i + 1}`, total }));
    expect(fact(year({ days }), "hello")!.values.streak).toBe(3);
  });

  it("drops a card when its proof is not a GitHub link", () => {
    const raw = year({ shares: [share("ada/maps", { commits: 3, url: "https://example.com/ada/maps" })] });
    expect(sceneIds(raw)).not.toContain("repo");
  });

  it("cleans names written by strangers", () => {
    expect(buildFacts(year({ name: "Ada\u202e\u0000\nLovelace" }))!.name).toBe("Ada Lovelace");
  });
});

describe("repos", () => {
  const maps = share("ada/maps", { commits: 20 });
  const lamp = share("bob/lamp", { commits: 5, pullRequests: 9, reviews: 8 });

  it("picks the repo with the most work of every kind, not only commits", () => {
    const top = fact(year({ shares: [maps, lamp] }), "repo")!;
    expect(top.values).toEqual({ repo: "bob/lamp", total: 22 });
    expect(top.bars).toEqual([{ name: "lamp", value: 22 }, { name: "maps", value: 20 }]);
  });

  it("passes over a repo filled by a script", () => {
    const raw = year({
      shares: [share("ada/log", { commits: 900 }), maps],
      commits: commits(10, "2026-01-07T12:00:00Z", { repo: "ada/log", headline: "Auto update data" }),
    });
    expect(fact(raw, "repo")!.values.repo).toBe("ada/maps");
  });

  it("names the repo with the most reviews, and skips the card without any", () => {
    const raw = year({ shares: [maps, lamp], counts: counts({ reviews: 8 }) });
    expect(fact(raw, "reviews")!.values).toEqual({ repo: "bob/lamp", here: 8, total: 8 });
    expect(fact(year({ shares: [maps] }), "reviews")).toBeUndefined();
  });

  it("counts open source only outside the person's own account, whatever the letter case", () => {
    const raw = year({ shares: [share("Ada/maps", { commits: 50 }), lamp] });
    expect(fact(raw, "opensource")!.values).toEqual({ total: 22, projects: 1 });
    expect(fact(year({ shares: [maps] }), "opensource")).toBeUndefined();
  });
});

describe("stars", () => {
  it("says at least when we stopped counting, and is skipped at zero", () => {
    expect(fact(year({ starred: { count: 1000, atLeast: true } }), "stars")!.label).toBe("At least 1,000 repos starred in 2026");
    expect(fact(year({}), "stars")).toBeUndefined();
  });
});

describe("busiest week", () => {
  it("links to exactly that week, and ends the last one on 31 December", () => {
    const busiest = fact(year({ weeks: makeWeeks({ 1: 5, 2: 50, 3: 7 }) }), "busiest")!;
    expect(busiest.label).toBe("50 contributions in the week of 11 January");
    expect(busiest.proofUrl).toContain("from=2026-01-11&to=2026-01-17");
    expect(fact(year({ weeks: makeWeeks({ 1: 5, 2: 5, 52: 50 }) }), "busiest")!.proofUrl).toContain("from=2026-12-27&to=2026-12-31");
  });

  it("is skipped with fewer than 3 active weeks", () => {
    expect(fact(year({ weeks: makeWeeks({ 1: 5, 2: 50 }) }), "busiest")).toBeUndefined();
  });
});

describe("habit", () => {
  const repos = [repo("ada/maps", { "2026-01-07": 40 })];
  const style = (list: RawCommit[]) => fact(year({ repos, commits: list }), "clock")?.values.style;

  it("reads the commit's own clock and date, not UTC", () => {
    expect(style(commits(30, "2026-01-07T23:30:00+05:30"))).toBe("night"); // 18:00 UTC
    expect(style(commits(30, "2026-01-07T14:00:00-08:00"))).toBeUndefined(); // 22:00 UTC
    expect(fact(year({ repos, commits: commits(30, "2026-01-07T14:00:00-08:00") }), "clock")!.values).toMatchObject({ hour: "2 pm", at: 14, count: 30 });
    expect(style(commits(30, "2026-01-11T18:00:00-08:00"))).toBe("weekend"); // Monday in UTC
    expect(style(commits(30, "2026-01-07T06:00:00Z"))).toBe("early");
  });

  it("needs 30 commits that were not automated", () => {
    const night = "2026-01-07T23:30:00Z";
    expect(style([...commits(29, night), ...commits(20, night, { authorName: "github-actions[bot]" })])).toBeUndefined();
  });
});

describe("commit words", () => {
  const said = (...headlines: string[]) => commits(40, "2026-01-07T12:00:00Z").map((commit, i) => ({ ...commit, headline: headlines[i % headlines.length] }));

  it("finds the favourite word, without dull ones, and the laziest message", () => {
    const { values } = fact(year({ commits: said("fix the map and the lamp", "fix the rope", "Update", "v1.2") }), "words")!;
    expect(values).toMatchObject({ word: "fix", count: 20, checked: 40, message: "Update" });
  });

  it("never puts swearing on a card", () => {
    const { values } = fact(year({ commits: said("fucking map", "shit map", "wtf fuck") }), "words")!;
    expect(values).toMatchObject({ word: "map" });
    expect(String(values.message ?? "")).toBe("");
  });
});

describe("pull request cards", () => {
  const pull = (seconds: number | null, extra: Partial<RawPull> = {}): RawPull => ({
    repo: "bob/lamp",
    url: `https://github.com/bob/lamp/pull/${seconds}`,
    createdAt: "2026-02-01T00:00:00Z",
    mergedAt: seconds === null ? null : new Date(Date.parse("2026-02-01T00:00:00Z") + seconds * 1000).toISOString(),
    added: 10,
    deleted: 4,
    reviewers: [],
    reviewed: false,
    ...extra,
  });
  const person = (login: string) => ({ login, avatarUrl: "https://avatars.githubusercontent.com/u/2" });

  it.each([[93, 93, "second"], [600, 10, "minute"], [3 * 3600, 3, "hour"], [5 * 86_400, 5, "day"]])(
    "says %i seconds in the best unit",
    (seconds, value, unit) => {
      const found = fact(year({ pulls: [pull(null), pull(9e6), pull(seconds)] }), "merge")!;
      expect(found.values).toMatchObject({ value, unit });
      expect(found.proofUrl).toBe(`https://github.com/bob/lamp/pull/${seconds}`);
    },
  );

  it("adds up lines and names the biggest one", () => {
    const { values } = fact(year({ pulls: [pull(1), pull(2, { added: 500 })] }), "lines")!;
    expect(values).toMatchObject({ added: 510, deleted: 8, pulls: 2, biggest: 504, biggestUrl: "https://github.com/bob/lamp/pull/2" });
  });

  it("picks the person who reviewed most, but one review is not a friendship", () => {
    const both = [pull(1, { reviewers: [person("Bob"), person("Eve")] }), pull(2, { reviewers: [person("Eve")] })];
    expect(fact(year({ pulls: both }), "bestie")!.values).toMatchObject({ buddy: "Eve", buddyKey: "eve", count: 2 });
    expect(fact(year({ pulls: both.slice(0, 1) }), "bestie")).toBeUndefined();
  });
});

describe("fame", () => {
  it("needs ten stars", () => {
    const own = (stars: number) => [{ name: "maps", url: "https://github.com/ada/maps", stars }];
    expect(fact(year({ own: own(9) }), "fame")).toBeUndefined();
    expect(fact(year({ own: own(10) }), "fame")!.values).toMatchObject({ stars: 10, allStars: 10 });
  });
});

describe("title", () => {
  // On and off all year, so no special title fits.
  const weeks = makeWeeks(Object.fromEntries(Array.from({ length: 26 }, (_, i) => [i * 2, 20])));
  const role = (extra: Partial<RawYear>) => fact(year({ weeks, ...extra }), "title")!.values.role;

  it.each([
    ["pullRequests", { commits: 700, pullRequests: 116, reviews: 4 }],
    ["commits", { commits: 700, pullRequests: 20 }],
    ["reviews", { commits: 100, pullRequests: 60, reviews: 80 }],
    ["issues", { commits: 8, issues: 40 }],
  ] as const)("goes to %s", (expected, work) => {
    expect(role({ counts: counts(work) })).toBe(expected);
  });

  it("prefers open source over plain commits when most work is in other people's projects", () => {
    expect(role({ counts: counts({ commits: 100 }), shares: [share("bob/lamp", { commits: 90 })] })).toBe("opensource");
  });

  const merge = (seconds: number): RawPull => ({
    repo: "ada/maps", url: "https://github.com/ada/maps/pull/1", createdAt: "2026-03-01T10:00:00Z",
    mergedAt: new Date(Date.parse("2026-03-01T10:00:00Z") + seconds * 1000).toISOString(), added: 10, deleted: 2, reviewers: [], reviewed: false,
  });

  it("gives the title to whatever stands out most", () => {
    const total = weeks.reduce((sum, week) => sum + week.total, 0);
    expect(role({ pulls: [merge(7)] })).toBe("speedrunMerger");
    // 26 times last year is as far as that title goes, so it beats 7 seconds.
    expect(role({ pulls: [merge(7)], before: total / 26 })).toBe("rocketCoder");
  });

  it("does not count a title that is only just reached", () => {
    expect(role({ pulls: [merge(29)], counts: counts({ commits: 700, pullRequests: 116 }) })).toBe("pullRequests");
  });

  it("moves on to the next title instead of giving full points to the easier one", () => {
    const run = (length: number) => makeDays(length);
    expect(role({ days: run(99) })).toBe("streakKeeper");
    expect(role({ days: run(330) })).not.toBe("streakKeeper");
  });

  it("lets titles with an upper limit win too", () => {
    const spread = (total: number) => makeWeeks(Object.fromEntries(Array.from({ length: 26 }, (_, i) => [i * 2, total / 26])));
    expect(role({ weeks: spread(4992) })).toBe("thousandClub");
    expect(role({ before: 107 })).toBe("levelUpLegend");
  });

  it("links to the pull request it talks about", () => {
    expect(fact(year({ weeks, pulls: [merge(7)] }), "title")!.proofUrl).toBe("https://github.com/ada/maps/pull/1");
  });

  it("does not call work unreviewed when the reviewer is hidden or was not read", () => {
    const many = (reviewed: boolean | null) => Array.from({ length: 40 }, (_, i) => ({ ...merge(9e4), reviewed, ...(i < 5 && { mergedAt: null }) }));
    expect(role({ pulls: many(false) })).toBe("selfMergeSamurai");
    expect(role({ pulls: many(null) })).not.toBe("selfMergeSamurai");
    expect(role({ pulls: many(true) })).toBe("teamPlayer");
  });

  it("does not thank anyone for a repo that a script looks after", () => {
    const monthly = Array.from({ length: 12 }, (_, i) => ({ date: `2026-${String(i + 1).padStart(2, "0")}-05`, commits: 1 }));
    const by = (headline: string) => ({
      repos: [{ name: "ada/maps", owner: "ada", url: "https://github.com/ada/maps", language: null, days: monthly }],
      commits: [{ ...commits(1, "2026-03-03T12:10:00+01:00")[0], repo: "ada/maps", headline }],
    });
    expect(role(by("Draw a map"))).toBe("loyalGardener");
    expect(role(by("auto update"))).not.toBe("loyalGardener");
  });

  it("keeps Midnight away from titles that already name a time", () => {
    const night = fact(year({ weeks, commits: commits(40, "2026-03-03T02:10:00+01:00") }), "title")!.values;
    expect(["vampireCoder", "clockworkCoder"]).toContain(night.role);
    expect(night).not.toHaveProperty("style");
  });

  it("gives anyone below 50 contributions the cosy one, whatever else they did", () => {
    expect(role({ weeks: makeWeeks({ 1: 49 }), pulls: [merge(1)] })).toBe("quiet");
  });

  it("has 100 different titles that fit on the poster, each with a sensible line", () => {
    const titles = Object.values(TITLES);
    expect(titles).toHaveLength(100);
    expect(new Set(titles.map(({ name }) => name)).size).toBe(100);
    for (const { name, line } of titles) {
      expect(name).toMatch(/^[A-Z][A-Za-z ]{5,21}$/);
      for (const shown of [1, 47, 1_234_567]) {
        expect(line(shown)).not.toMatch(/undefined|NaN/);
        expect(line(shown).length).toBeLessThan(120);
      }
    }
  });
});
