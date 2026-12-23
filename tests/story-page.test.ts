import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import { cardsOf, progressAt } from "@/components/story/model";
import { StoryView } from "@/components/story/Story";
import { tilesOf, twoRowSize } from "@/components/story/sheet";
import type { SceneId, Wrap } from "@/lib/types";

const wrap = () => structuredClone(sample) as unknown as Wrap;

/** Every link in the page that leaves the site. */
const outside = (html: string) => [...html.matchAll(/<a href="(https?:[^"]+)"/g)].map(([, url]) => url.replaceAll("&amp;", "&"));
const text = (html: string) => html.replace(/<[^>]+>/g, "");

const page = (from: Wrap) => renderToStaticMarkup(createElement(StoryView, { wrap: from, reduced: true }));

test("skipped cards leave no gap: the ones left are spread over the whole scroll", () => {
  const quiet = wrap();
  const kept: SceneId[] = ["hello", "stars", "title"];
  quiet.facts.scenes = quiet.facts.scenes.filter((scene) => kept.includes(scene.id));
  expect(cardsOf(quiet).map((card) => card.id)).toEqual(kept);
  const holds = kept.map((_, i) => ({ from: i * 2000, to: i * 2000 + 600 }));
  expect(holds.map(({ from }) => progressAt(from + 300, holds))).toEqual([0, 0.5, 1]);
});

test("the moving page asks before it gives the top repo away", () => {
  const moving = renderToStaticMarkup(createElement(StoryView, { wrap: wrap(), reduced: false }));
  expect(moving).toContain("Which repo did you work on most?");
  expect(moving).not.toContain("Your No. 1 repo </span>");
});

test("the reduced-motion page has every line and every proof link", () => {
  const full = wrap();
  const html = page(full);
  for (const { kicker, big, line } of full.story.scenes) for (const words of [kicker, big, line]) expect(text(html)).toContain(words);
  expect(new Set(outside(html))).toEqual(new Set([
    ...full.facts.facts.map((fact) => fact.proofUrl),
    ...full.story.scenes.flatMap((scene) => scene.stickers?.flatMap(({ url }) => url ?? []) ?? []),
  ]));
});

test("every Next button leads to the next card, and the last one to the poster", () => {
  const html = page(wrap());
  const ids = [...cardsOf(wrap()).map((card) => card.id), "poster"];
  const next = [...html.matchAll(/href="#(\w+)" class="next"/g)].map(([, id]) => id);
  expect(next).toEqual(ids.slice(1));
  for (const id of ids) expect(html).toContain(`id="${id}"`);
});

test("a card whose proof is not on GitHub is not shown", () => {
  for (const url of ["https://github.com.evil.test/a", "http://github.com/a", "javascript:alert(1)"]) {
    const bad = wrap();
    bad.facts.facts = bad.facts.facts.map((fact) => (fact.id === "repo" ? { ...fact, proofUrl: url } : fact));
    expect(page(bad)).not.toContain(url);
    expect(cardsOf(bad).map((card) => card.id)).not.toContain("repo");
  }
});

test("poster tiles leave out zeros, and long titles get smaller type", () => {
  const quiet = wrap();
  quiet.facts.facts = quiet.facts.facts.filter((fact) => fact.id !== "stars");
  expect(tilesOf(quiet, 9).map((tile) => tile.label)).not.toContain("repos starred");
  expect(tilesOf(wrap(), 2)).toEqual([{ value: "2,053", label: "contributions" }, { value: "731", label: "commits" }]);
  expect(twoRowSize("Bug Hunter", 960, 150)).toBe(150);
  expect(twoRowSize("Midnight Pull Request Warrior", 960, 150)).toBeLessThan(150);
});
