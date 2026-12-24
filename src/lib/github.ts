// Reads one person's public year from GitHub. The token stays on the server.
//
// Privacy: the token may be able to open private repositories. Every repository is asked for
// `isPrivate`, and private ones are dropped here, before any other module sees them.

import { YEAR } from "./types";

const ENDPOINT = "https://api.github.com/graphql";
const TIMEOUT_MS = 10_000;
const TOP_REPOS = 8;
const COMMITS_AT_ONCE = 4;
/** 100 stars a page. Someone who starred more than this in a year gets "at least". */
const MOST_STAR_PAGES = 10;
/** Below this many points left this hour, no new year is started, so running builds can finish. */
const POINTS_RESERVE = 300;
const YEAR_START = `${YEAR}-01-01T00:00:00Z`;
const YEAR_END = `${YEAR}-12-31T23:59:59Z`;
const QUARTERS = [
  ["01-01", "03-31"],
  ["04-01", "06-30"],
  ["07-01", "09-30"],
  ["10-01", "12-31"],
] as const;

export type RawRepo = {
  /** "owner/name" */
  name: string;
  owner: string;
  url: string;
  language: string | null;
  /** Days with commits by this person, YYYY-MM-DD, oldest first. */
  days: { date: string; commits: number }[];
};

export type Counts = { commits: number; pullRequests: number; reviews: number; issues: number };

/** Everything the person did in one public repository this year. */
export type RawShare = Counts & { name: string; owner: string; url: string; language: string | null };

/** One public pull request opened this year. */
export type RawPull = {
  repo: string;
  url: string;
  createdAt: string;
  mergedAt: string | null;
  added: number;
  deleted: number;
  /** People other than the author, no bots, each once. */
  reviewers: { login: string; avatarUrl: string }[];
  /** Whether another person reviewed it, even one who is not named here. Null: we did not see all reviews. */
  reviewed: boolean | null;
};

export type RawCommit = {
  repo: string;
  url: string;
  headline: string;
  /** Author time with the author's own UTC offset, for example 2026-03-01T23:10:00+05:30. */
  date: string;
  authorName: string;
};

export type RawYear = {
  login: string;
  name: string | null;
  avatarUrl: string;
  /** Last day covered, YYYY-MM-DD. */
  through: string;
  /** Totals as shown on the person's public profile. */
  weeks: { start: string; total: number }[];
  /** The same totals per day, oldest first. */
  days: { date: string; total: number }[];
  /** Part of the total made in public repositories. The rest are private counts the person chose to show. */
  publicTotal: number;
  /** Public repositories only. */
  repos: RawRepo[];
  /** Public work this year, by kind. */
  counts: Counts;
  /** The same work by repository, at most 100 per kind. Public repositories only. */
  shares: RawShare[];
  /** Public repositories starred this year. */
  starred: { count: number; atLeast: boolean };
  /** A sample: the latest 50 of each half of the year. Empty when GitHub was too slow. */
  pulls: RawPull[];
  /** Own public repositories, forks left out, most stars first. */
  own: { name: string; url: string; stars: number }[];
  /** Contributions from January to the same day last year, or null when we cannot compare fairly. */
  before: number | null;
  /** A sample: the latest commits in the most active repositories. */
  commits: RawCommit[];
  points: { used: number; remaining: number };
};

export class GithubError extends Error {
  code: "not_found" | "busy";
  /** True when GitHub told us to slow down, so sending more requests would only make it worse. */
  rateLimited: boolean;

  constructor(code: "not_found" | "busy", message: string, rateLimited = false) {
    super(message);
    this.name = "GithubError";
    this.code = code;
    this.rateLimited = rateLimited;
  }
}

