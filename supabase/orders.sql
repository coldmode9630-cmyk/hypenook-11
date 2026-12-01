-- HypeNook: orders table.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_number   text        not null unique check (char_length(order_number) between 5 and 30),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- customer
  customer_name  text        not null check (char_length(customer_name) between 2 and 80),
  phone          text        not null check (phone ~ '^03[0-9]{9}$'),
  email          text        check (char_length(email) <= 120),
  address        text        not null check (char_length(address) <= 300),
  city           text        not null check (char_length(city) <= 60),
  province       text        not null check (char_length(province) <= 60),
  postal_code    text        check (char_length(postal_code) <= 10),
  notes          text        check (char_length(notes) <= 300),
  -- [{ "id", "name", "size", "qty", "unitPrice", "lineTotal" }, ...]
  items          jsonb       not null check (jsonb_typeof(items) = 'array'),
  item_count     integer     not null check (item_count >= 0),
  subtotal       integer     not null check (subtotal >= 0),   -- PKR
  delivery       integer     not null check (delivery >= 0),
  discount       integer     not null check (discount >= 0),
  total          integer     not null check (total >= 0),
  payment_method text        not null check (payment_method in ('cod', 'online')),
  -- cod | awaiting_payment (bank transfer / gateway) | paid | payment_failed
  payment_status text        not null default 'cod'
                 check (payment_status in ('cod', 'awaiting_payment', 'paid', 'payment_failed')),
  payment        jsonb,
  status         text        not null default 'new'
                 check (status in ('new', 'confirmed', 'shipped', 'delivered', 'cancelled'))
);

create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);
create index if not exists orders_phone_idx on public.orders (phone);

-- keep updated_at current on every change
create or replace function public.orders_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at before update on public.orders
  for each row execute function public.orders_touch_updated_at();

-- Row Level Security ON with NO policies: the public anon key can neither read
-- nor write this table. Only the website's server functions (using the secret
-- service-role key) can.
alter table public.orders enable row level security;
revoke all on table public.orders from anon, authenticated;
revoke all on function public.orders_touch_updated_at() from public, anon, authenticated;

-- The website's server functions use the service_role (secret) key.
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.orders to service_role;
