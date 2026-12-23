import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import postgres from "postgres";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import type { YearFacts } from "@/lib/types";

// The real local database, with names only this run uses.
if (!process.env.DATABASE_URL) process.loadEnvFile(".env.local");
if (new URL(process.env.DATABASE_URL!).hostname !== "127.0.0.1") throw new Error("These tests write rows: local database only");
delete process.env.STORY_AI;

const github = vi.hoisted(() => ({ fetchYear: vi.fn(), buildFacts: vi.fn() }));
vi.mock("@/lib/github", () => {
  class GithubError extends Error {
    constructor(public code: string) {
      super(code);
    }
  }
  return { fetchYear: github.fetchYear, GithubError };
});
vi.mock("@/lib/facts", () => ({ buildFacts: github.buildFacts }));

const { getWrap, readWrap } = await import("@/lib/build-wrap");
const { claimBuild, closeDb, optOut, saveWrap } = await import("@/lib/db");
const { GithubError } = await import("@/lib/github");
const { preparedStory } = await import("@/lib/story");
const busy = () => new (GithubError as unknown as new (code: string) => Error)("busy");
const notFound = () => new (GithubError as unknown as new (code: string) => Error)("not_found");

const facts = sample.facts as unknown as YearFacts;
const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
const prefix = `zz-test-${randomBytes(4).toString("hex")}-`;
let n = 0;
let login = "";

/** A GitHub call that waits until the test lets it finish. */
function heldFetch() {
  let release = () => {};
  const started = new Promise<void>((onStart) => {
    github.fetchYear.mockImplementationOnce(() => {
      onStart();
      return new Promise((resolve) => (release = () => resolve({ points: {}, pulls: [] })));
    });
  });
  return { started, release: () => release() };
}
const age = (interval: string) =>
  sql`update wraps set started_at = started_at - ${interval}::text::interval, built_at = built_at - ${interval}::text::interval where login = ${login}`;
const rows = async () => (await sql`select 1 from wraps where login = ${login}`).count;

beforeEach(() => {
  login = `${prefix}${++n}`;
  vi.spyOn(console, "info").mockImplementation(() => {});
  github.fetchYear.mockReset().mockResolvedValue({ points: {}, pulls: [] });
  github.buildFacts.mockReset().mockReturnValue(facts);
});
afterEach(() => vi.useRealTimers());
afterAll(async () => {
  await sql`delete from wraps where login like ${`${prefix}%`}`;
  await sql`delete from opt_outs where login like ${`${prefix}%`}`;
  await sql.end();
  await closeDb();
});

test("simultaneous requests cause one build, whatever the letter case", async () => {
  const held = heldFetch();
  const all = Promise.all(Array.from({ length: 8 }, (_, i) => getWrap(i % 2 ? login : login.toUpperCase())));
  await held.started;
  await vi.waitFor(async () => expect(await readWrap(login)).toEqual({ status: "building" }));
  await new Promise((resolve) => setTimeout(resolve, 200));
  held.release();
  const statuses = (await all).map((response) => response.status).sort();
  expect(statuses).toEqual([...Array(7).fill("building"), "ready"]);
  expect(github.fetchYear).toHaveBeenCalledTimes(1);
});

test("a second visit the same day makes no GitHub call", async () => {
  const first = await getWrap(login);
  expect(first).toMatchObject({ status: "ready", wrap: { login, facts: { login: facts.login } } });
  expect(await getWrap(login)).toEqual(first);
  expect(github.fetchYear).toHaveBeenCalledTimes(1);
});

test("an older wrap is rebuilt, and stays readable meanwhile", async () => {
  await getWrap(login);
  await age("1 day");
  const held = heldFetch();
  const rebuild = getWrap(login);
  await held.started;
  expect((await getWrap(login)).status).toBe("ready");
  held.release();
  await rebuild;
  expect(github.fetchYear).toHaveBeenCalledTimes(2);
});

test("refreshing goes on after the year ends, so newly private work can disappear", async () => {
  await getWrap(login);
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-01T12:00:00Z") });
  await sql`update wraps set built_at = '2027-02-28T23:59:59Z' where login = ${login}`;
  await getWrap(login);
  expect(github.fetchYear).toHaveBeenCalledTimes(2);
});

test("a stuck build is taken over, and the old one cannot overwrite the new result", async () => {
  const slow = heldFetch();
  const oldBuild = getWrap(login);
  await slow.started;
  await age("121 seconds");
  expect(await readWrap(login)).toBeNull();

  const newFacts = { ...facts, name: "Newer" };
  github.buildFacts.mockReturnValueOnce(newFacts);
  expect(await getWrap(login)).toMatchObject({ status: "ready", wrap: { facts: { name: "Newer" } } });
  slow.release();
  expect(await oldBuild).toMatchObject({ status: "ready", wrap: { facts: { name: "Newer" } } });
  expect(await readWrap(login)).toMatchObject({ wrap: { facts: { name: "Newer" } } });
});

