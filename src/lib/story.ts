import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Role } from "@/lib/facts";
import type { Fact, Story, StoryScene, YearFacts } from "@/lib/types";

const MAX_LINE = 130;
const TIMEOUT_MS = 20_000;

/* ---------- Our own words: short, friendly, nothing to figure out ---------- */

type Words = Pick<StoryScene, "kicker" | "big" | "unit" | "line" | "stickers">;

function clip(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}

const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : `${one}s`}`;
const num = (fact: Fact, key: string) => Number(fact.values[key] ?? 0);
const str = (fact: Fact, key: string) => String(fact.values[key] ?? "");
const repoOf = (fact: Fact) => clip(str(fact, "repo").split("/").pop() ?? "", 45);

/** "2026-09-06" becomes "6 September". */
function day(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${date.getUTCDate()} ${date.toLocaleString("en-US", { month: "long", timeZone: "UTC" })}`;
}

const TITLES: Record<Role, { name: string; line: (amount: number) => string }> = {
  commits: { name: "Commit Machine", line: (n) => `${count(n, "commit")}. Does your keyboard ever get a day off?` },
  pullRequests: { name: "Pull Request Warrior", line: (n) => `${count(n, "pull request")} opened. You came, you coded, you conquered.` },
  reviews: { name: "Guardian Reviewer", line: (n) => `${count(n, "pull request")} reviewed. No bug gets past you.` },
  issues: { name: "Bug Hunter", line: (n) => `${count(n, "issue")} opened. If it’s broken, you’ll find it.` },
  opensource: { name: "Open Source Hero", line: (n) => `${count(n, "contribution")} to projects beyond your own. Legend.` },
  stars: { name: "Star Collector", line: (n) => `${count(n, "repo")} starred. You know all the good stuff.` },
  quiet: { name: "Cozy Coder", line: (n) => `${count(n, "contribution")}, no rush. Good things take time.` },
};
/** Put in front of the title, so a night owl and an early bird do not get the same one. */
const STYLES: Record<string, string> = { night: "Midnight", early: "Sunrise", weekend: "Weekend" };
const HABITS: Record<string, string> = { night: "Night owl", early: "Early bird", weekend: "Weekend coder" };
const WORD_JOKES: Record<string, string> = {
  fix: "At least you’re honest.",
  fixed: "At least you’re honest.",
  feat: "Always building something new.",
  feature: "Always building something new.",
  add: "More is more.",
  update: "Very mysterious. Update what?",
  remove: "Less is more.",
  refactor: "It worked before, too.",
  test: "Your future self says thanks.",
  tests: "Your future self says thanks.",
  docs: "Someone has to do it. Hero.",
  chore: "Hope you got pocket money.",
  wip: "Still in progress, we guess.",
  bump: "Up, up, up.",
};

function hourLine(hour: number): string {
  if (hour < 5) return "Go to bed!";
  if (hour < 9) return "Before most people’s first coffee.";
  if (hour < 12) return "Coffee in, code out.";
  if (hour < 14) return "Lunch break? Never heard of it.";
  if (hour < 18) return "Right when everyone else gets sleepy.";
  if (hour < 21) return "Dinner can wait.";
  return "The night is young.";
}

/** Growth since last year. A smaller number is nobody's business. */
function growth(total: number, before: number): string | null {
  if (before < 10) return null;
  const times = total / before;
  if (times >= 2) return `${Math.floor(times)} times last year`;
  return times >= 1.1 ? `Up ${Math.round((times - 1) * 100)}% on last year` : null;
}

