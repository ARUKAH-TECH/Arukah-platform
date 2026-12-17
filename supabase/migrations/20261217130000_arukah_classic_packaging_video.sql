-- ARUKAH CLASSIC packaging section: a video of how orders are packed.
-- The owner uploads an MP4 (public bucket "shop-videos", 50 MB) or pastes a YouTube/TikTok link.
alter table public.shop_settings
  add column packaging_video jsonb not null default '{}' check (jsonb_typeof(packaging_video) = 'object');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-videos', 'shop-videos', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;

create policy "admins read shop videos" on storage.objects for select to authenticated
  using (bucket_id = 'shop-videos' and public.is_admin());
create policy "admins upload shop videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-videos' and public.is_admin());
create policy "admins update shop videos" on storage.objects for update to authenticated
  using (bucket_id = 'shop-videos' and public.is_admin());
create policy "admins delete shop videos" on storage.objects for delete to authenticated
  using (bucket_id = 'shop-videos' and public.is_admin());
