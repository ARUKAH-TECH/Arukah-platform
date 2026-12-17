-- Two more ARUKAH CLASSIC collections (owner, 17 Dec 2026): packaging boxes and customised poly bags.
alter table public.shop_products drop constraint shop_products_section_check;
alter table public.shop_products add constraint shop_products_section_check
  check (section in ('slippers', 'boutique', 'cups_flasks', 'tshirts', 'key_holders', 'frames', 'packaging_boxes', 'poly_bags'));
