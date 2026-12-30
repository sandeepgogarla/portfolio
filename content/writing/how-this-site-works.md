---
title: How this site works
summary: The year as a ruler, text files that fill a database, and pages that stay up when the server does not.
published_on: 2026-12-30
tags: [nextjs, python, postgres]
---

This site does one unusual thing: it counts a year in public. The rest of it is meant to stay out of your way.
Here is how both halves work.

## The line at the top

The ruler at the top of every page is the year, with one tick for each day. The days that have passed are in
colour, and the rest are grey. A tick is longer when something happened that day: a launch, a post or a line
in the log.

The colour means something too. It goes once around the colour wheel in a year, so every day has its own, and
the whole site takes the colour of today. That is one line of arithmetic:

```ts
const hueOf = (day: Day) =>
  Math.round((610 - (360 * (dayOfYear(day) - 1)) / daysIn(yearOf(day))) % 360);
```

Colours that change every day could make text hard to read on some Tuesday in March, and nobody would know
until then. So a test tries every colour of the year, in light and in dark. The first time it ran, it found a
grey that was slightly too light.

## Two ways to change it

Everything the site says is in a folder of text files:

```text
content/
  profile.yaml    who this is about
  work/           one file for each project
  writing/        one file for each post
  goals.yaml      what the year should bring
  growth.yaml     numbers over time
  log.yaml        one line for each day worth remembering
```

One command checks these files and puts them on the site. Away from the computer, there is a page to sign in
and write in the browser instead. Both end up in the same database. If the same thing was changed in both
places, the command stops and asks which version to keep.

## What happens when you open a page

| What you see | Where it comes from |
| --- | --- |
| The page itself | A finished file, made again when something on it changes |
| Today on the ruler | Your browser, because only it knows what day it is where you are |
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
