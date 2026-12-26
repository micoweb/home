-- MICOWEB pricing category support (safe for an existing database)
alter table public.pricing_plans
  add column if not exists category text;

update public.pricing_plans
set category = 'General'
where category is null or btrim(category) = '';

alter table public.pricing_plans
  alter column category set default 'General';

create index if not exists pricing_plans_category_published_sort_idx
  on public.pricing_plans (category, published, sort_order);
