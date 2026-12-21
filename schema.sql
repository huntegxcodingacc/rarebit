-- Rarebit database. Paste all of this into Supabase > SQL Editor and press Run.
-- Safe to run again later.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_name_key on public.profiles (lower(name));

-- best endless run, one row per player per game
create table if not exists public.bests (
  user_id uuid not null references public.profiles on delete cascade,
  game text not null,
  best int not null default 0,
  answers int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, game)
);
create index if not exists bests_top on public.bests (game, best desc);

-- daily result, first one posted counts
create table if not exists public.dailies (
  user_id uuid not null references public.profiles on delete cascade,
  game text not null,
  day date not null,
  score int not null,
  answers int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, game, day)
);
create index if not exists dailies_top on public.dailies (game, day, score desc);

-- a player's own progress, so it follows them between devices
create table if not exists public.saves (
  user_id uuid primary key references public.profiles on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- who runs the site. owner: everything. admin: shown on the site as STAFF, watches players and asks owners for the big stuff.
create table if not exists public.staff (
  user_id uuid primary key references public.profiles on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  added_at timestamptz not null default now()
);

-- soft: off the leaderboard, can still play. temp: off the whole site until a date. perm: off the whole site for good
create table if not exists public.bans (
  user_id uuid primary key references public.profiles on delete cascade,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- scores a moderator erased, so the player's browser cannot post the same ones again. day is null for an endless best
create table if not exists public.voids (
  user_id uuid not null references public.profiles on delete cascade,
  game text not null,
  day date,
  score int not null
);
create index if not exists voids_user on public.voids (user_id, game);

-- what a player has on screen right now, so staff can watch. One row per player, overwritten each time
create table if not exists public.lives (
  user_id uuid primary key references public.profiles on delete cascade,
  data jsonb not null,
  at timestamptz not null default now()
);

-- everything staff do
create table if not exists public.mod_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references public.profiles on delete set null,
  target uuid references public.profiles on delete cascade,
  action text not null,
  detail text not null default ''
);

-- seconds of real play the server has seen, used to spot scores that are too fast to be real
alter table public.lives add column if not exists played double precision not null default 0;
alter table public.bests add column if not exists played double precision not null default 0;

-- things that look like cheating. Nobody is banned automatically; staff look and decide
create table if not exists public.flags (
  user_id uuid not null references public.profiles on delete cascade,
  game text not null,
  why text not null,
  detail text not null default '',
  times int not null default 1,
  at timestamptz not null default now(),
  primary key (user_id, game, why)
);
-- players the boss trusts. They never get flagged
create table if not exists public.bypass (
  user_id uuid primary key references public.profiles on delete cascade,
  added_by uuid references public.profiles on delete set null,
  at timestamptz not null default now()
);
alter table public.bypass enable row level security;
revoke all on public.bypass from anon, authenticated;

-- every login, visit, answer, score, sign up and suggestion. Owners only. Kept for 30 days
create table if not exists public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references public.profiles on delete cascade,
  kind text not null,
  detail text not null default '',
  data jsonb,
  ip text,
  device text,
  place text not null default '',
  session uuid
);
create index if not exists events_kind on public.events (kind, at desc);
create index if not exists events_user on public.events (user_id, at desc);
create index if not exists events_at on public.events (at desc);

-- ideas from players. new, then requested (staff want it), then accepted or declined by an owner
create table if not exists public.suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  topic text not null,
  body text not null,
  status text not null default 'new' check (status in ('new', 'requested', 'accepted', 'declined')),
  asked_by uuid references public.profiles on delete set null,
  done_by uuid references public.profiles on delete set null,
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists suggestions_at on public.suggestions (status, at desc);
create index if not exists suggestions_user on public.suggestions (user_id, at desc);

-- staff ask, an owner decides
create table if not exists public.ban_requests (
  id bigint generated always as identity primary key,
  target uuid not null references public.profiles on delete cascade,
  asked_by uuid references public.profiles on delete set null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  done_by uuid references public.profiles on delete set null,
  at timestamptz not null default now(),
  done_at timestamptz
);
create unique index if not exists ban_requests_open on public.ban_requests (target) where status = 'open';

alter table public.bans add column if not exists kind text not null default 'soft';
alter table public.bans add column if not exists until timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bans_kind' and conrelid = 'public.bans'::regclass) then
    alter table public.bans add constraint bans_kind check (kind in ('soft', 'temp', 'perm') and (kind <> 'temp' or until is not null) and (kind <> 'perm' or until is null));
  end if;
end $$;
-- a ban stops counting by itself when its time is up
create or replace view public.live_bans with (security_invoker = on) as
  select user_id, reason, created_at, kind, until from public.bans where until is null or until > now();
alter table public.ban_requests add column if not exists kind text not null default 'soft' check (kind in ('soft', 'temp', 'perm'));
alter table public.ban_requests add column if not exists minutes int;

-- one appeal per ban. ban_at says which ban it was
create table if not exists public.appeals (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  ban_at timestamptz not null,
  kind text not null,
  reason text not null default '',
  body text not null,
  reply text not null default '',
  status text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  done_by uuid references public.profiles on delete set null,
  at timestamptz not null default now(),
  unique (user_id, ban_at)
);
create index if not exists appeals_at on public.appeals (status, at desc);

-- deleting a banned account does not end the ban. Only a scrambled copy of the email is kept, never the email
create table if not exists public.ban_marks (
  mark text primary key,
  kind text not null,
  reason text not null,
  until timestamptz,
  created_at timestamptz not null
);

-- which version of the rules, terms and privacy policy each player agreed to
create table if not exists public.agreements (
  user_id uuid not null references public.profiles on delete cascade,
  version text not null,
  at timestamptz not null default now(),
  primary key (user_id, version)
);

-- accounts with a proven email. done_by is the owner who did it by hand, or null if they used a code
create table if not exists public.verified (
  user_id uuid primary key references public.profiles on delete cascade,
  done_by uuid references public.profiles on delete set null,
  at timestamptz not null default now()
);

create table if not exists public.settings (key text primary key, value jsonb not null);

-- the one person above the owners. There can only ever be one row
create table if not exists public.boss (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references public.profiles on delete cascade
);
-- answers added or switched off from the control room, without touching the files
create table if not exists public.tweaks (
  id bigint generated always as identity primary key,
  game text not null check (game in ('longhaul', 'general', 'pokemon', 'anime', 'games')),
  prompt text not null,
  answer text not null,
  also text[] not null default '{}',
  tier int not null default 0 check (tier between 0 and 5),
  kind text not null check (kind in ('add', 'off')),
  at timestamptz not null default now(),
  unique (game, prompt, answer)
);
-- one way notes to a player, shown as a popup
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  body text not null,
  at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists messages_user on public.messages (user_id, at);

-- Nobody can touch the tables directly. The site only uses the functions below.
alter table public.profiles enable row level security;
alter table public.bests enable row level security;
alter table public.dailies enable row level security;
alter table public.saves enable row level security;
alter table public.staff enable row level security;
alter table public.bans enable row level security;
alter table public.voids enable row level security;
alter table public.mod_log enable row level security;
alter table public.lives enable row level security;
alter table public.flags enable row level security;
alter table public.events enable row level security;
alter table public.suggestions enable row level security;
alter table public.ban_requests enable row level security;
alter table public.appeals enable row level security;
alter table public.ban_marks enable row level security;
alter table public.agreements enable row level security;
alter table public.verified enable row level security;
alter table public.settings enable row level security;
alter table public.boss enable row level security;
alter table public.tweaks enable row level security;
alter table public.messages enable row level security;
revoke all on public.boss, public.tweaks, public.messages from anon, authenticated;
-- the first owner becomes the boss, but only while there is exactly one owner and no boss yet
insert into public.boss (user_id) select user_id from public.staff
  where role = 'owner' and (select count(*) from public.staff where role = 'owner') = 1 on conflict do nothing;
revoke all on public.live_bans, public.appeals, public.ban_marks, public.agreements, public.verified, public.settings from anon, authenticated;
revoke all on public.profiles, public.bests, public.dailies, public.saves, public.staff, public.bans, public.voids, public.mod_log, public.lives, public.flags from anon, authenticated;
revoke all on public.events, public.suggestions, public.ban_requests from anon, authenticated;

create or replace function public.email_mark(p_email text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to('rarebit:' || lower(btrim(coalesce(p_email, ''))), 'UTF8')), 'hex');
$$;

-- every new account gets a profile with the username it signed up with
create or replace function public.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.setting('signups') = 'false'::jsonb then raise exception 'sign ups are closed'; end if;
  -- someone who never confirmed their email does not get to sit on a username for more than a day
  update public.profiles p set name = 'unverified-' || left(p.id::text, 8)
  where lower(p.name) = lower(btrim(new.raw_user_meta_data->>'name'))
    and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at is null and u.created_at < now() - interval '1 day');
  insert into public.profiles (id, name)
  values (new.id, left(btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'name', ''), '\s+', ' ', 'g')), 24));
  insert into public.events (user_id, kind, detail) values (new.id, 'signup', coalesce(new.email, ''));
  if new.raw_user_meta_data->>'agreed' ~ '^[0-9-]{4,20}$' then
    insert into public.agreements (user_id, version) values (new.id, new.raw_user_meta_data->>'agreed') on conflict do nothing;
  end if;
  insert into public.bans (user_id, reason, kind, until, created_at)
    select new.id, m.reason, m.kind, m.until, m.created_at from public.ban_marks m
    where m.mark = public.email_mark(new.email) and (m.until is null or m.until > now());
  return new;
end $$;
drop trigger if exists on_new_user on auth.users;
create trigger on_new_user after insert on auth.users for each row execute function public.new_user();

