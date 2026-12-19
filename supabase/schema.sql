-- Pinnacle Office Portal – Supabase PostgreSQL & Storage Schema
-- Run this once in your Supabase Dashboard -> SQL Editor.

create table if not exists public.portal_state (
  key text primary key,
  data jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_audit_logs (
  id bigserial primary key,
  actor_id text,
  area text not null,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

-- Phase 7: keep old and new values for money and settings changes (Data Retention policy 3.3).
alter table public.portal_audit_logs add column if not exists record_id text;
alter table public.portal_audit_logs add column if not exists old_values jsonb;
alter table public.portal_audit_logs add column if not exists new_values jsonb;
alter table public.portal_audit_logs add column if not exists ip_address text;
create index if not exists idx_portal_audit_area on public.portal_audit_logs (area, id desc);

-- The audit log is append-only: nobody (not even the app) can change or delete an entry.
create or replace function public.portal_audit_readonly() returns trigger language plpgsql as $$
begin raise exception 'Audit log entries cannot be changed or deleted'; end $$;
drop trigger if exists portal_audit_no_change on public.portal_audit_logs;
create trigger portal_audit_no_change before update or delete on public.portal_audit_logs
  for each row execute function public.portal_audit_readonly();

create index if not exists idx_portal_audit_created_at
  on public.portal_audit_logs (created_at desc);

-- Lock down direct browser access; all reads & writes go through authenticated Next.js /api routes.
alter table public.portal_state enable row level security;
alter table public.portal_audit_logs enable row level security;

-- The portal's server (service_role key) must be able to read and write these tables,
-- also when "Grant API access to new tables automatically" was switched off.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.portal_state to service_role;
grant select, insert on public.portal_audit_logs to service_role;
grant usage, select on sequence public.portal_audit_logs_id_seq to service_role;

-- Private Storage bucket for employee documents, request attachments, and expense receipts.
insert into storage.buckets (id, name, public)
values ('portal-files', 'portal-files', false)
on conflict (id) do nothing;
