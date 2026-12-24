"use client";

import { useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LOGIN_PATTERN } from "@/lib/types";
import { rememberTyped } from "./typed-name";

/** People paste "@name" and profile links as often as they type the bare name. */
const clean = (typed: string) =>
  typed.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, "");

type Props = { initial?: string; submit?: string };

export function LoginForm({ initial = "", submit = "Show my year" }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [problem, setProblem] = useState("");
  const [leaving, startLeaving] = useTransition();

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const login = clean(value);
    if (!LOGIN_PATTERN.test(login)) {
      setProblem(
        login
          ? "That does not look like a GitHub username. Letters, numbers and single hyphens only."
          : "Type a GitHub username first.",
      );
      input.current?.focus();
      return;
    }
    rememberTyped(login);
    const path = `/${login}`;
    // The router ignores a push to the page we are on, and "try the same name again" is a fair request.
    if (path === pathname) window.location.reload();
    else startLeaving(() => router.push(path));
  }

  return (
    <form className="login" onSubmit={onSubmit} noValidate>
      <label htmlFor="login">GitHub username</label>
      <div className="login-row">
        <input
          ref={input}
          id="login"
          name="login"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setProblem("");
          }}
          placeholder="your-username"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={problem ? true : undefined}
          aria-describedby="login-help"
        />
        <button type="submit" disabled={leaving}>
          {leaving ? "On it…" : submit}
        </button>
      </div>
      <p id="login-help" className="login-help" role="status" data-problem={problem ? "" : undefined}>
        {problem || "No login. We only look at public stuff, and remember the names people look up."}
      </p>
    </form>
  );
}
