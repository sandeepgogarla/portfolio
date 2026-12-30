# Portfolio

A small, fast portfolio that shows what you make and counts a year of it in public: work, writing, goals,
numbers and a log, with a page where clients can hire you.

You write everything in text files, or in the browser at `/admin`. The site is made with Next.js, the API
behind it with Python (FastAPI), and the data is in Postgres. It runs without a database too, just without the
parts that need one.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer and [uv](https://docs.astral.sh/uv/getting-started/installation/),
which installs Python for you.

```bash
git clone https://github.com/sandeepgogarla/portfolio.git
cd portfolio
npm run setup
npm run dev
```

Then open <http://localhost:3000>. `npm run setup` asks for a database address. Press Enter to do that later.

## Make it yours

1. Open `content/profile.yaml` and change the text to yours. [`content/README.md`](content/README.md) explains
   every setting.
2. Add your work and your posts in the same folder. Copy the `_template.md` files.
3. Run this:

   ```bash
   npm run content
   ```

It checks everything first, then replaces what the site says, in the files that ship with it and in the
database. If something is wrong, it tells you where, and changes nothing.

Set `is_sample: false` in `content/profile.yaml` when you are done. Until then the site says that it shows
sample content and asks search engines to stay away.

## Put it online

This takes two free accounts: [Supabase](https://supabase.com) for the database and
[Vercel](https://vercel.com) for the site.

### 1. The database

1. Create a project on Supabase. Pick a region close to your clients, and a password made of letters and
   digits, because other characters need special spelling in an address.
2. Press **Connect** at the top, choose **Transaction pooler** and copy the address. It contains port `6543`.
3. Open `.env` and paste it, with your password in place of `[YOUR-PASSWORD]`:

   ```text
   DATABASE_URL="postgresql://postgres.abc:your-password@aws-0-eu-central-1.pooler.supabase.com:6543/postgres"
   ```

4. Create the tables, fill them with your content, and choose the password for `/admin`:

   ```bash
   npm run content
   npm run password
   ```

### 2. The site

1. Commit and push your changes, then import the repository at [vercel.com/new](https://vercel.com/new). If it
   asks for a framework preset, choose **Services**. Leave the root directory as it is.
2. Add these environment variables, with the values from your `.env`:

   | Name | What it is for |
   | --- | --- |
   | `DATABASE_URL` | The address from the step before |
   | `API_SECRET` | Lets the site talk to its API |
   | `CRON_SECRET` | Lets Vercel start the daily clean-up |

   Do not copy `SITE_URL`. Vercel knows its own address.
3. Press **Deploy**.
4. In the project's settings, under **Functions**, pick the region your database is in. Then deploy once more.

### 3. Connect the two

1. Put the address of your site into `.env`, so that `npm run content` can refresh it:

   ```text
   SITE_URL=https://your-project.vercel.app
   ```

2. Open `https://your-project.vercel.app/api/health`. It should say `"database":"connected"`.
3. Sign in at `/admin` and write your first line in the log.

From now on every push to `main` updates the site. When you add your own domain in Vercel, put it in `SITE_URL`
in both places, in `.env` and in Vercel.

### What free means

- **Vercel's Hobby plan is for personal, non-commercial use**
  ([their rules](https://vercel.com/docs/limits/fair-use-guidelines)). A portfolio that offers paid services may
  not count as that. Ask their support if you are not sure, or move to Pro once the site brings in work.
- **Supabase pauses free projects after a week with little use.** The daily job in `vercel.json` is there to
  prevent that. If it happens anyway, the site stays up with the last content it had, and you can restore the
  project from the Supabase dashboard.
- Nothing here depends on either of them. Any host that runs Node.js and Python works: `npm run build` and
  `npm start` in `web/`, `uvicorn app.main:app` in `api/`, the same variables for both, and `API_URL` to tell the
  site where the API is.

### An email for every enquiry

Enquiries wait for you at `/admin`. To get an email as well, create a key at [resend.com](https://resend.com) and
add `RESEND_API_KEY` and `LEAD_EMAIL_TO` to the environment variables in Vercel. Use the address you signed up
with, or verify a domain there first and set `LEAD_EMAIL_FROM` too.

## Every day

| You want to | Do this |
| --- | --- |
| Note what you got done, or add a number | `/admin`, on your phone too |
| Write a post or add a project | `/admin`, or a file in `content/` and then `npm run content` |
| Bring changes from `/admin` into the files | `npm run content:pull` |
| Answer an enquiry and remember how it went | `/admin/leads` |
| Change the password, or replace a forgotten one | `npm run password` |
| Start a new year | Change `focus_year` in `content/profile.yaml`. The old year stays online |

Your computer and the live site use the same database, so what you save on one is on the other.

Pictures and files go in `web/public`. They need a push to `main` before the live site has them.

## How it works

```text
browser ── Next.js (web/) ── FastAPI (api/) ── Postgres
              │                   │
         finished pages      not reachable from the internet
```

- **Pages are finished files.** Reading one does not touch the database. A change makes the affected pages again,
  and if the database is down, the last good version stays up.
- **The API answers only to the site.** It checks a shared secret on every request, and `/admin` needs a session on
  top of that, which lives in the database and ends when you sign out.
- **The database refuses bad data by itself.** The rules are in `api/migrations`, not only in the code above it.
  Supabase's public API can read none of these tables.
- **One definition.** The Python models in `api/app/models.py` describe the content files, the API and, through
  `npm run types`, the TypeScript of the site.

| Folder | What is in it |
| --- | --- |
| `content/` | Your content, as text |
| `web/` | The site and the admin. `src/app` has the pages, `src/components` their parts |
| `api/` | The API, the database schema and the `npm run content` command |
| `scripts/` | What is behind `npm run ...` |

You choose the colour of the site with `accent` in `content/profile.yaml`. All the others are at the top of
`web/src/app/globals.css`.

### Tests

They need a Postgres that they may empty. With Docker:

```bash
docker run --name portfolio-test -d -p 5432:5432 -e POSTGRES_USER=portfolio -e POSTGRES_PASSWORD=portfolio -e POSTGRES_DB=portfolio_test postgres:17
```

```bash
npm run test
npm run test:e2e
```

The first command checks the code and the content, the second one opens the built site in a browser. It needs
Chromium, which `npx playwright install chromium` in `web/` downloads. Both run on GitHub after every push.

If you change the models, run `npm run types` and `npm run content`. To change the database, add a file with the
next number to `api/migrations`. `npm run content` applies it.

## When something does not work

Start with `https://your-site/api/health`. It names the problem, and the `reason` next to it says more.

| What you see | What it means |
| --- | --- |
| `none, showing content/ only` | `DATABASE_URL` or `API_SECRET` is missing or wrong in Vercel. New values need a new deployment |
| `DATABASE_UNAVAILABLE` | The password in `DATABASE_URL` is wrong, or Supabase paused the project |
| `WRONG_API_KEY` | The site and the API have different values for `API_SECRET` |
| `API_UNREACHABLE` | The API did not start. Look at its logs in Vercel |
| Changed files do not appear | Run `npm run content`. For pictures or code, push to `main` |
| The daily job never runs | Open **Cron Jobs** in Vercel's project settings and start it once by hand. It needs `CRON_SECRET` |

This uses [Vercel Services](https://vercel.com/docs/services), which is in beta. If it lets you down, make two
projects from this repository instead: one with the root directory `api`, one with `web`. Give both the variables
above, and give the second one `API_URL` with the address of the first. For the daily job, copy the `crons` part of
`vercel.json` into a new `web/vercel.json`.

## Credits

The look follows [Dhravya Shah's dhravya.dev](https://dhravya.dev)
([source](https://github.com/Dhravya/dhravya.dev)): the menu at the side, the big headline and the short lists
below it. Its license welcomes inspiration and asks people not to copy the code, so the code, drawings and words
here are new.

The typeface is [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), under the SIL Open Font License.
The signs of GitHub, X and other sites come from [Simple Icons](https://simpleicons.org), under CC0.
