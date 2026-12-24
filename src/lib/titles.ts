// The 100 titles. 93 are special: each one measures something and scores it from 1 (just made it)
// to 10 (as far as it goes). The highest score wins. Below ENOUGH it is one of the 7 plain ones.
// A few easy ones cannot reach 10, so they do not go to everybody.
import { YEAR } from "./types";
import type { Counts, RawCommit, RawPull, RawRepo, RawShare, RawYear } from "./github";

/** Everything the titles may look at. Scripts and bots are already left out of commits, repos and shares. */
export type Year = {
  raw: RawYear;
  total: number;
  commits: RawCommit[];
  repos: RawRepo[];
  shares: RawShare[];
  /** Work in other people's public projects. */
  others: RawShare[];
  streak: number;
  rest: number;
};

type Title = {
  id: string;
  name: string;
  /** From `start` (1 point) to `legend` (10 points). `legend` is the lower number when less is more. */
  start: number;
  legend: number;
  /** The measured value, and the number for the line when that is another one. Null: does not take part. */
  of: (year: Year) => number | [value: number, shown: number] | null;
  line: (shown: number) => string;
  /** Already says when someone codes, so "Midnight" and friends stay off. */
  timed?: true;
};

/* ---------- Measuring ---------- */

const FEW_COMMITS = 30;
const FEW_PULLS = 20;
const FEW_WORK = 100;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const all = (work: Counts) => work.commits + work.pullRequests + work.reviews + work.issues;
const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
/** Percent of a list that passes, or null when the list is too short to say anything. */
const part = <T>(list: T[], least: number, test: (item: T) => boolean) =>
  list.length >= least ? percent(list.filter(test).length, list.length) : null;

// Read from the text, so the hour and day stay in the commit's own time zone.
const hourOf = (commit: RawCommit) => Number(commit.date.slice(11, 13));
const dayOf = (commit: RawCommit) => new Date(commit.date.slice(0, 10)).getUTCDay();
const during = (test: (hour: number, day: number) => boolean) => (y: Year) =>
  part(y.commits, FEW_COMMITS, (commit) => test(hourOf(commit), dayOf(commit)));
const saying = (words: RegExp) => (y: Year) => part(y.commits, FEW_COMMITS, (commit) => words.test(commit.headline));
const inMonths = (from: number, to: number) => (y: Year) =>
  y.total >= FEW_WORK
    ? percent(sum(y.raw.days.filter(({ date }) => Number(date.slice(5, 7)) >= from && Number(date.slice(5, 7)) <= to).map((d) => d.total)), y.total)
    : null;
/** Without the first and last week, which are usually not whole weeks. */
const wholeWeeks = (y: Year) => y.raw.weeks.slice(1, -1).map((week) => week.total);
const size = (pull: RawPull) => pull.added + pull.deleted;
const merged = (y: Year) =>
  y.raw.pulls.flatMap((pull) => (pull.mergedAt ? [{ ...pull, seconds: (Date.parse(pull.mergedAt) - Date.parse(pull.createdAt)) / 1000 }] : []));
const lines = (y: Year) => ({ added: sum(y.raw.pulls.map((p) => p.added)), deleted: sum(y.raw.pulls.map((p) => p.deleted)) });
const work = (y: Year) => sum(y.shares.map(all));
const byWork = (y: Year) => y.shares.map(all).sort((a, b) => b - a);
const written = (language: string) => (y: Year) => {
  const commits = sum(y.shares.map((share) => share.commits));
  return commits >= FEW_WORK ? percent(sum(y.shares.filter((share) => share.language === language).map((share) => share.commits)), commits) : null;
};
const between = (value: number, from: number, below: number) => (value >= from && value < below ? value : null);
const monthsIn = (repo: RawRepo) => new Set(repo.days.map(({ date }) => date.slice(0, 7))).size;

/* ---------- Wording ---------- */

const n = (value: number) => value.toLocaleString("en-US");
const count = (value: number, one: string) => `${n(value)} ${value === 1 ? one : `${one}s`}`;

/* ---------- The titles ---------- */

