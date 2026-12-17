-- Visitors (anon) can't call is_admin(), so they get their own simple policy.
drop policy "public reads visible products" on public.shop_products;
create policy "public reads visible products" on public.shop_products for select to anon
  using (visible and not archived);
create policy "signed in read visible or admin" on public.shop_products for select to authenticated
  using ((visible and not archived) or public.is_admin());
