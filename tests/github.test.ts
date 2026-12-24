import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchYear } from "@/lib/github";

type Variables = Record<string, string>;
const SECRET = "ada/secret";

const repository = (name: string, isPrivate = false) => ({
  nameWithOwner: name,
  url: `https://github.com/${name}`,
  isPrivate,
  owner: { login: name.split("/")[0] },
  primaryLanguage: { name: isPrivate ? "SecretLang" : "Go" },
});
const commitGroup = (name: string, days: Record<string, number>, isPrivate = false) => ({
  repository: repository(name, isPrivate),
  contributions: {
    nodes: Object.entries(days).map(([date, commitCount]) => ({ occurredAt: `${date}T08:00:00Z`, commitCount })),
  },
});

const emptyQuarter = {
  commits: [] as unknown[],
  pullRequests: [] as unknown[],
  issues: [] as unknown[],
  reviews: [] as unknown[],
  created: { nodes: [] as unknown[] },
};

/** What GitHub would answer. Tests change the parts they care about. */
let calendar: Record<string, number>;
let restricted: number;
let quarters: Record<string, Partial<typeof emptyQuarter>>;
let commitsAnswer: (variables: Variables) => Response;
let sent: { query: string; variables: Variables }[];

const rateLimit = { cost: 1, remaining: 4000 };
const answer = (data: object, status = 200) => new Response(JSON.stringify({ data: { rateLimit, ...data } }), { status });
const history = (name: string, isPrivate = false) =>
  answer({
    repository: {
      isPrivate,
      defaultBranchRef: {
        target: {
          history: {
            nodes: [
              {
                url: `https://github.com/${name}/commit/1`,
                messageHeadline: "Draw",
                author: { name: "Ada", date: "2026-01-07T23:00:00+05:30" },
              },
            ],
          },
        },
      },
    },
  });

function calendarWeeks() {
  const weeks: { contributionDays: { date: string; contributionCount: number }[] }[] = [];
  for (let day = Date.parse("2026-01-01"); day <= Date.parse("2026-12-31"); day += 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    if (weeks.length === 0 || new Date(day).getUTCDay() === 0) weeks.push({ contributionDays: [] });
    weeks[weeks.length - 1].contributionDays.push({ date, contributionCount: calendar[date] ?? 0 });
  }
  return weeks;
}

function github(query: string, variables: Variables): Response {
  if (query.includes("contributionCalendar { weeks")) {
    return answer({
      user: {
        id: "U1",
        login: "ada",
        name: "Ada",
        avatarUrl: "https://avatars.githubusercontent.com/u/1",
        contributionsCollection: {
          restrictedContributionsCount: restricted,
          contributionCalendar: { weeks: calendarWeeks() },
        },
      },
    });
  }
  if (query.includes("history")) return commitsAnswer(variables);
  if (query.includes("reviews:")) {
    const quarter = { ...emptyQuarter, ...quarters[variables.from.slice(5, 7)] };
    return answer({ user: { contributionsCollection: quarter } });
  }
  if (query.includes("search(")) return pullsAnswer(variables.query);
  if (query.includes("$after")) return answer({ user: { starredRepositories: starPages[Number(variables.after)] } });
  const share = (name: string, totalCount: number, isPrivate = false) => ({ repository: repository(name, isPrivate), contributions: { totalCount } });
  return answer({
    user: {
      starredRepositories: starPages[0],
      repositories: { nodes: [{ name: "maps", url: "https://github.com/ada/maps", isPrivate: false, stargazerCount: 12 }] },
      before: { contributionCalendar: { totalContributions: 40 } },
      contributionsCollection: {
        totalCommitContributions: 53,
        totalPullRequestContributions: 4,
        totalPullRequestReviewContributions: 2,
        totalIssueContributions: 0,
        byCommits: [share("ada/maps", 3), share(SECRET, 50, true)],
        byPullRequests: [share("ada/maps", 1), share("bob/lamp", 3)],
        byReviews: [share("bob/lamp", 2)],
        byIssues: [],
      },
    },
  });
}

const pull = (repo: string, isPrivate: boolean, reviewers: string[], type = "User") => ({
  url: `https://github.com/${repo}/pull/1`, createdAt: "2026-02-01T10:00:00Z", mergedAt: "2026-02-01T10:01:33Z", additions: 5, deletions: 2,
  repository: { nameWithOwner: repo, isPrivate },
  reviews: { nodes: reviewers.map((login) => ({ author: { login, avatarUrl: "a", __typename: type } })) },
});
let pullsAnswer: (query: string) => Response;