const SPECIAL: Title[] = [
  // When you code. Shares of the commits we checked.
  { id: "vampireCoder", name: "Vampire Coder", start: 25, legend: 60, timed: true, of: during((h) => h < 4), line: (v) => `${v}% of your commits came after midnight. Do you even like the sun?` },
  { id: "dawnPatrol", name: "Dawn Patrol", start: 15, legend: 45, timed: true, of: during((h) => h >= 5 && h < 7), line: (v) => `${v}% of your commits came between 5 and 7 am. The birds follow you.` },
  { id: "lunchBreakHacker", name: "Lunch Break Hacker", start: 25, legend: 60, timed: true, of: during((h) => h >= 12 && h < 14), line: (v) => `${v}% of your commits came at lunch time. Watch the crumbs.` },
  { id: "nineToFivePro", name: "Nine to Five Pro", start: 75, legend: 100, timed: true, of: during((h, d) => h >= 9 && h < 17 && d % 6 !== 0), line: (v) => `${v}% of your commits came in office hours. Laptop closed, life open.` },
  { id: "afterDinnerDev", name: "After Dinner Dev", start: 35, legend: 75, timed: true, of: during((h) => h >= 19 && h < 22), line: (v) => `${v}% of your commits came between 7 and 10 pm. Code is your dessert.` },
  { id: "saturdayShipper", name: "Saturday Shipper", start: 35, legend: 80, timed: true, of: during((_, d) => d === 6), line: (v) => `${v}% of your commits came on a Saturday. Best party in town.` },
  { id: "sundayScientist", name: "Sunday Scientist", start: 35, legend: 80, timed: true, of: during((_, d) => d === 0), line: (v) => `${v}% of your commits came on a Sunday. The lab never closes.` },
  { id: "mondayMotivator", name: "Monday Motivator", start: 35, legend: 80, timed: true, of: during((_, d) => d === 1), line: (v) => `${v}% of your commits came on a Monday. Who hurt the rest of us?` },
  { id: "fridayDeployer", name: "Friday Deployer", start: 30, legend: 65, timed: true, of: during((_, d) => d === 5), line: (v) => `${v}% of your commits came on a Friday. You like to live dangerously.` },
  {
    id: "clockworkCoder", name: "Clockwork Coder", start: 25, legend: 70, timed: true,
    of: (y) => (y.commits.length >= FEW_COMMITS ? most(Array.from({ length: 24 }, (_, hour) => percent(y.commits.filter((c) => hourOf(c) === hour).length, y.commits.length))) : null),
    line: (v) => `${v}% of your commits came in the same hour of the day. We set our watch by you.`,
  },

  // Rhythm
  { id: "streakKeeper", name: "Streak Keeper", start: 30, legend: 200, of: (y) => between(y.streak, 30, 100), line: (v) => `${count(v, "day")} in a row. Not today, couch.` },
  { id: "unstoppableForce", name: "Unstoppable Force", start: 100, legend: 365, of: (y) => y.streak, line: (v) => `${count(v, "day")} in a row. Please blink if you are OK.` },
  { id: "dailyDev", name: "Daily Dev", start: 90, legend: 102, of: (y) => percent(y.raw.days.filter((d) => d.total > 0).length, y.raw.days.length), line: (v) => `Active on ${v}% of all days. Like brushing your teeth.` },
  { id: "comebackKid", name: "Comeback Kid", start: 30, legend: 120, of: (y) => between(y.rest, 30, 60), line: (v) => `${count(v, "day")} away, and then you came back. We knew you would.` },
  { id: "vacationMaster", name: "Vacation Master", start: 60, legend: 250, of: (y) => y.rest, line: (v) => `${count(v, "day")} off in one go. Teach us your ways.` },
  { id: "lightningWeek", name: "Lightning Week", start: 30, legend: 80, of: (y) => (y.total >= FEW_WORK ? percent(most(y.raw.weeks.map((w) => w.total)), y.total) : null), line: (v) => `${v}% of your whole year happened in one week. Boom!` },
  { id: "steadyTurtle", name: "Steady Turtle", start: 65, legend: 90, of: (y) => { const w = wholeWeeks(y); const mean = sum(w) / (w.length || 1); return y.total >= 200 && w.length >= 20 ? [100 * (1 - Math.sqrt(sum(w.map((v) => (v - mean) ** 2)) / w.length) / mean), Math.round(mean)] : null; }, line: (v) => `About ${v} contributions, week after week. Slow and steady wins.` },
  { id: "burstBuilder", name: "Burst Builder", start: 60, legend: 98, of: (y) => (y.total >= FEW_WORK ? percent(sum(y.raw.weeks.map((w) => w.total).sort((a, b) => b - a).slice(0, 4)), y.total) : null), line: (v) => `${v}% of your year fits in just 4 weeks. All in, then a nap.` },
  { id: "summerCoder", name: "Summer Coder", start: 55, legend: 95, of: inMonths(6, 8), line: (v) => `${v}% of your year happened from June to August. Beach? What beach?` },
  { id: "strongFinisher", name: "Strong Finisher", start: 55, legend: 95, of: inMonths(10, 12), line: (v) => `${v}% of your year came in the last 3 months. Saved the best for last.` },

  // Size and growth
  { id: "rocketCoder", name: "Rocket Coder", start: 5, legend: 20, of: (y) => ((y.raw.before ?? 0) >= 20 ? y.total / y.raw.before! : null), line: (v) => `${v} times last year. Houston, we have commits.` },
  { id: "levelUpLegend", name: "Level Up Legend", start: 2, legend: 9, of: (y) => ((y.raw.before ?? 0) >= 20 ? between(y.total / y.raw.before!, 2, 5) : null), line: (v) => `${v} times last year. New level unlocked!` },
  { id: "freshStarter", name: "Fresh Starter", start: 100, legend: 2000, of: (y) => (y.raw.before !== null && y.raw.before < 10 ? y.total : null), line: (v) => `From almost nothing last year to ${count(v, "contribution")}. Hello, world!` },
  { id: "thousandClub", name: "Thousand Club", start: 1000, legend: 10_000, of: (y) => between(y.total, 1000, 5000), line: (v) => `${count(v, "contribution")}. Welcome to the club, snacks are on the left.` },
  { id: "contributionTitan", name: "Contribution Titan", start: 5000, legend: 20_000, of: (y) => y.total, line: (v) => `${count(v, "contribution")}. GitHub had to buy more green paint.` },
  { id: "keyboardDestroyer", name: "Keyboard Destroyer", start: 100, legend: 600, of: (y) => most(y.raw.days.map((d) => d.total)), line: (v) => `${count(v, "contribution")} in a single day. Rest in peace, space bar.` },
  { id: "newYearSpark", name: "New Year Spark", start: 35, legend: 90, of: inMonths(1, 1), line: (v) => `${v}% of your year happened in January. Best resolution ever.` },
  { id: "springBloomer", name: "Spring Bloomer", start: 55, legend: 95, of: inMonths(3, 5), line: (v) => `${v}% of your year happened from March to May. Fresh as a daisy.` },
  { id: "weeklyWarrior", name: "Weekly Warrior", start: 3, legend: 60, of: (y) => { const w = wholeWeeks(y); return w.length >= 20 ? [Math.min(...w), w.length] : null; }, line: (v) => `${v} weeks, and you showed up in every single one.` },

  // Pull requests
  { id: "speedrunMerger", name: "Speedrun Merger", start: 30, legend: -15, of: (y) => { const m = merged(y); return m.length ? Math.max(1, Math.min(...m.map((p) => p.seconds))) : null; }, line: (v) => `Opened and merged in ${count(v, "second")}. New world record?` },
  { id: "slowCooker", name: "Slow Cooker", start: 30, legend: 300, of: (y) => most(merged(y).map((p) => p.seconds / 86_400)), line: (v) => `One pull request took ${count(v, "day")} to merge. Good soup takes time.` },
  { id: "sameDayShipper", name: "Same Day Shipper", start: 90, legend: 100, of: (y) => part(merged(y), FEW_PULLS, (p) => p.seconds < 86_400), line: (v) => `${v}% of your merges happened within a day. Faster than any delivery app.` },
  { id: "mergeMagnet", name: "Merge Magnet", start: 95, legend: 100, of: (y) => part(y.raw.pulls, FEW_PULLS, (p) => !!p.mergedAt), line: (v) => `${v}% of the pull requests we checked got merged. Nobody says no to you.` },
  { id: "prFactory", name: "PR Factory", start: 300, legend: 3000, of: (y) => y.raw.counts.pullRequests, line: (v) => `${count(v, "pull request")} opened. The machines never stop.` },
  { id: "megaPrMonster", name: "Mega PR Monster", start: 10_000, legend: 300_000, of: (y) => most(y.raw.pulls.map(size)), line: (v) => `One pull request with ${count(v, "line")}. Someone had to review that.` },
  { id: "tinyPrNinja", name: "Tiny PR Ninja", start: 20, legend: 2, of: (y) => (y.raw.pulls.length >= FEW_PULLS ? Math.max(1, median(y.raw.pulls.map(size))) : null), line: (v) => `Your usual pull request is just ${count(v, "line")}. In, out, gone.` },
  { id: "pullRequestTourist", name: "Pull Request Tourist", start: 15, legend: 80, of: (y) => y.shares.filter((s) => s.pullRequests > 0).length, line: (v) => `Pull requests in ${v} different repos. Did you collect the stamps?` },
  { id: "oneShotShipper", name: "One Shot Shipper", start: 0.2, legend: 0, of: ({ raw: { counts } }) => (counts.pullRequests >= 50 ? [Math.abs(counts.commits / counts.pullRequests - 1), counts.pullRequests] : null), line: (v) => `${count(v, "pull request")}, and about one commit for each. Right the first time.` },
  { id: "selfMergeSamurai", name: "Self Merge Samurai", start: 95, legend: 100, of: (y) => part(merged(y), FEW_PULLS, (p) => p.reviewed === false), line: (v) => `${v}% of your merges had no review from anyone else. You trust yourself.` },
  { id: "teamPlayer", name: "Team Player", start: 80, legend: 100, of: (y) => part(y.raw.pulls, FEW_PULLS, (p) => p.reviewed === true), line: (v) => `Teammates looked at ${v}% of your pull requests. Sharing is caring.` },
  { id: "crowdFavourite", name: "Crowd Favourite", start: 12, legend: 40, of: (y) => new Set(y.raw.pulls.flatMap((p) => p.reviewers.map((r) => r.login))).size, line: (v) => `${v} different people reviewed your work. Do you sign autographs?` },
  {
    id: "dynamicDuo", name: "Dynamic Duo", start: 85, legend: 100,
    of: (y) => {
      const seen = y.raw.pulls.filter((p) => p.reviewed);
      const names = seen.flatMap((p) => p.reviewers.map((r) => r.login));
      return seen.length >= 15 ? percent(most([...new Set(names)].map((name) => names.filter((other) => other === name).length)), seen.length) : null;
    },
    line: (v) => `One friend was there for ${v}% of your reviews. Matching capes, please.`,
  },
  { id: "balancedBuilder", name: "Balanced Builder", start: 35, legend: 90, of: ({ raw: { counts: c } }) => { const kinds = [c.commits, c.pullRequests, c.reviews, c.issues]; return Math.min(...kinds) >= 15 ? [percent(Math.min(...kinds), most(kinds)), all(c)] : null; }, line: () => "Commits, pull requests, reviews and issues, all in balance. Very zen." },

  // Lines, in the pull requests we checked
  { id: "deleteKeyHero", name: "Delete Key Hero", start: 1, legend: 5, of: (y) => { const { added, deleted } = lines(y); return added + deleted >= 1000 && deleted > added ? [deleted / Math.max(1, added), deleted] : null; }, line: (v) => `${count(v, "line")} deleted, more than you added. Less is more.` },
  { id: "codeVolcano", name: "Code Volcano", start: 100_000, legend: 3_000_000, of: (y) => lines(y).added, line: (v) => `${count(v, "line")} added. Everybody run!` },
  { id: "perfectBalance", name: "Perfect Balance", start: 90, legend: 100, of: (y) => { const { added, deleted } = lines(y); return added + deleted >= 1000 ? percent(Math.min(added, deleted), Math.max(added, deleted)) : null; }, line: () => "You deleted almost exactly as much as you added. The universe thanks you." },
  { id: "springCleaner", name: "Spring Cleaner", start: 3000, legend: 100_000, of: (y) => most(y.raw.pulls.filter((p) => p.deleted > p.added * 10).map((p) => p.deleted)), line: (v) => `One pull request swept away ${count(v, "line")}. Smells like lemon.` },
  { id: "lineMachine", name: "Line Machine", start: 500, legend: 5000, of: (y) => (y.raw.pulls.length >= FEW_PULLS ? median(y.raw.pulls.map(size)) : null), line: (v) => `Your usual pull request is ${count(v, "line")}. Your reviewers need snacks.` },
  { id: "oneLineWonder", name: "One Line Wonder", start: 5, legend: 40, of: (y) => merged(y).filter((p) => p.added === 1 && p.deleted <= 1).length, line: (v) => `${v} merged pull requests with just one new line. Tiny but mighty.` },

  // Commit messages. Shares of the commits we checked.
  { id: "featureMachine", name: "Feature Machine", start: 35, legend: 85, of: saying(/\b(feat|features?)\b/i), line: (v) => `“Feat” is in ${v}% of your commits. Always something new.` },
  { id: "fixItFairy", name: "Fix It Fairy", start: 35, legend: 85, of: saying(/\b(fix|fixes|fixed|fixing)\b/i), line: (v) => `“Fix” is in ${v}% of your commits. One wave and it works.` },
  { id: "refactorWizard", name: "Refactor Wizard", start: 12, legend: 45, of: saying(/\brefactor/i), line: (v) => `“Refactor” is in ${v}% of your commits. Same thing, but prettier.` },
  { id: "testChampion", name: "Test Champion", start: 18, legend: 60, of: saying(/\b(tests?|testing)\b/i), line: (v) => `“Test” is in ${v}% of your commits. Bugs are scared of you.` },
  { id: "docsHero", name: "Docs Hero", start: 20, legend: 70, of: saying(/\b(docs?|documentation|readme)\b/i), line: (v) => `Docs are in ${v}% of your commits. Someone does read them!` },
  { id: "choreChampion", name: "Chore Champion", start: 25, legend: 70, of: saying(/\bchore\b/i), line: (v) => `“Chore” is in ${v}% of your commits. Your room must be spotless.` },
  { id: "updateOracle", name: "Update Oracle", start: 35, legend: 90, of: saying(/\b(update|updates|updated)\b/i), line: (v) => `“Update” is in ${v}% of your commits. Update what? Only you know.` },
  { id: "releaseCaptain", name: "Release Captain", start: 22, legend: 75, of: saying(/\b(release|bump|version)\b/i), line: (v) => `${v}% of your commits ship a new version. All aboard!` },
  { id: "cleanupCaptain", name: "Cleanup Captain", start: 10, legend: 30, of: saying(/\b(remove[sd]?|delete[sd]?|clean|cleanup)\b/i), line: (v) => `${v}% of your commits clean something up. Can you do our kitchen?` },
  { id: "wipWizard", name: "WIP Wizard", start: 6, legend: 50, of: saying(/\bwip\b/i), line: (v) => `“WIP” is in ${v}% of your commits. Done is just a feeling.` },
  { id: "typoSlayer", name: "Typo Slayer", start: 3, legend: 12, of: saying(/\btypos?\b/i), line: (v) => `“Typo” is in ${v}% of your commits. No letter gets away.` },
  { id: "styleIcon", name: "Style Icon", start: 14, legend: 50, of: saying(/\b(style|styles|styling|css|ui|design)\b/i), line: (v) => `${v}% of your commits are about looks. Fabulous.` },
  { id: "revertRanger", name: "Revert Ranger", start: 3, legend: 12, of: saying(/\brevert/i), line: (v) => `“Revert” is in ${v}% of your commits. Nothing happened here.` },
  { id: "speedTuner", name: "Speed Tuner", start: 8, legend: 40, of: saying(/\b(perf|performance|faster|speed|optimi[sz]e[sd]?)\b/i), line: (v) => `${v}% of your commits make things faster. Zoom!` },
  { id: "commitPoet", name: "Commit Poet", start: 62, legend: 110, of: (y) => (y.commits.length >= FEW_COMMITS ? median(y.commits.map((c) => [...c.headline].length)) : null), line: (v) => `Your usual commit message is ${v} letters long. Put it in a frame.` },
  { id: "silentTyper", name: "Silent Typer", start: 14, legend: 3, of: (y) => (y.commits.length >= FEW_COMMITS ? Math.max(1, median(y.commits.map((c) => [...c.headline].length))) : null), line: (v) => `Your usual commit message is ${v} letters. Say no more. Really.` },
  { id: "emojiArtist", name: "Emoji Artist", start: 8, legend: 60, of: saying(/\p{Extended_Pictographic}|:[a-z_]{3,}:/u), line: (v) => `${v}% of your commits have an emoji. Worth a thousand words.` },

  // Repos
  { id: "homeBaseHero", name: "Home Base Hero", start: 92, legend: 100, of: (y) => (work(y) >= FEW_WORK && y.shares.length > 1 ? percent(byWork(y)[0], work(y)) : null), line: (v) => `${v}% of your work went into one repo. True love.` },
  { id: "repoJuggler", name: "Repo Juggler", start: 20, legend: 120, of: (y) => y.shares.length, line: (v) => `${v} repos in one year. Don’t drop any!` },
  { id: "twoWorldTraveller", name: "Two World Traveller", start: 70, legend: 100, of: (y) => { const [a = 0, b = 0] = byWork(y); return work(y) >= FEW_WORK && percent(a + b, work(y)) >= 75 ? [percent(b, a), Math.round(percent(a + b, work(y)))] : null; }, line: (v) => `Two repos share ${v}% of your work, almost evenly. You can’t pick a favourite.` },
  { id: "deepDiver", name: "Deep Diver", start: 300, legend: 6000, of: (y) => byWork(y)[0] ?? 0, line: (v) => `${count(v, "contribution")} to one repo. Come up for air sometimes.` },
  { id: "loyalGardener", name: "Loyal Gardener", start: 10, legend: 14, of: (y) => most(y.repos.map(monthsIn)), line: (v) => `You looked after the same repo in ${v} different months. It’s growing nicely.` },
  { id: "sideQuestHero", name: "Side Quest Hero", start: 12, legend: 70, of: (y) => y.shares.filter((s) => all(s) <= 3).length, line: (v) => `${v} repos where you did a little something. The main story can wait.` },
  { id: "homeBuilder", name: "Home Builder", start: 90, legend: 118, of: (y) => (work(y) >= FEW_WORK ? percent(work(y) - sum(y.others.map(all)), work(y)) : null), line: (v) => `${v}% of your public work went into your own repos. Home sweet home.` },
  { id: "secretAgent", name: "Secret Agent", start: 80, legend: 125, of: (y) => percent(y.total - y.raw.publicTotal, y.total), line: (v) => `${v}% of your work is private. We saw nothing.` },
  { id: "polyglotCoder", name: "Polyglot Coder", start: 6, legend: 14, of: (y) => { const by = new Map<string, number>(); for (const s of y.shares) if (s.language) by.set(s.language, (by.get(s.language) ?? 0) + s.commits); return [...by.values()].filter((v) => v >= 5).length; }, line: (v) => `Work in ${v} different languages. How do you say “bug” in all of them?` },

  // Languages. Many people stay in one, so these never score very high.
  ...(
    [
      ["typescriptTamer", "TypeScript Tamer", "TypeScript", "Any? Never heard of it."],
      ["javascriptJoker", "JavaScript Joker", "JavaScript", "Undefined is not a problem."],
      ["pythonCharmer", "Python Charmer", "Python", "Sssmooth."],
      ["rustKnight", "Rust Knight", "Rust", "The compiler bows to you."],
      ["goGetter", "Go Getter", "Go", "If error, you handle it."],
      ["javaGiant", "Java Giant", "Java", "Strong coffee, long names."],
    ] as const
  ).map(([id, name, language, joke]): Title => ({ id, name, start: 90, legend: 120, of: written(language), line: (v) => `${v}% of your commits went to ${language} projects. ${joke}` })),

  // Community
  { id: "projectHopper", name: "Project Hopper", start: 15, legend: 90, of: (y) => y.others.length, line: (v) => `You worked in ${v} projects that aren’t yours. Always room for one more.` },
  { id: "worldHelper", name: "World Helper", start: 92, legend: 104, of: (y) => (work(y) >= FEW_WORK ? percent(sum(y.others.map(all)), work(y)) : null), line: (v) => `${v}% of your public work was outside your own account. Cape not included.` },
  { id: "starHoarder", name: "Star Hoarder", start: 500, legend: 1500, of: (y) => y.raw.starred.count, line: (v) => `${count(v, "repo")} starred. You’ll read them all one day, right?` },
  { id: "risingStar", name: "Rising Star", start: 10, legend: 3000, of: (y) => between(sum(y.raw.own.map((r) => r.stars)), 10, 1000), line: (v) => `${count(v, "star")} on your repos. We knew you before it was cool.` },
  { id: "crowdPuller", name: "Crowd Puller", start: 1000, legend: 100_000, of: (y) => between(sum(y.raw.own.map((r) => r.stars)), 1000, 50_000), line: (v) => `${count(v, "star")} on your repos. Standing room only.` },
  { id: "githubCelebrity", name: "GitHub Celebrity", start: 50_000, legend: 400_000, of: (y) => sum(y.raw.own.map((r) => r.stars)), line: (v) => `${count(v, "star")} on your repos. Sunglasses on, no photos please.` },
  { id: "reviewMachine", name: "Review Machine", start: 300, legend: 3000, of: (y) => y.raw.counts.reviews, line: (v) => `${count(v, "review")}. Looks good to you!` },
  { id: "repoBodyguard", name: "Repo Bodyguard", start: 50, legend: 1200, of: (y) => most(y.shares.map((s) => s.reviews)), line: (v) => `${count(v, "review")} in one repo. Not on the list? Not getting in.` },
  { id: "eagleEye", name: "Eagle Eye", start: 1, legend: 6, of: ({ raw: { counts: c } }) => (c.reviews >= 40 && c.reviews > c.pullRequests ? [c.reviews / Math.max(1, c.pullRequests), c.reviews] : null), line: (v) => `${count(v, "review")}, more than your own pull requests. You see everything.` },
  { id: "everywhereReviewer", name: "Everywhere Reviewer", start: 10, legend: 50, of: (y) => y.shares.filter((s) => s.reviews > 0).length, line: (v) => `You reviewed in ${v} different repos. How are you in all of them?` },
  { id: "ideaFountain", name: "Idea Fountain", start: 100, legend: 1000, of: (y) => y.raw.counts.issues, line: (v) => `${count(v, "issue")} opened. Does your brain have an off button?` },
  { id: "bugDetective", name: "Bug Detective", start: 10, legend: 60, of: (y) => y.others.filter((s) => s.issues > 0).length, line: (v) => `You opened issues in ${v} other projects. Case closed.` },
];