create or replace function public.name_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles p join auth.users u on u.id = p.id where lower(p.name) = lower(btrim(p_name))
    and (u.email_confirmed_at is not null or u.created_at > now() - interval '1 day'));
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select name from public.profiles where id = auth.uid();
$$;

create or replace function public.note_flag(p_id uuid, p_game text, p_why text, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.flags as f (user_id, game, why, detail)
  select p_id, left(p_game, 20), p_why, left(p_detail, 200) where not exists (select 1 from public.bypass b where b.user_id = p_id)
  on conflict (user_id, game, why) do update set detail = excluded.detail, times = f.times + 1, at = now();
$$;

create or replace function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select value from public.settings where key = p_key; $$;

-- banned from the whole site right now?
create or replace function public.off_site(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.live_bans where user_id = p_id and kind <> 'soft');
$$;
create or replace function public.needs_verify(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from public.settings where key = 'require_verify'), false)
    and not exists (select 1 from public.verified where user_id = p_id)
    and not exists (select 1 from public.staff where user_id = p_id and role = 'owner');
$$;
-- ---------- beta test ----------
-- While the beta setting is on, a new account is locked until its email is proven and an owner accepts its application.
-- Accounts from before the beta started are not locked. must_be_ok() checks it.
create table if not exists public.applications (
  id bigint generated always as identity primary key,
  ticket uuid not null default gen_random_uuid() unique,
  email text not null,
  discord text not null default '',
  device text not null check (device in ('phone', 'computer', 'both')),
  why text not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined')),
  reply text not null default '',
  ip text not null default '',
  at timestamptz not null default now(),
  done_by uuid references public.profiles on delete set null,
  done_at timestamptz,
  user_id uuid references auth.users on delete cascade
);
create unique index if not exists applications_email on public.applications (lower(email));
create index if not exists applications_list on public.applications (status, at);
create index if not exists applications_user on public.applications (user_id);
create index if not exists applications_done on public.applications (done_by);
alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
drop function if exists public.beta_ok(text), public.beta_apply(text, text, text, text), public.beta_mine(uuid);

create or replace function public.beta_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((public.setting('beta') ->> 'on')::boolean, false); $$;

create or replace function public.needs_beta(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.beta_on()
    and exists (select 1 from auth.users u where u.id = p_id and u.created_at >= coalesce((public.setting('beta') ->> 'since')::timestamptz, '-infinity'))
    and not exists (select 1 from public.staff where user_id = p_id)
    and not exists (select 1 from public.applications where user_id = p_id and status = 'accepted');
$$;

create or replace function public.must_be_ok() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.agreements where user_id = auth.uid()) then raise exception 'Agree to the rules first. Refresh the page.'; end if;
  if public.needs_verify(auth.uid()) then raise exception 'Verify your email first.'; end if;
  if public.needs_beta(auth.uid()) then raise exception 'This account is not in the beta yet.'; end if;
  if public.shut() then raise exception 'The site is closed right now.'; end if;
end $$;
-- closed for everybody but the people who run it
create or replace function public.shut() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((public.setting('closed') ->> 'on')::boolean, false) and not exists (select 1 from public.staff where user_id = auth.uid());
$$;

-- impossible scores are dropped and flagged without telling the sender
create or replace function public.post_score(p_game text, p_best int, p_answers int, p_day date, p_score int, p_count int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  top int; -- most one answer can be worth
  old public.bests%rowtype;
  play double precision;
begin
  if uid is null then raise exception 'not logged in'; end if;
  if exists (select 1 from public.live_bans where user_id = uid) then raise exception 'You are banned from the leaderboard.'; end if;
  perform public.must_be_ok();
  if coalesce(public.setting('off'), '[]'::jsonb) ? p_game then raise exception 'This game is off right now.'; end if;
  top := case when p_game in ('general', 'pokemon', 'anime', 'games') then 1000 when p_game = 'longhaul' then 400 end;
  if top is null then raise exception 'unknown game'; end if;

  if p_best > 0 then
    select * into old from public.bests where user_id = uid and game = p_game;
    if p_best > coalesce(old.best, 0) and not exists (select 1 from public.voids v where v.user_id = uid and v.game = p_game and v.day is null and v.score = p_best) then
      select played into play from public.lives where user_id = uid;
      play := coalesce(play, 0);
      if p_answers is null or p_answers not between 1 and 100000 or p_best > p_answers::bigint * top or p_best % 5 <> 0 then
        perform public.note_flag(uid, p_game, 'Impossible score', p_best || ' from ' || coalesce(p_answers, 0) || ' answers. Not saved');
      -- an answer takes at least two seconds
      elsif p_answers > coalesce(old.answers, 0) + greatest(play - coalesce(old.played, 0), 0) / 2 + 20 then
        perform public.note_flag(uid, p_game, 'Too fast', p_answers || ' answers with ' || round(play)::text || ' seconds of play seen. Not saved');
      else
        if p_answers >= 12 and p_best >= p_answers * top * 0.85 then
          perform public.note_flag(uid, p_game, 'Nearly every answer is top rarity', p_best || ' from ' || p_answers || ' answers');
        end if;
        insert into public.bests as b (user_id, game, best, answers, played) values (uid, p_game, p_best, p_answers, play)
        on conflict (user_id, game) do update set best = excluded.best, answers = excluded.answers, played = excluded.played, updated_at = now()
        where excluded.best > b.best;
      end if;
    end if;
  end if;

  -- one day either side covers every time zone; older days are ignored
  if p_day between current_date - 1 and current_date + 1 then
    if p_count is null or p_score is null or p_count not between 0 and 7 or p_score < 0 or p_score > p_count * top or p_score % 5 <> 0 then
      perform public.note_flag(uid, p_game, 'Impossible daily', coalesce(p_score, 0) || ' from ' || coalesce(p_count, 0) || ' answers. Not saved');
    elsif not exists (select 1 from public.voids v where v.user_id = uid and v.game = p_game and v.day = p_day) then
      insert into public.dailies (user_id, game, day, score, answers) values (uid, p_game, p_day, p_score, p_count)
      on conflict do nothing;
      if found and p_score = 7 * top then perform public.note_flag(uid, p_game, 'Perfect daily', p_day::text); end if;
    end if;
  end if;
end $$;

-- top 50 of each board, plus the caller's own row
create or replace function public.leaderboard(p_games text[], p_day date)
returns table (user_id uuid, game text, name text, best int, cars int, day date, dworth int, dcars int)
language sql stable security definer set search_path = '' as $$
  with g as (select unnest(p_games) as game),
  who as (
    select g.game, t.user_id from g cross join lateral (select b.user_id from public.bests b where b.game = g.game and not exists (select 1 from public.live_bans x where x.user_id = b.user_id) order by b.best desc limit 50) t
    union
    select g.game, t.user_id from g cross join lateral (select d.user_id from public.dailies d where d.game = g.game and d.day = p_day and not exists (select 1 from public.live_bans x where x.user_id = d.user_id) order by d.score desc limit 50) t
    union
    select g.game, auth.uid() from g where auth.uid() is not null
  )
  select w.user_id, w.game, p.name, coalesce(b.best, 0), coalesce(b.answers, 0), d.day, coalesce(d.score, 0), coalesce(d.answers, 0)
  from who w
  join public.profiles p on p.id = w.user_id
  left join public.bests b on b.user_id = w.user_id and b.game = w.game
  left join public.dailies d on d.user_id = w.user_id and d.game = w.game and d.day = p_day
  where (b.best is not null or d.score is not null) and not exists (select 1 from public.live_bans x where x.user_id = w.user_id);
$$;

create or replace function public.load_save() returns table (data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.data, s.updated_at from public.saves s where s.user_id = auth.uid();
$$;

create or replace function public.put_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz := clock_timestamp();
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if octet_length(p_data::text) > 1000000 then raise exception 'save too big'; end if;
  insert into public.saves (user_id, data, updated_at) values (auth.uid(), p_data, t)
  on conflict (user_id) do update set data = excluded.data, updated_at = t;
  return t;
end $$;

-- removes the login and, through the cascades above, everything tied to it
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ban_marks (mark, kind, reason, until, created_at)
    select public.email_mark(u.email), b.kind, b.reason, b.until, b.created_at
    from public.live_bans b join auth.users u on u.id = b.user_id where b.user_id = auth.uid()
  on conflict (mark) do update set kind = excluded.kind, reason = excluded.reason, until = excluded.until, created_at = excluded.created_at;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- staff ----------
-- Every function below checks the caller's role here in the database. Hiding a button on the site is not protection.
create or replace function public.staff_rank(p_id uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when exists (select 1 from public.boss b where b.user_id = p_id) then 3 when role = 'owner' then 2 else 1 end
    from public.staff where user_id = p_id and not public.off_site(p_id)), 0);
$$;
-- owner and staff powers the boss can switch off one by one
create or replace function public.power(p_key text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.staff_rank(auth.uid()) < 3 and coalesce(public.setting('powers') -> p_key, 'true'::jsonb) = 'false'::jsonb then raise exception 'That is switched off for you.'; end if;
end $$;

-- caller has to outrank the player: admins moderate players, owners moderate players and admins
create or replace function public.must_outrank(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'That player does not exist.'; end if;
  if public.staff_rank(auth.uid()) <= public.staff_rank(p_id) then raise exception 'You cannot do that to this account.'; end if;
end $$;

create or replace function public.my_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'role', s.role, 'banned', b.user_id is not null, 'reason', b.reason,
    'ban', case when b.user_id is not null then jsonb_build_object('kind', b.kind, 'until', b.until, 'reason', b.reason, 'at', b.created_at,
      'appeal', (select jsonb_build_object('body', a.body, 'reply', a.reply, 'status', a.status) from public.appeals a where a.user_id = p.id and a.ban_at = b.created_at)) end,
    'agreed', coalesce((select jsonb_agg(g.version) from public.agreements g where g.user_id = p.id), '[]'::jsonb),
    'verified', exists (select 1 from public.verified v where v.user_id = p.id), 'verify', public.needs_verify(p.id) or (public.needs_beta(p.id) and not exists (select 1 from public.verified v where v.user_id = p.id)),
    'beta', case when public.needs_beta(p.id) then coalesce((select jsonb_build_object('status', a.status, 'reply', a.reply) from public.applications a where a.user_id = p.id), '{"status": "apply"}'::jsonb) end,
    'boss', exists (select 1 from public.boss h where h.user_id = p.id),
    'out', coalesce(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'session_id', '') <> ''
      and not exists (select 1 from auth.sessions x where x.user_id = p.id and x.id::text = coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'session_id'),
    'message', (select jsonb_build_object('id', m.id, 'body', m.body, 'at', m.at) from public.messages m where m.user_id = p.id and m.seen_at is null order by m.at limit 1))
  from public.profiles p left join public.staff s on s.user_id = p.id left join public.live_bans b on b.user_id = p.id
  where p.id = auth.uid();
$$;

-- p_show: all, banned, flagged or staff
create or replace function public.admin_players(p_search text, p_show text, p_skip int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.seen desc, t.id), '[]'::jsonb) from (
    select p.id, p.name, s.role, b.user_id is not null as banned, b.kind as ban, exists (select 1 from public.flags f where f.user_id = p.id) as flagged, coalesce(v.updated_at, p.created_at) as seen
    from public.profiles p
    left join public.staff s on s.user_id = p.id
    left join public.live_bans b on b.user_id = p.id
    left join public.saves v on v.user_id = p.id
    where position(lower(btrim(coalesce(p_search, ''))) in lower(p.name)) > 0
      and case p_show when 'banned' then b.user_id is not null when 'staff' then s.user_id is not null when 'flagged' then exists (select 1 from public.flags f where f.user_id = p.id) else true end
    order by seen desc, p.id limit 51 offset greatest(coalesce(p_skip, 0), 0)) t);
