-- Everything the site stores. The runner (app/migrate.py) applies this file in one transaction.
--
-- Two conventions used throughout:
--   * Optional text is NOT NULL DEFAULT ''. There is one way to say "not filled in", never two.
--   * A nullable date means "has not happened yet" (not shipped, not published).

create function set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end
$$;


-- ─── Who you are ────────────────────────────────────────────────────────────────

create table profile (
  id                  smallint primary key default 1 check (id = 1),  -- one row, always
  name                text not null check (name <> ''),
  handle              text not null default '',
  pronunciation       text not null default '',
  pronunciation_audio text not null default '' check (pronunciation_audio = '' or pronunciation_audio ~ '^(/|https://)'),
  role                text not null check (role <> ''),
  location            text not null default '',
  timezone            text not null default 'UTC',
  intro               text not null check (intro <> ''),
  email               text not null check (email like '%_@_%'),
  photo               text not null default '' check (photo = '' or photo ~ '^(/|https://)'),
  resume              text not null default '' check (resume = '' or resume ~ '^(/|https://)'),
  availability        text not null default 'open' check (availability in ('open', 'limited', 'closed')),
  availability_note   text not null default '',
  focus_year          smallint not null check (focus_year between 2000 and 2100),
  is_sample           boolean not null default false,
  updated_at          timestamptz not null default now()
);

create table links (
  id         bigint generated always as identity primary key,
  label      text not null unique check (label <> ''),
  url        text not null check (url ~ '^(https?://|mailto:)'),
  position   integer not null default 0,
  updated_at timestamptz not null default now()
);