const PLAIN = {
  commits: { name: "Commit Machine", line: (v: number) => `${count(v, "commit")}. Does your keyboard ever get a day off?` },
  pullRequests: { name: "Pull Request Warrior", line: (v: number) => `${count(v, "pull request")} opened. You came, you coded, you conquered.` },
  reviews: { name: "Guardian Reviewer", line: (v: number) => `${count(v, "pull request")} reviewed. No bug gets past you.` },
  issues: { name: "Bug Hunter", line: (v: number) => `${count(v, "issue")} opened. If it’s broken, you’ll find it.` },
  opensource: { name: "Open Source Hero", line: (v: number) => `${count(v, "contribution")} to projects beyond your own. Legend.` },
  stars: { name: "Star Collector", line: (v: number) => `${count(v, "repo")} starred. You know all the good stuff.` },
  quiet: { name: "Cozy Coder", line: (v: number) => `${count(v, "contribution")}, no rush. Good things take time.` },
};

/** Name and line of every title, by id. */
export const TITLES: Record<string, { name: string; line: (shown: number) => string; timed?: true }> = {
  ...PLAIN,
  ...Object.fromEntries(SPECIAL.map(({ id, name, line, timed }) => [id, { name, line, timed }])),
};

/* ---------- Proof ---------- */

