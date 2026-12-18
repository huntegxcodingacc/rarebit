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

-- who runs the site. owner: everything, including picking admins. admin: moderates players.
create table if not exists public.staff (
  user_id uuid primary key references public.profiles on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  added_at timestamptz not null default now()
);

-- banned players can still play, but cannot post scores and do not show on the leaderboard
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
revoke all on public.profiles, public.bests, public.dailies, public.saves, public.staff, public.bans, public.voids, public.mod_log, public.lives, public.flags from anon, authenticated;

-- every new account gets a profile with the username it signed up with
create or replace function public.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- someone who never confirmed their email does not get to sit on a username for more than a day
  update public.profiles p set name = 'unverified-' || left(p.id::text, 8)
  where lower(p.name) = lower(btrim(new.raw_user_meta_data->>'name'))
    and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at is null and u.created_at < now() - interval '1 day');
  insert into public.profiles (id, name)
  values (new.id, left(btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'name', ''), '\s+', ' ', 'g')), 24));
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
  insert into public.flags as f (user_id, game, why, detail) values (p_id, left(p_game, 20), p_why, left(p_detail, 200))
  on conflict (user_id, game, why) do update set detail = excluded.detail, times = f.times + 1, at = now();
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
  if exists (select 1 from public.bans where user_id = uid) then raise exception 'You are banned from the leaderboard.'; end if;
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
    select g.game, t.user_id from g cross join lateral (select b.user_id from public.bests b where b.game = g.game and not exists (select 1 from public.bans x where x.user_id = b.user_id) order by b.best desc limit 50) t
    union
    select g.game, t.user_id from g cross join lateral (select d.user_id from public.dailies d where d.game = g.game and d.day = p_day and not exists (select 1 from public.bans x where x.user_id = d.user_id) order by d.score desc limit 50) t
    union
    select g.game, auth.uid() from g where auth.uid() is not null
  )
  select w.user_id, w.game, p.name, coalesce(b.best, 0), coalesce(b.answers, 0), d.day, coalesce(d.score, 0), coalesce(d.answers, 0)
  from who w
  join public.profiles p on p.id = w.user_id
  left join public.bests b on b.user_id = w.user_id and b.game = w.game
  left join public.dailies d on d.user_id = w.user_id and d.game = w.game and d.day = p_day
  where (b.best is not null or d.score is not null) and not exists (select 1 from public.bans x where x.user_id = w.user_id);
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
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

-- ---------- staff ----------
-- Every function below checks the caller's role here in the database. Hiding a button on the site is not protection.
create or replace function public.staff_rank(p_id uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case role when 'owner' then 2 else 1 end from public.staff where user_id = p_id), 0);
$$;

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
  select jsonb_build_object('name', p.name, 'role', s.role, 'banned', b.user_id is not null, 'reason', b.reason)
  from public.profiles p left join public.staff s on s.user_id = p.id left join public.bans b on b.user_id = p.id
  where p.id = auth.uid();
$$;

-- p_show: all, banned, flagged or staff
create or replace function public.admin_players(p_search text, p_show text, p_skip int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.seen desc, t.id), '[]'::jsonb) from (
    select p.id, p.name, s.role, b.user_id is not null as banned, exists (select 1 from public.flags f where f.user_id = p.id) as flagged, coalesce(v.updated_at, p.created_at) as seen
    from public.profiles p
    left join public.staff s on s.user_id = p.id
    left join public.bans b on b.user_id = p.id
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
    'banned', b.user_id is not null, 'reason', b.reason, 'can', public.staff_rank(auth.uid()) > public.staff_rank(p.id),
    'own', public.staff_rank(auth.uid()) = 2 and (p.id = auth.uid() or public.staff_rank(p.id) < 2),
    'email', case when public.staff_rank(auth.uid()) = 2 then (select u.email from auth.users u where u.id = p.id) end,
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
  ) from public.profiles p left join public.staff s on s.user_id = p.id left join public.bans b on b.user_id = p.id where p.id = p_id);
end $$;

