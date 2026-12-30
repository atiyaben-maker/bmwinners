import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FINISHED } from '@/server/apifootball/plan';
import { IL_TO_AF, FD_TO_AF } from '@/server/engine/af-names';
import { historyStats } from '@/server/engine/history';
import { englishName, LEAGUES } from '@/server/engine/leagues';

// Read-only tools for the chat. They run with the signed-in user's session, so row level security applies.

const str = (description: string) => ({ type: 'string', description });
const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []) => ({
  name,
  description,
  input_schema: { type: 'object', properties, required },
});

export const TOOLS = [
  tool('current_round', 'The latest Winner 16 form: 16 matches with probabilities (market, goal model, combined), data quality, reported absences and official results.'),
  tool('team_report', 'A team: league table row, recent results, upcoming matches, current injuries and squad (API-Football, updated 4 times a day).', { team: str('Team name in Hebrew as on the form, or in English') }, ['team']),
  tool('match_details', 'Events, line-ups and statistics of one finished match, by the fixture id that team_report returns.', { fixture_id: { type: 'integer' } }, ['fixture_id']),
  tool('winner16_history', 'Statistics of past Winner 16 rounds: 1/X/2 shares, draws per round, winners per prize tier.'),
  tool('model_backtest', 'The latest back-test of the goal model and of the absence adjustment (RPS, lower is better).'),
];

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function findTeam(db: SupabaseClient, name: string) {
  const clean = name.trim();
  let id: number | undefined = IL_TO_AF[clean];
  for (const l of LEAGUES) if (!id && l.fd) id = FD_TO_AF[englishName(l.fd, clean) ?? ''];
  id ??= FD_TO_AF[clean];
  const q = db.from('af_teams').select('id,name,league_id,season').order('season', { ascending: false }).limit(5);
  const { data } = id ? await q.eq('id', id) : await q.ilike('name', `%${clean.replace(/[%_]/g, '')}%`);
  return data ?? [];
}

export async function runTool(db: SupabaseClient, name: string, input: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'current_round': {
      const { data: rounds } = await db.from('rounds').select('id,draw_date,closing_at,status').not('closing_at', 'is', null).order('id', { ascending: false }).limit(1);
      const round = rounds?.[0];
      if (!round) return { error: 'no form has been imported yet' };
      const [{ data: matches }, { data: preds }] = await Promise.all([
        db.from('round_matches').select('row_no,form_home,form_away,league_label,kickoff_at,result,score_home,score_away').eq('round_id', round.id).order('row_no'),
        db.from('predictions').select('row_no,layer,p1,px,p2,status,data_quality,features,created_at').eq('round_id', round.id).in('layer', ['market', 'model', 'combined']).order('created_at', { ascending: false }),
      ]);
      return {
        round,
        matches: (matches ?? []).map((m) => {
          const mine = (preds ?? []).filter((p) => p.row_no === m.row_no);
          const layer = (l: string) => {
            const p = mine.find((x) => x.layer === l);
            return p ? [Number(p.p1), Number(p.px), Number(p.p2)] : null;
          };
          const c = mine.find((x) => x.layer === 'combined');
          return { ...m, market: layer('market'), model: layer('model'), combined: layer('combined'), status: c?.status, data_quality: c?.data_quality, absences: c?.features?.absences ?? null };
        }),
      };
    }
    case 'team_report': {
      const found = await findTeam(db, String(input.team ?? ''));
      const team = found[0];
      if (!team) return { error: 'team not found in the seven form leagues' };
      const now = new Date().toISOString();
      const fixtures = () => db.from('af_fixtures').select('id,kickoff_at,status,home_name,away_name,home_goals,away_goals').or(`home_id.eq.${team.id},away_id.eq.${team.id}`);
      const [last, next, standings, injuries, squad] = await Promise.all([
        fixtures().in('status', FINISHED).order('kickoff_at', { ascending: false }).limit(8),
        fixtures().gte('kickoff_at', now).order('kickoff_at').limit(3),
        db.from('af_standings').select('rows,updated_at').eq('league_id', team.league_id).eq('season', team.season).maybeSingle(),
        db.from('af_injuries').select('player_name,type,reason,day').eq('team_id', team.id).gte('day', day(Date.now() - 10 * 864e5)).order('day', { ascending: false }).limit(60),
        db.from('af_players').select('name,position,age,number').eq('team_id', team.id).limit(60),
      ]);
      const table = ((standings.data?.rows ?? []) as { team: { id: number } }[][]).flat().find((r) => r.team.id === team.id);
      return {
        team, otherMatches: found.slice(1).map((t) => t.name), table, tableUpdatedAt: standings.data?.updated_at,
        lastMatches: last.data, nextMatches: next.data, injuries: injuries.data,
        injuriesNote: team.league_id === 382 || team.league_id === 383 ? 'The data source has no injury reports for Israeli leagues.' : undefined,
        squad: squad.data,
      };
    }
    case 'match_details': {
      const { data } = await db.from('af_fixtures').select('home_name,away_name,kickoff_at,home_goals,away_goals,details').eq('id', Number(input.fixture_id)).maybeSingle();
      if (!data) return { error: 'no such match' };
      const d = (data.details ?? {}) as { events?: unknown[]; lineups?: { team: { name: string }; formation?: string; coach?: { name?: string }; startXI?: { player: { name: string } }[] }[]; statistics?: unknown };
      return {
        ...data,
        details: undefined,
        events: d.events,
        lineups: d.lineups?.map((l) => ({ team: l.team.name, formation: l.formation, coach: l.coach?.name, startXI: l.startXI?.map((p) => p.player.name) })),
        statistics: d.statistics,
      };
    }
    case 'winner16_history':
      return historyStats(db);
    case 'model_backtest': {
      const { data } = await db.from('system_events').select('at,data').eq('kind', 'calibration').order('at', { ascending: false }).limit(1);
      return data?.[0] ?? { error: 'no back-test has run yet' };
    }
    default:
      return { error: 'unknown tool' };
  }
}
