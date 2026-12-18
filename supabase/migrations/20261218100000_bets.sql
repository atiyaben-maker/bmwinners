-- BM Winners – shared bets ledger (18.12.2026, decision: one shared pool for both owners)
-- A bet is one ticket: a Winner 16 form (its columns), a Winner Line parlay (its legs) or a manual/live bet.

create table if not exists public.bets (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  created_by_email text,
  kind text not null check (kind in ('w16', 'line', 'manual')),
  placed_on date not null default (now() at time zone 'Asia/Jerusalem')::date,
  round_id bigint references public.rounds (id) on delete set null,
  details text not null default '',
  stake numeric not null check (stake >= 0),
  odds numeric check (odds is null or odds >= 1),
  -- Winner 16: the columns actually played, e.g. ["1X2…16 marks", …]
  columns jsonb,
  hits smallint check (hits between 0 and 16),
  legs smallint,
  legs_hit smallint,
  payout numeric check (payout is null or payout >= 0),
  payout_source text check (payout_source in ('auto', 'manual')),
  status text not null default 'open' check (status in ('open', 'won', 'lost', 'void')),
  settled_at timestamptz,
  notes text
);
create index if not exists bets_placed on public.bets (placed_on desc, id desc);
create index if not exists bets_round on public.bets (round_id);

create table if not exists public.bet_legs (
  bet_id bigint not null references public.bets (id) on delete cascade,
  idx smallint not null,
  round_id bigint references public.rounds (id) on delete set null,
  row_no smallint check (row_no between 1 and 16),
  br_id text,
  label text not null,
  pick public.outcome not null,
  odds numeric check (odds is null or odds >= 1),
  result public.outcome,
  primary key (bet_id, idx)
);

alter table public.bets enable row level security;
alter table public.bet_legs enable row level security;
revoke all on table public.bets, public.bet_legs from anon;
drop policy if exists owner_all on public.bets;
create policy owner_all on public.bets for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
drop policy if exists owner_all on public.bet_legs;
create policy owner_all on public.bet_legs for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));
grant select, insert, update, delete on table public.bets, public.bet_legs to authenticated;
grant all on table public.bets, public.bet_legs to service_role;
