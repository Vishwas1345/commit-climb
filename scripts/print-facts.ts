// GITHUB_TOKEN=$(gh auth token) node scripts/print-facts.ts <login>
// Prints what the story would be built from, so the proof links can be checked by hand.

import { registerHooks } from "node:module";

// Node needs file extensions in imports; the app's own files leave them out.
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith(".") && !/\.\w+$/.test(specifier) ? `${specifier}.ts` : specifier, context),
});

const { fetchYear, GithubError } = await import("../src/lib/github");
const { buildFacts } = await import("../src/lib/facts");

const login = process.argv[2];
if (!login) {
  console.error("Usage: node scripts/print-facts.ts <login>");
  process.exit(1);
}

const started = performance.now();
try {
  const raw = await fetchYear(login);
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const facts = buildFacts(raw);
  console.log(`${raw.login}: ${seconds} s, ${raw.points.used} points used, ${raw.points.remaining} left`);
  console.log(`${raw.repos.length} public repositories, ${raw.commits.length} commits read, through ${raw.through}`);
  if (!facts) console.log("No public activity");
  for (const fact of facts?.facts ?? []) console.log(`\n[${fact.id}] ${fact.label}\n`, fact.values, `\n ${fact.proofUrl}`);
  if (facts) console.log(`\nScenes: ${facts.scenes.map((scene) => `${scene.id}@${scene.week}`).join(" ")}`);
} catch (error) {
  if (!(error instanceof GithubError)) throw error;
  console.log(`${login}: ${error.code} (${error.message})`);
}