const GITHUB = "https://github.com";
const find = (type: "pullrequests" | "issues" | "commits", query: string) =>
  `${GITHUB}/search?type=${type}&q=${encodeURIComponent(`${query}${type === "commits" ? "" : " is:public"}`)}`;
const made = (y: Year) => `author:${y.raw.login} created:${YEAR}-01-01..${y.raw.through}`;
const profile = (y: Year, from: string, to: string) => `${GITHUB}/${y.raw.login}?tab=overview&from=${from}&to=${to}`;
const months = (from: string, to: string) => (y: Year) => profile(y, `${YEAR}-${from}`, `${YEAR}-${to}` < y.raw.through ? `${YEAR}-${to}` : y.raw.through);
const top = <T>(list: T[], value: (item: T) => number) => list.reduce<T | undefined>((best, item) => (!best || value(item) > value(best) ? item : best), undefined);
const inRepo = (y: Year, repo?: { url: string }) => repo && `${repo.url}/commits?author=${y.raw.login}&since=${YEAR}-01-01&until=${y.raw.through}`;

const pulls = (y: Year) => find("pullrequests", `${made(y)} type:pr`);
const reviewed = (y: Year) => find("pullrequests", `reviewed-by:${y.raw.login} -author:${y.raw.login} type:pr updated:>=${YEAR}-01-01`);
const issues = (y: Year) => find("issues", `${made(y)} type:issue`);
const commits = (word = "") => (y: Year) => find("commits", `author:${y.raw.login} author-date:${YEAR}-01-01..${y.raw.through} ${word}`.trim());
const stars = (y: Year) => `${GITHUB}/${y.raw.login}?tab=stars`;
const ownRepos = (y: Year) => `${GITHUB}/${y.raw.login}?tab=repositories&sort=stargazers`;
const outside = (y: Year) => find("pullrequests", `${made(y)} -user:${y.raw.login} type:pr`);
const language = (name: string) => (y: Year) => inRepo(y, top(y.shares.filter((s) => s.language === name), (s) => s.commits));