type Maybe<T> = T | null | undefined;
type RepoNode = {
  nameWithOwner: string;
  url: string;
  isPrivate: boolean;
  owner: { login: string };
  primaryLanguage: { name: string } | null;
};
type Grouped<T> = Maybe<{ repository: Maybe<RepoNode>; contributions: { nodes: Maybe<Maybe<T>[]> } }>[];
type Dated = { occurredAt: string };
type RateLimit = { rateLimit: { cost: number; remaining: number } | null };

type YearData = RateLimit & {
  user: {
    id: string;
    login: string;
    name: string | null;
    avatarUrl: string;
    contributionsCollection: {
      restrictedContributionsCount: number;
      contributionCalendar: {
        weeks: { contributionDays: { date: string; contributionCount: number }[] }[];
      };
    };
  } | null;
};

type QuarterData = RateLimit & {
  user: {
    contributionsCollection: {
      commits: Grouped<Dated & { commitCount: number }>;
      pullRequests: Grouped<Dated>;
      issues: Grouped<Dated>;
      reviews: Grouped<Dated>;
      created: { nodes: Maybe<Maybe<Dated & { repository: Maybe<{ isPrivate: boolean }> }>[]> };
    };
  } | null;
};

type Totals = Maybe<{ repository: Maybe<RepoNode>; contributions: { totalCount: number } }>[];
type Stars = {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  edges: Maybe<Maybe<{ starredAt: string; node: Maybe<{ isPrivate: boolean }> }>[]>;
};
type StarsData = RateLimit & { user: { starredRepositories: Stars } | null };
type PullsData = RateLimit & {
  search: {
    nodes: Maybe<{
      url?: string;
      createdAt: string;
      mergedAt: string | null;
      additions: number;
      deletions: number;
      repository: Maybe<{ nameWithOwner: string; isPrivate: boolean }>;
      reviews: Maybe<{ nodes: Maybe<Maybe<{ author: Maybe<{ login: string; avatarUrl: string; __typename: string }> }>[]> }>;
    }>[];
  };
};
type SummaryData = RateLimit & {
  user: {
    repositories: { nodes: Maybe<Maybe<{ name: string; url: string; isPrivate: boolean; stargazerCount: number }>[]> };
    before: { contributionCalendar: { totalContributions: number } };
    starredRepositories: Stars;
    contributionsCollection: {
      totalCommitContributions: number;
      totalPullRequestContributions: number;
      totalPullRequestReviewContributions: number;
      totalIssueContributions: number;
      byCommits: Totals;
      byPullRequests: Totals;
      byReviews: Totals;
      byIssues: Totals;
    };
  } | null;
};

type CommitsData = RateLimit & {
  repository: Maybe<{
    isPrivate: boolean;
    defaultBranchRef: Maybe<{
      target: Maybe<{
        history?: {
          nodes: Maybe<
            Maybe<{
              url: string;
              messageHeadline: string;
              author: Maybe<{ name: string | null; date: string | null }>;
            }>[]
          >;
        };
      }>;
    }>;
  }>;
};

