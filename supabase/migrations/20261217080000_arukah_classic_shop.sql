-- ARUKAH CLASSIC online shop (owner's plan, 17 Dec 2026).
--
-- Two kinds of products:
--   * ready items (slippers, boutique, plain frames): fixed price, counted stock,
--     pay online now (Paystack) or pay on delivery;
--   * custom items (cups, flasks, T-shirts, key holders, personalised frames):
--     the buyer sends a request, the price is agreed on WhatsApp, the owner sets
--     it in the admin, then the buyer pays online. No pay on delivery.
--
-- Security model (same as book_orders):
--   * RLS on everywhere. Visitors can only read visible products.
--   * Orders, payments and stock changes happen only in the functions below,
--     which run for the website's server (service_role). Prices always come
--     from the database, never from the browser.
--   * Stock never goes below zero: product rows are locked while stock is taken.

create table public.shop_products (
  id           uuid primary key default gen_random_uuid(),
  section      text not null check (section in ('slippers', 'boutique', 'cups_flasks', 'tshirts', 'key_holders', 'frames')),
  kind         text not null check (kind in ('ready', 'custom')),
  name         text not null check (char_length(name) between 1 and 120),
  description  text not null default '' check (char_length(description) <= 1500),
  price_ghs    numeric(10, 2) check (price_ghs is null or (price_ghs >= 1 and price_ghs <= 100000)),
  sizes        text[] not null default '{}' check (cardinality(sizes) <= 30),
  colours      text[] not null default '{}' check (cardinality(colours) <= 30),
  stock        int not null default 0 check (stock >= 0 and stock <= 100000),
  photos       jsonb not null default '[]' check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 8),
  visible      boolean not null default true,
  archived     boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (kind <> 'ready' or price_ghs is not null)
);

create index shop_products_section_idx on public.shop_products (section, sort_order, created_at);

create table public.shop_orders (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique check (reference ~ '^AC-[A-Z0-9]{6}$'),
  access_key        text not null check (access_key ~ '^[A-Za-z0-9]{24}$'),
  kind              text not null check (kind in ('ready', 'custom')),
  customer_name     text not null check (char_length(customer_name) between 1 and 150),
  phone             text not null check (char_length(phone) between 7 and 40),
  town              text not null check (char_length(town) between 1 and 150),
  pickup            text not null default '' check (char_length(pickup) <= 200),
  customer_note     text not null default '' check (char_length(customer_note) <= 1000),
  print_text        text not null default '' check (char_length(print_text) <= 500),
  upload_path       text check (upload_path is null or upload_path ~ '^requests/[0-9a-f-]{36}\.(webp|jpg)$'),
  payment_method    text not null check (payment_method in ('online', 'delivery')),
  status            text not null check (status in ('new', 'pay_on_delivery', 'request', 'price_set', 'paid', 'making', 'sent', 'delivered', 'cancelled')),
  item_count        int not null check (item_count between 1 and 200),
  total_ghs         numeric(12, 2) check (total_ghs is null or total_ghs >= 0),
  paid              boolean not null default false,
  amount_paid_ghs   numeric(12, 2) check (amount_paid_ghs is null or amount_paid_ghs >= 0),
  payment_reference text not null default '' check (char_length(payment_reference) <= 200),
  paid_at           timestamptz,
  stock_taken       boolean not null default false,
  stock_short       boolean not null default false,
  admin_note        text not null default '' check (char_length(admin_note) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (kind <> 'custom' or payment_method = 'online'),
  check (kind <> 'ready' or total_ghs is not null)
);

create index shop_orders_status_idx on public.shop_orders (status, created_at desc);
create index shop_orders_paid_idx on public.shop_orders (paid_at) where paid;

create table public.shop_order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.shop_orders (id) on delete cascade,
  product_id      uuid references public.shop_products (id) on delete set null,
  product_name    text not null,
  size            text not null default '',
  colour          text not null default '',
  quantity        int not null check (quantity between 1 and 50),
  unit_price_ghs  numeric(10, 2),
  line_total_ghs  numeric(12, 2)
);