end $$;

-- one player: scores, and the newest part of each endless run
create or replace function public.admin_player(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d jsonb;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  select data into d from public.saves where user_id = p_id;
  return (select jsonb_build_object(
    'id', p.id, 'name', p.name, 'created', p.created_at, 'role', s.role,
    'banned', b.user_id is not null, 'reason', b.reason, 'ban', b.kind, 'until', b.until, 'banned_at', b.created_at,
    'verified', (select jsonb_build_object('at', v.at, 'by', (select name from public.profiles where id = v.done_by)) from public.verified v where v.user_id = p.id),
    'agreed', (select max(g.at) from public.agreements g where g.user_id = p.id), 'can', public.staff_rank(auth.uid()) > public.staff_rank(p.id),
    'asked', (select q.reason from public.ban_requests q where q.target = p.id and q.status = 'open'),
    'boss', public.staff_rank(p.id) = 3,
    'own', public.staff_rank(auth.uid()) >= 2 and (p.id = auth.uid() or public.staff_rank(p.id) < public.staff_rank(auth.uid())),
    'email', case when public.staff_rank(auth.uid()) >= 2 then (select u.email from auth.users u where u.id = p.id) end,
    'flags', (select coalesce(jsonb_agg(jsonb_build_object('game', f.game, 'why', f.why, 'detail', f.detail, 'times', f.times, 'at', f.at) order by f.at desc), '[]'::jsonb) from public.flags f where f.user_id = p.id),
    'saved', (select updated_at from public.saves where user_id = p.id),
    'bests', (select coalesce(jsonb_agg(jsonb_build_object('game', x.game, 'best', x.best, 'answers', x.answers, 'at', x.updated_at) order by x.game), '[]'::jsonb) from public.bests x where x.user_id = p.id),
    'dailies', (select coalesce(jsonb_agg(to_jsonb(y) order by y.day desc, y.game), '[]'::jsonb) from (select z.game, z.day, z.score, z.answers from public.dailies z where z.user_id = p.id order by z.day desc, z.game limit 40) y),
    'runs', (select coalesce(jsonb_object_agg(g.k, jsonb_build_object(
        'now', coalesce(g.r -> 'worth', g.r -> 'depth'), 'n', g.r -> 'n', 'best', g.r -> 'best', 'cur', g.r -> 'cur',
        'log', (select coalesce(jsonb_agg(l.e order by l.i desc), '[]'::jsonb) from (select e, i from jsonb_array_elements(case when jsonb_typeof(coalesce(g.r -> 'cars', g.r -> 'log')) = 'array' then coalesce(g.r -> 'cars', g.r -> 'log') else '[]'::jsonb end) with ordinality q(e, i) order by i desc limit 40) l),
        'miss', (select coalesce(jsonb_agg(l.e order by l.i desc), '[]'::jsonb) from (select e, i from jsonb_array_elements(case when jsonb_typeof(g.r -> 'miss') = 'array' then g.r -> 'miss' else '[]'::jsonb end) with ordinality q(e, i) order by i desc limit 40) l)
      )), '{}'::jsonb)
      from (select 'longhaul' as k, d -> 'longhaul' as r union all
            select f.key, f.value from jsonb_each(case when jsonb_typeof(d -> 'fathom') = 'object' then d -> 'fathom' else '{}'::jsonb end) f) g
      where jsonb_typeof(g.r) = 'object')
  ) from public.profiles p left join public.staff s on s.user_id = p.id left join public.live_bans b on b.user_id = p.id where p.id = p_id);
end $$;

create or replace function public.put_live(p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.shut() then raise exception 'The site is closed right now.'; end if;
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if public.off_site(auth.uid()) then raise exception 'You are banned.'; end if;
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 4000 then raise exception 'too big'; end if;
  insert into public.lives as l (user_id, data, at) values (auth.uid(), p_data, clock_timestamp())
  on conflict (user_id) do update set data = excluded.data, at = excluded.at,
    played = l.played + case when excluded.at - l.at < interval '40 seconds' then greatest(extract(epoch from excluded.at - l.at), 0) else 0 end;
  if p_data ->> 'm' = 'daily' and p_data ->> 'g' in ('longhaul', 'general', 'pokemon', 'anime', 'games') and jsonb_typeof(p_data -> 'away') = 'number' and (p_data ->> 'away')::numeric >= 3 then
    perform public.note_flag(auth.uid(), p_data ->> 'g', 'Leaves the page during the daily', left(p_data ->> 'away', 6) || ' times');
  end if;
end $$;

-- who is playing: heard from in the last 45 seconds
create or replace function public.admin_live() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.name), '[]'::jsonb) from (
    select p.id, p.name, s.role, b.user_id is not null as banned, b.kind as ban, l.data -> 'g' as game, l.data -> 'm' as mode
    from public.lives l join public.profiles p on p.id = l.user_id
    left join public.staff s on s.user_id = p.id left join public.live_bans b on b.user_id = p.id
    where l.at > now() - interval '45 seconds' order by l.at desc limit 100) t);
end $$;

create or replace function public.admin_watch(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select jsonb_build_object('name', p.name, 'data', l.data, 'age', extract(epoch from clock_timestamp() - l.at))
    from public.profiles p left join public.lives l on l.user_id = p.id where p.id = p_id);
end $$;

-- guesses the games did not accept, most wanted first, without usernames. Only for the SQL Editor; the site cannot call it
create or replace function public.miss_report(p_hours int) returns table (game text, prompt text, typed text, players bigint, times bigint)
language sql stable security definer set search_path = '' as $$
  with e as (
    select s.user_id, 'longhaul' as game, m.v ->> 'a' as prompt, m.v ->> 'q' as typed, m.v -> 'd' as d
    from public.saves s cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data -> 'longhaul' -> 'miss') = 'array' then s.data -> 'longhaul' -> 'miss' else '[]'::jsonb end) m(v)
    union all
    select s.user_id, f.key, m.v ->> 'q', m.v ->> 'a', m.v -> 'd'
    from public.saves s cross join lateral jsonb_each(case when jsonb_typeof(s.data -> 'fathom') = 'object' then s.data -> 'fathom' else '{}'::jsonb end) f
    cross join lateral jsonb_array_elements(case when jsonb_typeof(f.value -> 'miss') = 'array' then f.value -> 'miss' else '[]'::jsonb end) m(v)
    where f.key in ('general', 'pokemon', 'anime', 'games')
  )
  select e.game, left(e.prompt, 160), lower(left(btrim(e.typed), 120)), count(distinct e.user_id), count(*)
  from e where btrim(coalesce(e.typed, '')) <> '' and e.prompt is not null
    and case when jsonb_typeof(e.d) = 'number' then e.d::text::numeric else 0 end >= case when p_hours > 9000 then 0 else (extract(epoch from now()) - p_hours * 3600) * 1000 end
  group by 1, 2, 3 order by 4 desc, 5 desc, 1, 2, 3 limit 300;
$$;