const YEAR_QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  rateLimit { cost remaining }
  user(login: $login) {
    id login name avatarUrl
    contributionsCollection(from: $from, to: $to) {
      restrictedContributionsCount
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

const REPO_FIELDS = "nameWithOwner url isPrivate owner { login } primaryLanguage { name }";

const QUARTER_QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  rateLimit { cost remaining }
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      commits: commitContributionsByRepository(maxRepositories: 100) {
        repository { ${REPO_FIELDS} }
        contributions(first: 100) { nodes { occurredAt commitCount } }
      }
      pullRequests: pullRequestContributionsByRepository(maxRepositories: 100) {
        repository { isPrivate }
        contributions(first: 100) { nodes { occurredAt } }
      }
      issues: issueContributionsByRepository(maxRepositories: 100) {
        repository { isPrivate }
        contributions(first: 100) { nodes { occurredAt } }
      }
      reviews: pullRequestReviewContributionsByRepository(maxRepositories: 100) {
        repository { isPrivate }
        contributions(first: 100) { nodes { occurredAt } }
      }
      created: repositoryContributions(first: 100) { nodes { occurredAt repository { isPrivate } } }
    }
  }
}`;

const TOTALS_FIELDS = `(maxRepositories: 100) { repository { ${REPO_FIELDS} } contributions { totalCount } }`;
const STARS_FIELDS = "pageInfo { hasNextPage endCursor } edges { starredAt node { isPrivate } }";

const SUMMARY_QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!, $beforeFrom: DateTime!, $beforeTo: DateTime!) {
  rateLimit { cost remaining }
  user(login: $login) {
    starredRepositories(first: 100, orderBy: { field: STARRED_AT, direction: DESC }) { ${STARS_FIELDS} }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: STARGAZERS, direction: DESC }) {
      nodes { name url isPrivate stargazerCount }
    }
    before: contributionsCollection(from: $beforeFrom, to: $beforeTo) { contributionCalendar { totalContributions } }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalPullRequestContributions
      totalPullRequestReviewContributions totalIssueContributions
      byCommits: commitContributionsByRepository${TOTALS_FIELDS}
      byPullRequests: pullRequestContributionsByRepository${TOTALS_FIELDS}
      byReviews: pullRequestReviewContributionsByRepository${TOTALS_FIELDS}
      byIssues: issueContributionsByRepository${TOTALS_FIELDS}
    }
  }
}`;

const STARS_QUERY = `query($login: String!, $after: String!) {
  rateLimit { cost remaining }
  user(login: $login) {
    starredRepositories(first: 100, after: $after, orderBy: { field: STARRED_AT, direction: DESC }) { ${STARS_FIELDS} }
  }
}`;

/** Reviews we read for each pull request. */
const MOST_REVIEWS = 10;

const PULLS_QUERY = `query($query: String!) {
  rateLimit { cost remaining }
  search(type: ISSUE, first: 50, query: $query) {
    nodes { ... on PullRequest {
      url createdAt mergedAt additions deletions
      repository { nameWithOwner isPrivate }
      reviews(first: ${MOST_REVIEWS}) { nodes { author { login avatarUrl __typename } } }
    } }
  }
}`;

const COMMITS_QUERY = `query($owner: String!, $name: String!, $author: ID!, $from: GitTimestamp!, $to: GitTimestamp!) {
  rateLimit { cost remaining }
  repository(owner: $owner, name: $name) {
    isPrivate
    defaultBranchRef { target { ... on Commit {
      history(first: 100, since: $from, until: $to, author: { id: $author }) {
        nodes { url messageHeadline author { name date } }
      }
    } } }
  }
}`;

async function request(query: string, variables: Record<string, string>): Promise<Response> {
  try {
    return await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": "commit-climb",
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GithubError("busy", "GitHub did not answer in time");
  }
}

async function graphql<T extends RateLimit>(
  query: string,
  variables: Record<string, string>,
  points: RawYear["points"],
): Promise<T> {
  let response = await request(query, variables);
  if (response.status === 502 || response.status === 503) response = await request(query, variables);

  if (response.status === 403 || response.status === 429) {
    throw new GithubError("busy", "GitHub rate limit reached", true);
  }
  // A wrong token is our mistake, not GitHub being busy, so it must not look like one.
  if (response.status === 401) throw new Error("GitHub rejected GITHUB_TOKEN");
  if (!response.ok) throw new GithubError("busy", `GitHub answered ${response.status}`);

  let body: { data?: T | null; errors?: { type?: string }[] };
  try {
    body = await response.json();
  } catch {
    throw new GithubError("busy", "GitHub's answer was cut off");
  }
  // GitHub's error messages can name repositories, so only the type is used.
  const types = (body.errors ?? []).map((error) => error.type);
  if (types.includes("RATE_LIMITED")) throw new GithubError("busy", "GitHub rate limit reached", true);
  if (types.includes("NOT_FOUND")) throw new GithubError("not_found", "GitHub has no such name");
  if (!body.data) throw new GithubError("busy", "GitHub returned no data");

  if (body.data.rateLimit) {
    points.used += body.data.rateLimit.cost;
    points.remaining = Math.min(points.remaining, body.data.rateLimit.remaining);
  }
  return body.data;
}

