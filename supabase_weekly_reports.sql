-- Water Watch: Weekly Snapshot Reports table, RLS policies, and automated Monday 06:00 SAST cron job
-- Run once in Supabase Dashboard -> SQL Editor

create extension if not exists pgcrypto;

create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  week_end date not null,
  ward_scope text not null default 'Wards 54 & 55',
  total_outages integer not null default 0,
  water_count integer not null default 0,
  electricity_count integer not null default 0,
  top_streets jsonb not null default '[]'::jsonb,
  top_suburbs jsonb not null default '[]'::jsonb,
  top_infrastructure jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint weekly_reports_week_scope_unique unique (week_start, week_end, ward_scope)
);

create index if not exists idx_weekly_reports_week_start
  on public.weekly_reports (week_start desc, created_at desc);

alter table public.weekly_reports enable row level security;

drop policy if exists "Admins and WCC members can view weekly reports" on public.weekly_reports;
create policy "Admins and WCC members can view weekly reports"
  on public.weekly_reports for select
  to authenticated
  using (
    exists (
      select 1
      from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role in ('admin', 'wcc_member', 'member')
    )
  );

drop policy if exists "Only admins can insert weekly reports" on public.weekly_reports;
create policy "Only admins can insert weekly reports"
  on public.weekly_reports for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  );

drop policy if exists "Only admins can update weekly reports" on public.weekly_reports;
create policy "Only admins can update weekly reports"
  on public.weekly_reports for update
  to authenticated
  using (
    exists (
      select 1
      from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  )
  with check (
    exists (
      select 1
      from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  );

drop policy if exists "Only admins can delete weekly reports" on public.weekly_reports;
create policy "Only admins can delete weekly reports"
  on public.weekly_reports for delete
  to authenticated
  using (
    exists (
      select 1
      from public.members m
      where m.user_id = auth.uid()
        and m.active = true
        and m.role = 'admin'
    )
  );

grant select, insert, update, delete on public.weekly_reports to authenticated;

-- Scheduled database job helper: generates a weekly snapshot from public.reported_issues
-- (runs with SECURITY DEFINER so pg_cron can insert rows cleanly while RLS blocks non-admins).
create or replace function public.generate_weekly_report_snapshot(
  p_week_start date default ((date_trunc('week', (now() at time zone 'Africa/Johannesburg')::date) - interval '7 days')::date),
  p_week_end date default ((date_trunc('week', (now() at time zone 'Africa/Johannesburg')::date) - interval '1 day')::date),
  p_ward_scope text default 'Wards 54 & 55'
)
returns public.weekly_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer := 0;
  v_water integer := 0;
  v_elec integer := 0;
  v_streets jsonb := '[]'::jsonb;
  v_suburbs jsonb := '[]'::jsonb;
  v_infra jsonb := '[]'::jsonb;
  v_row public.weekly_reports;
begin
  select
    count(*)::integer,
    count(*) filter (where lower(coalesce(category, 'water')) in ('water', 'both'))::integer,
    count(*) filter (where lower(coalesce(category, '')) in ('electricity', 'both'))::integer
  into v_total, v_water, v_elec
  from public.reported_issues
  where report_date between p_week_start and p_week_end;

  select coalesce(jsonb_agg(jsonb_build_object('street', s.street, 'suburb', s.suburb, 'count', s.cnt) order by s.cnt desc, s.street asc), '[]'::jsonb)
  into v_streets
  from (
    select
      coalesce(nullif(trim(split_part(address, ',', 1)), ''), 'Unspecified Street') as street,
      coalesce(nullif(trim(split_part(address, ',', 2)), ''), 'Wards 54/55') as suburb,
      count(*)::integer as cnt
    from public.reported_issues
    where report_date between p_week_start and p_week_end
      and coalesce(trim(address), '') <> ''
    group by 1, 2
    order by cnt desc, street asc
    limit 15
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object('suburb', sub.suburb, 'ward', '54/55', 'count', sub.cnt) order by sub.cnt desc, sub.suburb asc), '[]'::jsonb)
  into v_suburbs
  from (
    select
      coalesce(nullif(trim(split_part(address, ',', 2)), ''), 'Unspecified Suburb') as suburb,
      count(*)::integer as cnt
    from public.reported_issues
    where report_date between p_week_start and p_week_end
      and coalesce(trim(address), '') <> ''
    group by 1
    order by cnt desc, suburb asc
    limit 15
  ) sub;

  insert into public.weekly_reports (
    week_start,
    week_end,
    ward_scope,
    total_outages,
    water_count,
    electricity_count,
    top_streets,
    top_suburbs,
    top_infrastructure
  )
  values (
    p_week_start,
    p_week_end,
    p_ward_scope,
    v_total,
    v_water,
    v_elec,
    v_streets,
    v_suburbs,
    v_infra
  )
  on conflict (week_start, week_end, ward_scope) do update
  set
    total_outages = excluded.total_outages,
    water_count = excluded.water_count,
    electricity_count = excluded.electricity_count,
    top_streets = excluded.top_streets,
    top_suburbs = excluded.top_suburbs,
    top_infrastructure = excluded.top_infrastructure
  returning * into v_row;

  return v_row;
end;
$$;

-- Optional automated weekly schedule (every Monday at 04:00 UTC = 06:00 SAST)
-- Enable pg_cron in Supabase Dashboard -> Database -> Extensions before running this block:
-- select cron.schedule(
--   'water-watch-weekly-snapshot',
--   '0 4 * * 1',
--   $$select public.generate_weekly_report_snapshot();$$
-- );
