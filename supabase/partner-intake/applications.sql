-- Apply on the dedicated partner intake project after administration/cloud/contact.sql.
-- Replace __WRITE_HASH__ with the same write capability digest used by receive_awn_contact.
-- This script also upgrades existing installations and preserves earlier submissions.
begin;

create table if not exists partner_intake.applications (
  id uuid primary key default gen_random_uuid(),
  submitted_at timestamptz not null default now(),
  submission_key bytea unique not null,
  community_name text not null check (length(trim(community_name)) between 1 and 160),
  email text not null check (length(email) between 3 and 254),
  group_type text not null check (length(trim(group_type)) between 1 and 160),
  meeting_frequency text not null check (length(trim(meeting_frequency)) between 1 and 80),
  monthly_attendance integer not null check (monthly_attendance between 0 and 2000000000),
  social_followers integer check (social_followers between 0 and 2000000000),
  social_url text check (length(social_url) between 1 and 2048)
);

alter table partner_intake.applications
  add column if not exists first_name text check (length(trim(first_name)) between 1 and 100),
  add column if not exists last_name text check (length(trim(last_name)) between 1 and 100),
  add column if not exists community_role text check (length(trim(community_role)) between 1 and 80);

alter table partner_intake.applications enable row level security;
revoke all on partner_intake.applications from public, anon, authenticated;

create or replace function public.receive_awn_partner_application(payload jsonb, client_hash text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  contact_key text := current_setting('request.headers', true)::jsonb->>'x-contact-key';
  attempts integer;
begin
  if encode(sha256(convert_to(contact_key, 'UTF8')), 'hex') is distinct from '__WRITE_HASH__' then
    raise insufficient_privilege;
  end if;
  if client_hash is null or client_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  -- Earlier submissions can lack these details. Require them for new requests.
  if nullif(trim(payload->>'first_name'), '') is null
     or nullif(trim(payload->>'last_name'), '') is null
     or nullif(trim(payload->>'community_role'), '') is null
     or nullif(trim(payload->>'social_url'), '') is null
     or payload->>'social_followers' is null then
    raise check_violation;
  end if;

  delete from partner_intake.throttle
  where bucket like 'application:%' and expires <= now();

  insert into partner_intake.throttle as throttle (bucket, expires, hits)
  values ('application:' || client_hash, now() + interval '15 minutes', 1)
  on conflict (bucket) do update set hits = throttle.hits + 1
  returning hits into attempts;
  if attempts > 10 then
    return false;
  end if;

  insert into partner_intake.applications (
    submission_key, first_name, last_name, community_role, community_name, email, group_type, meeting_frequency,
    monthly_attendance, social_followers, social_url
  ) values (
    sha256(convert_to(payload::text, 'UTF8')),
    payload->>'first_name', payload->>'last_name', payload->>'community_role',
    payload->>'community_name', payload->>'email', payload->>'group_type',
    payload->>'meeting_frequency', (payload->>'monthly_attendance')::integer,
    (payload->>'social_followers')::integer, payload->>'social_url'
  )
  on conflict (submission_key) do nothing;

  return true;
end;
$$;

revoke all on function public.receive_awn_partner_application(jsonb, text) from public, authenticated, anon;
grant execute on function public.receive_awn_partner_application(jsonb, text) to anon;
notify pgrst, 'reload schema';
commit;