function present<T>(items: Maybe<Maybe<T>[]>): T[] {
  return (items ?? []).filter((item): item is T => item != null);
}

const isPublic = (repository: Maybe<{ isPrivate: boolean }>) => repository?.isPrivate === false;

/** Public contributions per day, and whether GitHub also returned anything private. */
function countPublicDays(quarters: NonNullable<QuarterData["user"]>[]) {
  const days = new Map<string, number>();
  let sawPrivate = false;
  const add = (repository: Maybe<{ isPrivate: boolean }>, occurredAt: string, count: number) => {
    if (!isPublic(repository)) {
      sawPrivate = true;
      return;
    }
    const date = occurredAt.slice(0, 10);
    days.set(date, (days.get(date) ?? 0) + count);
  };

  for (const { contributionsCollection: quarter } of quarters) {
    for (const group of present(quarter.commits)) {
      for (const node of present(group.contributions.nodes)) add(group.repository, node.occurredAt, node.commitCount);
    }
    for (const group of [...present(quarter.pullRequests), ...present(quarter.issues), ...present(quarter.reviews)]) {
      for (const node of present<Dated>(group.contributions.nodes)) add(group.repository, node.occurredAt, 1);
    }
    for (const node of present(quarter.created.nodes)) add(node.repository, node.occurredAt, 1);
  }
  return { days, sawPrivate };
}

function collectRepos(quarters: NonNullable<QuarterData["user"]>[]): RawRepo[] {
  const repos = new Map<string, RawRepo & { byDay: Map<string, number> }>();
  for (const { contributionsCollection: quarter } of quarters) {
    for (const { repository, contributions } of present(quarter.commits)) {
      if (!repository || !isPublic(repository)) continue;
      const repo = repos.get(repository.nameWithOwner) ?? {
        name: repository.nameWithOwner,
        owner: repository.owner.login,
        url: repository.url,
        language: repository.primaryLanguage?.name ?? null,
        days: [],
        byDay: new Map<string, number>(),
      };
      // Set, not add: a day returned by two neighbouring quarters still counts once.
      for (const node of present(contributions.nodes)) repo.byDay.set(node.occurredAt.slice(0, 10), node.commitCount);
      repos.set(repo.name, repo);
    }
  }
  return [...repos.values()].map(({ byDay, ...repo }) => ({
    ...repo,
    days: [...byDay].map(([date, commits]) => ({ date, commits })).sort((a, b) => a.date.localeCompare(b.date)),
  }));
}

/** Adds up the year by kind and by repository. Private work this token can see is left out of both. */
function summarize(year: NonNullable<SummaryData["user"]>["contributionsCollection"]) {
  const counts: Counts = {
    commits: year.totalCommitContributions,
    pullRequests: year.totalPullRequestContributions,
    reviews: year.totalPullRequestReviewContributions,
    issues: year.totalIssueContributions,
  };
  const shares = new Map<string, RawShare>();
  const add = (kind: keyof Counts, groups: Totals) => {
    for (const { repository, contributions } of present(groups)) {
      if (!repository || !isPublic(repository)) {
        counts[kind] -= contributions.totalCount;
        continue;
      }
      const share = shares.get(repository.nameWithOwner) ?? {
        name: repository.nameWithOwner,
        owner: repository.owner.login,
        url: repository.url,
        language: repository.primaryLanguage?.name ?? null,
        commits: 0,
        pullRequests: 0,
        reviews: 0,
        issues: 0,
      };
      share[kind] += contributions.totalCount;
      shares.set(share.name, share);
    }
  };
  add("commits", year.byCommits);
  add("pullRequests", year.byPullRequests);
  add("reviews", year.byReviews);
  add("issues", year.byIssues);
  return { counts, shares: [...shares.values()] };
}

