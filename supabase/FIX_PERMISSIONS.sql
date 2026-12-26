-- MICOWEB SOLUTIONS: repair API table permissions and idempotently refresh access policies.
-- Run this in the SAME Supabase project used by supabase-config.js.
begin;

create table if not exists public.site_content (
  id uuid primary key default gen_random_uuid(),
  content_key text not null unique,
  title text not null default '',
  body text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.partner_members to authenticated;
revoke all on public.partner_members from anon;

grant select, insert, update, delete on public.services, public.pricing_plans,
  public.add_ons, public.portfolio_projects, public.customers, public.inquiries,
  public.quotations, public.site_settings, public.activity_logs, public.site_content
  to authenticated;

grant select on public.services, public.pricing_plans, public.add_ons,
  public.portfolio_projects, public.site_settings, public.site_content to anon;
grant insert on public.inquiries to anon;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Ensure the active partner can read their own membership and all partner rows.
drop policy if exists "partners read own membership" on public.partner_members;
create policy "partners read own membership" on public.partner_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_active_partner());

-- Partner full access is controlled by active membership.
do $$
declare t text;
begin
  foreach t in array array['services','pricing_plans','add_ons','portfolio_projects',
    'customers','inquiries','quotations','site_settings','activity_logs','site_content']
  loop
    execute format('drop policy if exists "partner full access" on public.%I', t);
    execute format('create policy "partner full access" on public.%I for all to authenticated using (public.is_active_partner()) with check (public.is_active_partner())', t);
  end loop;
end $$;

-- Public visitors can only read published catalogue and approved content.
drop policy if exists "public reads published services" on public.services;
drop policy if exists "public reads published services anon" on public.services;
drop policy if exists "public reads published services authenticated" on public.services;
create policy "public reads published services anon" on public.services
  for select to anon using (published = true);
create policy "public reads published services authenticated" on public.services
  for select to authenticated using (published = true or public.is_active_partner());

drop policy if exists "public reads published plans" on public.pricing_plans;
drop policy if exists "public reads published plans anon" on public.pricing_plans;
drop policy if exists "public reads published plans authenticated" on public.pricing_plans;
create policy "public reads published plans anon" on public.pricing_plans
  for select to anon using (published = true);
create policy "public reads published plans authenticated" on public.pricing_plans
  for select to authenticated using (published = true or public.is_active_partner());

drop policy if exists "public reads published add ons" on public.add_ons;
drop policy if exists "public reads published add ons anon" on public.add_ons;
drop policy if exists "public reads published add ons authenticated" on public.add_ons;
create policy "public reads published add ons anon" on public.add_ons
  for select to anon using (published = true);
create policy "public reads published add ons authenticated" on public.add_ons
  for select to authenticated using (published = true or public.is_active_partner());

drop policy if exists "public reads published projects" on public.portfolio_projects;
drop policy if exists "public reads published projects anon" on public.portfolio_projects;
drop policy if exists "public reads published projects authenticated" on public.portfolio_projects;
create policy "public reads published projects anon" on public.portfolio_projects
  for select to anon using (published = true);
create policy "public reads published projects authenticated" on public.portfolio_projects
  for select to authenticated using (published = true or public.is_active_partner());

drop policy if exists "public reads approved site settings anon" on public.site_settings;
drop policy if exists "public reads approved site settings authenticated" on public.site_settings;
create policy "public reads approved site settings anon" on public.site_settings
  for select to anon using (setting_key in ('tagline','phone','email','whatsapp','instagram','facebook','website_url'));
create policy "public reads approved site settings authenticated" on public.site_settings
  for select to authenticated using (setting_key in ('tagline','phone','email','whatsapp','instagram','facebook','website_url') or public.is_active_partner());

drop policy if exists "public reads published page content" on public.site_content;
drop policy if exists "public reads published page content anon" on public.site_content;
drop policy if exists "public reads published page content authenticated" on public.site_content;
create policy "public reads published page content anon" on public.site_content
  for select to anon using (published = true);
create policy "public reads published page content authenticated" on public.site_content
  for select to authenticated using (published = true or public.is_active_partner());

drop policy if exists "public can submit inquiries" on public.inquiries;
create policy "public can submit inquiries" on public.inquiries
  for insert to anon, authenticated with check (true);

commit;

-- Verify effective grants after running:
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema='public' and table_name='services'
  and grantee in ('anon','authenticated')
order by grantee, privilege_type;