/** One page of stars. The cursor is the number of the next page. */
const stars = (dates: string[], next?: number, isPrivate = false) => ({
  pageInfo: { hasNextPage: next !== undefined, endCursor: next === undefined ? null : String(next) },
  edges: dates.map((date) => ({ starredAt: `${date}T10:00:00Z`, node: { isPrivate } })),
});
let starPages: ReturnType<typeof stars>[];

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubEnv("GITHUB_TOKEN", "test-token");
  vi.stubGlobal("fetch", fetchMock);
  vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z"), toFake: ["Date"] });
  calendar = { "2026-01-07": 3 };
  restricted = 0;
  starPages = [stars([])];
  pullsAnswer = () => answer({ search: { nodes: [] } });
  quarters = { "01": { commits: [commitGroup("ada/maps", { "2026-01-07": 3 })] } };
  commitsAnswer = ({ owner, name }) => history(`${owner}/${name}`);
  sent = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (_url, init) => {
    const call = JSON.parse(String(init.body));
    sent.push(call);
    return github(call.query, call.variables);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("private repositories", () => {
  it("never leave this module, and are never asked for commits", async () => {
    quarters["01"] = {
      commits: [commitGroup("ada/maps", { "2026-01-07": 3 }), commitGroup(SECRET, { "2026-01-08": 50 }, true)],
      pullRequests: [
        {
          repository: repository(SECRET, true),
          contributions: {
            nodes: [
              {
                occurredAt: "2026-01-08T10:00:00Z",
              },
            ],
          },
        },
      ],
    };
    calendar["2026-01-08"] = 51;

    const raw = await fetchYear("ada");
    expect(JSON.stringify(raw)).not.toMatch(/secret/i);
    expect(JSON.stringify(sent.map((call) => call.variables))).not.toMatch(/secret/i);
    // The calendar included the private work, so the weeks were counted again without it.
    expect(raw.weeks.reduce((sum, week) => sum + week.total, 0)).toBe(3);
    expect(raw.publicTotal).toBe(3);
    // Private work was in the calendar, so last year cannot be compared fairly.
    expect(raw.before).toBeNull();
    // 53 commits, of which 50 were private.
    expect(raw.counts).toEqual({ commits: 3, pullRequests: 4, reviews: 2, issues: 0 });
    expect(raw.shares.map(({ name, commits, pullRequests, reviews }) => [name, commits, pullRequests, reviews])).toEqual([
      ["ada/maps", 3, 1, 0],
      ["bob/lamp", 0, 3, 2],
    ]);
  });

  it("drops commits from a repository that became private during the build", async () => {
    commitsAnswer = () => history("ada/maps", true);
    expect((await fetchYear("ada")).commits).toEqual([]);
  });

  it("keeps private counts the person chose to show, but not as public work", async () => {
    calendar = { "2026-01-07": 10 };
    restricted = 7;
    const raw = await fetchYear("ada");
    expect(raw.weeks[1].total).toBe(10);
    expect(raw.publicTotal).toBe(3);
  });
});

describe("pull requests", () => {
  it("leaves out private ones, bots, the author and repeated reviews", async () => {
    pullsAnswer = (query) =>
      answer({
        search: {
          nodes: query.includes("2026-07-01")
            ? [pull("bob/lamp", false, ["bob", "bob", "ADA"]), pull(SECRET, true, ["spy"])]
            : [pull("bob/lamp", false, ["helper"], "Bot")],
        },
      });
    const raw = await fetchYear("ada");
    expect(raw.pulls.map(({ repo, reviewers }) => [repo, reviewers.map((person) => person.login)])).toEqual([["bob/lamp", ["bob"]], ["bob/lamp", []]]);
    expect(raw.pulls.map(({ reviewed }) => reviewed)).toEqual([true, false]);
    expect(JSON.stringify(raw)).not.toMatch(/secret|spy/i);
  });

  it("keeps the year when they are too slow to read", async () => {
    pullsAnswer = () => new Response("", { status: 502 });
    await expect(fetchYear("ada")).resolves.toMatchObject({ pulls: [], before: 40 });
  });
});

describe("stars", () => {
  it("counts this year's public stars and stops at the first older one", async () => {
    starPages = [stars(["2027-01-02", "2026-12-30"], 1), stars(["2026-05-01", "2025-12-31"], 2), stars(["2025-01-01"])];
    expect((await fetchYear("ada")).starred).toEqual({ count: 2, atLeast: false });
    expect(sent.filter((call) => call.query.includes("$after"))).toHaveLength(1);
    starPages = [stars(["2026-05-01"], undefined, true)];
    expect((await fetchYear("ada")).starred.count).toBe(0);
  });

  it("gives up after ten pages and says so", async () => {
    starPages = Array.from({ length: 12 }, (_, i) => stars(["2026-05-01"], i + 1));
    expect((await fetchYear("ada")).starred).toEqual({ count: 10, atLeast: true });
  });
});

describe("the calendar", () => {
  it("counts quarter edges and 31 December once", async () => {
    calendar = { "2026-03-31": 2, "2026-04-01": 4, "2026-12-31": 5 };
    quarters = {
      "01": { commits: [commitGroup("ada/maps", { "2026-03-31": 2, "2026-04-01": 4 })] },
      "04": { commits: [commitGroup("ada/maps", { "2026-04-01": 4 })] },
      "10": { commits: [commitGroup("ada/maps", { "2026-12-31": 5 })] },
    };
    const raw = await fetchYear("ada");
    expect(raw.through).toBe("2026-12-31");
    expect(raw.weeks.at(-1)).toEqual({ start: "2026-12-27", total: 5 });
    expect(raw.repos[0].days).toEqual([
      { date: "2026-03-31", commits: 2 },
      { date: "2026-04-01", commits: 4 },
      { date: "2026-12-31", commits: 5 },
    ]);
  });

  it("stops at today and does not ask for quarters that have not begun", async () => {
    vi.setSystemTime(new Date("2026-02-10T12:00:00Z"));
    const raw = await fetchYear("ada");
    expect(raw.through).toBe("2026-02-10");
    expect(raw.weeks.at(-1)!.start).toBe("2026-02-08");
    expect(sent.filter((call) => call.query.includes("reviews:"))).toHaveLength(1);
  });
});

it("asks only for commits of this year, or later ones would push them out of the sample", async () => {
  await fetchYear("ada");
  const { query, variables } = sent.find((call) => call.query.includes("history"))!;
  expect(query).toContain("until: $to");
  expect(variables).toMatchObject({ from: "2026-01-01T00:00:00Z", to: "2026-12-31T23:59:59Z" });
});

it("keeps the commit's own time offset", async () => {
  expect((await fetchYear("ada")).commits[0].date).toBe("2026-01-07T23:00:00+05:30");
});

it("reads commits for only the 8 repositories active on the most days, four at a time", async () => {
  const names = Array.from({ length: 10 }, (_, i) => `ada/r${i}`);
  quarters["01"] = {
    commits: names.map((name, i) =>
      commitGroup(name, Object.fromEntries(Array.from({ length: i + 1 }, (_, d) => [`2026-01-${10 + d}`, 1]))),
    ),
  };
  let open = 0;
  let mostOpen = 0;
  const normal = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url, init) => {
    if (!String(init.body).includes("history")) return normal(url, init);
    mostOpen = Math.max(mostOpen, ++open);
    await new Promise((resolve) => setTimeout(resolve, 1));
    open--;
    return normal(url, init);
  });

  const raw = await fetchYear("ada");
  expect(raw.commits.map((commit) => commit.repo).sort()).toEqual(names.slice(2));
  expect(mostOpen).toBe(4);
});