function wordsFor(fact: Fact, facts: YearFacts): Words {
  const total = num(fact, "total");
  switch (fact.id) {
    case "hello": {
      const first = clip((facts.name ?? facts.login).split(" ")[0], 24);
      const perDay = num(fact, "perDay");
      const streak = num(fact, "streak");
      return {
        kicker: `Hey ${first}! Your ${facts.year} on GitHub:`,
        big: total.toLocaleString("en-US"),
        unit: total === 1 ? "contribution" : "contributions",
        line: perDay >= 2 ? `That’s about ${perDay} a day. Wow.` : "And every one of them counts.",
        stickers: [growth(total, num(fact, "before")), streak > 1 ? `Best streak: ${streak} days in a row` : null].flatMap((text) => (text ? [{ text }] : [])),
      };
    }
    case "repo":
      return { kicker: "Your No. 1 repo", big: repoOf(fact), line: `You contributed here ${count(total, "time")}. It’s basically your second home.` };
    case "mix": {
      const commits = num(fact, "commits");
      const pullRequests = num(fact, "pullRequests");
      const big = commits === pullRequests ? "It’s a tie!" : commits > pullRequests ? "Commits win!" : "Pull requests win!";
      return { kicker: "Commits or pull requests?", big, line: `You made ${count(commits, "commit")} and opened ${count(pullRequests, "pull request")}.` };
    }
    case "reviews":
      return { kicker: "Where you review the most", big: repoOf(fact), line: `You reviewed ${count(num(fact, "here"), "pull request")} here. Your teammates say thanks.` };
    case "opensource":
      return {
        kicker: "Open source",
        big: total.toLocaleString("en-US"),
        unit: total === 1 ? "contribution to someone else's project" : "contributions beyond your own projects",
        line: `You helped out in ${count(num(fact, "projects"), "public project")}. The internet owes you one.`,
      };
    case "stars":
      return {
        kicker: "You gave stars to",
        big: `${total.toLocaleString("en-US")}${num(fact, "atLeast") ? "+" : ""}`,
        unit: total === 1 ? "repo" : "repos",
        line: total < 25 ? "Picky! Only the best ones make your list." : total < 200 ? "You know good code when you see it." : "That’s a whole galaxy of bookmarks.",
      };
    case "language":
      return { kicker: "Your top language", big: str(fact, "language"), line: `${num(fact, "percent")}% of your commits went to ${str(fact, "language")} projects.` };
    case "busiest":
      return {
        kicker: "Your busiest week",
        big: total.toLocaleString("en-US"),
        unit: total === 1 ? "contribution" : "contributions",
        line: `The week of ${day(str(fact, "start"))} was wild. Hope you had snacks.`,
        stickers: num(fact, "rest") > 1 ? [{ text: `Longest break: ${num(fact, "rest")} days off` }] : [],
      };
    case "clock": {
      const style = str(fact, "style");
      return {
        kicker: style ? `${HABITS[style]} alert! Your power hour:` : "Your power hour",
        big: str(fact, "hour"),
        line: style ? `${num(fact, "percent")}% of the commits we checked were made ${str(fact, "when")}.` : hourLine(num(fact, "at")),
      };
    }
    case "words": {
      const word = str(fact, "word");
      const message = str(fact, "message");
      return {
        kicker: "Your favourite commit word",
        big: `“${word}”`,
        line: `It’s in ${count(num(fact, "count"), "message")}. ${WORD_JOKES[word] ?? "You really like that word."}`,
        stickers: message ? [{ text: `Laziest message: “${message}”`, url: str(fact, "messageUrl") }] : [],
      };
    }
    case "merge": {
      const value = num(fact, "value");
      const seconds = num(fact, "seconds");
      const days = num(fact, "slowestDays");
      const joke =
        seconds < 300 ? "Did anyone even read it?" : seconds < 3600 ? "Blink and you miss it." : seconds < 86_400 ? "Same day. Smooth." : "Good things take time.";
      return {
        kicker: "Your fastest merge",
        big: value.toLocaleString("en-US"),
        unit: `${str(fact, "unit")}${value === 1 ? "" : "s"}`,
        line: `From open to merged in ${repoOf(fact)}. ${joke}`,
        stickers: days >= 7 ? [{ text: `Your slowest one: ${days.toLocaleString("en-US")} days`, url: str(fact, "slowestUrl") }] : [],
      };
    }
    case "lines": {
      const added = num(fact, "added");
      const deleted = num(fact, "deleted");
      return {
        kicker: "You added",
        big: added.toLocaleString("en-US"),
        unit: added === 1 ? "line of code" : "lines of code",
        line: deleted > added ? `And you deleted even more: ${deleted.toLocaleString("en-US")}. So clean.` : `And deleted ${deleted.toLocaleString("en-US")}. That’s the fun part.`,
        stickers: [{ text: `Biggest one: ${count(num(fact, "biggest"), "line")}`, url: str(fact, "biggestUrl") }],
      };
    }
    case "bestie":
      return {
        kicker: "Your GitHub bestie",
        big: str(fact, "buddy"),
        line: `They reviewed ${num(fact, "count")} of your pull requests. You owe them a coffee.`,
      };
    case "fame": {
      const starsHere = num(fact, "stars");
      const all = num(fact, "allStars");
      return {
        kicker: "Your most famous repo",
        big: repoOf(fact),
        line: `${count(starsHere, "star")} so far. ${starsHere >= 1000 ? "Can we get an autograph?" : "People are noticing."}`,
        stickers: all > starsHere ? [{ text: `${count(all, "star")} on all your repos` }] : [],
      };
    }
    case "title": {
      const { name, line } = TITLES[str(fact, "role") as Role];
      const style = STYLES[str(fact, "style")];
      return { kicker: `Your ${facts.year} title is`, big: style ? `${style} ${name}` : name, line: line(num(fact, "amount")) };
    }
  }
}