drop function if exists public.admin_ban(uuid, boolean, text);
-- p_minutes null means no end. A temp ban has to have one
create or replace function public.owner_ban(p_id uuid, p_kind text, p_minutes int, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare why text := left(btrim(coalesce(p_reason, '')), 200); ends timestamptz;
begin
  perform public.power('owner_ban');
  if public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  perform public.must_outrank(p_id);
  if p_kind is null or p_kind not in ('soft', 'temp', 'perm') then raise exception 'Pick a kind of ban.'; end if;
  if p_kind = 'perm' then p_minutes := null; end if;
  if p_kind = 'temp' and p_minutes is null then raise exception 'A duration ban needs a length.'; end if;
  if p_minutes is not null and p_minutes not between 1 and 5256000 then raise exception 'Between 1 minute and 10 years.'; end if;
  ends := now() + p_minutes * interval '1 minute';
  insert into public.bans (user_id, reason, kind, until, created_at) values (p_id, why, p_kind, ends, clock_timestamp())
  on conflict (user_id) do update set reason = excluded.reason, kind = excluded.kind, until = excluded.until, created_at = excluded.created_at;
  update public.ban_requests set status = 'accepted', done_by = auth.uid(), done_at = now() where target = p_id and status = 'open';
  update public.appeals set status = 'declined', reply = 'Replaced by a new ban.', done_by = auth.uid() where user_id = p_id and status = 'open';
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, case p_kind when 'soft' then 'soft banned' when 'temp' then 'banned for a while' else 'banned forever' end,
    case when ends is null then 'no end' else 'until ' || to_char(ends at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC' end || case when why <> '' then '. ' || why else '' end);
  perform realtime.send('{}'::jsonb, 'status', 'play:' || p_id, true);
end $$;

create or replace function public.owner_unban(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.power('owner_ban');
  if public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  perform public.must_outrank(p_id);
  delete from public.bans where user_id = p_id;
  delete from public.ban_marks where mark = (select public.email_mark(email) from auth.users where id = p_id);
  update public.appeals set status = 'accepted', done_by = auth.uid() where user_id = p_id and status = 'open';
  insert into public.mod_log (actor, target, action) values (auth.uid(), p_id, 'unbanned');
  perform realtime.send('{}'::jsonb, 'status', 'play:' || p_id, true);
end $$;

-- ---------- appeals ----------
create or replace function public.send_appeal(p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bans%rowtype; t text := btrim(coalesce(p_body, ''));
begin
  if public.setting('appeals') = 'false'::jsonb then raise exception 'Appeals are closed right now.'; end if;
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  select * into b from public.bans where user_id = auth.uid() and (until is null or until > now());
  if b.user_id is null then raise exception 'You are not banned.'; end if;
  if char_length(t) not between 10 and 1000 then raise exception 'Write 10 to 1,000 characters.'; end if;
  insert into public.appeals (user_id, ban_at, kind, reason, body) values (auth.uid(), b.created_at, b.kind, b.reason, t) on conflict do nothing;
  if not found then raise exception 'You already appealed this ban.'; end if;
  insert into public.events (user_id, kind, detail) values (auth.uid(), 'appeal', left(t, 200));
end $$;

create or replace function public.staff_appeals(p_show text, p_before timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select a.id, a.body, a.reply, a.status, a.kind, a.reason, a.at, a.ban_at, a.user_id as player, p.name, d.name as done
    from public.appeals a join public.profiles p on p.id = a.user_id left join public.profiles d on d.id = a.done_by
    where a.status = p_show and (p_before is null or a.at < p_before) order by a.at desc limit 51) t);
end $$;

-- yes ends the ban. no keeps it, with a reply they can read
create or replace function public.owner_answer_appeal(p_id bigint, p_yes boolean, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appeals%rowtype;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  select * into a from public.appeals where id = p_id and status = 'open' for update;
  if a.id is null then raise exception 'That one is already answered.'; end if;
  update public.appeals set status = case when p_yes then 'accepted' else 'declined' end, reply = left(btrim(coalesce(p_reply, '')), 300), done_by = auth.uid() where id = p_id;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), a.user_id, case when p_yes then 'accepted an appeal' else 'declined an appeal' end, left(btrim(coalesce(p_reply, '')), 200));
  if p_yes then perform public.owner_unban(a.user_id); else perform realtime.send('{}'::jsonb, 'status', 'play:' || a.user_id, true); end if;
end $$;

-- ---------- rules and verified emails ----------
create or replace function public.agree(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if coalesce(p_version, '') !~ '^[0-9-]{4,20}$' then raise exception 'unknown version'; end if;
  insert into public.agreements (user_id, version) values (auth.uid(), p_version) on conflict do nothing;
end $$;

-- true when this login was made with a code or link sent to the account's email. The login token says how, and it cannot be faked
create or replace function public.verify_me() returns boolean
language plpgsql security definer set search_path = '' as $$
declare c jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.verified where user_id = auth.uid()) then return true; end if;
  if jsonb_typeof(c -> 'amr') <> 'array' or not exists (select 1 from jsonb_array_elements(c -> 'amr') m where m ->> 'method' in ('otp', 'magiclink')) then return false; end if;
  insert into public.verified (user_id) values (auth.uid()) on conflict do nothing;
  insert into public.events (user_id, kind) values (auth.uid(), 'verified');
  -- an owner getting a code proves the emails work, so from then on everybody needs one. Owners can switch it off in the panel
  if public.staff_rank(auth.uid()) >= 2 then insert into public.settings (key, value) values ('require_verify', 'true') on conflict do nothing; end if;
  return true;
end $$;

create or replace function public.owner_verify(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  perform public.must_outrank(p_id);
  if p_on then
    insert into public.verified (user_id, done_by) values (p_id, auth.uid()) on conflict do nothing;
    update auth.users set email_confirmed_at = now() where id = p_id and email_confirmed_at is null;
  else delete from public.verified where user_id = p_id; end if;
  insert into public.mod_log (actor, target, action) values (auth.uid(), p_id, case when p_on then 'verified the email' else 'removed the verified mark' end);
  perform realtime.send('{}'::jsonb, 'status', 'play:' || p_id, true);
end $$;

-- p_on null only reads it. The panel warns first when no code has ever worked
create or replace function public.owner_verify_rule(p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  if p_on is not null then
    insert into public.settings (key, value) values ('require_verify', to_jsonb(p_on)) on conflict (key) do update set value = excluded.value;
    insert into public.mod_log (actor, action, detail) values (auth.uid(), 'verified emails', case when p_on then 'required' else 'not required' end);
  end if;
  return coalesce((select value = 'true'::jsonb from public.settings where key = 'require_verify'), false);
end $$;

-- a changed email has to be proven again
create or replace function public.email_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then delete from public.verified where user_id = new.id; end if;
  return new;
end $$;
drop trigger if exists on_email_changed on auth.users;
create trigger on_email_changed after update of email on auth.users for each row execute function public.email_changed();

create or replace function public.admin_rename(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare old text; fresh text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if public.staff_rank(auth.uid()) = 1 then perform public.power('staff_rename'); end if;
  if not (p_id = auth.uid() and public.staff_rank(p_id) >= 2) then perform public.must_outrank(p_id); end if;
  if char_length(fresh) not between 1 and 24 then raise exception 'Names are 1 to 24 characters.'; end if;
  if exists (select 1 from public.profiles where lower(name) = lower(fresh) and id <> p_id) then raise exception 'That username is taken.'; end if;
  select name into old from public.profiles where id = p_id;
  update public.profiles set name = fresh where id = p_id;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'renamed', old || ' to ' || fresh);
end $$;

-- erases one game's scores and endless run for a player
create or replace function public.admin_clear(p_id uuid, p_game text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.power('owner_erase');
  if public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  if not (p_id = auth.uid() and public.staff_rank(p_id) = 3) then perform public.must_outrank(p_id); end if;
  if p_game not in ('longhaul', 'general', 'pokemon', 'anime', 'games') then raise exception 'unknown game'; end if;
  insert into public.voids (user_id, game, day, score) select user_id, game, null, best from public.bests where user_id = p_id and game = p_game;
  insert into public.voids (user_id, game, day, score) select user_id, game, day, score from public.dailies where user_id = p_id and game = p_game and day >= current_date - 2;
  delete from public.bests where user_id = p_id and game = p_game;
  delete from public.dailies where user_id = p_id and game = p_game;
  update public.saves set updated_at = clock_timestamp(),
    data = case when p_game = 'longhaul' then data || '{"longhaul": {}}'::jsonb
      else data || jsonb_build_object('fathom', (case when jsonb_typeof(data -> 'fathom') = 'object' then data -> 'fathom' else '{}'::jsonb end) || jsonb_build_object(p_game, '{}'::jsonb)) end
  where user_id = p_id;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'cleared scores', p_game);
end $$;

-- owners pick staff. Only the boss picks owners, or removes them
create or replace function public.admin_role(p_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.power('owner_roles');
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  perform public.must_outrank(p_id);
  if (p_role = 'owner' or public.staff_rank(p_id) = 2) and public.staff_rank(auth.uid()) < 3 then raise exception 'Only the head owner can do that.'; end if;
  if p_role is null then
    delete from public.staff where user_id = p_id;
  elsif p_role in ('owner', 'admin') then
    if exists (select 1 from public.live_bans where user_id = p_id) then raise exception 'Unban them first.'; end if;
    insert into public.staff (user_id, role) values (p_id, p_role) on conflict (user_id) do update set role = excluded.role;
  else raise exception 'unknown role'; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'role', coalesce(case when p_role = 'admin' then 'staff' else p_role end, 'removed'));
end $$;

create or replace function public.admin_unflag(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.must_outrank(p_id);
  delete from public.flags where user_id = p_id;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'cleared flags', '');
end $$;

-- ---------- live view ----------
-- Two locked channels per player. play:<id> carries their game to staff. eye:<id> is staff saying they are watching.
create or replace function public.live_ok(p_topic text, p_send boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and case
    when p_topic = 'play:' || auth.uid() then true
    when p_topic = 'eye:' || auth.uid() then not p_send or public.staff_rank(auth.uid()) > 0
    when p_topic ~ '^play:[0-9a-f-]{36}$' then not p_send and public.staff_rank(auth.uid()) > 0
    when p_topic ~ '^eye:[0-9a-f-]{36}$' then public.staff_rank(auth.uid()) > 0
    else false end;
$$;
drop policy if exists "rarebit live read" on realtime.messages;
create policy "rarebit live read" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select public.live_ok((select realtime.topic()), false)));
drop policy if exists "rarebit live send" on realtime.messages;
create policy "rarebit live send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select public.live_ok((select realtime.topic()), true)));

-- types an answer into a player's game. Their game shows who did it and keeps it off the leaderboard
create or replace function public.admin_type(p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare t text := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 120);
begin
  perform public.power(case when public.staff_rank(auth.uid()) = 1 then 'staff_type' else 'owner_type' end);
  if not (p_id = auth.uid() and public.staff_rank(p_id) >= 2) then perform public.must_outrank(p_id); end if;
  if t = '' then raise exception 'Type something first.'; end if;
  if not exists (select 1 from public.lives where user_id = p_id and at > now() - interval '45 seconds') then raise exception 'They are not playing right now.'; end if;
  perform realtime.send(jsonb_build_object('text', t, 'by', (select name from public.profiles where id = auth.uid()), 'role', case when public.staff_rank(auth.uid()) >= 2 then 'owner' else 'staff' end), 'type', 'play:' || p_id, true);
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'typed for', t);
end $$;

-- ---------- owner edits. Own account, admins and players, never another owner ----------
create or replace function public.owner_over(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.power('owner_edit');
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'That player does not exist.'; end if;
  if p_id <> auth.uid() and public.staff_rank(p_id) >= public.staff_rank(auth.uid()) then raise exception 'You cannot edit another owner.'; end if;
end $$;

create or replace function public.owner_joined(p_id uuid, p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare was timestamptz;
begin
  perform public.owner_over(p_id);
  if p_at is null or p_at < '2000-01-01' or p_at > now() + interval '1 day' then raise exception 'Pick a real date that is not in the future.'; end if;
  select created_at into was from public.profiles where id = p_id;
  update public.profiles set created_at = p_at where id = p_id;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'changed join date', was::date || ' to ' || p_at::date);
end $$;

-- sets an endless high score. 0 removes it
create or replace function public.owner_best(p_id uuid, p_game text, p_best int, p_answers int) returns void
language plpgsql security definer set search_path = '' as $$
declare was int; path text[] := case when p_game = 'longhaul' then array['longhaul'] else array['fathom', p_game] end;
begin
  perform public.owner_over(p_id);
  if p_game not in ('longhaul', 'general', 'pokemon', 'anime', 'games') then raise exception 'unknown game'; end if;
  if p_best is null or p_best not between 0 and 100000000 or p_best % 5 <> 0 then raise exception 'Scores are 0 or more, in steps of 5.'; end if;
  if p_best > 0 and (p_answers is null or p_answers not between 1 and 100000) then raise exception 'It needs a number of answers, 1 or more.'; end if;
  select best into was from public.bests where user_id = p_id and game = p_game;
  if was > p_best then insert into public.voids (user_id, game, day, score) values (p_id, p_game, null, was); end if;
  delete from public.voids where user_id = p_id and game = p_game and day is null and score = p_best;
  if p_best = 0 then delete from public.bests where user_id = p_id and game = p_game;
  else
    insert into public.bests (user_id, game, best, answers, played) values (p_id, p_game, p_best, p_answers, coalesce((select played from public.lives where user_id = p_id), 0))
    on conflict (user_id, game) do update set best = excluded.best, answers = excluded.answers, played = excluded.played, updated_at = now();
  end if;
  update public.saves set updated_at = clock_timestamp(),
    data = jsonb_set(jsonb_set(data, array_append(path, 'best'), to_jsonb(p_best)), array_append(path, 'bestN'), to_jsonb(case when p_best = 0 then 0 else p_answers end))
  where user_id = p_id and jsonb_typeof(data #> path) = 'object';
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'changed high score', p_game || ': ' || coalesce(was, 0) || ' to ' || p_best);
end $$;

-- sets one daily result. No score removes it, and it cannot be posted again
create or replace function public.owner_daily(p_id uuid, p_game text, p_day date, p_score int, p_answers int) returns void
language plpgsql security definer set search_path = '' as $$
declare was int; top int := case when p_game in ('general', 'pokemon', 'anime', 'games') then 1000 when p_game = 'longhaul' then 400 end;
begin
  perform public.owner_over(p_id);
  if top is null or p_day is null or p_day > current_date + 1 or p_day < '2020-01-01' then raise exception 'Pick a real game and day.'; end if;
  select score into was from public.dailies where user_id = p_id and game = p_game and day = p_day;
  if p_score is null then
    delete from public.dailies where user_id = p_id and game = p_game and day = p_day;
    insert into public.voids (user_id, game, day, score) values (p_id, p_game, p_day, coalesce(was, 0));
  else
    if p_answers is null or p_answers not between 0 and 7 or p_score < 0 or p_score > p_answers * top or p_score % 5 <> 0 then raise exception 'A daily is 0 to 7 answers, at most % each, in steps of 5.', top; end if;
    insert into public.dailies (user_id, game, day, score, answers) values (p_id, p_game, p_day, p_score, p_answers)
    on conflict (user_id, game, day) do update set score = excluded.score, answers = excluded.answers;
  end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'changed daily', p_game || ' ' || p_day || ': ' || coalesce(was::text, 'none') || ' to ' || coalesce(p_score::text, 'removed'));
end $$;

-- the server function "account" calls these before and after it changes an email or password
create or replace function public.owner_login_check(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin perform public.owner_over(p_id); return true; end $$;
create or replace function public.owner_login_done(p_id uuid, p_what text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.owner_over(p_id);
  if p_what = 'password' and p_id <> auth.uid() then delete from auth.sessions where user_id = p_id; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'changed ' || case when p_what = 'password' then 'password' else 'email' end, '');
end $$;

create or replace function public.admin_log() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]'::jsonb) from (
    select l.id, l.at, l.action, l.detail, a.name as actor, l.target, p.name as player
    from public.mod_log l left join public.profiles a on a.id = l.actor left join public.profiles p on p.id = l.target order by l.id desc limit 100) t);
