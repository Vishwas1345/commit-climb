// Someone typed a name on the site: count it, and tell the owner by email.
import { readWrap } from "@/lib/build-wrap";
import { claimEmail, countLookup, releaseEmail } from "@/lib/db";

const SEND_TIMEOUT_MS = 8000;

/** Runs after the visitor has been answered. Never throws. */
export async function noteLookup(rawLogin: string, site: string): Promise<void> {
  let claimed: string | undefined;
  try {
    // The page reports a name once its wrap is on screen, so anything else was not a real visit.
    const saved = await readWrap(rawLogin);
    if (saved?.status !== "ready") return;
    const { wrap } = saved;
    if (!(await countLookup(wrap.login))) return;
    const { RESEND_API_KEY: key, NOTIFY_EMAIL: to } = process.env;
    if (!key || !to) return;
    const seen = await claimEmail(wrap.login);
    if (!seen) return;
    claimed = wrap.login;

    const name = wrap.facts.login;
    const title = wrap.story.scenes.find(({ id }) => id === "title")?.big;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        // Resend's own address needs no domain, and can only write to the owner of the key.
        from: "Commit Climb <onboarding@resend.dev>",
        to,
        subject: `🏔️ Someone looked up ${name}`,
        text: [
          `Title: ${title}`,
          `Looked up ${seen.times === 1 ? "for the first time" : `${seen.times} times`}. ${seen.names} ${seen.names === 1 ? "name" : "names"} so far.`,
          `See their wrap: ${site}/${name}`,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  } catch (error) {
    // Not sent, so the next lookup may try again.
    if (claimed) await releaseEmail(claimed).catch(() => {});
    // Our own message or the kind only: other messages can carry connection details.
    const reason = error instanceof Error ? (error.message.startsWith("Resend answered") ? error.message : error.name) : "unknown";
    console.warn(JSON.stringify({ event: "lookup_failed", reason }));
  }
}
