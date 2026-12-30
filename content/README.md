# Your content

Everything the site says is in this folder. Change the files, then run:

```bash
npm run content
```

That one command checks every file, updates the copy that ships with the site and, if you have connected a
database, updates that too. If something is wrong it tells you the file, the setting and what to write
instead, and changes nothing.

| File | What is in it |
| --- | --- |
| `profile.yaml` | Your name, headline, story, links, services and testimonials |
| `work/*.md` | One file for each product, project or client job |
| `writing/*.md` | One file for each post |
| `goals.yaml` | What you want from the year |
| `growth.yaml` | Numbers you follow over time |
| `log.yaml` | One line for each thing worth remembering |

**To start from zero**, fill in `profile.yaml`, delete `your-product.md` and `your-client.md`, copy
`work/_template.md` for each thing you have made, and set `is_sample: false`.

**This folder is as public as your repository.** If anyone can open the repository on GitHub, they can read
drafts and private items here too, even though the site hides them. Add private numbers, such as revenue, in
the admin instead.

## Files or admin?

Both work, and they stay in step:

- Changed something in the files? Run `npm run content`.
- Changed something at `/admin`? Run `npm run content:pull` to copy it into the files. Your comments and the
  order of your settings stay.

If you changed the same thing in the admin and then run `npm run content`, it stops and asks which version
you want. Nothing gets lost by accident.

## profile.yaml

| Setting | What it does | Example |
| --- | --- | --- |
| `is_sample` | `true` adds a note that this is sample content and keeps search engines away | `false` |
| `name` | Needed. Your name, above the headline | `Sandeep Gogarla` |
| `role` | Needed. What you do, in a few words. Search results show it next to your name | `Freelance web developer` |
| `headline` | The big sentence on the home page. Words between `*` are in colour. If it is empty, your name is there instead | `I build *websites*.` |
| `intro` | Needed. One or two sentences under the headline | |
| `story` | A list, one line for each step on your way here. Links work | |
| `email` | Needed. Where people can write to you. It is shown on the site | `you@example.com` |
| `focus_year` | Needed. The year the site counts | `2027` |
| `accent` | The colour of links and buttons: `blue`, `violet`, `pink`, `red`, `orange`, `green` or `teal` | `blue` |
| `handle` | The name you use online. Only search engines see it, so that they find you by it | `sandeepgogarla` |
| `location` | Where you are | `Lisbon, Portugal` |
| `timezone` | Decides when a new day starts | `Europe/Lisbon` |
| `pronunciation` | How to say your name | `JAY-mee LEE` |
| `pronunciation_audio` | A recording of it. Adds a play button | `/name.mp3` |
| `photo` | A square picture of you, 400 pixels or larger | `/me.jpg` |
| `resume` | Adds a link to your résumé | `/resume.pdf` |
| `availability` | `open`, `limited` or `closed`. With `closed`, the site stops asking for work | `open` |
| `availability_note` | One line next to it | `Next opening in March` |

`links` are the icons under your introduction: a `label` and a `url` each. GitHub, LinkedIn, X, YouTube,
Instagram, Upwork, Fiverr and a dozen others have an icon of their own, and any other address gets a globe.

`services` are on the Hire me page: a `title`, a `description` and a `price`, where the price is any text, such
as `From $900`. `testimonials` have a `quote` and an `author`, and optionally their `role` and a `url`.

## work/*.md

Copy `work/_template.md`. The name of the file is the address: `my-product.md` becomes `/work/my-product`.

| Setting | What it does |
| --- | --- |
| `title`, `summary` | Needed. The summary is one sentence, 300 characters at most |
| `kind` | Needed. `product`, `project` or `client` |
| `status` | Needed. `idea`, `building`, `live`, `paused` or `retired` |
| `started_on`, `shipped_on` | Dates like `2027-01-31`. `live` needs `shipped_on`, which counts it towards that year's goals |
| `featured` | `true` puts it on the home page. If nothing is featured, the home page shows the latest work |
| `url`, `repo` | Where to see it and where the code is |
| `role`, `client`, `outcome` | What you did, who it was for and what changed because of it |
| `stack` | What you used, like `[Next.js, Postgres]` |
| `logo` | A small square picture next to the title. Without one, the first letter is shown |
| `cover`, `cover_alt` | A picture, and a description of it for people who cannot see it |
| `is_public` | `false` hides it. It still counts towards your goals |
| `position` | Lower numbers come first. Leave it out to sort by date |

## writing/*.md

Copy `writing/_template.md`. The name of the file is the address: `my-post.md` becomes `/writing/my-post`.

| Setting | What it does |
| --- | --- |
| `title`, `summary` | Needed. The summary appears in search results and link previews |
| `published_on` | A date publishes it on that day. Empty keeps it a draft |
| `tags` | Up to 20 words, like `[freelancing, python]` |
| `cover`, `cover_alt` | A picture for the top of the post, and a description of it |

Below the second `---` you write Markdown. Code blocks get colours when you name the language, and headings,
tables, task lists and footnotes work too.

## goals.yaml

| Setting | What it does |
| --- | --- |
| `year`, `title`, `target` | Needed. The target is a number above 0 |
| `tracks` | What counts towards it: `products`, `projects`, `clients`, `shipped` (all three), `writing`, `metric` or `manual` |
| `metric` | Only with `tracks: metric`. The `slug` of a number in `growth.yaml` |
| `progress` | Only with `tracks: manual`. How far you are |
| `prefix`, `suffix` | Shown around the numbers, like `$` or `%` |
| `is_public` | `false` hides it |

## growth.yaml

| Setting | What it does |
| --- | --- |
| `slug`, `label` | Needed. The short name that goals refer to, and the name people see |
| `prefix`, `suffix` | Shown around the numbers, like `$` or `%` |
| `is_public` | `false` hides the chart. A public goal that tracks it still shows its latest number |
| `points` | One line for each day you checked, like `2027-01-31: 250` |

## log.yaml

| Setting | What it does |
| --- | --- |
| `day`, `title` | Needed. What happened, in one line |
| `url` | Where the line links to: a full address, or a page here such as `/writing/my-post` |
| `is_public` | `false` hides it |

## Pictures and files

Put them in `web/public`. A file at `web/public/covers/shop.png` has the address `/covers/shop.png`. The
script tells you when a file you mention is not there.