end $$;

-- ---------- logs ----------
-- Supabase makes a session row for every login and fills in the address and device itself, so a login cannot skip this
create or replace function public.log_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    insert into public.events (user_id, kind, ip, device, session)
    values (new.user_id, 'login', host(new.ip), left(coalesce(new.user_agent, ''), 300), new.id);
  exception when others then null; -- a log problem must never block a login
  end;
  return new;
end $$;
drop trigger if exists on_login on auth.sessions;
create trigger on_login after insert on auth.sessions for each row execute function public.log_login();

create or replace function public.log_score() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_table_name = 'bests' then
      insert into public.events (user_id, kind, detail, data) values (new.user_id, 'score', 'new best', jsonb_build_object('g', new.game, 's', new.best, 'n', new.answers));
    else
      insert into public.events (user_id, kind, detail, data) values (new.user_id, 'score', 'daily', jsonb_build_object('g', new.game, 's', new.score, 'n', new.answers, 'day', to_jsonb(new) ->> 'day'));
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists on_best on public.bests;
create trigger on_best after insert or update on public.bests for each row execute function public.log_score();
drop trigger if exists on_daily on public.dailies;
create trigger on_daily after insert or update on public.dailies for each row execute function public.log_score();

-- called when the site opens. Adds a rough place to the login, or logs a visit if they were already logged in
create or replace function public.log_visit(p_region text, p_country text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  sid text := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'session_id';
  spot text;
begin
  if auth.uid() is null then return; end if;
  spot := btrim(concat_ws(', ', nullif(regexp_replace(left(coalesce(p_region, ''), 10), '[^A-Za-z0-9 -]', '', 'g'), ''),
    nullif(regexp_replace(left(coalesce(h ->> 'cf-ipcountry', p_country, ''), 10), '[^A-Za-z0-9 -]', '', 'g'), '')));
  update public.events set place = spot where user_id = auth.uid() and kind = 'login' and place = '' and session::text = sid and at > now() - interval '10 minutes';
  if not found and not exists (select 1 from public.events where user_id = auth.uid() and kind in ('visit', 'login') and at > now() - interval '10 minutes') then
    insert into public.events (user_id, kind, ip, device, place)
    values (auth.uid(), 'visit', left(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1)), 60), left(coalesce(h ->> 'user-agent', ''), 300), spot);
  end if;
  delete from public.events where at < now() - interval '30 days';
  delete from public.ban_marks where until < now();
end $$;

create or replace function public.log_out() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or exists (select 1 from public.events where user_id = auth.uid() and kind = 'logout' and at > now() - interval '5 seconds') then return; end if;
  insert into public.events (user_id, kind) values (auth.uid(), 'logout');
end $$;

-- what players type in the games, sent a few at a time
create or replace function public.log_answers(p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 40 or octet_length(p_items::text) > 30000 then raise exception 'too big'; end if;
  if (select count(*) from public.events where user_id = auth.uid() and kind = 'answer' and at > now() - interval '10 minutes') > 600 then return; end if;
  insert into public.events (user_id, kind, detail, data)
  select auth.uid(), 'answer', left(x ->> 'a', 200), jsonb_build_object('g', left(x ->> 'g', 12), 'm', left(x ->> 'm', 8), 'q', left(x ->> 'q', 160), 'c', left(x ->> 'c', 160),
    't', case when x ->> 't' ~ '^[0-5]$' then (x ->> 't')::int else -1 end)
  from jsonb_array_elements(p_items) x where jsonb_typeof(x) = 'object' and btrim(coalesce(x ->> 'a', '')) <> '';
end $$;

-- p_show: all, login, answer, score, signup, suggestion or staff
create or replace function public.owner_logs(p_show text, p_search text, p_before timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare who text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.power('owner_logs');
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select * from (
      select e.at, e.kind, e.user_id as id, p.name, e.detail, e.data, e.ip, e.device, e.place, null::text as actor
      from public.events e left join public.profiles p on p.id = e.user_id
      where p_show <> 'staff' and (p_show = 'all' or e.kind = p_show or (p_show = 'login' and e.kind in ('visit', 'logout')))
        and (p_before is null or e.at < p_before) and (who = '' or position(who in lower(p.name)) > 0 or e.ip = who)
      order by e.at desc limit 101) a
    union all
    select * from (
      select l.at, 'staff', l.target, p.name, l.action || case when l.detail <> '' then ': ' || l.detail else '' end, null::jsonb, null::text, null::text, '', coalesce(a.name, 'Deleted staff')
      from public.mod_log l left join public.profiles a on a.id = l.actor left join public.profiles p on p.id = l.target
      where p_show in ('all', 'staff') and (p_before is null or l.at < p_before) and (who = '' or position(who in lower(p.name)) > 0 or position(who in lower(a.name)) > 0)
      order by l.at desc limit 101) b
    order by 1 desc limit 101) t);
