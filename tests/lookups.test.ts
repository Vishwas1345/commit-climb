import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import sample from "../fixtures/sample-wrap.json";
import type { WrapResponse } from "@/lib/types";

// The real local database, with names only this run uses.
if (!process.env.DATABASE_URL) process.loadEnvFile(".env.local");
if (new URL(process.env.DATABASE_URL!).hostname !== "127.0.0.1") throw new Error("These tests write rows: local database only");

const readWrap = vi.hoisted(() => vi.fn());
vi.mock("@/lib/build-wrap", () => ({ readWrap }));
const { closeDb, optOut } = await import("@/lib/db");
const { noteLookup } = await import("@/lib/lookups");

const sql = postgres(process.env.DATABASE_URL!, { max: 2 });
const prefix = `zz-look-${randomBytes(4).toString("hex")}-`;
const send = vi.fn<typeof fetch>();
let n = 0;
let login = "";

const ready = (name: string) => ({ status: "ready", wrap: { ...sample, login: name, facts: { ...sample.facts, login: name.toUpperCase() } } }) as unknown as WrapResponse;
const look = (name = login) => noteLookup(name, "https://climb.example");
const row = async () => (await sql`select times, emailed_at from lookups where login = ${login}`)[0];
const clean = () => sql`delete from lookups where login like 'zz-look-%'`;

beforeEach(async () => {
  await clean();
  login = `${prefix}${++n}`;
  vi.stubGlobal("fetch", send.mockReset().mockImplementation(async () => new Response("{}")));
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("NOTIFY_EMAIL", "owner@example.com");
  vi.spyOn(console, "warn").mockReset().mockImplementation(() => {});
  readWrap.mockReset().mockImplementation(async (name: string) => ready(name));
});
afterAll(async () => {
  await clean();
  await sql`delete from opt_outs where login like ${`${prefix}%`}`;
  await sql.end();
  await closeDb();
});

test("counts every lookup, but writes about a name once a day", async () => {
  await look();
  await look();
  expect(await row()).toMatchObject({ times: 2 });
  expect(send).toHaveBeenCalledTimes(1);
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://api.resend.com/emails");
  const mail = JSON.parse(init!.body as string);
  expect(mail).toMatchObject({ to: "owner@example.com", subject: `🏔️ Someone looked up ${login.toUpperCase()}` });
  expect(mail.text).toContain("Title: Midnight Pull Request Warrior\nLooked up for the first time.");
  expect(mail.text).toContain(`https://climb.example/${login.toUpperCase()}`);

  await sql`update lookups set emailed_at = now() - interval '25 hours' where login = ${login}`;
  await look();
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.parse(send.mock.calls[1][1]!.body as string).text).toContain("Looked up 3 times.");
});

test("stops after ten emails in an hour, and goes on counting", async () => {
  for (let i = 0; i < 10; i++) await sql`insert into lookups (login, emailed_at) values (${`${prefix}busy-${i}`}, now())`;
  await look();
  expect(send).not.toHaveBeenCalled();
  expect(await row()).toMatchObject({ times: 1, emailed_at: null });
});

test("names that arrive together keep to the limit", async () => {
  // Emails from trying the site by hand count as well.
  const [{ sent }] = await sql`select count(*)::int as sent from lookups where emailed_at > now() - interval '1 hour'`;
  await Promise.all(Array.from({ length: 14 }, (_, i) => look(`${prefix}rush-${i}`)));
  expect(send).toHaveBeenCalledTimes(10 - sent);
});

test("ignores names whose wrap is not there", async () => {
  readWrap.mockResolvedValue({ status: "error", code: "not_found" });
  await look();
  readWrap.mockResolvedValue({ status: "building" });
  await look();
  expect(await row()).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});

test("opting out deletes the count, and no lookup brings it back", async () => {
  await look();
  await optOut(login);
  expect(await row()).toBeUndefined();
  await look();
  expect(await row()).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
});

test("without a key it only counts", async () => {
  vi.stubEnv("RESEND_API_KEY", "");
  await look();
  expect(await row()).toMatchObject({ times: 1, emailed_at: null });
  expect(send).not.toHaveBeenCalled();
});

test("a failing email service breaks nothing, leaks nothing, and gets another chance", async () => {
  send.mockResolvedValueOnce(new Response("no", { status: 403 }));
  await look();
  expect(await row()).toMatchObject({ times: 1 });
  expect(vi.mocked(console.warn).mock.calls).toEqual([[JSON.stringify({ event: "lookup_failed", reason: "Resend answered 403" })]]);
  await look();
  expect(send).toHaveBeenCalledTimes(2);
  expect((await row()).emailed_at).not.toBeNull();
});