describe("failures", () => {
  const first = (response: Response) => fetchMock.mockImplementationOnce(async () => response);

  it("reports an unknown user", async () => {
    first(new Response(JSON.stringify({ data: { user: null }, errors: [{ type: "NOT_FOUND" }] })));
    await expect(fetchYear("nobody")).rejects.toMatchObject({ code: "not_found" });
  });

  it("does not mistake an empty answer for a missing person", async () => {
    for (const errors of [[{ type: "SERVICE_UNAVAILABLE" }], [{}], undefined]) {
      first(new Response(JSON.stringify({ data: { user: null }, errors })));
      await expect(fetchYear("ada")).rejects.toMatchObject({ code: "busy" });
    }
  });

  it("starts no new year when GitHub points run low", async () => {
    const normal = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementationOnce(async (url, init) => {
      const body = await (await normal(url, init)).json();
      body.data.rateLimit.remaining = 299;
      return new Response(JSON.stringify(body));
    });
    await expect(fetchYear("ada")).rejects.toMatchObject({ code: "busy" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["HTTP 403", () => new Response("", { status: 403 })],
    ["HTTP 429", () => new Response("", { status: 429 })],
    ["a RATE_LIMITED error", () => new Response(JSON.stringify({ errors: [{ type: "RATE_LIMITED" }] }))],
  ])("reports %s as busy without trying again", async (_name, response) => {
    first(response());
    await expect(fetchYear("ada")).rejects.toMatchObject({ code: "busy" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("tries once more after a 502, and only once", async () => {
    first(new Response("", { status: 502 }));
    await expect(fetchYear("ada")).resolves.toMatchObject({ login: "ada" });

    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response("", { status: 502 }));
    await expect(fetchYear("ada")).rejects.toMatchObject({ code: "busy" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps the year when one repository is too slow, but stops when rate limited", async () => {
    commitsAnswer = () => new Response("", { status: 502 });
    await expect(fetchYear("ada")).resolves.toMatchObject({ commits: [], repos: [{ name: "ada/maps" }] });
    commitsAnswer = () => new Response("", { status: 429 });
    await expect(fetchYear("ada")).rejects.toMatchObject({ code: "busy" });
  });
});