/** Stars come newest first, so reading stops at the first one from an earlier year. */
async function countStars(login: string, first: Stars, points: RawYear["points"]): Promise<RawYear["starred"]> {
  let count = 0;
  let page = first;
  for (let pages = 1; ; pages++) {
    const edges = present(page.edges);
    count += edges.filter((e) => isPublic(e.node) && e.starredAt >= YEAR_START && e.starredAt <= YEAR_END).length;
    const { hasNextPage, endCursor } = page.pageInfo;
    if (!hasNextPage || !endCursor || (edges.at(-1)?.starredAt ?? "") < YEAR_START) return { count, atLeast: false };
    if (pages === MOST_STAR_PAGES) return { count, atLeast: true };
    const { user } = await graphql<StarsData>(STARS_QUERY, { login, after: endCursor }, points);
    if (!user) return { count, atLeast: true };
    page = user.starredRepositories;
  }
}

async function fetchCommits(repo: RawRepo, author: string, points: RawYear["points"]): Promise<RawCommit[]> {
  const [owner, name] = repo.name.split("/");
  let data: CommitsData;
  try {
    data = await graphql<CommitsData>(COMMITS_QUERY, { owner, name, author, from: YEAR_START, to: YEAR_END }, points);
  } catch (error) {
    // Very large repositories can be too slow for GitHub. The year is still true without this sample.
    if (error instanceof GithubError && !error.rateLimited) return [];
    throw error;
  }
  // Checked again: the repository may have become private a moment ago.
  if (!data.repository || !isPublic(data.repository)) return [];
  return present(data.repository.defaultBranchRef?.target?.history?.nodes).flatMap((node) =>
    node.author?.date
      ? [
          {
            repo: repo.name,
            url: node.url,
            headline: node.messageHeadline,
            date: node.author.date,
            authorName: node.author.name ?? "",
          },
        ]
      : [],
  );
}

async function fetchPulls(login: string, from: string, to: string, points: RawYear["points"]): Promise<RawPull[]> {
  const query = `author:${login} is:pr is:public created:${YEAR}-${from}..${YEAR}-${to} sort:created-desc`;
  let data: PullsData;
  try {
    data = await graphql<PullsData>(PULLS_QUERY, { query }, points);
  } catch (error) {
    // Counting lines can be too slow for GitHub. The year is still true without these cards.
    if (error instanceof GithubError && !error.rateLimited) return [];
    throw error;
  }
  return present(data.search.nodes).flatMap((pull) => {
    if (!pull.url || !pull.repository || !isPublic(pull.repository)) return [];
    const reviews = present(pull.reviews?.nodes);
    // A deleted account has no author, but it was still a person.
    const byOthers = reviews.filter(({ author }) => !author || (author.__typename === "User" && author.login.toLowerCase() !== login.toLowerCase()));
    const people = byOthers.flatMap(({ author }) => (author ? [author] : []));
    return [
      {
        repo: pull.repository.nameWithOwner,
        url: pull.url,
        createdAt: pull.createdAt,
        mergedAt: pull.mergedAt,
        added: pull.additions,
        deleted: pull.deletions,
        reviewers: [...new Map(people.map(({ login, avatarUrl }) => [login, { login, avatarUrl }])).values()],
        reviewed: byOthers.length > 0 ? true : reviews.length < MOST_REVIEWS ? false : null,
      },
    ];
  });
}

