-- Event share links carry the event ID. Resolve only published spectator data.
create or replace function public.get_web_tournament(p_event_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', t.status, 'team_limit', t.team_limit, 'players_per_team', t.players_per_team,
    'duration_days', t.duration_days, 'format', t.format,
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('name', team.name, 'seed', team.seed)
             order by team.seed nulls last, team.name), '[]'::jsonb)
             from public.tournament_teams team where team.tournament_id = t.id
             and team.status in ('confirmed','eliminated','champion')),
    'board', public.get_shared_spectator('tournament', t.id)
  )
  from public.tournaments t join public.events e on e.id = t.event_id
  where e.id = p_event_id and e.visibility = 'public' and e.status = 'published'
    and (e.group_id is null or exists (select 1 from public.communities c
         where c.id = e.group_id and c.visibility = 'public'))
$$;

revoke all on function public.get_web_tournament(uuid) from public;
grant execute on function public.get_web_tournament(uuid) to anon, authenticated;
