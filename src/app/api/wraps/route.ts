import { z } from "zod";
import { getWrap } from "@/lib/build-wrap";
import { readLimited } from "../read-limited";
import { respond } from "./respond";

// GitHub calls plus up to 20 seconds of writing.
export const maxDuration = 60;

const Body = z.object({ login: z.string() });

export async function POST(request: Request) {
  let login: string;
  try {
    const text = await readLimited(request);
    if (text === null) return respond({ status: "error", code: "bad_login" }, 413);
    login = Body.parse(JSON.parse(text)).login.trim();
  } catch {
    return respond({ status: "error", code: "bad_login" });
  }
  return respond(await getWrap(login));
}
