-- Attendly Supabase-Ready Schema
-- Run this SQL in your Supabase project SQL editor to enable cloud sync and PIN recovery.

create table if not exists public.user_profiles (
  id text primary key,
  pin_code text not null unique,
  class_code text,
  university_preset text not null default 'KTU',
  attendance_required_percentage numeric(5,2) not null default 75,
  condonation_threshold numeric(5,2) not null default 65,
  semester_end_date date,
  subjects_json jsonb not null default '[]'::jsonb,
  timetable_json jsonb not null default '[]'::jsonb,
  holidays_json jsonb not null default '[]'::jsonb,
  attendance_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_pin_code on public.user_profiles (pin_code);

create table if not exists public.class_templates (
  class_code text primary key,
  subjects_list jsonb not null default '[]'::jsonb,
  weekly_timetable jsonb not null default '[]'::jsonb,
  university_preset text not null default 'KTU',
  semester text not null,
  department text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.bunk_polls (
  poll_id text primary key,
  subject_id text not null,
  subject_name text not null,
  poll_created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  skip_votes integer not null default 0,
  attend_votes integer not null default 0,
  anonymous_preferred boolean not null default true,
  poll_url text,
  whatsapp_message text
);

-- Enable Row Level Security (customize policies based on your Supabase Auth configuration)
alter table public.user_profiles enable row level security;
alter table public.class_templates enable row level security;
alter table public.bunk_polls enable row level security;

create policy "Class templates are readable by everyone"
  on public.class_templates for select using (true);
