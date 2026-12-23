import { readWrap } from "@/lib/build-wrap";
import type { WrapErrorCode, WrapResponse } from "@/lib/types";

export type Loaded = WrapResponse | null;

/** What is saved for this name. In development, sample names stand in for states that are hard to reach. */
export async function loadWrap(login: string): Promise<Loaded> {
  if (process.env.NODE_ENV !== "production") {
    const sample = await sampleWrap(login);
    if (sample) return sample;
  }
  return readWrap(login);
}

/** Checked here as well as by the caller, so no sample name can answer in production. */
async function sampleWrap(login: string): Promise<WrapResponse | undefined> {
  if (process.env.NODE_ENV === "production" || !login.startsWith("sample-")) return;
  const { default: fixture } = await import("../../../fixtures/sample-wrap.json");
  const wrap = structuredClone(fixture) as unknown as Extract<WrapResponse, { status: "ready" }>["wrap"];
  wrap.builtAt = new Date().toISOString();
  switch (login) {
    case "sample-climber":
      return { status: "ready", wrap };
    case "sample-quiet-year": {
      const kept = ["hello", "title"];
      wrap.facts.login = wrap.login = login;
      wrap.facts.heights = wrap.facts.heights.map((_, i) => (i === 20 ? 1 : i === 21 ? 0.4 : 0));
      wrap.facts.scenes = wrap.facts.scenes.filter((scene) => kept.includes(scene.id));
      return { status: "ready", wrap };
    }
    case "sample-long-names": {
      wrap.facts.login = wrap.login = "the-longest-username-github-ever-allows";
      wrap.facts.name = null;
      const repo = wrap.story.scenes.find((scene) => scene.id === "repo");
      const long = "awesome-offline-trail-maps-for-hikers-and-climbers";
      if (repo) repo.big = long;
      const fact = wrap.facts.facts.find((candidate) => candidate.id === "repo");
      if (fact) fact.values.repo = long;
      return { status: "ready", wrap };
    }
    case "sample-loading":
      return { status: "building" };
  }
  const code = login.slice("sample-".length).replaceAll("-", "_");
  const codes: WrapErrorCode[] = ["not_found", "opted_out", "no_activity", "github_busy", "failed"];
  return codes.includes(code as WrapErrorCode) ? { status: "error", code: code as WrapErrorCode } : undefined;
}

/** Matches the once-a-day refresh: built today in UTC. */
export function isFresh(builtAt: string): boolean {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Date.parse(builtAt) >= today;
}
