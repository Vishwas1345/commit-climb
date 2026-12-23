"use client";

import { useEffect, useState } from "react";
import type { Wrap, WrapErrorCode, WrapResponse } from "@/lib/types";
import { Detour } from "./Detour";
import { FlightCanvas } from "./FlightCanvas";
import { fitLength } from "./model";
import { Story } from "./Story";
import { useReducedMotion } from "./use-reduced-motion";

const POLL_MS = 2000;
const GIVE_UP_MS = 90_000;
const MOST_DROPPED = 3;
/** Long enough for the name to form, so a quick build does not flash past. */
const SHORTEST_MS = 2800;
const LEAVE_MS = 700;
const STEP_MS = 1700;
const STEPS = ["Counting your commits…", "Finding your favourite repo…", "Adding up your stars…", "Picking your title…"];

type State =
  | { at: "flying"; slow: boolean }
  | { at: "leaving"; wrap: Wrap }
  | { at: "story"; wrap: Wrap }
  | { at: "stopped"; code: WrapErrorCode | "timeout" };

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });

async function ask(login: string, signal: AbortSignal): Promise<WrapResponse> {
  const response = await fetch("/api/wraps", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login }),
    signal,
  });
  const body = (await response.json().catch(() => null)) as WrapResponse | null;
  if (body?.status === "ready" || body?.status === "building" || body?.status === "error") return body;
  return { status: "error", code: response.status === 503 || response.status === 429 ? "github_busy" : "failed" };
}

async function buildWrap(login: string, signal: AbortSignal): Promise<WrapResponse> {
  // Always POST, which is safe to repeat. After a build that found nobody, a GET only knows that
  // nothing is saved and could not tell a missing account from an empty year.
  let dropped = 0;
  for (;;) {
    try {
      const answer = await ask(login, signal);
      if (answer.status !== "building") return answer;
      dropped = 0;
    } catch (error) {
      // Phones drop requests when the visitor switches apps. The build itself goes on.
      if (signal.aborted || ++dropped > MOST_DROPPED) throw error;
    }
    await wait(POLL_MS, signal);
  }
}

/** `hold` keeps the flight on screen without asking for anything. Only the development samples use it. */
export function Flight({ login, hold = false }: { login: string; hold?: boolean }) {
  const reduced = useReducedMotion();
  const [state, setState] = useState<State>({ at: "flying", slow: false });

  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep((now) => Math.min(now + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (hold) return;
    const stop = new AbortController();
    let timedOut = false;
    const giveUp = setTimeout(() => {
      timedOut = true;
      stop.abort();
    }, GIVE_UP_MS);
    const slow = setTimeout(() => setState((now) => (now.at === "flying" ? { at: "flying", slow: true } : now)), 15_000);
    let left = false;

    async function run() {
      const started = performance.now();
      let answer: WrapResponse | null = null;
      try {
        answer = await buildWrap(login, stop.signal);
      } catch {
        // A dropped connection and our own time limit both end here.
      }
      if (left) return;
      if (timedOut) return setState({ at: "stopped", code: "timeout" });
      if (answer?.status !== "ready") {
        return setState({ at: "stopped", code: answer?.status === "error" ? answer.code : "failed" });
      }
      const { wrap } = answer;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await wait(SHORTEST_MS - (performance.now() - started), stop.signal);
        if (left) return;
        setState({ at: "leaving", wrap });
        await wait(LEAVE_MS, stop.signal);
        if (left) return;
      }
      // The server named this page before the climb existed.
      document.title = `${wrap.facts.login}’s ${wrap.facts.year} | Commit Climb`;
      window.scrollTo(0, 0);
      setState({ at: "story", wrap });
    }
    // One tick later, so React's development double-mount does not send two requests.
    const start = setTimeout(run, 0);
    return () => {
      left = true;
      clearTimeout(start);
      clearTimeout(giveUp);
      clearTimeout(slow);
      stop.abort();
    };
  }, [login, hold]);

  if (state.at === "story") return <Story wrap={state.wrap} />;
  if (state.at === "stopped") return <Detour code={state.code} login={login} />;

  return (
    <main className="flight">
      <h1 className={reduced ? "flight-name fit" : "sr-only"} style={fitLength(login.length)}>
        {login}
      </h1>
      {!reduced && <FlightCanvas login={login} leaving={state.at === "leaving"} />}
      <p className="flight-status" role="status">
        {state.at === "flying" && state.slow ? "Wow, you were busy. Still counting…" : STEPS[step]}
      </p>
    </main>
  );
}