export async function fetchYear(login: string): Promise<RawYear> {
  if (!process.env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN is not set");
  const points = { used: 0, remaining: Infinity };

  const { user } = await graphql<YearData>(YEAR_QUERY, { login, from: YEAR_START, to: YEAR_END }, points);
  // Only NOT_FOUND means nobody has this name. Any other empty answer is GitHub having a bad moment.
  if (!user) throw new GithubError("busy", "GitHub returned no user");
  if (points.remaining < POINTS_RESERVE) throw new GithubError("busy", "GitHub points are running low", true);

  const { contributionCalendar, restrictedContributionsCount } = user.contributionsCollection;
  const allDays = contributionCalendar.weeks.flatMap((week) => week.contributionDays);
  // The calendar runs to 31 December. Stop at today, or a day later for people ahead of UTC.
  const lastActive = allDays.findLast((day) => day.contributionCount > 0)?.date ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const through = [[today, lastActive].sort()[1], `${YEAR}-12-31`].sort()[0];

  const started = QUARTERS.filter(([from]) => `${YEAR}-${from}` <= through);
  const [summary, firstPulls, laterPulls, ...quarterData] = await Promise.all([
    graphql<SummaryData>(
      SUMMARY_QUERY,
      {
        login,
        from: YEAR_START,
        to: YEAR_END,
        beforeFrom: `${YEAR - 1}-01-01T00:00:00Z`,
        beforeTo: `${YEAR - 1}${through.slice(4)}T23:59:59Z`,
      },
      points,
    ),
    fetchPulls(user.login, "01-01", "06-30", points),
    fetchPulls(user.login, "07-01", "12-31", points),
    ...started.map(([from, to]) =>
      graphql<QuarterData>(
        QUARTER_QUERY,
        { login, from: `${YEAR}-${from}T00:00:00Z`, to: `${YEAR}-${to}T23:59:59Z` },
        points,
      ),
    ),
  ]);
  if (!summary.user) throw new GithubError("busy", "GitHub returned an incomplete year");
  const quarters = quarterData.map((data) => {
    if (!data.user) throw new GithubError("busy", "GitHub returned an incomplete year");
    return data.user;
  });

  // GitHub's calendar holds public work, plus private counts only if the person turned them on for
  // their public profile. If anything private to this token ever appears next to it, the calendar
  // can no longer be trusted, so the weeks are counted again from public work alone.
  const publicDays = countPublicDays(quarters);
  const countFor = (day: { date: string; contributionCount: number }) =>
    publicDays.sawPrivate ? (publicDays.days.get(day.date) ?? 0) : day.contributionCount;
  const weeks = contributionCalendar.weeks
    .map((week) => week.contributionDays.filter((day) => day.date <= through))
    .filter((days) => days.length > 0)
    .map((days) => ({ start: days[0].date, total: days.reduce((sum, day) => sum + countFor(day), 0) }));
  const total = weeks.reduce((sum, week) => sum + week.total, 0);

  const repos = collectRepos(quarters);
  const top = [...repos]
    .sort((a, b) => b.days.length - a.days.length || a.name.localeCompare(b.name))
    .slice(0, TOP_REPOS);
  const commits: RawCommit[] = [];
  for (let i = 0; i < top.length; i += COMMITS_AT_ONCE) {
    const batch = top.slice(i, i + COMMITS_AT_ONCE);
    commits.push(...(await Promise.all(batch.map((repo) => fetchCommits(repo, user.id, points)))).flat());
  }

  const starred = await countStars(login, summary.user.starredRepositories, points);

  return {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatarUrl,
    through,
    weeks,
    days: allDays.filter((day) => day.date <= through).map((day) => ({ date: day.date, total: countFor(day) })),
    publicTotal: publicDays.sawPrivate ? total : total - restrictedContributionsCount,
    repos,
    ...summarize(summary.user.contributionsCollection),
    starred,
    pulls: [...laterPulls, ...firstPulls],
    own: present(summary.user.repositories.nodes).flatMap((repo) =>
      isPublic(repo) ? [{ name: repo.name, url: repo.url, stars: repo.stargazerCount }] : [],
    ),
    before: publicDays.sawPrivate ? null : summary.user.before.contributionCalendar.totalContributions,
    commits,
    points,
  };
}
