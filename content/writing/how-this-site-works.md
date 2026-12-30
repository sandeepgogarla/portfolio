---
title: How this site works
summary: The year as a grid, text files that fill a database, and pages that stay up when the server does not.
published_on: 2026-12-30
tags: [nextjs, python, postgres]
---

This site does one unusual thing: it counts a year in public. The rest of it is meant to stay out of your way.
Here is how both halves work.

## The year as a grid

The grid on the home page has one square for each day of the year and one column for each week. A square gets
colour when something happened that day: a launch, a post or a line in the log. The ring is today, and the
paler squares are the days to come.

The pages are made long before anybody reads them, so they cannot know what day it is. A short script inside
the page finds out and tells the grid where to stop:

```js
const index = emptySquares + dayOfYear - 1;
grid.style.setProperty("--week", Math.floor(index / 7));
grid.style.setProperty("--weekday", index % 7);
```

It runs before the browser draws anything, so nobody sees the wrong day first. The same sums are done once
more after the page has loaded, for people who leave it open overnight, and a test checks that both agree on
every day of four years.

## One colour

The colour of the links, the buttons and the squares is one word in a text file. There are seven to choose
from. A test measures the contrast of every text with each of them, in light and in dark, so whichever I pick,
the site stays easy to read.

## Two ways to change it

Everything the site says is in a folder of text files:

```text
content/
  profile.yaml  who this is about
  work/         a file for each project
  writing/      a file for each post
  goals.yaml    what I want to reach
  growth.yaml   numbers over time
  log.yaml      what happened when
```

One command checks these files and puts them on the site. Away from the computer, there is a page to sign in
and write in the browser instead. Both end up in the same database. If the same thing was changed in both
places, the command stops and asks which version to keep.

## What happens when you open a page

| What you see | Where it comes from |
| --- | --- |
| The page itself | A finished file, made again when something on it changes |
| Today in the grid | Your browser, because only it knows what day it is where you are |
| The views of a post | The database, a moment after the page has opened |

Reading a page does not wait for the database, so it opens quickly, and a busy day costs nothing extra. If the
database is down, the last good version of every page stays up until it is back.

## What it knows about you

Not much. There is no tracking script, and reading sets no cookies. To count you only once a day, the server
keeps a scrambled version of your address[^1] and deletes it a few days later. If you pick light or dark, that
choice stays in your browser.

## What it is made of

The pages are made with [Next.js](https://nextjs.org). Behind them is an API in Python, written with
[FastAPI](https://fastapi.tiangolo.com), and a [Postgres](https://www.postgresql.org) database. The API answers
only to the site, not to the internet.

The idea of a small and quiet personal site comes from [dhravya.dev](https://dhravya.dev). The code of this one
is [on GitHub](https://github.com/sandeepgogarla/portfolio).

[^1]: It is mixed with a secret key before it is stored. Without that key, even trying every address there is
    does not tell you who was here.
