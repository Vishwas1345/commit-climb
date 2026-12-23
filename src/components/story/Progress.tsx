"use client";

import { useImperativeHandle, useState } from "react";
import type { Card } from "./model";

export type ProgressHandle = { show: (progress: number) => void };

/** One bar per card along the top, like the stories people know from their phones. Each bar is a link. */
export function Progress({ cards, ref }: { cards: Card[]; ref: React.Ref<ProgressHandle> }) {
  const [active, setActive] = useState(0);
  useImperativeHandle(ref, () => ({ show: (progress) => setActive(Math.round(progress * (cards.length - 1))) }));
  return (
    <nav className="progress" aria-label="Cards">
      {cards.map(({ id, kicker }, i) => (
        <a key={id} href={`#${id}`} data-seen={i <= active ? "" : undefined} aria-current={i === active ? "step" : undefined}>
          <span className="sr-only">{kicker}</span>
        </a>
      ))}
    </nav>
  );
}
