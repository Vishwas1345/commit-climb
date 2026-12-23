// Turns one raw year into facts and scenes. Pure: no network, no clock.

import type { Counts, RawCommit, RawRepo, RawShare, RawYear } from "./github";
import { YEAR, type Fact, type SceneFacts, type YearFacts } from "./types";

const MIN_ACTIVE_WEEKS = 3;
const MIN_COMMITS_CHECKED = 30;
const MOST_BARS = 3;
/** A pull request usually holds several commits, so commits weigh less when we pick a title. */
const COMMITS_PER_POINT = 8;
const STARS_PER_POINT = 4;
const QUIET_YEAR = 50;
const FAMOUS = 10;
const LAZY_LETTERS = 15;
/** Too common to say anything about a person, or written by git itself. */
const DULL_WORDS = new Set("the and for with from into this that when not all use via its are was has have but now out new merge pull request branch main master".split(" "));
const RUDE = /\b(f+u+c+k|s+h+i+t|c+u+n+t|b+i+t+c+h|n+i+g+g|f+a+g|r+e+t+a+r+d|w+h+o+r+e|s+l+u+t|p+o+r+n)/i;
const DAY_MS = 86_400_000;

/** What someone did most. The words for it live in story.ts. */
export type Role = "commits" | "pullRequests" | "reviews" | "issues" | "opensource" | "stars" | "quiet";

/** Removes control and invisible direction characters from strangers' text, and limits its length. */
function clean(text: string | null, max: number): string {
  const plain = (text ?? "")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const letters = [...plain];
  return letters.length <= max ? plain : `${letters.slice(0, max - 1).join("").trimEnd()}…`;
}