/** Where the line can be checked. Titles that are not here are about the whole year, which the profile shows. */
const PROOF: Record<string, (year: Year) => string | undefined> = {
  // One pull request
  speedrunMerger: (y) => top(merged(y), (p) => -p.seconds)?.url,
  slowCooker: (y) => top(merged(y), (p) => p.seconds)?.url,
  megaPrMonster: (y) => top(y.raw.pulls, size)?.url,
  springCleaner: (y) => top(y.raw.pulls.filter((p) => p.deleted > p.added * 10), (p) => p.deleted)?.url,
  // One day, week or season
  keyboardDestroyer: (y) => { const day = top(y.raw.days, (d) => d.total); return day && profile(y, day.date, day.date); },
  lightningWeek: (y) => { const week = top(y.raw.weeks, (w) => w.total); return week && profile(y, week.start, new Date(Date.parse(week.start) + 6 * 86_400_000).toISOString().slice(0, 10)); },
  newYearSpark: months("01-01", "01-31"),
  springBloomer: months("03-01", "05-31"),
  summerCoder: months("06-01", "08-31"),
  strongFinisher: months("10-01", "12-31"),
  // One repo
  homeBaseHero: (y) => inRepo(y, top(y.shares, all)),
  deepDiver: (y) => inRepo(y, top(y.shares, all)),
  loyalGardener: (y) => inRepo(y, top(y.repos, monthsIn)),
  repoBodyguard: (y) => { const repo = top(y.shares, (s) => s.reviews); return repo && find("pullrequests", `repo:${repo.name} reviewed-by:${y.raw.login} type:pr`); },
  typescriptTamer: language("TypeScript"),
  javascriptJoker: language("JavaScript"),
  pythonCharmer: language("Python"),
  rustKnight: language("Rust"),
  goGetter: language("Go"),
  javaGiant: language("Java"),
  // A list of pull requests, reviews, issues or stars
  ...Object.fromEntries(
    ["sameDayShipper", "mergeMagnet", "prFactory", "tinyPrNinja", "pullRequestTourist", "oneShotShipper", "selfMergeSamurai", "teamPlayer", "crowdFavourite", "dynamicDuo", "deleteKeyHero", "codeVolcano", "perfectBalance", "lineMachine", "oneLineWonder", "pullRequests"].map((id) => [id, pulls]),
  ),
  ...Object.fromEntries(["reviewMachine", "eagleEye", "everywhereReviewer", "reviews"].map((id) => [id, reviewed])),
  ...Object.fromEntries(["ideaFountain", "issues"].map((id) => [id, issues])),
  bugDetective: (y) => find("issues", `${made(y)} -user:${y.raw.login} type:issue`),
  ...Object.fromEntries(["projectHopper", "worldHelper", "opensource"].map((id) => [id, outside])),
  ...Object.fromEntries(["starHoarder", "stars"].map((id) => [id, stars])),
  ...Object.fromEntries(["risingStar", "crowdPuller", "githubCelebrity", "homeBuilder"].map((id) => [id, ownRepos])),
  // Commits
  ...Object.fromEntries(
    ["vampireCoder", "dawnPatrol", "lunchBreakHacker", "nineToFivePro", "afterDinnerDev", "saturdayShipper", "sundayScientist", "mondayMotivator", "fridayDeployer", "clockworkCoder", "commitPoet", "silentTyper", "emojiArtist", "commits"].map((id) => [id, commits()]),
  ),
  ...Object.fromEntries(
    Object.entries({
      featureMachine: "feat", fixItFairy: "fix", refactorWizard: "refactor", testChampion: "test", docsHero: "docs", choreChampion: "chore", updateOracle: "update", releaseCaptain: "release",
      cleanupCaptain: "remove", wipWizard: "wip", typoSlayer: "typo", styleIcon: "style", revertRanger: "revert", speedTuner: "perf",
    }).map(([id, word]) => [id, commits(word)]),
  ),
};

