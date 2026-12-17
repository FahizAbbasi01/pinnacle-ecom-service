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

create index if not exists idx_portal_audit_created_at
  on public.portal_audit_logs (created_at desc);

-- Lock down direct browser access; all reads & writes go through authenticated Next.js /api routes.
alter table public.portal_state enable row level security;
alter table public.portal_audit_logs enable row level security;

-- Private Storage bucket for employee documents, request attachments, and expense receipts.
insert into storage.buckets (id, name, public)
values ('portal-files', 'portal-files', false)
on conflict (id) do nothing;
