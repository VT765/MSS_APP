-- Run once on the live project: Supabase → SQL Editor → New query → paste all → Run.
-- Same as migrations/20261129000004_notifications.sql (phone notifications).

-- =============================================================
-- Phone notifications (Web Push)
--   technician  → a job is assigned to them, or their job is cancelled
--   office/admin → a job is put on hold, or a report is signed (job completed)
-- Each phone that turns notifications on is saved here. When a job event is
-- written, the database calls the "notify" Edge Function, which sends the alert.
-- =============================================================

-- pg_net lets the database call the Edge Function (present on Supabase; skipped on a plain local Postgres)
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available here – notifications are only sent on Supabase';
end $$;

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique,     -- the phone's push address (Google / Apple / Mozilla / Microsoft)
  p256dh      text not null,
  auth        text not null,
  device      text,
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz
);
create index on public.push_subscriptions (user_id);

-- Which job events were already sent (never twice)
create table public.push_sent (
  event_id  uuid primary key references public.job_events (id) on delete cascade,
  sent_at   timestamptz not null default now()
);

-- Only the functions below and the Edge Function (service role) touch these tables
alter table public.push_subscriptions enable row level security;
alter table public.push_sent enable row level security;
revoke all on public.push_subscriptions, public.push_sent from anon, authenticated;

-- Save this phone for the signed-in person. A phone belongs to whoever signed in on it last.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_device text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
begin
  if auth.uid() is null or v_company is null then
    raise exception 'Please log in again';
  end if;
  -- only real push services: the server sends requests to this address
  if p_endpoint is null or length(p_endpoint) > 1000 or p_endpoint !~
     '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/' then
    raise exception 'This phone''s notification service is not supported';
  end if;
  if coalesce(length(p_p256dh), 0) not between 40 and 200 or coalesce(length(p_auth), 0) not between 10 and 100 then
    raise exception 'Invalid notification keys';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (company_id, user_id, endpoint, p256dh, auth, device)
  values (v_company, auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_device, 120));
end;
$$;

create function public.remove_push_subscription(p_endpoint text)
returns void
language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid() $$;

grant execute on function public.save_push_subscription(text, text, text, text), public.remove_push_subscription(text) to authenticated;

-- Address of the Edge Function (this project)
create function public._push_url()
returns text
language sql immutable set search_path = ''
as $$ select 'https://jhrqhyacoyqsbsojizlt.supabase.co/functions/v1/notify' $$;

-- After a job event: ask the Edge Function to send the alert. Never blocks the job workflow.
create function public._job_event_push()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.event in ('assigned', 'on_hold', 'completed', 'cancelled') then
    perform net.http_post(
      url := public._push_url(),
      body := jsonb_build_object('event_id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  end if;
  return new;
exception when others then
  return new;
end;
$$;

create trigger job_events_push
  after insert on public.job_events
  for each row execute function public._job_event_push();

revoke execute on function public._push_url(), public._job_event_push() from public, anon, authenticated;