test("an old claim cannot save while the newer build is still running", async () => {
  const old = (await claimBuild(login))!;
  await sql`update wraps set started_at = now() - interval '3 minutes' where login = ${login}`;
  const newer = await claimBuild(login);
  expect(newer).not.toBeNull();
  expect(await saveWrap(login, old, facts, preparedStory(facts))).toBe(false);
  expect(await saveWrap(login, newer!, facts, preparedStory(facts))).toBe(true);
});

test("the opt-out script deletes the wrap, and the name is refused without a GitHub call", async () => {
  await getWrap(login);
  const { stdout } = await promisify(execFile)("node", ["scripts/opt-out.ts", login.toUpperCase()]);
  expect(stdout).toContain("Saved wrap: deleted");
  expect(await rows()).toBe(0);
  github.fetchYear.mockClear();
  expect(await getWrap(login)).toEqual({ status: "error", code: "opted_out" });
  expect(await readWrap(login)).toEqual({ status: "error", code: "opted_out" });
  expect(github.fetchYear).not.toHaveBeenCalled();
});

test("someone who opted out is not named as a bestie, in new wraps or saved ones", async () => {
  const buddy = `${login}-Pal`;
  const pulls = [{ reviewers: [{ login: buddy, avatarUrl: "" }, { login: "someone-else", avatarUrl: "" }] }];
  const named = { ...facts, facts: [{ id: "bestie", label: "", values: { buddyKey: buddy.toLowerCase() }, proofUrl: "" }] } as unknown as YearFacts;
  github.buildFacts.mockReturnValueOnce(named);
  await getWrap(login);
  expect(await rows()).toBe(1);
  await optOut(buddy.toLowerCase());
  expect(await rows()).toBe(0);

  github.fetchYear.mockResolvedValueOnce({ points: {}, pulls });
  await getWrap(login);
  expect(github.buildFacts.mock.lastCall![0].pulls[0].reviewers).toEqual([{ login: "someone-else", avatarUrl: "" }]);
});

test("an opt-out during a build wins", async () => {
  const held = heldFetch();
  const build = getWrap(login);
  await held.started;
  await optOut(login);
  held.release();
  expect(await build).toEqual({ status: "error", code: "opted_out" });
  expect(await rows()).toBe(0);
});

test("a build claimed just before the opt-out leaves nothing behind", async () => {
  const held = heldFetch();
  const build = getWrap(login);
  await held.started;
  // The delete ran before this claim was visible: only the opt-out row is there.
  await sql`insert into opt_outs (login) values (${login})`;
  held.release();
  expect(await build).toEqual({ status: "error", code: "opted_out" });
  expect(await rows()).toBe(0);
});

test("when GitHub is busy the saved wrap is served, and GitHub gets a minute of rest", async () => {
  await getWrap(login);
  await age("1 day");
  github.fetchYear.mockRejectedValue(busy());
  expect((await getWrap(login)).status).toBe("ready");
  expect((await getWrap(login)).status).toBe("ready");
  expect(github.fetchYear).toHaveBeenCalledTimes(2);
  await age("61 seconds");
  await getWrap(login);
  expect(github.fetchYear).toHaveBeenCalledTimes(3);
});

test("with nothing saved, a busy GitHub is reported and can be tried again after a minute", async () => {
  github.fetchYear.mockRejectedValueOnce(busy());
  expect(await getWrap(login)).toEqual({ status: "error", code: "github_busy" });
  expect(await getWrap(login)).toEqual({ status: "error", code: "github_busy" });
  expect(github.fetchYear).toHaveBeenCalledTimes(1);
  await age("61 seconds");
  expect((await getWrap(login)).status).toBe("ready");
});

test("an unknown name or an empty year removes the saved wrap, keeps its reason and rests for ten minutes", async () => {
  for (const code of ["no_activity", "not_found"]) {
    await getWrap(login);
    await age("1 day");
    if (code === "no_activity") github.buildFacts.mockReturnValueOnce(null);
    else github.fetchYear.mockRejectedValueOnce(notFound());
    expect(await getWrap(login)).toEqual({ status: "error", code });
    github.fetchYear.mockClear();
    await age("9 minutes");
    expect(await getWrap(login)).toEqual({ status: "error", code });
    expect(await readWrap(login)).toEqual({ status: "error", code });
    expect(github.fetchYear).not.toHaveBeenCalled();
    expect((await sql`select 1 from wraps where login = ${login} and facts is null and story is null`).count).toBe(1);
    await age("2 minutes");
  }
  expect((await getWrap(login)).status).toBe("ready");
});

test("the poster of an opted-out name is refused, and a missing one starts no build", async () => {
  const { GET } = await import("@/app/[login]/poster/route");
  const poster = () => GET(new Request("http://localhost/"), { params: Promise.resolve({ login }) });
  expect((await poster()).status).toBe(404);
  expect(github.fetchYear).not.toHaveBeenCalled();
  await getWrap(login);
  expect((await poster()).headers.get("content-type")).toBe("image/png");
  await optOut(login);
  expect((await poster()).status).toBe(410);
});
