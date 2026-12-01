-- BM Winners – API role grants (1.12.2026)
-- Newer Supabase projects no longer grant SELECT/INSERT/UPDATE/DELETE on public tables
-- to the API roles by default. Without these grants every page fails with
-- "permission denied for table …". RLS (is_owner) still decides which rows a user can touch.
do $$
declare t text;
begin
  foreach t in array array[
    'leagues','clubs','people','fact_sources','memberships','availability','fan_metrics',
    'rounds','round_matches','prize_tiers','rule_sets','predictions','spiritual_components','column_sets',
    'bankers','params','param_history','sources','round_metrics','decisions','plan_docs'
  ] loop
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end $$;

-- change_log is append-only
grant select, insert on table public.change_log to authenticated;
-- each user may only read their own owner row (policy owner_self_read)
grant select on table public.app_owner to authenticated;

grant usage, select on all sequences in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Adding another allowed user (besides the first owner, who claims ownership on first sign-in):
--   insert into public.app_owner (user_id)
--   select id from auth.users where lower(email) = '<email>' on conflict do nothing;
