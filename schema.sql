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
revoke all on public.profiles, public.bests, public.dailies, public.saves, public.staff, public.bans, public.voids, public.mod_log, public.lives from anon, authenticated;

-- every new account gets a profile with the username it signed up with
create or replace function public.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'name', ''), '\s+', ' ', 'g')), 24));
  return new;
end $$;
drop trigger if exists on_new_user on auth.users;
create trigger on_new_user after insert on auth.users for each row execute function public.new_user();

create or replace function public.name_free(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(name) = lower(btrim(p_name)));
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select name from public.profiles where id = auth.uid();
$$;

create or replace function public.post_score(p_game text, p_best int, p_answers int, p_day date, p_score int, p_count int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  top int; -- most one answer can be worth
begin
  if uid is null then raise exception 'not logged in'; end if;
  if exists (select 1 from public.bans where user_id = uid) then raise exception 'You are banned from the leaderboard.'; end if;
  top := case when p_game in ('general', 'pokemon', 'anime', 'games') then 1000 when p_game = 'longhaul' then 400 end;
  if top is null then raise exception 'unknown game'; end if;

  if p_best > 0 then
    if p_answers not between 1 and 100000 or p_best > p_answers::bigint * top or p_best % 5 <> 0 then raise exception 'bad score'; end if;
    if not exists (select 1 from public.voids v where v.user_id = uid and v.game = p_game and v.day is null and v.score = p_best) then
      insert into public.bests as b (user_id, game, best, answers) values (uid, p_game, p_best, p_answers)
      on conflict (user_id, game) do update set best = excluded.best, answers = excluded.answers, updated_at = now()
      where excluded.best > b.best;
    end if;
  end if;

  -- one day either side covers every time zone; older days are ignored
  if p_day between current_date - 1 and current_date + 1 then
    if p_count not between 0 and 7 or p_score < 0 or p_score > p_count * top or p_score % 5 <> 0 then raise exception 'bad score'; end if;
    if not exists (select 1 from public.voids v where v.user_id = uid and v.game = p_game and v.day = p_day) then
      insert into public.dailies (user_id, game, day, score, answers) values (uid, p_game, p_day, p_score, p_count)
      on conflict do nothing;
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

-- p_show: all, banned or staff
create or replace function public.admin_players(p_search text, p_show text, p_skip int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.staff_rank(auth.uid()) < 1 then raise exception 'Staff only.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) order by t.seen desc, t.id), '[]'::jsonb) from (
    select p.id, p.name, s.role, b.user_id is not null as banned, coalesce(v.updated_at, p.created_at) as seen
    from public.profiles p
    left join public.staff s on s.user_id = p.id
    left join public.bans b on b.user_id = p.id
    left join public.saves v on v.user_id = p.id
    where position(lower(btrim(coalesce(p_search, ''))) in lower(p.name)) > 0
      and case p_show when 'banned' then b.user_id is not null when 'staff' then s.user_id is not null else true end
    order by 5 desc, p.id limit 51 offset greatest(coalesce(p_skip, 0), 0)) t);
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
  insert into public.lives (user_id, data, at) values (auth.uid(), p_data, clock_timestamp())
  on conflict (user_id) do update set data = excluded.data, at = excluded.at;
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
  perform public.must_outrank(p_id);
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
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid), public.miss_report(int) from public, anon, authenticated;
grant execute on function public.name_free(text), public.leaderboard(text[], date) to anon, authenticated;
grant execute on function public.my_name(), public.post_score(text, int, int, date, int, int), public.load_save(), public.put_save(jsonb), public.delete_account() to authenticated;
grant execute on function public.my_status(), public.admin_players(text, text, int), public.admin_player(uuid), public.admin_ban(uuid, boolean, text),
  public.admin_rename(uuid, text), public.admin_clear(uuid, text), public.admin_role(uuid, text), public.admin_log(),
  public.put_live(jsonb), public.admin_live(), public.admin_watch(uuid) to authenticated;