function isAutomated(commit: RawCommit): boolean {
  return (
    /\[bot\]|^(github[- ]actions?|dependabot|renovate|semantic-release)\b/i.test(commit.authorName) ||
    /\[(skip ci|ci skip)\]|^(auto|automated|automatic|scheduled)[- ]?(commit|update|sync|backup|deploy|build|generated)\b|\b(by|via|with) (github actions?|a bot)\b/i.test(
      commit.headline,
    )
  );
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** "6 September" */
function dayMonth(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

const shortName = (repo: string) => repo.slice(repo.indexOf("/") + 1);
const plural = (count: number, word: string) => `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const all = (work: Counts) => work.commits + work.pullRequests + work.reviews + work.issues;

/** "11 pm" */
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

function longestBreak(days: RawYear["days"]): number {
  const active = days.flatMap(({ total }, i) => (total > 0 ? [i] : []));
  return Math.max(0, ...active.slice(1).map((day, i) => day - active[i] - 1));
}

function longestStreak(days: RawYear["days"]): number {
  let best = 0;
  let run = 0;
  for (const { total } of days) {
    run = total > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function buildFacts(raw: RawYear): YearFacts | null {
  const { login, weeks, through, counts } = raw;
  const totals = weeks.map((week) => week.total);
  const total = sum(totals);
  if (total === 0 || raw.publicTotal <= 0) return null;

  const max = Math.max(...totals);
  const lastWeek = weeks.length - 1;
  const from = `${YEAR}-01-01`;
  const weekEnd = (week: number) => (week === lastWeek ? through : addDays(weeks[week + 1].start, -1));
  const profile = (start: string, end: string) => `https://github.com/${login}?tab=overview&from=${start}&to=${end}`;
  const search = (query: string) =>
    `https://github.com/search?type=pullrequests&q=${encodeURIComponent(`${query} is:public`)}`;
  const inYear = `${from}..${through}`;
  const commitsBy = (url: string) => `${url}/commits?author=${login}&since=${from}&until=${through}`;

  const sample = raw.commits.filter((commit) => commit.date.startsWith(`${YEAR}-`));
  const commits = sample.filter((commit) => !isAutomated(commit));
  // A repository filled mostly by a script is nobody's favourite project.
  const byScript = (repo: RawRepo | RawShare) => {
    const every = sample.filter((commit) => commit.repo === repo.name).length;
    const own = commits.filter((commit) => commit.repo === repo.name).length;
    return own < every / 2;
  };
  const shares = raw.shares.filter((share) => !byScript(share));
  const ranked = (value: (share: RawShare) => number) =>
    shares.filter((share) => value(share) > 0).sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  const barsOf = (list: RawShare[], value: (share: RawShare) => number) =>
    list.slice(0, MOST_BARS).map((share) => ({ name: shortName(share.name), value: value(share) }));

  function hello(): Fact {
    const streak = longestStreak(raw.days);
    return {
      id: "hello",
      // "On the profile", because some people choose to include private counts there.
      label: `${plural(total, "contribution")} on the GitHub profile in ${YEAR}`,
      values: { total, perDay: Math.round(total / raw.days.length), streak, ...(raw.before && { before: raw.before }) },
      proofUrl: profile(from, through),
    };
  }

  function topRepo(): Fact | null {
    const list = ranked(all);
    const top = list[0];
    if (!top) return null;
    return {
      id: "repo",
      label: `${plural(all(top), "contribution")} to ${top.name}`,
      values: { repo: top.name, total: all(top) },
      bars: barsOf(list, all),
      proofUrl: top.commits ? commitsBy(top.url) : search(`repo:${top.name} involves:${login} updated:>=${from}`),
    };
  }

  function mix(): Fact | null {
    if (counts.commits + counts.pullRequests === 0) return null;
    const bars = [
      { name: "Commits", value: counts.commits },
      { name: "Pull requests", value: counts.pullRequests },
      { name: "Reviews", value: counts.reviews },
      { name: "Issues", value: counts.issues },
    ];
    return {
      id: "mix",
      label: `${plural(counts.commits, "commit")} and ${plural(counts.pullRequests, "pull request")} in public repos`,
      values: { commits: counts.commits, pullRequests: counts.pullRequests },
      bars: bars.filter((bar) => bar.value > 0),
      proofUrl: counts.pullRequests ? search(`author:${login} type:pr created:${inYear}`) : profile(from, through),
    };
  }

  function reviews(): Fact | null {
    const list = ranked((share) => share.reviews);
    const top = list[0];
    if (!top) return null;
    return {
      id: "reviews",
      label: `${plural(top.reviews, "pull request")} reviewed in ${top.name}`,
      values: { repo: top.name, here: top.reviews, total: counts.reviews },
      bars: barsOf(list, (share) => share.reviews),
      proofUrl: search(`repo:${top.name} reviewed-by:${login} type:pr`),
    };
  }

  const others = ranked(all).filter((share) => share.owner.toLowerCase() !== login.toLowerCase());
  const openSourceTotal = sum(others.map(all));

  function openSource(): Fact | null {
    if (!others.length) return null;
    return {
      id: "opensource",
      label: `${plural(openSourceTotal, "contribution")} to ${plural(others.length, "public project")} outside the own account`,
      values: { total: openSourceTotal, projects: others.length },
      bars: barsOf(others, all),
      proofUrl: search(`author:${login} -user:${login} type:pr created:${inYear}`),
    };
  }

  function stars(): Fact | null {
    const { count, atLeast } = raw.starred;
    if (!count) return null;
    return {
      id: "stars",
      label: `${atLeast ? "At least " : ""}${plural(count, "repo")} starred in ${YEAR}`,
      values: { total: count, atLeast: atLeast ? 1 : 0 },
      proofUrl: `https://github.com/${login}?tab=stars`,
    };
  }

  function language(): Fact | null {
    const byLanguage = new Map<string, number>();
    for (const share of shares) {
      if (share.language) byLanguage.set(share.language, (byLanguage.get(share.language) ?? 0) + share.commits);
    }
    const list = [...byLanguage].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
    const top = list[0];
    if (!top) return null;
    const [name, value] = top;
    const percent = Math.round((value / sum(shares.map((share) => share.commits))) * 100);
    const example = ranked((share) => (share.language === name ? share.commits : 0))[0];
    return {
      id: "language",
      label: `${percent}% of public commits went to repos that are mostly ${name}`,
      values: { language: name, percent },
      bars: list.slice(0, MOST_BARS).map(([language, commits]) => ({ name: language, value: commits })),
      proofUrl: example.url,
    };
  }

  const busiestWeek = totals.indexOf(max);
  function busiest(): Fact | null {
    if (totals.filter((value) => value > 0).length < MIN_ACTIVE_WEEKS) return null;
    const { start } = weeks[busiestWeek];
    return {
      id: "busiest",
      label: `${plural(max, "contribution")} in the week of ${dayMonth(start)}`,
      values: { total: max, start, rest: longestBreak(raw.days) },
      proofUrl: profile(start, weekEnd(busiestWeek)),
    };
  }

  // The hour and day are read from the text, so they stay in the commit's own time zone.
  const hourOf = (commit: RawCommit) => Number(commit.date.slice(11, 13));
  const isWeekend = (commit: RawCommit) => new Date(commit.date.slice(0, 10)).getUTCDay() % 6 === 0;

  /** Night, early or weekend, only when it clearly stands out. */
  function habit(): { style: string; when: string; percent: number } | null {
    // Each limit is well above the share that evenly spread commits would give (33%, 17%, 29%).
    const patterns = [
      { style: "night", when: "between 9 pm and 5 am", limit: 0.45, test: (c: RawCommit) => hourOf(c) >= 21 || hourOf(c) < 5 },
      { style: "early", when: "between 5 am and 9 am", limit: 0.3, test: (c: RawCommit) => hourOf(c) >= 5 && hourOf(c) < 9 },
      { style: "weekend", when: "on a Saturday or Sunday", limit: 0.4, test: isWeekend },
    ];
    for (const { style, when, limit, test } of patterns) {
      const share = commits.filter(test).length / commits.length;
      if (share >= limit) return { style, when, percent: Math.round(share * 100) };
    }
    return null;
  }
  const rhythm = commits.length >= MIN_COMMITS_CHECKED ? habit() : null;

  function powerHour(): Fact | null {
    if (commits.length < MIN_COMMITS_CHECKED) return null;
    const hours = Array.from({ length: 24 }, (_, hour) => commits.filter((commit) => hourOf(commit) === hour));
    const peak = hours.reduce((best, list, hour) => (list.length > hours[best].length ? hour : best), 0);
    const inRepo = (repo: RawRepo) => hours[peak].filter((commit) => commit.repo === repo.name).length;
    const example = [...raw.repos].sort((a, b) => inRepo(b) - inRepo(a))[0];
    if (!example) return null;
    return {
      id: "clock",
      label: `${plural(hours[peak].length, "commit")} around ${clock(peak)}, out of ${commits.length} we checked`,
      values: { hour: clock(peak), at: peak, count: hours[peak].length, checked: commits.length, ...rhythm },
      bars: hours.map((list, hour) => ({ name: clock(hour), value: list.length })),
      proofUrl: commitsBy(example.url),
    };
  }

  function words(): Fact | null {
    if (commits.length < MIN_COMMITS_CHECKED) return null;
    const uses = new Map<string, number>();
    for (const { headline } of commits) {
      for (const word of new Set(headline.toLowerCase().match(/\b[a-z]{3,14}\b/g))) {
        if (!DULL_WORDS.has(word) && !RUDE.test(word)) uses.set(word, (uses.get(word) ?? 0) + 1);
      }
    }
    const [top] = [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!top || top[1] < 5) return null;
    // Digits are left out: a version number is a release, not a lazy message.
    const lazy = commits
      .map((commit) => ({ text: clean(commit.headline, 40), url: commit.url }))
      .filter(({ text }) => text && text.length <= LAZY_LETTERS && !/\d/.test(text) && !RUDE.test(text))
      .sort((a, b) => a.text.length - b.text.length)[0];
    return {
      id: "words",
      label: `“${top[0]}” is in ${plural(top[1], "commit message")}, out of ${commits.length} we checked`,
      values: { word: top[0], count: top[1], checked: commits.length, ...(lazy && { message: lazy.text, messageUrl: lazy.url }) },
      proofUrl: `https://github.com/search?type=commits&q=${encodeURIComponent(`author:${login} ${top[0]}`)}`,
    };
  }

  function fastestMerge(): Fact | null {
    const merged = raw.pulls
      .flatMap((pull) => (pull.mergedAt ? [{ ...pull, seconds: (Date.parse(pull.mergedAt) - Date.parse(pull.createdAt)) / 1000 }] : []))
      .sort((a, b) => a.seconds - b.seconds);
    const fastest = merged[0];
    if (!fastest) return null;
    const slowest = merged[merged.length - 1];
    const { seconds } = fastest;
    // Two of a unit before moving up to the next: "93 seconds" is funnier than "1 minute", and exact.
    const [size, unit] = seconds < 120 ? [1, "second"] : seconds < 7200 ? [60, "minute"] : seconds < 172_800 ? [3600, "hour"] : [86_400, "day"];
    const value = Math.floor(seconds / (size as number));
    return {
      id: "merge",
      label: `Merged ${plural(value, unit as string)} after it was opened, in ${fastest.repo}`,
      values: {
        repo: fastest.repo,
        value,
        unit: unit as string,
        seconds,
        pulls: raw.pulls.length,
        slowestDays: Math.floor(slowest.seconds / 86_400),
        slowestUrl: slowest.url,
      },
      proofUrl: fastest.url,
    };
  }

  function lines(): Fact | null {
    const added = sum(raw.pulls.map((pull) => pull.added));
    const deleted = sum(raw.pulls.map((pull) => pull.deleted));
    if (added + deleted === 0) return null;
    const size = (pull: RawYear["pulls"][number]) => pull.added + pull.deleted;
    const biggest = raw.pulls.reduce((best, pull) => (size(pull) > size(best) ? pull : best));
    return {
      id: "lines",
      label: `${plural(added, "line")} added and ${plural(deleted, "line")} deleted in ${plural(raw.pulls.length, "pull request")} we checked`,
      values: { added, deleted, pulls: raw.pulls.length, biggest: size(biggest), biggestUrl: biggest.url },
      bars: [{ name: "Added", value: added }, { name: "Deleted", value: deleted }],
      proofUrl: search(`author:${login} type:pr created:${inYear}`),
    };
  }

  function bestie(): Fact | null {
    const people = new Map<string, { avatarUrl: string; count: number }>();
    for (const { reviewers } of raw.pulls) {
      for (const { login: buddy, avatarUrl } of reviewers) {
        people.set(buddy, { avatarUrl, count: (people.get(buddy)?.count ?? 0) + 1 });
      }
    }
    const [top] = [...people].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
    if (!top || top[1].count < 2) return null;
    const [buddy, { avatarUrl, count }] = top;
    return {
      id: "bestie",
      label: `${buddy} reviewed ${plural(count, "pull request")}, out of ${raw.pulls.length} we checked`,
      // Lower case as well, so an opt-out finds every wrap that names this person.
      values: { buddy, buddyKey: buddy.toLowerCase(), avatarUrl, count },
      proofUrl: search(`author:${login} reviewed-by:${buddy} type:pr created:${inYear}`),
    };
  }

  function fame(): Fact | null {
    const top = raw.own[0];
    if (!top || top.stars < FAMOUS) return null;
    return {
      id: "fame",
      label: `${plural(top.stars, "star")} on ${login}/${top.name} so far`,
      values: { repo: `${login}/${top.name}`, stars: top.stars, allStars: sum(raw.own.map((repo) => repo.stars)) },
      bars: raw.own.filter((repo) => repo.stars > 0).slice(0, MOST_BARS).map(({ name, stars }) => ({ name, value: stars })),
      proofUrl: `${top.url}/stargazers`,
    };
  }

  function title(style: string | undefined): Fact {
    const scores: [Role, number][] = [
      ["pullRequests", counts.pullRequests],
      ["reviews", counts.reviews],
      ["issues", counts.issues],
      ["commits", counts.commits / COMMITS_PER_POINT],
      ["stars", raw.starred.count / STARS_PER_POINT],
    ];
    const work = all(counts);
    let [role] = scores.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
    if (total < QUIET_YEAR) role = "quiet";
    // Mostly working in other people's projects is the rarer thing, so it wins over plain commits.
    else if (role === "commits" && openSourceTotal >= work / 2) role = "opensource";
    const amounts: Record<Role, number> = { ...counts, opensource: openSourceTotal, stars: raw.starred.count, quiet: total };
    return {
      id: "title",
      label: `Based on ${plural(total, "contribution")} in ${YEAR}`,
      values: { role, amount: amounts[role], ...(style && { style }) },
      proofUrl: profile(from, through),
    };
  }

  // The one gate into the wrap: no proof link, no fact.
  const accept = (list: (Fact | null)[]) =>
    list.filter((fact): fact is Fact => !!fact?.proofUrl.startsWith("https://github.com/"));

  const cards = accept([
    topRepo(),
    language(),
    mix(),
    powerHour(),
    words(),
    fastestMerge(),
    lines(),
    bestie(),
    reviews(),
    openSource(),
    stars(),
    fame(),
  ]);
  // The cards are spread over the year. Only the busiest week has a place of its own on the mountain.
  const stops: SceneFacts[] = cards.map(({ id }, i) => ({
    id,
    week: Math.round(((i + 1) / (cards.length + 1)) * lastWeek),
  }));
  const peak = accept([busiest()]);
  for (const { id } of peak) stops.push({ id, week: busiestWeek });

  return {
    login,
    name: clean(raw.name, 80) || null,
    avatarUrl: raw.avatarUrl,
    year: YEAR,
    through,
    weeks,
    // Square root, so one huge week does not flatten all the others.
    heights: totals.map((value) => Math.round(Math.sqrt(value / max) * 1000) / 1000),
    facts: [hello(), ...cards, ...peak, title(rhythm?.style)],
    scenes: [{ id: "hello", week: 0 }, ...stops.sort((a, b) => a.week - b.week), { id: "title", week: lastWeek }],
  };
}
