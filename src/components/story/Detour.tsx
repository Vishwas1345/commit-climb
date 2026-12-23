"use client";

import Link from "next/link";
import { EXAMPLE_ROOM } from "@/components/room/content";
import { RoomStill } from "@/components/room/RoomStill";
import { YEAR, type WrapErrorCode } from "@/lib/types";
import { LoginForm } from "./LoginForm";

type Code = WrapErrorCode | "timeout";

function words(code: Code, login: string): { title: string; body: string; next: "correct" | "retry" | "leave" } {
  switch (code) {
    case "bad_login":
      return {
        title: "Hmm, that is not a username",
        body: "Usernames have letters, numbers and single hyphens, 39 characters at most.",
        next: "correct",
      };
    case "not_found":
      return { title: "We can’t find that person", body: "Check the spelling and try again. Company accounts don’t work here.", next: "correct" };
    case "opted_out":
      return { title: "This one is private", body: "There is nothing to show here.", next: "leave" };
    case "no_activity":
      return {
        title: `A quiet ${YEAR}`,
        body: `We found no public activity for ${login} this year. Private work is invisible to us.`,
        next: "leave",
      };
    case "github_busy":
      return {
        title: "GitHub is taking a nap",
        body: "It is busy or down right now. Try again in a few minutes.",
        next: "retry",
      };
    case "timeout":
      return {
        title: "This is taking too long",
        body: "It may still finish, so try again in a minute.",
        next: "retry",
      };
    case "failed":
      return {
        title: "Oops, that did not work",
        body: "Something went wrong on our side. Wait a minute, then try again.",
        next: "retry",
      };
  }
}

export function Detour({ code, login }: { code: Code; login: string }) {
  const { title, body, next } = words(code, login);
  return (
    <main className="detour">
      <div className="detour-still" aria-hidden="true">
        <RoomStill content={EXAMPLE_ROOM} shown={[]} className="still" />
      </div>
      <Link href="/" className="wordmark">
        Commit Climb
      </Link>
      <div className="detour-words landing-box">
        <h1>{title}</h1>
        <p className="lead">{body}</p>
        {next === "correct" && <LoginForm initial={login} submit="Try this name" />}
        {next === "retry" && (
          <p className="actions">
            <button type="button" className="solid" onClick={() => window.location.reload()}>
              Try again
            </button>
            <Link href="/" className="plain">
              Try another name
            </Link>
          </p>
        )}
        {next === "leave" && (
          <p className="actions">
            <Link href="/" className="solid">
              Try another name
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