create table services (
  id          bigint generated always as identity primary key,
  title       text not null unique check (title <> ''),
  description text not null default '',
  price       text not null default '',
  position    integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table testimonials (
  id         bigint generated always as identity primary key,
  quote      text not null unique check (quote <> ''),
  author     text not null check (author <> ''),
  role       text not null default '',
  url        text not null default '' check (url = '' or url ~ '^https?://'),
  position   integer not null default 0,
  updated_at timestamptz not null default now()
);


-- ─── What you made ──────────────────────────────────────────────────────────────

create table work (
  id         bigint generated always as identity primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind       text not null check (kind in ('product', 'project', 'client')),
  title      text not null check (title <> ''),
  summary    text not null check (summary <> ''),
  body       text not null default '',
  status     text not null check (status in ('idea', 'building', 'live', 'paused', 'retired')),
  role       text not null default '',
  client     text not null default '',
  outcome    text not null default '',
  stack      text[] not null default '{}',
  url        text not null default '' check (url = '' or url ~ '^https?://'),
  repo       text not null default '' check (repo = '' or repo ~ '^https?://'),
  cover      text not null default '' check (cover = '' or cover ~ '^(/|https://)'),
  cover_alt  text not null default '',
  started_on date,
  shipped_on date,
  featured   boolean not null default false,
  is_public  boolean not null default true,
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_live_has_ship_date check (status <> 'live' or shipped_on is not null),
  constraint work_ships_after_start check (started_on is null or shipped_on is null or shipped_on >= started_on),
  constraint work_cover_has_alt check (cover = '' or cover_alt <> '')
);

create table posts (
  id           bigint generated always as identity primary key,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null check (title <> ''),
  summary      text not null check (summary <> ''),
  body         text not null default '',
  published_on date,  -- null is a draft, a future date is scheduled
  tags         text[] not null default '{}',
  cover        text not null default '' check (cover = '' or cover ~ '^(/|https://)'),
  cover_alt    text not null default '',
  view_count   bigint not null default 0 check (view_count >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint posts_published_has_body check (published_on is null or body <> ''),
  constraint posts_cover_has_alt check (cover = '' or cover_alt <> '')
);

-- One row per visitor per post per day. Counting rows instead of blindly incrementing makes a
-- refresh, a retry or a double-fired request harmless. The daily job deletes rows after two days.
create table post_views (
  post_id bigint not null references posts (id) on delete cascade,
  day     date not null,
  visitor bytea not null,  -- keyed hash, never an IP address
  primary key (post_id, day, visitor)
);
create index post_views_day on post_views (day);


-- ─── How the year is going ──────────────────────────────────────────────────────

create table metrics (
  id         bigint generated always as identity primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label      text not null check (label <> ''),
  prefix     text not null default '',
  suffix     text not null default '',
  is_public  boolean not null default true,
  position   integer not null default 0,
  updated_at timestamptz not null default now()
);

create table metric_points (
  metric     text not null references metrics (slug) on update cascade on delete cascade,
  day        date not null,
  value      numeric(16, 2) not null,
  updated_at timestamptz not null default now(),
  primary key (metric, day)
);

create table goals (
  id         bigint generated always as identity primary key,
  year       smallint not null check (year between 2000 and 2100),
  title      text not null check (title <> ''),
  target     numeric(16, 2) not null check (target > 0),
  progress   numeric(16, 2) not null default 0 check (progress >= 0),  -- only read when tracks = 'manual'
  prefix     text not null default '',
  suffix     text not null default '',
  tracks     text not null default 'manual'
             check (tracks in ('manual', 'shipped', 'products', 'projects', 'clients', 'writing', 'metric')),
  -- Deferrable, so one content push can repoint a goal and drop the metric it used to track.
  metric     text references metrics (slug) on update cascade on delete no action
             deferrable initially immediate,
  is_public  boolean not null default true,
  position   integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (year, title),
  constraint goals_metric_only_when_tracked check ((tracks = 'metric') = (metric is not null))
);
create index goals_metric on goals (metric) where metric is not null;

create table log_entries (
  id         bigint generated always as identity primary key,
  day        date not null,
  title      text not null check (title <> ''),
  url        text not null default '' check (url = '' or url ~ '^(/|https?://)'),
  is_public  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (day, title)
);


-- ─── What visitors send you ─────────────────────────────────────────────────────

create table leads (
  id              bigint generated always as identity primary key,
  request_id      uuid not null unique,  -- made by the form, so sending twice stores once
  name            text not null check (char_length(name) between 1 and 120),
  email           text not null check (char_length(email) <= 254 and email like '%_@_%'),
  need            text not null default '' check (char_length(need) <= 120),
  budget          text not null default '' check (budget in ('', 'under-1k', '1k-5k', '5k-15k', 'over-15k')),
  message         text not null check (char_length(message) between 1 and 5000),
  came_from       text not null default '' check (char_length(came_from) <= 300),
  status          text not null default 'new' check (status in ('new', 'replied', 'won', 'lost', 'spam')),
  notes           text not null default '',
  notified_at     timestamptz,  -- null until the email to you has gone out
  notify_tried_at timestamptz,
  notify_attempts smallint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index leads_listing on leads (created_at desc, id desc);
create index leads_unsent on leads (id) where notified_at is null;

create table guestbook_entries (
  id         bigint generated always as identity primary key,
  request_id uuid not null unique,
  name       text not null check (char_length(name) between 1 and 60),
  message    text not null check (char_length(message) between 1 and 280),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index guestbook_listing on guestbook_entries (status, created_at desc, id desc);


-- ─── Plumbing ───────────────────────────────────────────────────────────────────

create table admin_account (
  id            smallint primary key default 1 check (id = 1),
  password_hash text not null,
  updated_at    timestamptz not null default now()
);

-- Server-side sessions: signing out deletes the row, so a stolen cookie stops working at once.
create table admin_sessions (
  token_hash   bytea primary key,  -- the token itself only ever lives in the cookie
  user_agent   text not null default '',
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null
);

create table rate_limits (
  bucket       text not null,
  window_start timestamptz not null,
  hits         integer not null default 1,
  primary key (bucket, window_start)
);

-- When content/ was last pushed. Rows changed after this were edited in the admin.
create table content_sync (
  id        smallint primary key default 1 check (id = 1),
  pushed_at timestamptz not null
);


-- ─── Keep updated_at honest, and lock out Supabase's public API ─────────────────

do $$
declare
  t text;
begin
  foreach t in array array[
    'profile', 'links', 'services', 'testimonials', 'work', 'metrics', 'metric_points', 'goals',
    'log_entries', 'leads', 'guestbook_entries', 'admin_account'
  ] loop
    execute format(
      'create trigger touch before update on %I for each row execute function set_updated_at()', t);
  end loop;
  -- posts lists its columns so that counting a view does not look like an edit.
  create trigger touch
    before update of slug, title, summary, body, published_on, tags, cover, cover_alt on posts
    for each row execute function set_updated_at();

  -- Supabase serves every table in "public" over HTTP to anyone holding the anon key. Row-level
  -- security with no policies denies all of it. The API connects as the owner and is unaffected.
  foreach t in array array[
    'profile', 'links', 'services', 'testimonials', 'work', 'posts', 'post_views', 'metrics',
    'metric_points', 'goals', 'log_entries', 'leads', 'guestbook_entries', 'admin_account',
    'admin_sessions', 'rate_limits', 'content_sync'
  ] loop
    execute format('alter table %I enable row level security', t);
    if exists (select from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end
$$;
