-- ARUKAH CLASSIC shop look: the pictures the owner chooses for the shop page
-- (the big banner, one picture per section, and the custom-orders banner).
-- One row only. Everyone can read it; only the website's server (after the
-- admin check) writes it.
create table public.shop_settings (
  id            int primary key default 1 check (id = 1),
  hero          jsonb not null default '{}' check (jsonb_typeof(hero) = 'object'),
  section_images jsonb not null default '{}' check (jsonb_typeof(section_images) = 'object'),
  custom_banner jsonb not null default '{}' check (jsonb_typeof(custom_banner) = 'object'),
  updated_at    timestamptz not null default now()
);

insert into public.shop_settings (id) values (1) on conflict do nothing;

alter table public.shop_settings enable row level security;
grant select on public.shop_settings to anon, authenticated;
create policy "everyone reads the shop look" on public.shop_settings for select to anon, authenticated using (true);
grant select, insert, update on public.shop_settings to service_role;
