import { after } from "next/server";
import { z } from "zod";
import { noteLookup } from "@/lib/lookups";
import { LOGIN_PATTERN } from "@/lib/types";
import { readLimited } from "../read-limited";

const Body = z.object({ login: z.string().regex(LOGIN_PATTERN) });

/** The page tells us when a typed name has its wrap on screen. Opening a shared link does not come here. */
export async function POST(request: Request) {
  // Browsers say where a request comes from. Other websites have no business here.
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return new Response(null, { status: 403 });
  let login: string;
  try {
    login = Body.parse(JSON.parse((await readLimited(request)) ?? "")).login;
  } catch {
    return new Response(null, { status: 400 });
  }
  const site = process.env.SITE_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  after(() => noteLookup(login, site));
  return new Response(null, { status: 204 });
}
