-- MICOWEB SOLUTIONS | Supabase schema
-- Run in Supabase SQL Editor. Create partner auth users first, then insert their IDs into partner_members.
create extension if not exists pgcrypto;

create table if not exists public.partner_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_partner()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.partner_members p where p.user_id = auth.uid() and p.active = true); $$;
revoke all on function public.is_active_partner() from public;
grant execute on function public.is_active_partner() to authenticated;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique,
  category text not null default 'Digital Solutions',
  short_description text default '',
  description text default '',
  icon text default '◇',
  featured boolean not null default false,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pricing_plans (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  category text not null default 'General',
  slug text,
  description text default '',
  setup_fee numeric(12,2) not null default 0,
  recurring_fee numeric(12,2) not null default 0,
  billing_cycle text not null default 'one-time' check (billing_cycle in ('one-time','monthly','yearly','custom')),
  currency text not null default 'LKR',
  features jsonb not null default '[]'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  featured boolean not null default false,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.add_ons (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  description text default '',
  price numeric(12,2) not null default 0,
  billing_cycle text not null default 'one-time' check (billing_cycle in ('one-time','monthly','yearly')),
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.portfolio_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique,
  category text default 'Web Development',
  summary text default '',
  description text default '',
  cover_image text default '',
  gallery_urls jsonb not null default '[]'::jsonb,
  live_url text default '',
  technologies text default '',
  project_status text not null default 'Concept' check (project_status in ('Live','Completed','In Development','Concept','On Hold')),
  completion_date date,
  featured boolean not null default false,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text default '',
  phone text default '',
  company text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  email text default '',
  phone text default '',
  company text default '',
  service_name text default '',
  selected_plan text default '',
  budget text default '',
  requirements text default '',
  status text not null default 'New' check (status in ('New','Contacted','Qualified','Quoted','Won','Lost','Archived')),
  source text default 'Website',
  follow_up_at timestamptz,
  internal_notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text unique,
  customer_id uuid references public.customers(id) on delete set null,
  inquiry_id uuid references public.inquiries(id) on delete set null,
  customer_name text not null,
  customer_email text default '',
  customer_phone text default '',
  title text not null,
  scope text default '',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  currency text not null default 'LKR',
  valid_until date,
  status text not null default 'Draft' check (status in ('Draft','Sent','Accepted','Declined','Expired')),
  terms text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value text default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- API privileges are granted before policy creation so a rerun remains usable
-- even if a later policy statement needs attention. RLS still controls row access.
grant usage on schema public to anon, authenticated;
grant select on public.partner_members to authenticated;
grant select, insert, update, delete on public.services, public.pricing_plans,
  public.add_ons, public.portfolio_projects, public.customers, public.inquiries,
  public.quotations, public.site_settings, public.activity_logs to authenticated;
grant select on public.services, public.pricing_plans, public.add_ons,
  public.portfolio_projects, public.site_settings to anon;
grant insert on public.inquiries to anon;
grant usage, select on all sequences in schema public to authenticated, anon;

-- updated_at helper
create or replace function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
do $$ declare t text; begin
  foreach t in array array['services','pricing_plans','portfolio_projects','site_settings'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Public read access is restricted to published marketing content. Authenticated partners get full access.
alter table public.partner_members enable row level security;
alter table public.services enable row level security;
alter table public.pricing_plans enable row level security;
alter table public.add_ons enable row level security;
alter table public.portfolio_projects enable row level security;
alter table public.customers enable row level security;
alter table public.inquiries enable row level security;
alter table public.quotations enable row level security;
alter table public.site_settings enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists "partners read own membership" on public.partner_members;
create policy "partners read own membership" on public.partner_members for select to authenticated using (user_id = auth.uid() or public.is_active_partner());

do $$ declare t text; begin
 foreach t in array array['services','pricing_plans','add_ons','portfolio_projects','customers','inquiries','quotations','site_settings','activity_logs'] loop
   execute format('drop policy if exists "partner full access" on public.%I', t);
   execute format('create policy "partner full access" on public.%I for all to authenticated using (public.is_active_partner()) with check (public.is_active_partner())', t);
 end loop;
end $$;

drop policy if exists "public reads published services" on public.services;
drop policy if exists "public reads published plans" on public.pricing_plans;
drop policy if exists "public reads published add ons" on public.add_ons;
drop policy if exists "public reads published projects" on public.portfolio_projects;
drop policy if exists "public can submit inquiries" on public.inquiries;
create policy "public reads published services" on public.services for select to anon, authenticated using (published = true or public.is_active_partner());
create policy "public reads published plans" on public.pricing_plans for select to anon, authenticated using (published = true or public.is_active_partner());
create policy "public reads published add ons" on public.add_ons for select to anon, authenticated using (published = true or public.is_active_partner());
create policy "public reads published projects" on public.portfolio_projects for select to anon, authenticated using (published = true or public.is_active_partner());
-- Anonymous inquiries are allowed only as inserts. No public read/update/delete.
create policy "public can submit inquiries" on public.inquiries for insert to anon, authenticated with check (true);

-- Storage bucket for portfolio/project images. Create bucket through Storage UI as public bucket named 'micoweb-public'.
-- Authenticated partners may upload/update/delete. Public may read images.

-- Optional starter portfolio records. They are unpublished until a partner reviews and publishes them.
insert into public.portfolio_projects (title,slug,category,summary,description,project_status,published,featured,sort_order)
values
 ('Books Corner','books-corner','E-commerce','Children’s learning and educational products storefront.','Live e-commerce business website and digital storefront.','Live',false,true,1),
 ('MICOMATE','micomate','Business Systems','Business operations and inventory management platform.','Admin and operations platform currently in development.','In Development',false,false,2),
 ('Study Planner','study-planner','Education','Educational productivity and study planning concept.','Concept for study planning, focus sessions and progress tracking.','Concept',false,false,3)
on conflict (slug) do nothing;

-- Storage setup for portfolio media. Run once; create a public bucket for public project images.
insert into storage.buckets (id,name,public) values ('micoweb-public','micoweb-public',true) on conflict (id) do nothing;
drop policy if exists "Public can view MICOWEB media" on storage.objects;
create policy "Public can view MICOWEB media" on storage.objects for select to anon, authenticated using (bucket_id = 'micoweb-public');
drop policy if exists "Partners upload MICOWEB media" on storage.objects;
create policy "Partners upload MICOWEB media" on storage.objects for insert to authenticated with check (bucket_id = 'micoweb-public' and public.is_active_partner());
drop policy if exists "Partners update MICOWEB media" on storage.objects;
create policy "Partners update MICOWEB media" on storage.objects for update to authenticated using (bucket_id = 'micoweb-public' and public.is_active_partner()) with check (bucket_id = 'micoweb-public' and public.is_active_partner());
drop policy if exists "Partners delete MICOWEB media" on storage.objects;
create policy "Partners delete MICOWEB media" on storage.objects for delete to authenticated using (bucket_id = 'micoweb-public' and public.is_active_partner());

-- Explicit API privileges. RLS policies still restrict which rows each role sees.
grant usage on schema public to anon, authenticated;
revoke all on public.partner_members from anon;
grant select on public.partner_members to authenticated;
grant select, insert, update, delete on public.services, public.pricing_plans,
  public.add_ons, public.portfolio_projects, public.customers, public.inquiries,
  public.quotations, public.site_settings, public.activity_logs, public.site_content
  to authenticated;
grant select on public.services, public.pricing_plans, public.add_ons,
  public.portfolio_projects, public.site_settings, public.site_content to anon;
grant insert on public.inquiries to anon;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Ensure authenticated partners can read their own membership row.
drop policy if exists "partners read own membership" on public.partner_members;
create policy "partners read own membership" on public.partner_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_active_partner());

-- Keep anonymous inquiry submission insert-only.
drop policy if exists "public can submit inquiries" on public.inquiries;
create policy "public can submit inquiries" on public.inquiries
  for insert to anon, authenticated with check (true);

-- Drop split public/authenticated policies first: this makes this setup script
-- safe to run repeatedly without duplicate-policy errors.
drop policy if exists "public reads published services anon" on public.services;
drop policy if exists "public reads published services authenticated" on public.services;
drop policy if exists "public reads published plans anon" on public.pricing_plans;
drop policy if exists "public reads published plans authenticated" on public.pricing_plans;
drop policy if exists "public reads published add ons anon" on public.add_ons;
drop policy if exists "public reads published add ons authenticated" on public.add_ons;
drop policy if exists "public reads published projects anon" on public.portfolio_projects;
drop policy if exists "public reads published projects authenticated" on public.portfolio_projects;
drop policy if exists "public reads approved site settings anon" on public.site_settings;
drop policy if exists "public reads approved site settings authenticated" on public.site_settings;

-- Ensure public content remains published-only for anonymous visitors.
drop policy if exists "public reads published services" on public.services;
create policy "public reads published services anon" on public.services
  for select to anon using (published = true);
create policy "public reads published services authenticated" on public.services
  for select to authenticated using (published = true or public.is_active_partner());
drop policy if exists "public reads published plans" on public.pricing_plans;
create policy "public reads published plans anon" on public.pricing_plans
  for select to anon using (published = true);
create policy "public reads published plans authenticated" on public.pricing_plans
  for select to authenticated using (published = true or public.is_active_partner());
drop policy if exists "public reads published add ons" on public.add_ons;
create policy "public reads published add ons anon" on public.add_ons
  for select to anon using (published = true);
create policy "public reads published add ons authenticated" on public.add_ons
  for select to authenticated using (published = true or public.is_active_partner());
drop policy if exists "public reads published projects" on public.portfolio_projects;
create policy "public reads published projects anon" on public.portfolio_projects
  for select to anon using (published = true);
create policy "public reads published projects authenticated" on public.portfolio_projects
  for select to authenticated using (published = true or public.is_active_partner());

-- Recreate storage bucket/policies safely.
insert into storage.buckets (id, name, public)
values ('micoweb-public', 'micoweb-public', true)
on conflict (id) do update set public = excluded.public;
drop policy if exists "Public can view MICOWEB media" on storage.objects;
create policy "Public can view MICOWEB media" on storage.objects
  for select to anon, authenticated using (bucket_id = 'micoweb-public');
drop policy if exists "Partners upload MICOWEB media" on storage.objects;
create policy "Partners upload MICOWEB media" on storage.objects
  for insert to authenticated with check (bucket_id = 'micoweb-public' and public.is_active_partner());
drop policy if exists "Partners update MICOWEB media" on storage.objects;
create policy "Partners update MICOWEB media" on storage.objects
  for update to authenticated using (bucket_id = 'micoweb-public' and public.is_active_partner())
  with check (bucket_id = 'micoweb-public' and public.is_active_partner());
drop policy if exists "Partners delete MICOWEB media" on storage.objects;
create policy "Partners delete MICOWEB media" on storage.objects
  for delete to authenticated using (bucket_id = 'micoweb-public' and public.is_active_partner());

-- Public website can read only approved, non-sensitive presentation settings.
grant select on public.site_settings to anon;
drop policy if exists "public reads approved site settings" on public.site_settings;
create policy "public reads approved site settings anon" on public.site_settings
  for select to anon
  using (setting_key in ('tagline','phone','email','whatsapp','instagram','facebook','website_url'));
create policy "public reads approved site settings authenticated" on public.site_settings
  for select to authenticated
  using (setting_key in ('tagline','phone','email','whatsapp','instagram','facebook','website_url') or public.is_active_partner());


-- Editable public page content (CMS).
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
drop policy if exists "partner full access" on public.site_content;
create policy "partner full access" on public.site_content
  for all to authenticated using (public.is_active_partner()) with check (public.is_active_partner());
drop policy if exists "public reads published page content" on public.site_content;
drop policy if exists "public reads published page content anon" on public.site_content;
drop policy if exists "public reads published page content authenticated" on public.site_content;
create policy "public reads published page content anon" on public.site_content
  for select to anon using (published = true);
create policy "public reads published page content authenticated" on public.site_content
  for select to authenticated using (published = true or public.is_active_partner());
grant select on public.site_content to anon;
grant select, insert, update, delete on public.site_content to authenticated;
drop trigger if exists set_updated_at on public.site_content;
create trigger set_updated_at before update on public.site_content
  for each row execute function public.set_updated_at();

