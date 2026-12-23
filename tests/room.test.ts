import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import { contentOf, daylight, skyAt, step } from "@/components/room/content";
import { RoomStill } from "@/components/room/RoomStill";
import { SHOTS } from "@/components/room/shots";
import type { SceneId, YearFacts } from "@/lib/types";

const facts = () => structuredClone(sample.facts) as unknown as YearFacts;

test("the room holds what the cards say", () => {
  const content = contentOf(facts());
  expect(content).toMatchObject({ repo: "lantern-maps", language: "TypeScript", mix: { commits: 731, pulls: 164 }, hour: 23, merge: "41s", stars: 57, busiest: true, title: true });
  expect(content.bestie?.name).toBe("sample-friend");
});

test("the champion wears the profile picture of whose year it is", () => {
  const mine = { ...facts(), avatarUrl: "https://avatars.githubusercontent.com/u/7" };
  expect(contentOf(mine).avatarUrl).toBe(mine.avatarUrl);
});

test("a card that is absent leaves nothing in the room", () => {
  const quiet = facts();
  quiet.facts = quiet.facts.filter((fact) => fact.id === "hello");
  const { year, heights, ...rest } = contentOf(quiet);
  expect([year, heights.length]).toEqual([2026, quiet.heights.length]);
  expect(Object.values(rest).filter(Boolean)).toEqual([]);
});

test("the drawing does not show the top repo before its card", () => {
  const draw = (shown: SceneId[]) => renderToStaticMarkup(createElement(RoomStill, { content: contentOf(facts()), shown }));
  expect(draw(["hello"])).not.toContain("lantern-maps");
  expect(draw(["hello", "repo"])).toContain("lantern-maps");
});

test("the drawing for the poster has no words, which the poster cannot draw", () => {
  const sheet = { width: 100, height: 50, box: [0, 0, 1600, 800] as [number, number, number, number] };
  expect(renderToStaticMarkup(createElement(RoomStill, { content: contentOf(facts()), sheet }))).not.toContain("<text");
});

test("every card has a place for the camera", () => {
  for (const { id } of facts().scenes) expect(SHOTS[id]).toBeDefined();
});

test("day is light, night is dark, and piles stay between empty and full", () => {
  expect([daylight(0), daylight(23), daylight(12)]).toEqual([0, 0, 1]);
  expect(skyAt(11)).not.toEqual(skyAt(23));
  expect(skyAt()).toEqual(skyAt(23));
  expect([step(0, 100), step(1e9, 100)]).toEqual([0, 1]);
});