/** The page on GitHub that shows what the title says, or undefined when the profile is the best one. */
export const proofFor = (id: string, year: Year) => PROOF[id]?.(year);

/* ---------- Choosing ---------- */

/** A pull request usually holds several commits, so commits weigh less when we pick a plain title. */
const COMMITS_PER_POINT = 8;
const STARS_PER_POINT = 4;
const QUIET_YEAR = 50;
/** Barely making it is not special: almost everybody barely makes something. */
const ENOUGH = 3;

export type Pick = { id: string; amount: number };

/** 1 at `start`, 10 at `legend` or beyond, null before `start`. */
function pointsFor(value: number, { start, legend }: Title): number | null {
  const way = (value - start) / (legend - start);
  return Number.isFinite(way) && way >= 0 ? 1 + 9 * Math.min(1, way) : null;
}

/** Every special title this year reaches, best first. */
export function specialTitles(year: Year): (Pick & { points: number })[] {
  return SPECIAL.flatMap((title) => {
    const measured = title.of(year);
    if (measured === null) return [];
    const [value, shown] = Array.isArray(measured) ? measured : [measured, measured];
    const points = pointsFor(value, title);
    // Rounded down, so a title never claims more than there is.
    return points === null ? [] : [{ id: title.id, amount: Math.floor(shown + 1e-9), points }];
  }).sort((a, b) => b.points - a.points || rarity(a.id) - rarity(b.id));
}

