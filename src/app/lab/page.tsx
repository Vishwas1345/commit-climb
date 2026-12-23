import { notFound } from "next/navigation";
import sample from "../../../fixtures/sample-wrap.json";
import type { SceneId } from "@/lib/types";
import { Lab } from "@/components/mountain/Lab";

/** Development only: scrolls the mountain without words. Try ?year=quiet, ?year=zero or ?still=1. */
export default async function LabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { year, still } = await searchParams;
  let heights = sample.facts.heights;
  let stops = sample.facts.scenes.map(({ id, week }) => ({ id: id as SceneId, week }));
  if (year === "zero") heights = heights.map(() => 0);
  if (year === "spiky") heights = heights.map((_, i) => Math.pow(Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, 2));
  if (year === "quiet") heights = heights.map((_, i) => ({ 9: 0.35, 10: 0.6, 30: 1, 31: 0.4 })[i] ?? 0);
  if (year === "zero" || year === "quiet") {
    stops = [
      { id: "hello", week: 0 },
      { id: "repo", week: 30 },
      { id: "title", week: 51 },
    ];
  }
  return <Lab heights={heights} stops={stops} still={still === "1"} />;
}
