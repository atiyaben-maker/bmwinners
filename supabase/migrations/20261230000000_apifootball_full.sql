-- Full API-Football import: fixtures with match details, standings, and squad refresh stamps.
create table if not exists public.af_fixtures (
  id integer primary key,
  league_id integer not null,
  season integer not null,
  kickoff_at timestamptz,
  status text not null,
  home_id integer not null,
  away_id integer not null,
  home_name text not null,
  away_name text not null,
  home_goals integer,
  away_goals integer,
  details jsonb,               -- events, lineups, statistics, player stats (finished matches)
  details_at timestamptz
);
create index if not exists af_fixtures_league on public.af_fixtures (league_id, season, kickoff_at desc);
create table if not exists public.af_standings (
  league_id integer not null,
  season integer not null,
  rows jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (league_id, season)
);
do $$
declare t text;
begin
  foreach t in array array['af_fixtures', 'af_standings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('drop policy if exists owner_read on public.%I', t);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select public.is_owner()))', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;