end $$;

-- ---------- suggestions ----------
create or replace function public.send_suggestion(p_topic text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare a text := btrim(regexp_replace(coalesce(p_topic, ''), '\s+', ' ', 'g')); b text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if exists (select 1 from public.live_bans where user_id = auth.uid()) then raise exception 'Banned accounts cannot send suggestions.'; end if;
  perform public.must_be_ok();
  if public.setting('ideas') = 'false'::jsonb then raise exception 'Suggestions are closed right now.'; end if;
  if char_length(a) not between 3 and 60 then raise exception 'The topic has to be 3 to 60 characters.'; end if;
  if char_length(b) not between 10 and 1000 then raise exception 'The idea has to be 10 to 1,000 characters.'; end if;
  perform pg_advisory_xact_lock(hashtext('suggest' || auth.uid()));
  if (select count(*) from public.suggestions where user_id = auth.uid() and at > now() - interval '1 day') >= 5 then raise exception 'That is 5 today. Come back tomorrow.'; end if;
  insert into public.suggestions (user_id, topic, body) values (auth.uid(), a, b);
  insert into public.events (user_id, kind, detail) values (auth.uid(), 'suggestion', a);
end $$;

create or replace function public.my_suggestions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select topic, body, at, case status when 'requested' then 'new' else status end as status from public.suggestions where user_id = auth.uid() order by at desc limit 20) t;
$$;

-- p_show: open, accepted or declined
create or replace function public.staff_suggestions(p_show text, p_before timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select g.id, g.topic, g.body, g.status, g.at, g.user_id as player, p.name, a.name as asked, d.name as done
    from public.suggestions g join public.profiles p on p.id = g.user_id left join public.profiles a on a.id = g.asked_by left join public.profiles d on d.id = g.done_by
    where case p_show when 'open' then g.status in ('new', 'requested') else g.status = p_show end and (p_before is null or g.at < p_before)
    order by g.at desc limit 51) t);
end $$;

create or replace function public.staff_ask_suggestion(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.suggestions%rowtype;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  update public.suggestions set status = 'requested', asked_by = auth.uid() where id = p_id and status = 'new' returning * into g;
  if g.id is null then raise exception 'Somebody already handled that one.'; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), g.user_id, 'asked to accept suggestion', g.topic);
end $$;

create or replace function public.owner_answer_suggestion(p_id bigint, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.suggestions%rowtype;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  update public.suggestions set status = case when p_yes then 'accepted' else 'declined' end, done_by = auth.uid(), done_at = now()
  where id = p_id and status in ('new', 'requested') returning * into g;
  if g.id is null then raise exception 'That one is already answered.'; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), g.user_id, case when p_yes then 'accepted suggestion' else 'declined suggestion' end, g.topic);
end $$;

-- ---------- ban requests ----------
drop function if exists public.staff_ask_ban(uuid, text);
create or replace function public.staff_ask_ban(p_id uuid, p_reason text, p_kind text, p_minutes int) returns void
language plpgsql security definer set search_path = '' as $$
declare why text := left(btrim(coalesce(p_reason, '')), 200);
begin
  perform public.must_outrank(p_id);
  if why = '' then raise exception 'Say why.'; end if;
  if p_kind is null or p_kind not in ('soft', 'temp', 'perm') or (p_kind = 'temp' and p_minutes is null) or p_minutes not between 1 and 5256000 then raise exception 'Pick a kind and a length.'; end if;
  if exists (select 1 from public.live_bans where user_id = p_id) then raise exception 'They are already banned.'; end if;
  insert into public.ban_requests (target, asked_by, reason, kind, minutes) values (p_id, auth.uid(), why, p_kind, case when p_kind <> 'perm' then p_minutes end) on conflict do nothing;
  if not found then raise exception 'Somebody already asked for that.'; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'asked for a ban', why);
end $$;

create or replace function public.staff_ban_requests() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.status = 'open' desc, t.at desc), '[]'::jsonb) from (
    select q.id, q.reason, q.kind, q.minutes, q.status, q.at, q.target as player, p.name, a.name as asked, d.name as done
    from public.ban_requests q join public.profiles p on p.id = q.target left join public.profiles a on a.id = q.asked_by left join public.profiles d on d.id = q.done_by
    order by q.status = 'open' desc, q.at desc limit 60) t);
end $$;

create or replace function public.owner_answer_ban(p_id bigint, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.ban_requests%rowtype;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  select * into q from public.ban_requests where id = p_id and status = 'open' for update;
  if q.id is null then raise exception 'That one is already answered.'; end if;
  if p_yes then perform public.owner_ban(q.target, q.kind, q.minutes, q.reason);
  else
    update public.ban_requests set status = 'declined', done_by = auth.uid(), done_at = now() where id = p_id;
    insert into public.mod_log (actor, target, action, detail) values (auth.uid(), q.target, 'declined a ban', q.reason);
  end if;
end $$;

-- how much is waiting, for the numbers on the panel buttons
create or replace function public.panel_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return jsonb_build_object('ideas', (select count(*) from public.suggestions where status = case when public.staff_rank(auth.uid()) >= 2 then 'requested' else 'new' end),
    'bans', (select count(*) from public.ban_requests where status = 'open'), 'appeals', (select count(*) from public.appeals where status = 'open'),
    'beta', case when public.staff_rank(auth.uid()) >= 2 then (select count(*) from public.applications where status = 'open' and user_id is not null) else 0 end);
end $$;

-- ---------- the control room. One account only ----------
-- what every page needs to know. Nothing private in here
create or replace function public.site_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value) filter (where key in ('closed', 'banner', 'popup', 'signups', 'ideas', 'appeals', 'off', 'secs', 'legal', 'reload', 'beta', 'theme')), '{}'::jsonb)
    || jsonb_build_object('tweaks', (select coalesce(jsonb_agg(jsonb_build_array(t.game, t.prompt, t.answer, t.also, t.tier, t.kind) order by t.id), '[]'::jsonb) from public.tweaks t))
  from public.settings;
$$;

create or replace function public.boss_only() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 3 then raise exception 'This is not for you.'; end if;
end $$;

create or replace function public.boss_room() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.boss_only();
  return jsonb_build_object(
    'settings', (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.settings),
    'tweaks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]'::jsonb) from public.tweaks t),
    'crew', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'role', s.role, 'boss', public.staff_rank(p.id) = 3) order by s.role desc, p.name), '[]'::jsonb) from public.staff s join public.profiles p on p.id = s.user_id),
    'counts', jsonb_build_object('Accounts', (select count(*) from public.profiles), 'New today', (select count(*) from public.profiles where created_at > now() - interval '1 day'),
      'Playing now', (select count(*) from public.lives where at > now() - interval '45 seconds'), 'Verified', (select count(*) from public.verified), 'Banned', (select count(*) from public.live_bans),
      'Answers today', (select count(*) from public.events where kind = 'answer' and at > now() - interval '1 day')));
end $$;

