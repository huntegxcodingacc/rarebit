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

-- Nobody can touch the tables directly. The site only uses the functions below.
alter table public.profiles enable row level security;
alter table public.bests enable row level security;
alter table public.dailies enable row level security;
alter table public.saves enable row level security;
revoke all on public.profiles, public.bests, public.dailies, public.saves from anon, authenticated;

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
  top := case when p_game in ('general', 'pokemon', 'anime', 'games') then 1000 when p_game = 'longhaul' then 400 end;
  if top is null then raise exception 'unknown game'; end if;

  if p_best > 0 then
    if p_answers not between 1 and 100000 or p_best > p_answers::bigint * top or p_best % 5 <> 0 then raise exception 'bad score'; end if;
    insert into public.bests as b (user_id, game, best, answers) values (uid, p_game, p_best, p_answers)
    on conflict (user_id, game) do update set best = excluded.best, answers = excluded.answers, updated_at = now()
    where excluded.best > b.best;
  end if;

  -- one day either side covers every time zone; older days are ignored
  if p_day between current_date - 1 and current_date + 1 then
    if p_count not between 0 and 7 or p_score < 0 or p_score > p_count * top or p_score % 5 <> 0 then raise exception 'bad score'; end if;
    insert into public.dailies (user_id, game, day, score, answers) values (uid, p_game, p_day, p_score, p_count)
    on conflict do nothing;
  end if;
end $$;

-- top 50 of each board, plus the caller's own row
create or replace function public.leaderboard(p_games text[], p_day date)
returns table (user_id uuid, game text, name text, best int, cars int, day date, dworth int, dcars int)
language sql stable security definer set search_path = '' as $$
  with g as (select unnest(p_games) as game),
  who as (
    select g.game, t.user_id from g cross join lateral (select b.user_id from public.bests b where b.game = g.game order by b.best desc limit 50) t
    union
    select g.game, t.user_id from g cross join lateral (select d.user_id from public.dailies d where d.game = g.game and d.day = p_day order by d.score desc limit 50) t
    union
    select g.game, auth.uid() from g where auth.uid() is not null
  )
  select w.user_id, w.game, p.name, coalesce(b.best, 0), coalesce(b.answers, 0), d.day, coalesce(d.score, 0), coalesce(d.answers, 0)
  from who w
  join public.profiles p on p.id = w.user_id
  left join public.bests b on b.user_id = w.user_id and b.game = w.game
  left join public.dailies d on d.user_id = w.user_id and d.game = w.game and d.day = p_day
  where b.best is not null or d.score is not null;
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

revoke execute on function public.new_user(), public.name_free(text), public.my_name(), public.post_score(text, int, int, date, int, int),
  public.leaderboard(text[], date), public.load_save(), public.put_save(jsonb), public.delete_account() from public, anon, authenticated;
grant execute on function public.name_free(text), public.leaderboard(text[], date) to anon, authenticated;
grant execute on function public.my_name(), public.post_score(text, int, int, date, int, int), public.load_save(), public.put_save(jsonb), public.delete_account() to authenticated;
