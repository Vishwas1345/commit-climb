// Turns a saved wrap into what the page draws. Pure, so it can be tested without a browser.
import type { CSSProperties } from "react";
import type { Fact, StoryScene, Wrap } from "@/lib/types";

export type Card = StoryScene & { week: number; fact: Fact };

export const isGithubLink = (url: string) => url.startsWith("https://github.com/");

/** Only cards with words, a place on the mountain and a fact we can link to. */
export function cardsOf({ facts, story }: Wrap): Card[] {
  return facts.scenes.flatMap(({ id, week }) => {
    const words = story.scenes.find((scene) => scene.id === id);
    const fact = facts.facts.find((candidate) => candidate.id === id);
    return words && fact && isGithubLink(fact.proofUrl) ? [{ ...words, week, fact }] : [];
  });
}

/** Where a card is held on screen, in scroll pixels. */
export type Hold = { from: number; to: number };

/** How far the lantern drifts while a card is being read, so a held screen is never frozen. */
const DRIFT = 0.07;

/** Scroll position to story progress, 0 to 1. Card i sits at i / (count - 1). */
export function progressAt(scroll: number, holds: Hold[]): number {
  const last = holds.length - 1;
  if (last < 1) return 0;
  // A card that is not held has no room to drift.
  const drift = (i: number) => (holds[i].to > holds[i].from ? DRIFT : 0);
  let at = last;
  for (let i = 0; i <= last; i++) {
    const { from, to } = holds[i];
    if (scroll < from) {
      const left = i === 0 ? from : holds[i - 1].to;
      const share = (scroll - left) / Math.max(1, from - left);
      at = i === 0 ? 0 : i - 1 + drift(i - 1) + share * (1 - drift(i - 1) - drift(i));
      break;
    }
    if (scroll <= to) {
      at = i + (((scroll - from) / Math.max(1, to - from)) * 2 - 1) * drift(i);
      break;
    }
  }
  return Math.min(last, Math.max(0, at)) / last;
}

/** Lets the stylesheet shrink display type so a 39-letter login still fits (class "fit"). */
export const fitLength = (length: number) => ({ "--len": Math.max(length, 1) }) as CSSProperties;