create index shop_order_items_order_idx on public.shop_order_items (order_id);

create table public.shop_payments (
  id                      uuid primary key default gen_random_uuid(),
  reference               text not null unique check (reference ~ '^ZC-[A-Z0-9]{10}$'),
  order_id                uuid not null references public.shop_orders (id) on delete cascade,
  amount_ghs              numeric(12, 2) not null check (amount_ghs >= 1 and amount_ghs <= 100000),
  status                  text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned')),
  paystack_transaction_id bigint,
  channel                 text not null default '' check (char_length(channel) <= 40),
  fees_ghs                numeric(10, 2),
  paid_at                 timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index shop_payments_order_idx on public.shop_payments (order_id);

-- Everything that happens to an order: placed, price set, paid, status changes, cancelled.
create table public.shop_order_events (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.shop_orders (id) on delete cascade,
  actor      text not null check (char_length(actor) <= 200),
  action     text not null check (char_length(action) <= 60),
  detail     text not null default '' check (char_length(detail) <= 1000),
  created_at timestamptz not null default now()
);

create index shop_order_events_order_idx on public.shop_order_events (order_id, created_at);

alter table public.shop_products enable row level security;
alter table public.shop_orders enable row level security;
alter table public.shop_order_items enable row level security;
alter table public.shop_payments enable row level security;
alter table public.shop_order_events enable row level security;

-- Visitors see only visible, not archived products. Admins see everything.
grant select on public.shop_products to anon, authenticated;
create policy "public reads visible products" on public.shop_products for select to anon, authenticated
  using ((visible and not archived) or public.is_admin());

-- Admins read orders (all changes go through the server with the service key).
grant select on public.shop_orders, public.shop_order_items, public.shop_payments, public.shop_order_events to authenticated;
create policy "admins read shop orders" on public.shop_orders for select to authenticated using (public.is_admin());
create policy "admins read shop order items" on public.shop_order_items for select to authenticated using (public.is_admin());
create policy "admins read shop payments" on public.shop_payments for select to authenticated using (public.is_admin());
create policy "admins read shop events" on public.shop_order_events for select to authenticated using (public.is_admin());

grant select, insert, update, delete on public.shop_products, public.shop_orders, public.shop_order_items,
  public.shop_payments, public.shop_order_events to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function public.shop_new_reference()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  ref text;
begin
  loop
    ref := 'AC-';
    for i in 1..6 loop
      ref := ref || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from public.shop_orders o where o.reference = ref);
  end loop;
  return ref;
end;
$$;

create function public.shop_new_key()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 1 + floor(random() * 57)::int, 1), '')
  from generate_series(1, 24);
$$;

