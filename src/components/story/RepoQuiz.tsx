"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = { answer: string; names: string[]; titleId: string; onSolve?: () => void; children: ReactNode };

/** One quick guess before the top repo is shown. */
export function RepoQuiz({ answer, names, titleId, onSolve, children }: Props) {
  const [guess, setGuess] = useState<string | null>(null);
  const after = useRef<HTMLDivElement>(null);

  const choose = (name: string) => {
    setGuess(name);
    onSolve?.();
  };

  // The button that was pressed is gone, so keyboard and screen reader users land on the answer.
  useEffect(() => {
    if (guess !== null) after.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [guess]);

  if (guess !== null) {
    return (
      <div className="answer" ref={after}>
        {guess && <p className="sticker">{guess === answer ? "You got it!" : `Not ${guess}!`}</p>}
        {children}
      </div>
    );
  }
  // By name, so the order gives nothing away.
  const shuffled = [...names].sort((a, b) => a.localeCompare(b));
  return (
    <div className="quiz">
      <h2 id={titleId}>
        <span className="kicker">Quick guess! </span>
        <span className="big">Which repo did you work on most?</span>
      </h2>
      <ul>
        {shuffled.map((name) => (
          <li key={name}>
            <button type="button" onClick={() => choose(name)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="skip" onClick={() => choose("")}>
        Just tell me
      </button>
    </div>
  );
}
