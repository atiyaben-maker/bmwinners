-- Compact "who played how long" per finished match: [[team_id, player_id, minutes], ...].
alter table public.af_fixtures add column if not exists minutes jsonb;
update public.af_fixtures f set minutes = (
  select jsonb_agg(jsonb_build_array((t->'team'->>'id')::int, (p->'player'->>'id')::int, coalesce((p->'statistics'->0->'games'->>'minutes')::int, 0)))
  from jsonb_array_elements(f.details->'players') t, jsonb_array_elements(t->'players') p
  where (p->'player'->>'id') is not null
) where f.details is not null and jsonb_typeof(f.details->'players') = 'array';