function plainTitle({ raw: { counts, starred }, others }: Year): Pick {
  const scores: [keyof typeof PLAIN, number][] = [
    ["pullRequests", counts.pullRequests],
    ["reviews", counts.reviews],
    ["issues", counts.issues],
    ["commits", counts.commits / COMMITS_PER_POINT],
    ["stars", starred.count / STARS_PER_POINT],
  ];
  const [id] = scores.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  const outside = sum(others.map(all));
  // Mostly working in other people's projects is the rarer thing, so it wins over plain commits.
  if (id === "commits" && outside >= all(counts) / 2) return { id: "opensource", amount: outside };
  return { id, amount: id === "stars" ? starred.count : counts[id as keyof Counts] };
}

export function chooseTitle(year: Year): Pick {
  if (year.total < QUIET_YEAR) return { id: "quiet", amount: year.total };
  const [best] = specialTitles(year);
  return best && best.points >= ENOUGH ? { id: best.id, amount: best.amount } : plainTitle(year);
}

/** How many of 84 active test accounts reached each title, December 2026. Fewer is rarer, and wins a tie. */
const REACHED: Record<string, number> = {
  risingStar: 39, speedrunMerger: 38, repoJuggler: 35, megaPrMonster: 33, deepDiver: 31, keyboardDestroyer: 30,
  loyalGardener: 28, projectHopper: 26, sideQuestHero: 25, secretAgent: 24, thousandClub: 24, pullRequestTourist: 22,
  slowCooker: 22, weeklyWarrior: 22, comebackKid: 21, sameDayShipper: 19, contributionTitan: 19, levelUpLegend: 18,
  prFactory: 18, everywhereReviewer: 16, repoBodyguard: 16, crowdPuller: 16, vacationMaster: 15, burstBuilder: 15,
  homeBuilder: 14, selfMergeSamurai: 14, worldHelper: 14, polyglotCoder: 14, rocketCoder: 13, streakKeeper: 13,
  strongFinisher: 13, codeVolcano: 12, dailyDev: 12, commitPoet: 11, reviewMachine: 10, eagleEye: 10,
  unstoppableForce: 10, deleteKeyHero: 9, githubCelebrity: 8, lightningWeek: 8, bugDetective: 8, springCleaner: 8,
  mergeMagnet: 7, docsHero: 7, featureMachine: 7, crowdFavourite: 7, typescriptTamer: 6, lineMachine: 6,
  perfectBalance: 5, sundayScientist: 5, ideaFountain: 5, freshStarter: 5, fixItFairy: 5, oneLineWonder: 4,
  vampireCoder: 4, homeBaseHero: 3, choreChampion: 3, updateOracle: 3, teamPlayer: 3, dynamicDuo: 3,
  afterDinnerDev: 3, springBloomer: 2, cleanupCaptain: 2, lunchBreakHacker: 2, silentTyper: 2, releaseCaptain: 2,
  mondayMotivator: 2, saturdayShipper: 2, javaGiant: 2, clockworkCoder: 2, summerCoder: 2, styleIcon: 2,
  testChampion: 2, javascriptJoker: 2, oneShotShipper: 1, newYearSpark: 1, revertRanger: 1, fridayDeployer: 1,
  tinyPrNinja: 1, rustKnight: 1, refactorWizard: 1, balancedBuilder: 1, speedTuner: 1, steadyTurtle: 1,
  starHoarder: 1, nineToFivePro: 1, pythonCharmer: 1, wipWizard: 1,
};
const rarity = (id: string) => REACHED[id] ?? 0;
