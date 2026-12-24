# Commit Climb

**One line:** type a GitHub username and get a fun one-minute look at that year: top repo, stars, streak and a title to brag about.

Status: first built on 2026-12-23, then changed the same day after trying it. The first version had huge text and a climbing story people had to figure out. This one is short cards anyone gets at once. The AI wording has not been tried with a live model yet, so it is off.

## Problem

Year-end recaps for developers are mostly dry lists of numbers. People want what the music apps give them every December: something quick, funny and easy to share.

## Who it is for

- **Developers with public work:** want something true about their year that they are proud to share.
- **Their friends and followers:** open a shared link, enjoy it, then try their own name.

## How they use it

1. They open the site and type a GitHub username. There is no login.
2. While the year is gathered, they fly through the dark towards the mountain and the username forms out of particles.
3. They scroll or press Next. Each card shows one thing: a short label, one big answer and one joke.
4. A small link on every card opens the proof on GitHub.
5. At the end they get one of 100 titles with a badge, and a poster to download or share as a link.

## How it works in the app

The year is 1 January to 31 December 2026, up to today. Each week sets the height of the land: busy weeks are high, quiet weeks are low.

### The cards

| Card | What it says |
|---|---|
| Hello | All contributions of the year, how many a day, the best streak, and growth since last year if there is any |
| Top repo | First a quick guess between three repos, then the one with the most commits, pull requests, reviews and issues together |
| Language | The main language of the repos their commits went to |
| Commits or pull requests | Which one there is more of, with reviews and issues next to them |
| Power hour | When they commit most, as a 24-hour chart. Says night owl, early bird or weekend coder when that is clear |
| Commit words | Their favourite word in commit messages, and the laziest message |
| Fastest merge | The shortest time from opening to merging a pull request, and the slowest one |
| Lines | Lines added and deleted, and the biggest pull request |
| Bestie | The person who reviewed most of their pull requests, with a button to that person's year |
| Reviews | The repo where they reviewed the most pull requests |
| Open source | Contributions to public projects outside their own account |
| Stars given | How many public repos they starred this year |
| Fame | Their own repo with the most stars, from ten stars up |
| Busiest week | The week with the most contributions, in a storm, and the longest break |
| Title | A fun name such as "Pull Request Warrior". AI makes it up when it is on, and we have our own names when it is off |

**The look:** bright paper cards in front of a handmade paper mountain. Round, friendly type at normal sizes.

**The climb:** a small climber with a lantern and the person's picture on a flag goes up one mountain. The path only ever goes up, and busy weeks climb fastest. Every tower beside the path is a week. It starts in a dark forest, passes rock and snow, rises above the clouds and ends at sunrise.

**The title:** there are 100. Of these, 93 are special: each measures one thing, such as the fastest merge or the longest streak, and scores it from 1 (just made it) to 10 (as far as it goes). The highest score wins, and the rarer title wins a tie. A few easy ones cannot reach 10. When nothing scores at least 3, the person gets one of 7 plain titles for what they did most, and below 50 contributions it is always Cozy Coder. The levels were tuned on 113 public accounts, so that no title goes to more than about 1 in 10 active people. "Midnight", "Sunrise" or "Weekend" goes in front when that habit clearly stands out, except on titles that already name a time.

**What happens at the stops**, because a fact you see happen is more fun than one you read:

| Card | On the mountain |
|---|---|
| Top repo | A cabin. Its name appears on the sign after the guess |
| Language | A signpost |
| Commits or pull requests | Two piles of paper, as high as the numbers |
| Power hour | An alarm clock that spins to the hour and rings |
| Commit words | The laziest message is shouted and echoes away |
| Fastest merge | A zip line over a gap |
| Lines of code | A bridge of planks: green for added, red for deleted |
| Bestie | A friend pulls the climber up a ledge |
| Reviews | A page gets its stamp |
| Busiest week | A storm and an avalanche to outrun |
| Open source | A flag for each project, up to 12 |
| Stars | The lantern lights a star for each repo, up to 24 |
| Most famous repo | A golden cup |
| Title | The flag is planted and the whole route lights up |

### What people see

