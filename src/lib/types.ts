// The contract between the data, the words, the room and the page.

export const YEAR = 2026;

/** One card each. Cards without anything to show are absent. */
export type SceneId =
  | "hello"
  | "repo"
  | "mix"
  | "reviews"
  | "opensource"
  | "stars"
  | "language"
  | "clock"
  | "words"
  | "merge"
  | "lines"
  | "bestie"
  | "fame"
  | "busiest"
  | "title";

/** One provable claim. A claim without a proof link never becomes a Fact. */
export type Fact = {
  id: SceneId;
  /** Plain statement, for example "116 pull requests opened". */
  label: string;
  values: Record<string, string | number>;
  /** Drawn as a small bar chart, biggest first. The clock has one per hour, from midnight. */
  bars?: { name: string; value: number }[];
  /** Always an https://github.com/ link. */
  proofUrl: string;
};

export type SceneFacts = {
  id: SceneId;
  /** Index into YearFacts.weeks. Decides the order of the cards. */
  week: number;
};

export type YearFacts = {
  login: string;
  name: string | null;
  avatarUrl: string;
  year: number;
  /** Last day covered, YYYY-MM-DD. */
  through: string;
  weeks: { start: string; total: number }[];
  /** One value from 0 to 1 per week, same length as weeks. */
  heights: number[];
  /** One per scene, with the same id. */
  facts: Fact[];
  /** In story order. */
  scenes: SceneFacts[];
};

export type StoryScene = {
  id: SceneId;
  /** Small line on top, for example "Your No. 1 repo". */
  kicker: string;
  /** The answer: a number, a name or two or three words. */
  big: string;
  /** What the number counts, when `big` is a number. */
  unit?: string;
  line: string;
  /** Small extras stuck on the card, some with a link of their own. */
  stickers?: { text: string; url?: string }[];
  source: "ai" | "prepared";
};

export type Story = { scenes: StoryScene[] };

export type Wrap = { login: string; facts: YearFacts; story: Story; builtAt: string };

export type WrapErrorCode = "bad_login" | "not_found" | "opted_out" | "no_activity" | "github_busy" | "failed";

export type WrapResponse =
  | { status: "ready"; wrap: Wrap }
  | { status: "building" }
  | { status: "error"; code: WrapErrorCode };

/** GitHub's own username rule. */
export const LOGIN_PATTERN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
