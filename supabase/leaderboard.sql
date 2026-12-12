-- Scary Villa leaderboard. Run this once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Everything it creates is prefixed haunted_mansion_, so it can share a project with other apps and touches nothing else.
-- Safe to run again (it replaces the functions and keeps the scores).
--
-- The table is locked: nobody can read or write it directly with the public (anon) key.
-- The game only talks to two functions, which check every score before saving it.

create table if not exists public.haunted_mansion_scores (
  id         bigint generated always as identity primary key,
  player     uuid        not null,                       -- a random id the game keeps on the device
  name       text        not null check (char_length(name) between 2 and 16),
  ms         integer     not null check (ms between 60000 and 10800000),   -- 1 minute .. 3 hours
  seen       smallint    not null default 0 check (seen between 0 and 999), -- times she spotted you
  mode       text        not null check (mode in ('daily', 'endless')),
  day        date        not null,                       -- UTC day of the run (the daily seed)
  version    text,
  created_at timestamptz not null default now()
);
create index if not exists haunted_mansion_scores_board  on public.haunted_mansion_scores (mode, day, ms);
create index if not exists haunted_mansion_scores_player on public.haunted_mansion_scores (player, created_at);

alter table public.haunted_mansion_scores enable row level security;   -- no policies: only the functions below can touch it
revoke all on public.haunted_mansion_scores from anon, authenticated;

-- Save a finished run. Returns { "rank": n } on that board (daily: today's; endless: all time).
create or replace function public.haunted_mansion_submit_score(p_player uuid, p_name text, p_ms integer, p_seen integer, p_mode text, p_day date, p_version text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_rank  integer;
begin
  p_name := left(regexp_replace(btrim(coalesce(p_name, '')), '[^A-Za-z0-9 _.\-]', '', 'g'), 16);
  if char_length(p_name) < 2 then raise exception 'name must be 2-16 letters or digits'; end if;
  if p_ms is null or p_ms < 60000 or p_ms > 10800000 then raise exception 'impossible time'; end if;
  if p_mode not in ('daily', 'endless') then raise exception 'bad mode'; end if;
  if p_day is null or p_day < v_today - 1 or p_day > v_today then raise exception 'that day is over'; end if;
  -- one run a minute per device: a real escape takes longer than that anyway
  if exists (select 1 from haunted_mansion_scores where player = p_player and created_at > now() - interval '60 seconds') then
    raise exception 'too many scores, wait a minute';
  end if;
  insert into haunted_mansion_scores (player, name, ms, seen, mode, day, version)
  values (p_player, p_name, p_ms, least(greatest(coalesce(p_seen, 0), 0), 999), p_mode, p_day, left(p_version, 20));
  select count(*) + 1 into v_rank from (
    select distinct on (player) player, ms from haunted_mansion_scores
    where mode = p_mode and (p_mode <> 'daily' or day = p_day)
    order by player, ms
  ) best where best.ms < p_ms;
  return json_build_object('rank', v_rank);
end $$;

-- The board: each player's best run, fastest first. p_day = null means all time.
create or replace function public.haunted_mansion_top_scores(p_mode text, p_day date, p_player uuid, p_limit integer default 20)
returns table (rank bigint, name text, ms integer, seen smallint, me boolean)
language sql stable security definer set search_path = public as $$
  with best as (
    select distinct on (player) player, name, ms, seen from haunted_mansion_scores
    where mode = p_mode and (p_day is null or day = p_day)
    order by player, ms, created_at
  )
  select rank() over (order by ms), name, ms, seen, player = p_player
  from best order by ms limit least(greatest(p_limit, 1), 100);
$$;

revoke all on function public.haunted_mansion_submit_score(uuid, text, integer, integer, text, date, text) from public;
revoke all on function public.haunted_mansion_top_scores(text, date, uuid, integer) from public;
grant execute on function public.haunted_mansion_submit_score(uuid, text, integer, integer, text, date, text) to anon, authenticated;
grant execute on function public.haunted_mansion_top_scores(text, date, uuid, integer) to anon, authenticated;
