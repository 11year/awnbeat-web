begin;

-- Use the caller's normal event visibility and RSVP policies. Serialize web
-- registrations before reading capacity so simultaneous requests for the last
-- seat are assigned one place and one waitlist entry.
create or replace function public.join_web_event(p_event_id uuid)
returns public.event_rsvps
language plpgsql security invoker
set search_path = pg_catalog, public
as $$
declare
  attendee uuid := auth.uid();
  activity public.events%rowtype;
  registration public.event_rsvps%rowtype;
begin
  if attendee is null then
    raise exception 'Sign in to join an event' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_event_id::text, 0));
  select * into activity from public.events where id = p_event_id;
  if not found or activity.status <> 'published' or activity.completed_at is not null
     or activity.start_time <= now() then
    raise exception 'This event is no longer open for joining';
  end if;
  if activity.creator_id = attendee then raise exception 'You are hosting this event'; end if;
  if activity.event_type not in ('standard', 'class', 'game') or activity.is_match_setup_enabled then
    raise exception 'Use the event registration flow for this activity';
  end if;
  if not activity.is_free or activity.requires_payment or activity.price_cents > 0 then
    raise exception 'Complete checkout to join this event';
  end if;

  select * into registration from public.event_rsvps where event_id = p_event_id and user_id = attendee;
  if found and registration.status in ('going','waitlist') then return registration; end if;

  registration.status := 'going';
  if activity.capacity > 0 and coalesce(activity.attendee_count, 0) >= activity.capacity then
    registration.status := 'waitlist';
  end if;
  insert into public.event_rsvps (event_id, user_id, status, guest_count)
    values (p_event_id, attendee, registration.status, 0)
    on conflict (event_id, user_id) do update set status = excluded.status, guest_count = 0
    returning * into registration;
  return registration;
end;
$$;
revoke all on function public.join_web_event(uuid) from public, anon;
grant execute on function public.join_web_event(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
