import { claimBuild, dropBuild, failBuild, optedOutOf, readState, saveWrap, type FailReason } from "@/lib/db";
import { buildFacts } from "@/lib/facts";
import { fetchYear, GithubError } from "@/lib/github";
import { writeStory } from "@/lib/story";
import { LOGIN_PATTERN, type WrapErrorCode, type WrapResponse } from "@/lib/types";

const failure = (code: WrapErrorCode): WrapResponse => ({ status: "error", code });

/** Only the kind of error: messages can carry connection details or text from GitHub. */
function errorKind(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  return "code" in error ? `${error.name}:${String(error.code)}` : error.name;
}

function log(entry: Record<string, unknown>) {
  console.info(JSON.stringify({ event: "wrap_build", ...entry }));
}

async function savedResponse(login: string): Promise<WrapResponse | null> {
  const saved = await readState(login);
  switch (saved.state) {
    case "ready":
      return { status: "ready", wrap: { login, facts: saved.facts, story: saved.story, builtAt: saved.builtAt } };
    case "building":
      return { status: "building" };
    case "none":
      return null;
    default:
      return failure(saved.state);
  }
}

/** What is saved for this name, or null. Never builds and never calls GitHub. */
export async function readWrap(login: string): Promise<WrapResponse | null> {
  if (!LOGIN_PATTERN.test(login)) return failure("bad_login");
  try {
    return await savedResponse(login.toLowerCase());
  } catch (error) {
    log({ result: "failed", step: "read", error: errorKind(error) });
    return failure("failed");
  }
}

/** Today's wrap for this name, building it first if nobody else is. */
export async function getWrap(rawLogin: string): Promise<WrapResponse> {
  if (!LOGIN_PATTERN.test(rawLogin)) return failure("bad_login");
  const login = rawLogin.toLowerCase();
  try {
    const claim = await claimBuild(login);
    if (claim) return await build(login, claim);
    // Nothing saved here means another build ended between the two queries: ask again.
    return (await savedResponse(login)) ?? { status: "building" };
  } catch (error) {
    log({ login, result: "failed", step: "database", error: errorKind(error) });
    return failure("failed");
  }
}

async function build(login: string, claim: string): Promise<WrapResponse> {
  const ms: Record<string, number> = {};
  let step = "github";
  let githubPointsLeft: number | undefined;
  async function timed<T>(name: string, run: () => T | Promise<T>): Promise<T> {
    step = name;
    const start = performance.now();
    try {
      return await run();
    } finally {
      ms[name] = Math.round(performance.now() - start);
    }
  }

  let code: FailReason;
  try {
    const raw = await timed("github", () => fetchYear(login));
    githubPointsLeft = raw.points.remaining;
    // Someone who opted out must not turn up as another person's bestie.
    const hidden = await optedOutOf(raw.pulls.flatMap((pull) => pull.reviewers.map((person) => person.login)));
    for (const pull of raw.pulls) pull.reviewers = pull.reviewers.filter((person) => !hidden.has(person.login.toLowerCase()));
    const facts = await timed("facts", () => buildFacts(raw));
    if (facts) {
      const story = await timed("story", () => writeStory(facts));
      const saved = await timed("save", () => saveWrap(login, claim, facts, story));
      const ai = story.scenes.filter((scene) => scene.source === "ai").length;
      log({ login, result: saved ? "ready" : "not_saved", ms, githubPointsLeft, ai, prepared: story.scenes.length - ai });
      // Not saved: opted out or replaced by a newer build. Remove our row if it is still ours.
      if (!saved) await dropBuild(login, claim);
      return (await savedResponse(login)) ?? { status: "building" };
    }
    code = "no_activity";
  } catch (error) {
    code = error instanceof GithubError ? (error.code === "not_found" ? "not_found" : "github_busy") : "failed";
    log({ login, result: code, step, ms, githubPointsLeft, error: errorKind(error) });
  }

  if (code === "no_activity") log({ login, result: code, ms, githubPointsLeft });
  await failBuild(login, claim, code);

  // An older saved wrap, or an opt-out made meanwhile, wins over our error.
  const current = await savedResponse(login);
  const wins = current?.status === "ready" || (current?.status === "error" && current.code === "opted_out");
  return current && wins ? current : failure(code);
}
