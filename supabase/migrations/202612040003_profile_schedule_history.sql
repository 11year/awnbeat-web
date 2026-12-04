begin;

-- Own-profile activity includes team fixtures that don't have an individual RSVP.
create or replace function public.get_my_profile_events(p_history boolean)
returns setof public.events
language sql stable security invoker set search_path = ''
as $$
  with viewer as (select auth.uid() as id),
  teams as (
    select team.id, team.tournament_id
    from public.tournament_team_members member
    join public.tournament_teams team on team.id = member.team_id
    join viewer on viewer.id = member.user_id
    where member.status = 'joined'
  ),
  memberships(event_id) as (
    select rsvp.event_id from public.event_rsvps rsvp
    join viewer on viewer.id = rsvp.user_id where rsvp.status = 'going'
    union all
    select tournament.event_id from public.tournaments tournament
    join teams on teams.tournament_id = tournament.id
    union all
    select match.generated_event_id from public.tournament_matches match
    join teams on teams.tournament_id = match.tournament_id
      and teams.id in (match.home_team_id, match.away_team_id)
    union all
    select game.event_id from public.league_roster_members member
    join viewer on viewer.id = member.user_id
    join public.league_games game on game.league_id = member.league_id
    where member.status = 'confirmed'
      and ((member.is_one_game_sub and member.game_id = game.id)
        or (not member.is_one_game_sub and member.team_id in (game.home_team_id, game.away_team_id)))
  )
  select event.* from public.events event cross join viewer
  where viewer.id is not null
    and event.status::text in ('published','completed','canceled','cancelled')
    and case when p_history then
      event.creator_id = viewer.id or (
        (event.start_time <= now() or event.completed_at is not null or event.status::text = 'completed')
        and event.id in (select event_id from memberships)
      )
    else
      event.status::text = 'published' and event.completed_at is null and event.start_time > now()
      and event.id in (select event_id from memberships)
    end
$$;

revoke all on function public.get_my_profile_events(boolean) from public, anon;
grant execute on function public.get_my_profile_events(boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
