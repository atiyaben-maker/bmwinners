-- BM Winners – data pipeline v1 (18.12.2026)
-- Prediction status / quality / version / inputs, Winner odds snapshots, event log.

alter table public.round_matches add column if not exists br_id text;              -- BetRadar id from winner.co.il
alter table public.round_matches add column if not exists kickoff_precision text not null default 'exact'
  check (kickoff_precision in ('exact', 'date', 'estimated'));

alter table public.predictions add column if not exists status text
  check (status in ('ready', 'low_confidence', 'insufficient_data', 'unresolved_fixture', 'source_conflict'));
alter table public.predictions add column if not exists data_quality numeric check (data_quality between 0 and 1);
alter table public.predictions add column if not exists model_version text;
alter table public.predictions add column if not exists features jsonb;
create index if not exists predictions_round_created on public.predictions (round_id, created_at desc);

-- Winner Line 1X2 prices as seen at a moment in time (one row per market per snapshot)
create table if not exists public.odds_snapshots (
  id bigint generated always as identity primary key,
  collected_at timestamptz not null default now(),
  source text not null default 'winner_line',
  br_id text not null,
  league_label text,
  home text,
  away text,
  kickoff_at timestamptz,
  price_1 numeric not null check (price_1 > 1),
  price_x numeric not null check (price_x > 1),
  price_2 numeric not null check (price_2 > 1)
);
create index if not exists odds_snapshots_br on public.odds_snapshots (br_id, collected_at desc);

-- pipeline log: runs, unresolved names, source failures, guard blocks
create table if not exists public.system_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  level text not null check (level in ('info', 'warn', 'error')),
  message text not null,
  data jsonb
);
create index if not exists system_events_at on public.system_events (at desc);

alter table public.odds_snapshots enable row level security;
alter table public.system_events enable row level security;
revoke all on table public.odds_snapshots from anon;
revoke all on table public.system_events from anon;
drop policy if exists owner_read on public.odds_snapshots;
create policy owner_read on public.odds_snapshots for select to authenticated using ((select public.is_owner()));
drop policy if exists owner_read on public.system_events;
create policy owner_read on public.system_events for select to authenticated using ((select public.is_owner()));
grant select on table public.odds_snapshots, public.system_events to authenticated;
grant all on table public.odds_snapshots, public.system_events to service_role;