-- Spam limits: the same phone at most 8 orders an hour, everyone together 120 an hour.
create function public.shop_check_rate(p_phone text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  same_phone int;
  total int;
begin
  select count(*) filter (where o.phone = p_phone), count(*)
    into same_phone, total
    from public.shop_orders o
   where o.created_at > now() - interval '1 hour';
  if same_phone >= 8 then
    raise exception 'You have sent several orders already. Please wait a while, or message us on WhatsApp.' using errcode = 'P0001';
  end if;
  if total >= 120 then
    raise exception 'We are receiving a lot of orders right now. Please try again in a little while.' using errcode = 'P0001';
  end if;
end;
$$;

create function public.shop_check_contact(p_name text, p_phone text, p_town text, p_pickup text, p_note text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if coalesce(trim(p_name), '') = '' or char_length(trim(p_name)) > 150 then
    raise exception 'Please enter your name.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_phone), '') !~ '^[+0-9][0-9 ()-]{6,39}$' then
    raise exception 'Please enter a valid phone (WhatsApp) number.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_town), '') = '' or char_length(trim(p_town)) > 150 then
    raise exception 'Please enter your town or region.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_pickup, '')) > 200 or char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Please shorten your details.' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ready items: place an order
--   items: [{"product_id": "<uuid>", "size": "42", "colour": "Black", "quantity": 1}, ...]
--   p_method: 'online' (pay now with Paystack) or 'delivery' (pay on delivery).
-- Pay on delivery takes the stock straight away; online orders take it when
-- Paystack confirms the payment.
-- ---------------------------------------------------------------------------
create function public.shop_place_ready_order(
  p_name text, p_phone text, p_town text, p_pickup text, p_note text, p_method text, p_items jsonb
)
returns table (order_id uuid, reference text, access_key text, total_ghs numeric)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  item jsonb;
  prod record;
  qty int;
  v_size text;
  v_colour text;
  v_total numeric(12, 2) := 0;
  v_count int := 0;
  v_id uuid;
  v_ref text;
  v_key text;
  need record;
begin
  perform public.shop_check_contact(p_name, p_phone, p_town, p_pickup, p_note);
  if p_method not in ('online', 'delivery') then
    raise exception 'Choose pay online now or pay on delivery.' using errcode = 'P0001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your basket is empty.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'Too many different items in one order.' using errcode = 'P0001';
  end if;
  perform public.shop_check_rate(trim(p_phone));

  -- Lock every product in the order (in a fixed order, so two buyers can't deadlock).
  perform 1 from public.shop_products p
    where p.id in (select (e ->> 'product_id')::uuid from jsonb_array_elements(p_items) e)
    order by p.id for update;

  -- Check each line.
  for item in select * from jsonb_array_elements(p_items) loop
    qty := coalesce((item ->> 'quantity')::int, 0);
    if qty < 1 or qty > 50 then raise exception 'Choose a quantity between 1 and 50.' using errcode = 'P0001'; end if;
    select * into prod from public.shop_products p
      where p.id = (item ->> 'product_id')::uuid and p.visible and not p.archived and p.kind = 'ready';
    if not found then raise exception 'An item in your basket is no longer available.' using errcode = 'P0001'; end if;
    v_size := coalesce(item ->> 'size', '');
    v_colour := coalesce(item ->> 'colour', '');
    if cardinality(prod.sizes) > 0 and not (v_size = any (prod.sizes)) then
      raise exception 'Choose a size for %.', prod.name using errcode = 'P0001';
    end if;
    if cardinality(prod.colours) > 0 and not (v_colour = any (prod.colours)) then
      raise exception 'Choose a colour for %.', prod.name using errcode = 'P0001';
    end if;
    v_total := v_total + prod.price_ghs * qty;
    v_count := v_count + qty;
  end loop;

  -- Enough stock for the whole order (lines of the same product added together)?
  for need in
    select p.id, p.name, p.stock, sum((e ->> 'quantity')::int) as wanted
      from jsonb_array_elements(p_items) e
      join public.shop_products p on p.id = (e ->> 'product_id')::uuid
     group by p.id, p.name, p.stock
  loop
    if need.stock < need.wanted then
      if need.stock = 0 then
        raise exception '% is sold out.', need.name using errcode = 'P0001';
      end if;
      raise exception 'Only % of % left.', need.stock, need.name using errcode = 'P0001';
    end if;
  end loop;

  v_ref := public.shop_new_reference();
  v_key := public.shop_new_key();
  insert into public.shop_orders (reference, access_key, kind, customer_name, phone, town, pickup, customer_note,
                                  payment_method, status, item_count, total_ghs, stock_taken)
  values (v_ref, v_key, 'ready', trim(p_name), trim(p_phone), trim(p_town), trim(coalesce(p_pickup, '')), trim(coalesce(p_note, '')),
          p_method, case when p_method = 'delivery' then 'pay_on_delivery' else 'new' end, v_count, v_total,
          p_method = 'delivery')
  returning id into v_id;

  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item ->> 'quantity')::int;
    select * into prod from public.shop_products p where p.id = (item ->> 'product_id')::uuid;
    insert into public.shop_order_items (order_id, product_id, product_name, size, colour, quantity, unit_price_ghs, line_total_ghs)
    values (v_id, prod.id, prod.name,
            case when cardinality(prod.sizes) > 0 then item ->> 'size' else '' end,
            case when cardinality(prod.colours) > 0 then item ->> 'colour' else '' end,
            qty, prod.price_ghs, prod.price_ghs * qty);
  end loop;

  -- Pay on delivery: the order is confirmed, so the stock is taken now.
  if p_method = 'delivery' then
    update public.shop_products p
       set stock = p.stock - n.wanted, updated_at = now()
      from (select (e ->> 'product_id')::uuid as pid, sum((e ->> 'quantity')::int) as wanted
              from jsonb_array_elements(p_items) e group by 1) n
     where p.id = n.pid;
  end if;

  insert into public.shop_order_events (order_id, actor, action, detail)
  values (v_id, 'buyer', 'placed', case when p_method = 'delivery' then 'Pay on delivery' else 'Pay online' end);

  return query select v_id, v_ref, v_key, v_total;
end;
$$;

-- ---------------------------------------------------------------------------
-- Custom items: send an order request (the price is agreed on WhatsApp later).
-- ---------------------------------------------------------------------------
create function public.shop_place_custom_request(
  p_name text, p_phone text, p_town text, p_pickup text, p_note text,
  p_product uuid, p_quantity int, p_size text, p_colour text, p_print_text text, p_upload_path text
)
returns table (order_id uuid, reference text, access_key text)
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
    raise exception 'Choose a size.' using errcode = 'P0001';
  end if;
  if cardinality(prod.colours) > 0 and not (v_colour = any (prod.colours)) then
    raise exception 'Choose a colour.' using errcode = 'P0001';
  end if;
  perform public.shop_check_rate(trim(p_phone));

  v_ref := public.shop_new_reference();
  v_key := public.shop_new_key();
  insert into public.shop_orders (reference, access_key, kind, customer_name, phone, town, pickup, customer_note,
                                  print_text, upload_path, payment_method, status, item_count, total_ghs)
  values (v_ref, v_key, 'custom', trim(p_name), trim(p_phone), trim(p_town), trim(coalesce(p_pickup, '')),
          trim(coalesce(p_note, '')), trim(coalesce(p_print_text, '')), p_upload_path, 'online', 'request', p_quantity, null)
  returning id into v_id;

  insert into public.shop_order_items (order_id, product_id, product_name, size, colour, quantity)
  values (v_id, prod.id, prod.name,
          case when cardinality(prod.sizes) > 0 then v_size else '' end,
          case when cardinality(prod.colours) > 0 then v_colour else '' end,
          p_quantity);

  insert into public.shop_order_events (order_id, actor, action, detail) values (v_id, 'buyer', 'request', '');
  return query select v_id, v_ref, v_key;
end;
$$;

-- ---------------------------------------------------------------------------
-- Stock: take it for an order (row-locked; never below zero) or put it back.
-- Returns false when there is not enough stock left (the order is then flagged).
-- ---------------------------------------------------------------------------
create function public.shop_take_stock(p_order uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  o record;
  short boolean;
begin
  select * into o from public.shop_orders where id = p_order for update;
  if not found then return false; end if;
  if o.kind <> 'ready' or o.stock_taken then return true; end if;

  perform 1 from public.shop_products p
    where p.id in (select i.product_id from public.shop_order_items i where i.order_id = p_order)
    order by p.id for update;

  select exists (
    select 1
      from (select i.product_id, sum(i.quantity) as wanted from public.shop_order_items i
             where i.order_id = p_order and i.product_id is not null group by 1) n
      join public.shop_products p on p.id = n.product_id
     where p.stock < n.wanted
  ) into short;

  if short then
    update public.shop_orders set stock_short = true, updated_at = now() where id = p_order;
    return false;
  end if;

  update public.shop_products p
     set stock = p.stock - n.wanted, updated_at = now()
    from (select i.product_id, sum(i.quantity) as wanted from public.shop_order_items i
           where i.order_id = p_order and i.product_id is not null group by 1) n
   where p.id = n.product_id;
  update public.shop_orders set stock_taken = true, stock_short = false, updated_at = now() where id = p_order;
  return true;
end;
$$;

create function public.shop_return_stock(p_order uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  o record;
begin
  select * into o from public.shop_orders where id = p_order for update;
  if not found or not o.stock_taken then return; end if;
  update public.shop_products p
     set stock = p.stock + n.wanted, updated_at = now()
    from (select i.product_id, sum(i.quantity) as wanted from public.shop_order_items i
           where i.order_id = p_order and i.product_id is not null group by 1) n
   where p.id = n.product_id;
  update public.shop_orders set stock_taken = false, updated_at = now() where id = p_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment confirmed by Paystack (the server has already checked the exact
-- amount and currency with Paystack's verify call). Safe to call many times:
-- only the first call that finds the payment not yet "success" changes anything.
-- Returns true when this call recorded the payment.
-- ---------------------------------------------------------------------------
create function public.shop_record_payment(p_reference text, p_txid bigint, p_channel text, p_fees numeric, p_paid_at timestamptz)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  pay record;
  o record;
  got_stock boolean;
begin
  update public.shop_payments
     set status = 'success', paystack_transaction_id = p_txid, channel = left(coalesce(p_channel, ''), 40),
         fees_ghs = p_fees, paid_at = coalesce(p_paid_at, now()), updated_at = now()
   where reference = p_reference and status <> 'success'
  returning * into pay;
  if not found then return false; end if;

  select * into o from public.shop_orders where id = pay.order_id for update;
  update public.shop_orders
     set paid = true,
         amount_paid_ghs = coalesce(amount_paid_ghs, 0) + pay.amount_ghs,
         paid_at = coalesce(paid_at, pay.paid_at),
         payment_reference = 'Paystack ' || p_reference,
         status = case when status in ('new', 'price_set', 'request') then 'paid' else status end,
         updated_at = now()
   where id = o.id;
  insert into public.shop_order_events (order_id, actor, action, detail)
  values (o.id, 'paystack', 'paid', 'GHS ' || pay.amount_ghs || ' (' || p_reference || ')');

  if o.kind = 'ready' then
    got_stock := public.shop_take_stock(o.id);
    if not got_stock then
      insert into public.shop_order_events (order_id, actor, action, detail)
      values (o.id, 'system', 'stock_short', 'Paid, but not enough stock was left. Contact the buyer.');
    end if;
  end if;
  return true;
end;
$$;

revoke execute on function public.shop_new_reference(), public.shop_new_key(), public.shop_check_rate(text),
  public.shop_check_contact(text, text, text, text, text),
  public.shop_place_ready_order(text, text, text, text, text, text, jsonb),
  public.shop_place_custom_request(text, text, text, text, text, uuid, int, text, text, text, text),
  public.shop_take_stock(uuid), public.shop_return_stock(uuid),
  public.shop_record_payment(text, bigint, text, numeric, timestamptz)
  from public, anon, authenticated;
grant execute on function public.shop_new_reference(), public.shop_new_key(), public.shop_check_rate(text),
  public.shop_check_contact(text, text, text, text, text),
  public.shop_place_ready_order(text, text, text, text, text, text, jsonb),
  public.shop_place_custom_request(text, text, text, text, text, uuid, int, text, text, text, text),
  public.shop_take_stock(uuid), public.shop_return_stock(uuid),
  public.shop_record_payment(text, bigint, text, numeric, timestamptz)
  to service_role;

-- ---------------------------------------------------------------------------
-- Private bucket for buyers' photos and logos (custom orders). Images only,
-- 3 MB at most. Uploads go through one-time signed links made by our server;
-- only the server (and admins, through short signed links) can read them.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-uploads', 'shop-uploads', false, 3145728, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;
