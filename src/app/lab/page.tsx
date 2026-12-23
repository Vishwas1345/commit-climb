import { notFound } from "next/navigation";
import sample from "../../../fixtures/sample-wrap.json";
import { contentOf } from "@/components/room/content";
import { Lab } from "@/components/room/Lab";
import type { SceneId, YearFacts } from "@/lib/types";

/** Development only: scrolls through the room without cards. ?year=quiet shows one with little in it. */
export default async function LabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const quiet = (await searchParams).year === "quiet";
  const facts = structuredClone(sample.facts) as unknown as YearFacts;
  if (quiet) facts.facts = facts.facts.filter((fact) => ["hello", "repo", "title"].includes(fact.id));
  return <Lab content={contentOf(facts)} stops={facts.facts.map((fact) => fact.id as SceneId)} />;
}
