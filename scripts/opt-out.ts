// Usage: DATABASE_URL=<database> node scripts/opt-out.ts <github-username>
// The database is never guessed: changing the local one by mistake would leave the live climb online.

// Node needs the ".ts" ending, which TypeScript refuses in a plain import, so the paths go through variables.
const dbPath = "../src/lib/db.ts";
const typesPath = "../src/lib/types.ts";
const { closeDb, optOut } = (await import(dbPath)) as typeof import("../src/lib/db");
const { LOGIN_PATTERN } = (await import(typesPath)) as typeof import("../src/lib/types");

const login = process.argv[2]?.trim().toLowerCase() ?? "";
if (!LOGIN_PATTERN.test(login)) {
  console.error("Usage: node scripts/opt-out.ts <github-username>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the live database first");
  process.exit(1);
}

try {
  const { deletedWrap } = await optOut(login);
  const host = new URL(process.env.DATABASE_URL).host;
  console.log(`${login} is opted out on ${host}. Saved wrap: ${deletedWrap ? "deleted" : "none found"}.`);
} finally {
  await closeDb();
}

export {};
