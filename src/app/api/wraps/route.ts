import { z } from "zod";
import { getWrap } from "@/lib/build-wrap";
import { respond } from "./respond";

// GitHub calls plus up to 20 seconds of writing.
export const maxDuration = 60;

const MAX_BODY_BYTES = 1024;
const Body = z.object({ login: z.string() });

/** The body as text, or null once it grows past the limit. */
async function readLimited(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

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