create or replace function public.boss_set(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare ok boolean := false; k text; v jsonb;
begin
  perform public.boss_only();
  if octet_length(p_value::text) > 3000 then raise exception 'That is too long.'; end if;
  if p_key in ('signups', 'ideas', 'appeals') then ok := jsonb_typeof(p_value) = 'boolean';
  elsif p_key in ('closed', 'banner') then ok := jsonb_typeof(p_value -> 'on') = 'boolean' and char_length(coalesce(p_value ->> 'text', '')) <= 300;
  elsif p_key = 'popup' then ok := jsonb_typeof(p_value -> 'id') = 'number' and char_length(coalesce(p_value ->> 'text', '')) <= 600 and char_length(coalesce(p_value ->> 'title', '')) <= 60;
  elsif p_key = 'off' then ok := jsonb_typeof(p_value) = 'array' and not exists (select 1 from jsonb_array_elements_text(p_value) x where x not in ('longhaul', 'general', 'pokemon', 'anime', 'games'));
  elsif p_key = 'secs' then ok := jsonb_typeof(p_value) = 'object';
    if ok then for k, v in select * from jsonb_each(p_value) loop
      if k not in ('longhaul', 'fathom') or jsonb_typeof(v) <> 'number' or v::text !~ '^[0-9]{1,3}$' or v::text::int not between 5 and 600 then raise exception 'Rounds can be 5 to 600 seconds.'; end if; end loop; end if;
  elsif p_key = 'powers' then ok := jsonb_typeof(p_value) = 'object' and not exists (select 1 from jsonb_each(p_value) x where jsonb_typeof(x.value) <> 'boolean'
      or x.key not in ('staff_type', 'staff_rename', 'owner_type', 'owner_ban', 'owner_edit', 'owner_erase', 'owner_logs', 'owner_roles'));
  elsif p_key = 'legal' then ok := (p_value #>> '{}') ~ '^[0-9-]{4,20}$';
  elsif p_key = 'reload' then ok := jsonb_typeof(p_value) = 'number';
  elsif p_key = 'theme' then ok := jsonb_typeof(p_value -> 'id') = 'string' and p_value ->> 'id' in ('', 'christmas', 'valentines', 'patricks', 'halloween', 'thanksgiving');
  end if;
  if not coalesce(ok, false) then raise exception 'That setting does not look right.'; end if;
  insert into public.settings (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  insert into public.mod_log (actor, action, detail) values (auth.uid(), 'changed the site', p_key || ': ' || left(p_value::text, 180));
end $$;

create or replace function public.boss_tweak(p_game text, p_prompt text, p_answer text, p_also text[], p_tier int, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare x text; names text[] := array(select btrim(y) from unnest(coalesce(p_also, '{}')) y where btrim(y) <> '');
begin
  perform public.boss_only();
  if btrim(coalesce(p_prompt, '')) = '' or btrim(coalesce(p_answer, '')) = '' then raise exception 'Fill in the prompt and the answer.'; end if;
  if char_length(p_prompt) > 200 or cardinality(names) > 12 then raise exception 'That is too long.'; end if;
  foreach x in array names || p_answer loop
    if char_length(x) > 120 or x ~ '[<>`=\\]' then raise exception 'Answers are 120 characters at most, with no < > = or backslash.'; end if; end loop;
  insert into public.tweaks (game, prompt, answer, also, tier, kind) values (p_game, p_prompt, btrim(p_answer), names, coalesce(p_tier, 0), p_kind)
  on conflict (game, prompt, answer) do update set also = excluded.also, tier = excluded.tier, kind = excluded.kind, at = now();
  insert into public.mod_log (actor, action, detail) values (auth.uid(), case when p_kind = 'add' then 'added an answer' else 'switched off an answer' end, left(p_game || ', ' || p_prompt || ': ' || p_answer, 200));
end $$;
create or replace function public.boss_untweak(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.boss_only();
  delete from public.tweaks where id = p_id;
end $$;

create or replace function public.boss_message(p_id uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare t text := btrim(coalesce(p_text, ''));
begin
  perform public.boss_only();
  if char_length(t) not between 1 and 600 then raise exception 'Write 1 to 600 characters.'; end if;
  insert into public.messages (user_id, body) values (p_id, t);
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'sent a message', left(t, 200));
  perform realtime.send('{}'::jsonb, 'status', 'play:' || p_id, true);
end $$;
create or replace function public.read_message(p_id bigint) returns void
language sql security definer set search_path = '' as $$ update public.messages set seen_at = now() where id = p_id and user_id = auth.uid(); $$;

-- logs people out. null means everybody but the boss
create or replace function public.boss_kick(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.boss_only();
  if p_id is null then delete from auth.sessions where user_id <> auth.uid(); else delete from auth.sessions where user_id = p_id; end if;
  insert into public.mod_log (actor, target, action) values (auth.uid(), p_id, case when p_id is null then 'logged everybody out' else 'logged them out' end);
  if p_id is not null then perform realtime.send('{}'::jsonb, 'status', 'play:' || p_id, true); end if;
end $$;

create or replace function public.boss_delete_user(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  perform public.must_outrank(p_id);
  perform public.boss_only();
  select name into who from public.profiles where id = p_id;
  insert into public.mod_log (actor, action, detail) values (auth.uid(), 'deleted an account', who);
  delete from auth.users where id = p_id;
end $$;

-- p_what: a game (all of its scores) or logs
create or replace function public.boss_wipe(p_what text) returns int
language plpgsql security definer set search_path = '' as $$
declare u uuid; n int := 0;
begin
  perform public.boss_only();
  if p_what = 'logs' then
    delete from public.events where true;
    get diagnostics n = row_count;
  elsif p_what in ('longhaul', 'general', 'pokemon', 'anime', 'games') then
    for u in select user_id from public.bests where game = p_what union select user_id from public.dailies where game = p_what loop
      perform public.admin_clear(u, p_what); n := n + 1;
    end loop;
  else raise exception 'Wipe what?'; end if;
  insert into public.mod_log (actor, action, detail) values (auth.uid(), 'wiped', p_what);
  return n;
end $$;

-- scores, bans, crew and settings. No emails, no IPs, no passwords
create or replace function public.boss_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.boss_only();
  return jsonb_build_object('made', now(),
    'profiles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'created_at', created_at)), '[]'::jsonb) from public.profiles),
    'bests', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.bests t), 'dailies', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.dailies t),
    'saves', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.saves t), 'bans', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.bans t),
    'staff', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.staff t), 'settings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.settings t),
    'tweaks', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.tweaks t), 'suggestions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.suggestions t));
end $$;

revoke execute on function public.new_user(), public.name_free(text), public.my_name(), public.post_score(text, int, int, date, int, int),
  public.leaderboard(text[], date), public.load_save(), public.put_save(jsonb), public.delete_account(),
  public.staff_rank(uuid), public.must_outrank(uuid), public.my_status(), public.admin_players(text, text, int), public.admin_player(uuid), public.owner_ban(uuid, text, int, text),
  public.admin_rename(uuid, text), public.admin_clear(uuid, text), public.admin_role(uuid, text), public.admin_log(),
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid), public.miss_report(int),
  public.note_flag(uuid, text, text, text), public.owner_over(uuid), public.live_ok(text, boolean), public.admin_type(uuid, text), public.admin_unflag(uuid), public.owner_joined(uuid, timestamptz), public.owner_best(uuid, text, int, int),
  public.owner_daily(uuid, text, date, int, int), public.owner_login_check(uuid), public.owner_login_done(uuid, text) from public, anon, authenticated;
grant execute on function public.name_free(text), public.leaderboard(text[], date) to anon, authenticated;
grant execute on function public.my_name(), public.post_score(text, int, int, date, int, int), public.load_save(), public.put_save(jsonb), public.delete_account() to authenticated;
grant execute on function public.my_status(), public.admin_players(text, text, int), public.admin_player(uuid), public.owner_ban(uuid, text, int, text),
  public.admin_rename(uuid, text), public.admin_clear(uuid, text), public.admin_role(uuid, text), public.admin_log(),
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid), public.live_ok(text, boolean), public.admin_type(uuid, text),
  public.admin_unflag(uuid), public.owner_joined(uuid, timestamptz), public.owner_best(uuid, text, int, int),
  public.owner_daily(uuid, text, date, int, int), public.owner_login_check(uuid), public.owner_login_done(uuid, text) to authenticated;
revoke execute on function public.log_login(), public.log_score(), public.log_visit(text, text), public.log_out(), public.log_answers(jsonb), public.owner_logs(text, text, timestamptz), public.send_suggestion(text, text), public.my_suggestions(),
  public.staff_suggestions(text, timestamptz), public.staff_ask_suggestion(bigint), public.owner_answer_suggestion(bigint, boolean), public.staff_ask_ban(uuid, text, text, int),
  public.staff_ban_requests(), public.owner_answer_ban(bigint, boolean), public.panel_counts() from public, anon, authenticated;
grant execute on function public.log_visit(text, text), public.log_out(), public.log_answers(jsonb), public.owner_logs(text, text, timestamptz), public.send_suggestion(text, text), public.my_suggestions(),
  public.staff_suggestions(text, timestamptz), public.staff_ask_suggestion(bigint), public.owner_answer_suggestion(bigint, boolean), public.staff_ask_ban(uuid, text, text, int),
  public.staff_ban_requests(), public.owner_answer_ban(bigint, boolean), public.panel_counts() to authenticated;
revoke execute on function public.email_mark(text), public.off_site(uuid), public.needs_verify(uuid), public.must_be_ok(), public.email_changed(), public.owner_unban(uuid), public.send_appeal(text), public.staff_appeals(text, timestamptz), public.owner_answer_appeal(bigint, boolean, text), public.agree(text), public.verify_me(),
  public.owner_verify(uuid, boolean), public.owner_verify_rule(boolean) from public, anon, authenticated;
grant execute on function public.owner_unban(uuid), public.send_appeal(text), public.staff_appeals(text, timestamptz), public.owner_answer_appeal(bigint, boolean, text), public.agree(text), public.verify_me(),
  public.owner_verify(uuid, boolean), public.owner_verify_rule(boolean) to authenticated;
revoke execute on function public.setting(text), public.shut(), public.power(text), public.boss_only(), public.site_info(), public.boss_room(), public.boss_set(text, jsonb), public.boss_tweak(text, text, text, text[], int, text), public.boss_untweak(bigint), public.boss_message(uuid, text), public.read_message(bigint),
  public.boss_kick(uuid), public.boss_delete_user(uuid), public.boss_wipe(text), public.boss_backup() from public, anon, authenticated;
grant execute on function public.boss_room(), public.boss_set(text, jsonb), public.boss_tweak(text, text, text, text[], int, text), public.boss_untweak(bigint), public.boss_message(uuid, text), public.read_message(bigint),
  public.boss_kick(uuid), public.boss_delete_user(uuid), public.boss_wipe(text), public.boss_backup() to authenticated;
grant execute on function public.site_info() to anon, authenticated;

-- who has and has not proven their email, for the VERIFY tab. Owners only, since it shows emails
create or replace function public.owner_emails(p_done boolean, p_search text, p_before timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare who text := lower(btrim(coalesce(p_search, '')));
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select p.id, p.name, u.email, p.created_at as at, v.at as verified_at, d.name as done, public.staff_rank(auth.uid()) > public.staff_rank(p.id) as can
    from public.profiles p join auth.users u on u.id = p.id
    left join public.verified v on v.user_id = p.id left join public.profiles d on d.id = v.done_by
    where (v.user_id is not null) = coalesce(p_done, false) and (p_before is null or p.created_at < p_before)
      and (who = '' or position(who in lower(p.name)) > 0 or position(who in lower(u.email)) > 0)
    order by p.created_at desc limit 51) t);
