-- Raw API-Football imports, kept apart from the curated clubs/people tables. Empty until a paid plan.
create table if not exists public.af_teams (
  id integer primary key,
  name text not null,
  league_id integer not null,
  season integer not null,
  squad_at timestamptz
);
create table if not exists public.af_players (
  team_id integer not null references public.af_teams (id) on delete cascade,
  player_id integer not null,
  name text not null,
  age integer,
  number integer,
  position text,
  primary key (team_id, player_id)
);
create table if not exists public.af_injuries (
  player_id integer not null,
  team_id integer not null,
  day date not null,
  player_name text not null,
  team_name text not null,
  type text,
  reason text,
  primary key (player_id, team_id, day)
);
do $$
declare t text;
begin
  foreach t in array array['af_teams', 'af_players', 'af_injuries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('drop policy if exists owner_read on public.%I', t);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select public.is_owner()))', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;
