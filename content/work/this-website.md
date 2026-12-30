---
title: This website
summary: My portfolio, and a public count of everything I ship in 2027.
kind: project
status: building
started_on: 2026-12-30
featured: true
repo: https://github.com/sandeepgogarla/portfolio
stack: [Next.js, FastAPI, Postgres]
---

I wanted one place that shows what I make, and shows whether I keep making things. Most portfolios are a
list of finished work. This one also shows the year while it is happening.

## What it does

The home page shows the year as a grid, with one square for each day. A square gets colour when I ship
something, publish a post or write a line in the log. [The year page](/2027) has the details: goals, numbers
and what happened when.

Everything on the site is either a text file or a row in a database, and I can change both without
touching the code.

## How it is built

The pages are made with Next.js. Behind them is a small API in Python, written with FastAPI, and a
Postgres database. If the database is ever down, the site keeps showing the last version it had.

[How this site works](/writing/how-this-site-works) goes into the details.
