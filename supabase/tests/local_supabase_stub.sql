-- =============================================================
-- LOCAL TESTING ONLY – never run this on the real Supabase project.
-- Recreates the small parts of Supabase (roles, auth, storage) that
-- the migrations depend on, so they can be tested on plain Postgres.
-- =============================================================

create role anon          nologin;
create role authenticated nologin;
create role service_role  nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;
-- Supabase gives these roles table/function access by default; RLS does the rest
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- ---------- auth ----------
create schema auth;
create table auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  phone              text,
  raw_user_meta_data jsonb,
  raw_app_meta_data  jsonb
);
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- ---------- storage ----------
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name      text,
  owner     uuid default auth.uid()
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[]
language sql immutable
as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
$$;
grant usage on schema storage to authenticated;
grant select, insert, delete on storage.objects to authenticated;
grant execute on function storage.foldername(text) to authenticated;

-- ---------- test helpers ----------
create schema t;
grant usage on schema t to anon, authenticated;

create function t.login(p_user uuid) returns void
language sql
as $$ select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false) $$;

create function t.check(p_ok boolean, p_label text) returns void
language plpgsql
as $$
begin
  if p_ok is distinct from true then
    raise exception 'FAILED: %', p_label;
  end if;
  raise notice 'ok  %', p_label;
end;
$$;

create function t.expect_error(p_sql text, p_label text) returns void
language plpgsql
as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok  % (blocked: %)', p_label, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % (expected an error, none raised)', p_label;
end;
$$;

grant execute on all functions in schema t to anon, authenticated;