create or replace function public.put_live(p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not logged in'; end if;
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
    select p.id, p.name, s.role, b.user_id is not null as banned, l.data -> 'g' as game, l.data -> 'm' as mode
    from public.lives l join public.profiles p on p.id = l.user_id
    left join public.staff s on s.user_id = p.id left join public.bans b on b.user_id = p.id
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

create or replace function public.admin_ban(p_id uuid, p_on boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.must_outrank(p_id);
  if p_on then
    insert into public.bans (user_id, reason) values (p_id, left(btrim(coalesce(p_reason, '')), 200))
    on conflict (user_id) do update set reason = excluded.reason;
  else
    delete from public.bans where user_id = p_id;
  end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, case when p_on then 'banned' else 'unbanned' end, left(btrim(coalesce(p_reason, '')), 200));
end $$;

create or replace function public.admin_rename(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare old text; fresh text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not (p_id = auth.uid() and public.staff_rank(p_id) = 2) then perform public.must_outrank(p_id); end if;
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
  perform public.must_outrank(p_id);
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

-- owners only. Owners cannot demote each other here; that takes the SQL Editor
create or replace function public.admin_role(p_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  perform public.must_outrank(p_id);
  if p_role is null then
    delete from public.staff where user_id = p_id;
  elsif p_role in ('owner', 'admin') then
    if exists (select 1 from public.bans where user_id = p_id) then raise exception 'Unban them first.'; end if;
    insert into public.staff (user_id, role) values (p_id, p_role) on conflict (user_id) do update set role = excluded.role;
  else raise exception 'unknown role'; end if;
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'role', coalesce(p_role, 'removed'));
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
  if not (p_id = auth.uid() and public.staff_rank(p_id) = 2) then perform public.must_outrank(p_id); end if;
  if t = '' then raise exception 'Type something first.'; end if;
  if not exists (select 1 from public.lives where user_id = p_id and at > now() - interval '45 seconds') then raise exception 'They are not playing right now.'; end if;
  perform realtime.send(jsonb_build_object('text', t, 'by', (select name from public.profiles where id = auth.uid())), 'type', 'play:' || p_id, true);
  insert into public.mod_log (actor, target, action, detail) values (auth.uid(), p_id, 'typed for', t);
end $$;

-- ---------- owner edits. Own account, admins and players, never another owner ----------
create or replace function public.owner_over(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 2 then raise exception 'Owners only.'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'That player does not exist.'; end if;
  if p_id <> auth.uid() and public.staff_rank(p_id) = 2 then raise exception 'You cannot edit another owner.'; end if;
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

revoke execute on function public.new_user(), public.name_free(text), public.my_name(), public.post_score(text, int, int, date, int, int),
  public.leaderboard(text[], date), public.load_save(), public.put_save(jsonb), public.delete_account(),
  public.staff_rank(uuid), public.must_outrank(uuid), public.my_status(), public.admin_players(text, text, int), public.admin_player(uuid), public.admin_ban(uuid, boolean, text),
  public.admin_rename(uuid, text), public.admin_clear(uuid, text), public.admin_role(uuid, text), public.admin_log(),
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid), public.miss_report(int),
  public.note_flag(uuid, text, text, text), public.owner_over(uuid), public.live_ok(text, boolean), public.admin_type(uuid, text), public.admin_unflag(uuid), public.owner_joined(uuid, timestamptz), public.owner_best(uuid, text, int, int),
  public.owner_daily(uuid, text, date, int, int), public.owner_login_check(uuid), public.owner_login_done(uuid, text) from public, anon, authenticated;
grant execute on function public.name_free(text), public.leaderboard(text[], date) to anon, authenticated;
grant execute on function public.my_name(), public.post_score(text, int, int, date, int, int), public.load_save(), public.put_save(jsonb), public.delete_account() to authenticated;
grant execute on function public.my_status(), public.admin_players(text, text, int), public.admin_player(uuid), public.admin_ban(uuid, boolean, text),
  public.admin_rename(uuid, text), public.admin_clear(uuid, text), public.admin_role(uuid, text), public.admin_log(),
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid), public.live_ok(text, boolean), public.admin_type(uuid, text),
  public.admin_unflag(uuid), public.owner_joined(uuid, timestamptz), public.owner_best(uuid, text, int, int),
  public.owner_daily(uuid, text, date, int, int), public.owner_login_check(uuid), public.owner_login_done(uuid, text) to authenticated;
