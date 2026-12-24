# Commit Climb

![Type a GitHub username, climb from a dark forest through a storm to sunrise, and get your title at the top](docs/commit-climb.gif)

Type a GitHub username and get that person's 2026 in one fun minute: top repo, power hour, favourite commit word, fastest merge, GitHub bestie, stars, best streak, and a title such as "Pull Request Warrior". The cards sit in front of a paper mountain that you climb from a dark forest to sunrise. Every tower beside the path is a week.

At the end there is a poster to download, or a link to share.

- It reads public activity only. Visitors do not log in, and private work is never visible to it.
- Code works out every number and links it to GitHub. If AI is switched on, it makes up the title and writes the jokes. A line that fails the checks is replaced by one of ours.
- A card with nothing to show is left out.

## Run it locally

You need Node 22.18 or newer, Docker, and the GitHub CLI signed in (`gh auth login`) or a GitHub token.

```bash
npm install
cp .env.example .env.local

docker run -d --name commit-climb-db \
  -e POSTGRES_PASSWORD=local -e POSTGRES_DB=commit_climb \
  -p 127.0.0.1:55432:5432 postgres:17-alpine

npm run db:setup
npm run dev:local
```

Open http://localhost:3000. `dev:local` uses your `gh` login when `GITHUB_TOKEN` is not set in the shell. It also listens on your network, so a phone on the same Wi-Fi can open it.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `node scripts/shoot-story.mjs http://localhost:3000` | Takes pictures of every page state into `shots/story` (needs Chrome) |

In development, `/sample-climber` shows an invented year without calling GitHub. `/sample-quiet-year`, `/sample-loading`, `/sample-not-found`, `/sample-opted-out`, `/sample-no-activity`, `/sample-github-busy` and `/sample-failed` show the other states. These do not exist in a production build.

## Environment variables

| Name | Use |
|---|---|
| `GITHUB_TOKEN` | Reads public activity. Use a fine-grained token with public read access only |
| `DATABASE_URL` | Postgres, where finished climbs are saved |
| `STORY_AI` | `on` lets AI make up the title and the jokes. `off` uses ours |
| `ANTHROPIC_API_KEY` | Needed only when `STORY_AI` is `on` |
| `STORY_MODEL` | The Claude model that writes them |
| `SITE_URL` | The public address, for share images. Not needed on Vercel |
| `RESEND_API_KEY` | Emails you when someone looks up a name, through [Resend](https://resend.com). Leave empty for no emails |
| `NOTIFY_EMAIL` | Where those emails go. Without a domain of your own, this must be the address of your Resend account |
| `NEXT_PUBLIC_OPT_OUT_URL` | Where people ask to opt out, for example this repository's new issue page. Shown on the landing page when set |

## Before going live

- Limit `POST /api/wraps`, `POST /api/lookups` and `/<name>/poster` per IP address at the host. The app rests a name after a failure and stops starting new years when GitHub points run low, but only the host can stop one visitor from asking for thousands of names.
- Set a monthly spend limit on the Anthropic account before turning `STORY_AI` on.
- Set `NEXT_PUBLIC_OPT_OUT_URL`, and run `db/schema.sql` on the live database. It is safe to run again, and needed after an update that changes it.

## Who looked up what

The site remembers each name typed into the box, how often, and when. It stores nothing about the visitor, so it cannot tell who typed it. The page says so under the box. To see the list:

```bash
DATABASE_URL=<the database> node scripts/lookups.ts
```

With `RESEND_API_KEY` and `NOTIFY_EMAIL` set, you also get an email: at most one a day for each name, and 10 an hour. Opening a shared link does not count.

## Opting out

If you do not want your climb shown, open an issue on this repository from your own GitHub account. The issue proves the account is yours, so there is nothing else to fill in. The owner then runs:

```bash
DATABASE_URL=<the live database> node scripts/opt-out.ts <github-username>
```

The script prints which database it changed. Check that it is the live one.

That deletes the saved climb and the lookup count, blocks the name, and removes the person from other people's cards. Its page, poster and share image then show nothing about you.

## Credits

- [Next.js](https://nextjs.org), [React](https://react.dev) and [Tailwind CSS](https://tailwindcss.com)
- [three.js](https://threejs.org) and [React Three Fiber](https://github.com/pmndrs/react-three-fiber) for the mountain
- [GSAP](https://gsap.com) with ScrollTrigger and SplitText for the movement
- [Fredoka](https://github.com/hafontia/Fredoka-One) and [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), both under the SIL Open Font License, through [Fontsource](https://fontsource.org)
- The loading flight was written for this project, after looking at the Warp Field by [ThreeUI](https://threeui.com). It uses none of its code
