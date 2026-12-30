-- The big sentence on the home page, your story in a few lines, and the colour of links and buttons.
alter table profile
  add column headline text not null default '',
  add column story    text[] not null default '{}',
  add column accent   text not null default 'blue'
    check (accent in ('blue', 'violet', 'pink', 'red', 'orange', 'green', 'teal'));

-- A small square picture next to the name of a piece of work.
alter table work
  add column logo text not null default '' check (logo = '' or logo ~ '^(/|https://)');
