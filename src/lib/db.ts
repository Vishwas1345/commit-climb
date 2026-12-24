import postgres from "postgres";
// Type-only, so scripts/opt-out.ts can load this file with plain node.
import type { Story, WrapErrorCode, YearFacts } from "@/lib/types";

/** A build that has not finished by now has crashed, so another request may take over. */
const STUCK_AFTER = "2 minutes";
/** After a failure, wait this long before asking GitHub again. */
const RETRY_AFTER = "1 minute";
/** A missing or empty account rarely changes, and asking again costs GitHub points. */
const EMPTY_RETRY_AFTER = "10 minutes";

// Kept on globalThis because hot reload re-runs this file and would leak connections.
const store = globalThis as typeof globalThis & { commitClimbSql?: postgres.Sql };

function db(): postgres.Sql {
  if (!store.commitClimbSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    store.commitClimbSql = postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 5 });
  }
  return store.commitClimbSql;
}

export async function closeDb(): Promise<void> {
  await store.commitClimbSql?.end();
  store.commitClimbSql = undefined;
}

/**
 * A wrap built today (UTC) is reused. Refreshing goes on after the year ends,
 * so work that is made private later disappears.
 */
function freshSince(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const restTime = () => db()`(case when wraps.status = 'building' then ${STUCK_AFTER}::text
  when wraps.reason in ('not_found', 'no_activity') then ${EMPTY_RETRY_AFTER}::text
  else ${RETRY_AFTER}::text end)::interval`;

/**
 * Tries to become the one builder for this name. Returns a claim to pass to the
 * functions below, or null if the name is fresh, being built, cooling down or opted out.
 * One statement, so Postgres picks a single winner. The saved wrap stays in place.
 */
export async function claimBuild(login: string): Promise<string | null> {
  const rows = await db()<{ claim: string }[]>`
    insert into wraps (login, status, started_at)
    select ${login}::text, 'building', clock_timestamp()
    where not exists (select 1 from opt_outs where login = ${login})
    on conflict (login) do update set status = 'building', started_at = excluded.started_at
    where (wraps.status in ('building', 'failed') and wraps.started_at < now() - ${restTime()})
       or (wraps.status = 'ready' and wraps.built_at < ${freshSince()})
    returning started_at::text as claim`;
  // Text, because a JavaScript Date would drop the microseconds.
  return rows[0]?.claim ?? null;
}

/** Saves the result. False if this build was replaced by a newer one, or the person opted out. */
export async function saveWrap(login: string, claim: string, facts: YearFacts, story: Story): Promise<boolean> {
  const sql = db();
  const result = await sql`
    update wraps
    set status = 'ready', reason = null, facts = ${sql.json(facts)}, story = ${sql.json(story)}, built_at = now()
    where login = ${login} and status = 'building' and started_at = ${claim}::text::timestamptz
      and not exists (select 1 from opt_outs where login = ${login})`;
  return result.count === 1;
}

/** Which of these people opted out, in lower case. */
export async function optedOutOf(logins: string[]): Promise<Set<string>> {
  const rows = await db()<{ login: string }[]>`select login from opt_outs where login = any(${logins.map((name) => name.toLowerCase())})`;
  return new Set(rows.map((row) => row.login));
}

export type FailReason = Extract<WrapErrorCode, "not_found" | "no_activity" | "github_busy" | "failed">;

/** Records why our own build failed. An earlier wrap is kept, unless there is nothing public to show any more. */
export async function failBuild(login: string, claim: string, reason: FailReason): Promise<void> {
  const gone = reason === "not_found" || reason === "no_activity";
  await db()`
    update wraps set status = 'failed', reason = ${reason}, started_at = clock_timestamp(),
      facts = case when ${gone} then null else facts end,
      story = case when ${gone} then null else story end
    where login = ${login} and status = 'building' and started_at = ${claim}::text::timestamptz`;
}

/** Deletes our own row, for a build that was not allowed to save. */
export async function dropBuild(login: string, claim: string): Promise<void> {
  await db()`
    delete from wraps
    where login = ${login} and status = 'building' and started_at = ${claim}::text::timestamptz`;
}

export type SavedState =
  | { state: "opted_out" | "building" | "none" | FailReason }
  | { state: "ready"; facts: YearFacts; story: Story; builtAt: string };

/** What we can show right now. A crashed build or an old failure counts as "none". */
export async function readState(login: string): Promise<SavedState> {
  const [row] = await db()<
    { opted_out: boolean; state: "building" | FailReason | null; facts: YearFacts | null; story: Story; built_at: Date }[]
  >`
    select exists (select 1 from opt_outs where login = ${login}) as opted_out,
           wraps.facts, wraps.story, wraps.built_at,
           case when wraps.started_at >= now() - ${restTime()}
                then case wraps.status when 'failed' then coalesce(wraps.reason, 'failed') else wraps.status end
                end as state
    from (select 1) as one left join wraps on wraps.login = ${login}`;
  if (row.opted_out) return { state: "opted_out" };
  if (row.facts) return { state: "ready", facts: row.facts, story: row.story, builtAt: row.built_at.toISOString() };
  return { state: row.state ?? "none" };
}

/**
 * Two separate statements on purpose. Once the opt-out is committed no build can save,
 * so the delete cannot miss one. Inside one transaction a build could slip in between.
 */
export async function optOut(login: string): Promise<{ deletedWrap: boolean }> {
  await db()`insert into opt_outs (login) values (${login}) on conflict do nothing`;
  // Other people's wraps may name this person as their bestie. Those are built again without them.
  const named = { facts: [{ id: "bestie", values: { buddyKey: login } }] };
  await db()`delete from wraps where facts @> ${db().json(named)}`;
  const result = await db()`delete from wraps where login = ${login}`;
  await db()`delete from lookups where login = ${login}`;
  return { deletedWrap: result.count > 0 };
}

/** Adds one lookup. False if the person opted out. */
export async function countLookup(login: string): Promise<boolean> {
  const result = await db()`
    insert into lookups (login) select ${login}::text
    where not exists (select 1 from opt_outs where login = ${login})
    on conflict (login) do update set times = lookups.times + 1, last_at = now()`;
  return result.count === 1;
}

/** Below the 100 emails a day of Resend's free plan. */
const EMAILS_A_DAY = 90;
const EMAILS_AN_HOUR = 10;

/** Asks to send one email about this name. Null when it had one in the last day, or too many went out. */
export async function claimEmail(login: string): Promise<{ times: number; names: number } | null> {
  return db().begin(async (sql) => {
    // One at a time, or names that arrive together would all see room under the limits.
    await sql`select pg_advisory_xact_lock(hashtext('commit-climb-emails'))`;
    const [row] = await sql<{ times: number; names: number }[]>`
    update lookups set emailed_at = now()
    where login = ${login} and (emailed_at is null or emailed_at < now() - interval '1 day')
      and (select count(*) from lookups where emailed_at > now() - interval '1 hour') < ${EMAILS_AN_HOUR}
      and (select count(*) from lookups where emailed_at > now() - interval '1 day') < ${EMAILS_A_DAY}
    returning times, (select count(*)::int from lookups) as names`;
    return row ?? null;
  });
}

/** The email did not go out, so it does not count. */
export async function releaseEmail(login: string): Promise<void> {
  await db()`update lookups set emailed_at = null where login = ${login}`;
}

export type Lookup = { login: string; times: number; first_at: Date; last_at: Date };

export async function listLookups(): Promise<Lookup[]> {
  return db()<Lookup[]>`select login, times, first_at, last_at from lookups order by last_at desc`;
}