/** The whole story from facts alone. No network, always works. */
export function preparedStory(facts: YearFacts): Story {
  return {
    scenes: facts.scenes.flatMap(({ id }) => {
      const fact = facts.facts.find((candidate) => candidate.id === id);
      return fact ? [{ id, ...wordsFor(fact, facts), source: "prepared" as const }] : [];
    }),
  };
}

/* ---------- Checks on AI text ---------- */

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;
const LINK = /:\/\/|www\.|[\p{L}\d-]\.\p{L}{2,}/iu;
const MARKUP = /[<>`*_#[\]{}|\\~]|&#?\w+;/;
const NUMBER = /\d+(?:[.,]\d+)*/g;
const NUMBER_WORD = new RegExp(`\\b(?:(${TENS.slice(2).join("|")})(?:[- ](${SMALL.slice(1, 10).join("|")}))?|(${SMALL.slice(2).join("|")}))\\b`, "gi");
const BIG_WORD = /\b(?:dozens?|hundreds?|thousands?|millions?|billions?)\b/i;

const digits = (text: string) => (text.match(NUMBER) ?? []).map((n) => String(Number(n.replace(/,/g, ""))));

/** Removes whole names, longest first. A name that is only a number stays, so it cannot hide a claim. */
function without(text: string, names: string[]): string {
  return names
    .filter((name) => !/^[\p{N}\s.,]+$/u.test(name))
    .sort((a, b) => b.length - a.length)
    .reduce((rest, name) => {
      const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, "gu"), " ");
    }, text);
}

/** Every number in the text must come from this card's fact. */
function numbersAreKnown(text: string, fact: Fact, names: string[]): boolean {
  const known = new Set<string>();
  for (const n of digits(without(fact.label, names))) known.add(n);
  for (const value of Object.values(fact.values)) {
    if (typeof value === "number") known.add(String(value));
    else if (ISO_DATE.test(value)) known.add(value.slice(0, 4)).add(String(Number(value.slice(8, 10))));
  }
  const rest = without(text, names);
  // Number signs we do not read (², ½, Ⅳ, other scripts), and forms such as "96k", are refused.
  if (/(?!\d)\p{N}/u.test(rest) || /\d(?!st\b|nd\b|rd\b|th\b|am\b|pm\b)\p{L}/iu.test(rest) || BIG_WORD.test(rest)) return false;
  if (!digits(rest).every((n) => known.has(n))) return false;
  for (const [, tens, unit, small] of rest.matchAll(NUMBER_WORD)) {
    const value = small
      ? SMALL.indexOf(small.toLowerCase())
      : TENS.indexOf(tens.toLowerCase()) * 10 + (unit ? SMALL.indexOf(unit.toLowerCase()) : 0);
    if (!known.has(String(value))) return false;
  }
  return true;
}

/** The model writes {repo} for a repository name, and we fill it in after the checks. */
const REPO = "{repo}";
const TITLE = /^\p{Lu}[\p{L}' -]{3,31}$/u;

/** The line with real names in it, or null when it says anything we cannot stand behind. */
function checkedLine(line: string, fact: Fact): string | null {
  const text = line.trim();
  if (!text || text.length > MAX_LINE || /\p{C}/u.test(text)) return null;
  const names = [str(fact, "language")].filter(Boolean);
  const own = repoOf(fact) ? text.replaceAll(REPO, " ") : text;
  const plain = without(own, names);
  if (LINK.test(plain) || MARKUP.test(plain) || !numbersAreKnown(own, fact, names)) return null;
  return text.replaceAll(REPO, () => repoOf(fact));
}

/* ---------- AI wording ---------- */

const Written = z.object({ title: z.string(), lines: z.array(z.object({ id: z.string(), line: z.string() })) });

const INSTRUCTIONS = `You write the jokes for a fun year-in-review of someone's GitHub, like the music apps do every December. People scroll it for one minute and share it with friends.

You get a few cards as JSON. Each card already shows its number in big type.

title: a funny made-up title for this person, two to four words, at most 30 characters, letters only. Think "Pull Request Warrior", "Guardian Reviewer" or "Midnight Bug Whisperer". It must fit the role and the style on the title card. Invent a fresh one, do not copy these.

lines: one line for every card, with the card's id.
- At most 110 characters, one or two short sentences. Talk to the person as "you".
- Use simple everyday words that a beginner in English understands. The joke must be clear at once.
- Be warm and playful. Tease the habit, never the person, and never call their work bad, small or lazy.
- Only use numbers given on that card, written as digits. Do not calculate, round or estimate, and do not use words such as "hundreds".
- The cards: hello is the whole year, mix is commits against pull requests, clock is the hour they code most, words is their favourite commit word, merge is their fastest merged pull request, lines is code added and deleted, bestie is the friend who reviews them most, fame is their most starred repo.
- Where a card has a repo, write {repo} for its name, or leave it out.
- Do not claim how the person felt or why they did something.
- No links, markdown, emoji or hashtags.`;

/** Text and names from GitHub that the model never sees, because anyone can hide instructions in them. */
const HIDDEN = /^(repo|word|message|buddy|buddyKey|avatarUrl|.*Url)$/;

/** Counts and our own words only. */
function dataFor(facts: YearFacts): string {
  return JSON.stringify(
    facts.facts.map(({ id, values }) => ({
      id,
      ...Object.fromEntries(Object.entries(values).filter(([key]) => !HIDDEN.test(key))),
      ...(values.repo !== undefined && { repo: REPO }),
    })),
  );
}

async function askClaude(facts: YearFacts, apiKey: string) {
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  const response = await client.messages.parse(
    {
      model: process.env.STORY_MODEL || "claude-sonnet-5-6",
      // Includes the model's thinking, which cannot be switched off on this model.
      max_tokens: 6000,
      system: INSTRUCTIONS,
      messages: [{ role: "user", content: dataFor(facts) }],
      output_config: { effort: "low", format: zodOutputFormat(Written) },
    },
    // One limit for the call and its retry together.
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (response.stop_reason !== "end_turn" || !response.parsed_output) throw new Error(`stopped: ${response.stop_reason}`);
  return response.parsed_output;
}

/** Our cards, with Claude's title and jokes where they pass the checks. Never throws. */
export async function writeStory(facts: YearFacts): Promise<Story> {
  const prepared = preparedStory(facts);
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (process.env.STORY_AI !== "on" || !apiKey) return prepared;
  try {
    const written = await askClaude(facts, apiKey);
    const title = written.title.trim();
    return {
      scenes: prepared.scenes.map((scene) => {
        const fact = facts.facts.find(({ id }) => id === scene.id)!;
        const line = checkedLine(written.lines.find(({ id }) => id === scene.id)?.line ?? "", fact);
        const big = scene.id === "title" && TITLE.test(title) ? title : scene.big;
        if (!line && big === scene.big) return scene;
        return { ...scene, big, line: line ?? scene.line, source: "ai" };
      }),
    };
  } catch (error) {
    // The kind only: messages can repeat what the model wrote.
    console.warn(JSON.stringify({ event: "story_fallback", error: error instanceof Error ? error.constructor.name : "unknown" }));
    return prepared;
  }
}
