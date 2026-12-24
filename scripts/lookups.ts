// Usage: DATABASE_URL=<database> node scripts/lookups.ts
// Shows which names people looked up, newest first.

// Node needs the ".ts" ending, which TypeScript refuses in a plain import, so the path goes through a variable.
const dbPath = "../src/lib/db.ts";
const { closeDb, listLookups } = (await import(dbPath)) as typeof import("../src/lib/db");

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the database you want to read");
  process.exit(1);
}

try {
  const rows = await listLookups();
  console.log(`${rows.length} names on ${new URL(process.env.DATABASE_URL).host}`);
  const day = (date: Date) => date.toISOString().slice(0, 16).replace("T", " ");
  console.table(rows.map(({ login, times, first_at, last_at }) => ({ name: login, times, "first (UTC)": day(first_at), "last (UTC)": day(last_at) })));
} finally {
  await closeDb();
}

export {};
