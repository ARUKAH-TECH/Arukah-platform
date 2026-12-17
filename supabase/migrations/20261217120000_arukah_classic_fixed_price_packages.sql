-- ARUKAH CLASSIC: personalised items with a fixed price (e.g. the Christmas
-- Gift Package: Standard GH₵225, VIP GH₵352, VVIP GH₵402).
-- * option_prices: a price for each option (size list), e.g. {"Standard": 225}.
-- * fixed_price: the buyer pays straight away; no price agreed on WhatsApp.
-- * a new "Gift packages" collection.
alter table public.shop_products
  add column fixed_price boolean not null default false,
  add column option_prices jsonb not null default '{}' check (jsonb_typeof(option_prices) = 'object');

alter table public.shop_products drop constraint shop_products_section_check;
alter table public.shop_products add constraint shop_products_section_check
  check (section in ('gift_packages', 'slippers', 'boutique', 'cups_flasks', 'tshirts', 'key_holders', 'frames', 'packaging_boxes', 'poly_bags'));

drop function public.shop_place_custom_request(text, text, text, text, text, uuid, int, text, text, text, text);

create function public.shop_place_custom_request(
  p_name text, p_phone text, p_town text, p_pickup text, p_note text,
  p_product uuid, p_quantity int, p_size text, p_colour text, p_print_text text, p_upload_path text
)
returns table (order_id uuid, reference text, access_key text, total_ghs numeric, status text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  prod record;
  v_id uuid;
  v_ref text;
  v_key text;
  v_size text := coalesce(p_size, '');
  v_colour text := coalesce(p_colour, '');
  v_unit numeric(10, 2);
  v_total numeric(12, 2);
  v_status text := 'request';
begin
  perform public.shop_check_contact(p_name, p_phone, p_town, p_pickup, p_note);
  if p_quantity is null or p_quantity < 1 or p_quantity > 50 then
    raise exception 'Choose a quantity between 1 and 50.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_print_text, '')) > 500 then
    raise exception 'Please shorten the name or message to print.' using errcode = 'P0001';
  end if;
  if p_upload_path is not null and p_upload_path !~ '^requests/[0-9a-f-]{36}\.(webp|jpg)$' then
    raise exception 'The photo upload did not work. Please try again.' using errcode = 'P0001';
  end if;
  select * into prod from public.shop_products p where p.id = p_product and p.visible and not p.archived and p.kind = 'custom';
  if not found then raise exception 'This item is no longer available.' using errcode = 'P0001'; end if;
  if cardinality(prod.sizes) > 0 and not (v_size = any (prod.sizes)) then
    raise exception 'Choose a %.', case when prod.fixed_price then 'package' else 'size' end using errcode = 'P0001';
  end if;
  if cardinality(prod.colours) > 0 and not (v_colour = any (prod.colours)) then
    raise exception 'Choose a colour.' using errcode = 'P0001';
  end if;
  perform public.shop_check_rate(trim(p_phone));

  -- Fixed price: the price comes from the database (per option if set), and the buyer can pay at once.
  if prod.fixed_price then
    v_unit := coalesce(nullif(prod.option_prices ->> v_size, '')::numeric, prod.price_ghs);
    if v_unit is null or v_unit < 1 then
      raise exception 'This item has no price yet. Please message us on WhatsApp.' using errcode = 'P0001';
    end if;
    v_total := v_unit * p_quantity;
    v_status := 'price_set';
  end if;

  v_ref := public.shop_new_reference();
  v_key := public.shop_new_key();
  insert into public.shop_orders (reference, access_key, kind, customer_name, phone, town, pickup, customer_note,
                                  print_text, upload_path, payment_method, status, item_count, total_ghs)
  values (v_ref, v_key, 'custom', trim(p_name), trim(p_phone), trim(p_town), trim(coalesce(p_pickup, '')),
          trim(coalesce(p_note, '')), trim(coalesce(p_print_text, '')), p_upload_path, 'online', v_status, p_quantity, v_total)
  returning id into v_id;

  insert into public.shop_order_items (order_id, product_id, product_name, size, colour, quantity, unit_price_ghs, line_total_ghs)
  values (v_id, prod.id, prod.name,
          case when cardinality(prod.sizes) > 0 then v_size else '' end,
          case when cardinality(prod.colours) > 0 then v_colour else '' end,
          p_quantity, v_unit, v_total);

  insert into public.shop_order_events (order_id, actor, action, detail)
  values (v_id, 'buyer', 'request', case when v_total is not null then 'Fixed price GHS ' || v_total else '' end);
  return query select v_id, v_ref, v_key, v_total, v_status;
end;
$$;

revoke execute on function public.shop_place_custom_request(text, text, text, text, text, uuid, int, text, text, text, text) from public, anon, authenticated;
grant execute on function public.shop_place_custom_request(text, text, text, text, text, uuid, int, text, text, text, text) to service_role;