- **Normal case:** about fourteen cards.
- **Quiet year:** cards with nothing to show are skipped.
- **No public activity:** a friendly page saying there is no public work to show for 2026 and that private work is not visible to us.
- **Username not found:** a clear message, with the name still in the box to correct.
- **GitHub is busy or down:** a message to try again later. If a saved wrap exists, it is shown.
- **The writing step fails:** the same cards with our own jokes, so a wrap never breaks because of AI.
- **Phones:** the same story with a simpler landscape.
- **Reduced motion:** a still picture for each scene, with the same words and links.
- **Permissions:** anyone can view any wrap. There are no accounts.

## Rules & edge cases

- **Easy beats clever.** Everyday words, one idea per card, and nothing to figure out.
- **Code decides every number. AI only writes the title and the jokes.** This prevents made-up numbers.
- **Every factual line has proof attached.** A line without proof is not shown, because trust is our main difference.
- **We never claim real feelings or reasons,** because activity cannot show them. Obvious jokes are fine.
- **We say "you", and the tone is kind.** We tease the habit, never the person.
- **Text written by strangers never reaches the AI.** It sees only counts, dates and languages, never commit messages or names. Repo names are put in by code afterwards, because anyone can hide instructions in a name.
- **Automated commits never decide the top repo or the habit,** because they are not the person's work. The totals and the height of the land are GitHub's own count, which can include them, because GitHub does not separate them.
- **Wraps are saved and refreshed at most once a day.** This keeps cost low and stays within GitHub's limits.
- **Two people opening a new name together** share one wrap, so we do not pay twice.
- **Removed or newly private work** disappears at the next refresh. A refresh starts when someone opens the page, also after the year ends.
- **Samples are named as samples.** Commit times and words come from up to 800 commits. Lines, merges and the bestie come from up to 100 pull requests, because reading them all is too slow.
- **Names typed into the box are remembered,** with a count and dates, and the owner can get an email about them. The page says that names are remembered. Nothing about the visitor is stored, and we never claim to know who typed a name.
- **No swearing from commit messages** ends up on a card.
- **Opted-out people** are not named as anyone's bestie, have their saved wrap and lookup count deleted, and the name shows a neutral "not available" page.

## Impact

- **For users:** a recap that says what they did and can prove it.
- **For the business:** a portfolio piece covering backend design, responsible AI and 3D. No revenue goal.
- **On existing behaviour:** none; this is a new product.
- **On other features:** depends on GitHub's public data and an AI provider for the wording.

## Scope

**In:** username entry, the cards, proof links, poster, share link with preview image, phone and reduced-motion versions, opt-out.

**Out:**
- Login and private work: needs access to private code, a much bigger trust question.
- Video export: slow and costly per person.
- Teams, organisations and comparisons: a different story and design.
- Other years: 2026 first.
- Music: adds licensing work without making the story truer.

## Acceptance criteria

- [ ] When a visitor enters a valid username with regular public activity, they can go from the first card to the poster without logging in.
- [ ] When a visitor opens the proof on a story line, they land on a GitHub page that supports it.
- [ ] When an account has nothing for a card, that card is not shown.
- [ ] When an account has no public activity in 2026, the visitor sees the friendly empty page.
- [ ] When a username does not exist, the visitor sees a clear message and can correct it.
- [ ] When the AI step is switched off, the wrap still works from start to finish.
- [ ] When a repo name contains instructions to the AI, the story does not follow them.
- [ ] When the same username is opened twice in a day, the second visit shows the saved wrap.
- [ ] When reduced motion is on, there is no camera movement and all words and links are present.
- [ ] When a link is shared, the preview shows that person's own mountain.
- [ ] When the poster is downloaded, it is readable on a phone.
- [ ] When someone has opted out, their wrap cannot be opened or created.

## Decisions

1. **Name:** Commit Climb. It says what it is. On 23 December the npm name was free and commitclimb.com looked unregistered.
2. **Opt-out:** people open an issue on our public GitHub repository from their own account, and we handle it by hand. The issue proves who they are, so we need no login system.
3. **Fun first (23 December):** after trying the first version, we chose short cards and jokes over a story about climbing. The proof links stay, but small.