end $$;
revoke execute on function public.owner_emails(boolean, text, timestamptz) from public, anon, authenticated;
grant execute on function public.owner_emails(boolean, text, timestamptz) to authenticated;
-- has anybody ever verified with a code? Then the emails work
create or replace function public.owner_codes_work() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  return exists (select 1 from public.verified where done_by is null);
end $$;
revoke execute on function public.owner_codes_work() from public, anon, authenticated;
grant execute on function public.owner_codes_work() to authenticated;

-- ---------- beta applications ----------
create or replace function public.beta_apply(p_discord text, p_device text, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare tag text := btrim(coalesce(p_discord, '')); txt text := btrim(coalesce(p_why, '')); mail text;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if not public.needs_beta(auth.uid()) then raise exception 'You do not need to apply. Refresh the page.'; end if;
  if not exists (select 1 from public.verified where user_id = auth.uid()) then raise exception 'Verify your email first.'; end if;
  if public.off_site(auth.uid()) then raise exception 'This account is banned.'; end if;
  if char_length(tag) > 40 then raise exception 'That Discord name is too long.'; end if;
  if coalesce(p_device, '') not in ('phone', 'computer', 'both') then raise exception 'Pick what you will play on.'; end if;
  if char_length(txt) not between 20 and 600 then raise exception 'Write 20 to 600 characters about why you want in.'; end if;
  if exists (select 1 from public.applications where user_id = auth.uid()) then raise exception 'You already applied.'; end if;
  select lower(email) into mail from auth.users where id = auth.uid();
  insert into public.applications (email, discord, device, why, user_id) values (mail, tag, p_device, txt, auth.uid())
  on conflict (lower(email)) do update set discord = excluded.discord, device = excluded.device, why = excluded.why, user_id = excluded.user_id, status = 'open', reply = '', at = now()
    where public.applications.user_id is null;
end $$;

create or replace function public.owner_beta(p_show text, p_search text, p_before timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare who text := lower(btrim(coalesce(p_search, '')));
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.at desc), '[]'::jsonb) from (
    select a.id, a.email, a.discord, a.device, a.why, a.status, a.reply, a.at, a.user_id as player, p.name, d.name as done
    from public.applications a join public.profiles p on p.id = a.user_id left join public.profiles d on d.id = a.done_by
    where a.status = p_show and (p_before is null or a.at < p_before) and (who = '' or position(who in lower(a.email)) > 0 or position(who in lower(a.discord)) > 0 or position(who in lower(p.name)) > 0)
    order by a.at desc limit 51) t);
end $$;

create or replace function public.owner_answer_beta(p_id bigint, p_yes boolean, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.applications;
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  if p_yes is null or char_length(btrim(coalesce(p_reply, ''))) > 300 then raise exception 'Replies are 300 characters at most.'; end if;
  select * into a from public.applications where id = p_id and user_id is not null for update;
  if not found then raise exception 'That application is gone.'; end if;
  update public.applications set status = case when p_yes then 'accepted' else 'declined' end, reply = case when p_yes then '' else btrim(coalesce(p_reply, '')) end, done_by = auth.uid(), done_at = now() where id = p_id;
  insert into public.mod_log (actor, target, action) values (auth.uid(), a.user_id, case when p_yes then 'accepted the beta application' else 'declined the beta application' end);
  perform realtime.send('{}'::jsonb, 'status', 'play:' || a.user_id, true);
end $$;

-- the release button. A version unlocks everybody, null goes back to applications for accounts made from then on
create or replace function public.boss_release(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := btrim(coalesce(p_version, ''));
begin
  perform public.boss_only();
  if p_version is null then
    if public.beta_on() then raise exception 'It is already in beta.'; end if;
    insert into public.settings (key, value) values ('beta', jsonb_build_object('on', true, 'since', now()))
      on conflict (key) do update set value = public.settings.value || jsonb_build_object('on', true, 'since', now());
  else
    if v !~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,19}$' then raise exception 'Type a version like 1.0. Letters, numbers, dots and dashes, 20 at most.'; end if;
    insert into public.settings (key, value) values ('beta', jsonb_build_object('on', false, 'version', v, 'at', now())) on conflict (key) do update set value = excluded.value;
  end if;
  insert into public.mod_log (actor, action, detail) values (auth.uid(), case when p_version is null then 'went back to beta' else 'released the site' end, v);
end $$;
revoke execute on function public.beta_on(), public.needs_beta(uuid), public.beta_apply(text, text, text), public.owner_beta(text, text, timestamptz),
  public.owner_answer_beta(bigint, boolean, text), public.boss_release(text) from public, anon, authenticated;
grant execute on function public.beta_apply(text, text, text), public.owner_beta(text, text, timestamptz), public.owner_answer_beta(bigint, boolean, text), public.boss_release(text) to authenticated;
-- only the number people see. Does not open or close sign ups
create or replace function public.boss_version(p_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := btrim(coalesce(p_version, ''));
begin
  perform public.boss_only();
  if v !~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{0,19}$' then raise exception 'Type a version like 1.0. Letters, numbers, dots and dashes, 20 at most.'; end if;
  insert into public.settings (key, value) values ('beta', jsonb_build_object('on', false, 'version', v))
    on conflict (key) do update set value = public.settings.value || jsonb_build_object('version', v);
  insert into public.mod_log (actor, action, detail) values (auth.uid(), 'changed the version', v);
end $$;
revoke execute on function public.boss_version(text) from public, anon, authenticated;
grant execute on function public.boss_version(text) to authenticated;
-- ---------- patch notes changed from the control room ----------
-- The notes that came with the site are in api/_notes.js. A row here with the same id replaces one, hidden takes it away, a new id adds one.
create table if not exists public.patch_edits (
  id text primary key check (id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z0-9]{0,12}$'),
  date text not null default '',
  list jsonb not null default '{}',
  hidden boolean not null default false,
  at timestamptz not null default now()
);
alter table public.patch_edits enable row level security;
revoke all on public.patch_edits from anon, authenticated;

create or replace function public.patch_notes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(case when hidden then jsonb_build_object('id', id, 'hidden', true) else jsonb_build_object('id', id, 'date', date, 'list', list) end order by id desc), '[]'::jsonb) from public.patch_edits;
$$;

-- null makes a new one. Ids start with the day, so sorting by id puts the newest first
create or replace function public.boss_note(p_id text, p_date text, p_list jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare i text := coalesce(p_id, to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD"x"HH24MISS')); t text := btrim(coalesce(p_date, ''));
begin
  perform public.boss_only();
  if i !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z0-9]{0,12}$' then raise exception 'Those notes do not exist.'; end if;
  if char_length(t) not between 1 and 80 then raise exception 'The title can be 1 to 80 characters.'; end if;
  if p_list is null or jsonb_typeof(p_list) <> 'object' or p_list = '{}'::jsonb then raise exception 'Write at least one line.'; end if;
  if octet_length(p_list::text) > 12000 then raise exception 'That is too long.'; end if;
  if exists (select 1 from jsonb_each(p_list) x where x.key not in ('NEW', 'BETTER', 'FIXED', 'GOOD TO KNOW') or jsonb_typeof(x.value) <> 'array') then raise exception 'That does not look right.'; end if;
  if exists (select 1 from jsonb_each(p_list) x, jsonb_array_elements(x.value) y where jsonb_typeof(y.value) <> 'string' or char_length(y.value #>> '{}') not between 1 and 500) then raise exception 'A line can be 500 characters at most.'; end if;
  insert into public.patch_edits (id, date, list) values (i, t, p_list) on conflict (id) do update set date = excluded.date, list = excluded.list, hidden = false, at = now();
  insert into public.mod_log (actor, action, detail) values (auth.uid(), case when p_id is null then 'posted patch notes' else 'changed patch notes' end, t);
  return i;
end $$;

create or replace function public.boss_unnote(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.boss_only();
  insert into public.patch_edits (id, hidden) values (p_id, true) on conflict (id) do update set hidden = true, at = now();
  insert into public.mod_log (actor, action, detail) values (auth.uid(), 'took down patch notes', p_id);
end $$;
revoke execute on function public.patch_notes(), public.boss_note(text, text, jsonb), public.boss_unnote(text) from public, anon, authenticated;
grant execute on function public.patch_notes() to anon, authenticated;
grant execute on function public.boss_note(text, text, jsonb), public.boss_unnote(text) to authenticated;
-- starts in beta. Does nothing if you already released
insert into public.settings (key, value) values ('beta', jsonb_build_object('on', true, 'since', now())) on conflict do nothing;

-- ---------- bypass list ----------
create or replace function public.boss_bypass(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.boss_only();
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'That player does not exist.'; end if;
  if p_on then
    insert into public.bypass (user_id, added_by) values (p_id, auth.uid()) on conflict do nothing;
    delete from public.flags where user_id = p_id;
  else
    delete from public.bypass where user_id = p_id;
  end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, case when p_on then 'added to bypass' else 'removed from bypass' end, '');
end $$;

create or replace function public.boss_bypass_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.boss_only();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'role', s.role, 'at', b.at) order by lower(p.name)), '[]'::jsonb)
    from public.bypass b join public.profiles p on p.id = b.user_id left join public.staff s on s.user_id = b.user_id);
end $$;
revoke execute on function public.boss_bypass(uuid, boolean), public.boss_bypass_list() from public, anon, authenticated;
grant execute on function public.boss_bypass(uuid, boolean), public.boss_bypass_list() to authenticated;
