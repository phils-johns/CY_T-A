create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum ('boutique', 'producteur', 'livreur', 'relais', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.order_status as enum ('pending', 'accepted', 'in_delivery', 'delivered', 'paid', 'cancelled');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.commission_status as enum ('none', 'due', 'declared', 'settled');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.delivery_status as enum ('open', 'accepted', 'picked_up', 'delivered');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.package_size as enum ('small', 'large');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pay_method as enum ('tmoney', 'flooz', 'cash');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pay_kind as enum ('order_payment', 'commission');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.pay_status as enum ('declared', 'confirmed', 'rejected');
exception when duplicate_object then null;
end $$;

create sequence if not exists public.order_no_seq;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique not null,
  full_name text not null,
  role public.user_role not null,
  city text,
  zone text,
  is_active boolean not null default false,
  must_change_pin boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint profiles_phone_togo_format check (phone ~ '^228[0-9]{8}$')
);

create table if not exists public.settings (
  key text primary key,
  value text not null
);

create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  unit text not null default 'kg',
  quantity numeric not null default 0 check (quantity >= 0),
  unit_price_fcfa integer check (unit_price_fcfa is null or unit_price_fcfa >= 0),
  is_available boolean not null default true,
  photo_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique not null default (
    'CYT-' || lpad(nextval('public.order_no_seq')::text, 6, '0')
  ),
  boutique_id uuid not null references public.profiles(id),
  entered_by uuid references public.profiles(id),
  producer_id uuid references public.profiles(id),
  delivery_city text not null,
  notes text,
  total_fcfa integer check (total_fcfa is null or total_fcfa >= 0),
  commission_fcfa integer check (commission_fcfa is null or commission_fcfa >= 0),
  commission_status public.commission_status not null default 'none',
  status public.order_status not null default 'pending',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  paid_at timestamptz
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_name text not null,
  quantity numeric not null check (quantity > 0),
  unit text not null default 'kg'
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references public.orders(id),
  livreur_id uuid references public.profiles(id),
  relais_id uuid references public.profiles(id),
  package public.package_size not null default 'small',
  delivery_fee_fcfa integer check (delivery_fee_fcfa is null or delivery_fee_fcfa >= 0),
  relay_fee_fcfa integer check (relay_fee_fcfa is null or relay_fee_fcfa >= 0),
  status public.delivery_status not null default 'open',
  accepted_at timestamptz,
  delivered_at timestamptz
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  kind public.pay_kind not null,
  amount_fcfa integer not null check (amount_fcfa > 0),
  method public.pay_method not null,
  tx_ref text,
  proof_url text,
  status public.pay_status not null default 'declared',
  declared_by uuid not null references public.profiles(id),
  confirmed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists orders_boutique_status_idx on public.orders (boutique_id, status);
create index if not exists orders_producer_status_idx on public.orders (producer_id, status);
create index if not exists deliveries_livreur_status_idx on public.deliveries (livreur_id, status);
create index if not exists payments_order_status_idx on public.payments (order_id, status);
create index if not exists stock_items_producer_available_idx on public.stock_items (producer_id, is_available);

insert into public.settings (key, value) values
  ('commission_rate', '0.03'),
  ('relay_fee_small', '200'),
  ('relay_fee_large', '500'),
  ('commission_grace_days', '7')
on conflict (key) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create or replace function public.protect_profile_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null
    and not public.is_admin()
    and (
      new.phone is distinct from old.phone
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or (
        new.must_change_pin is distinct from old.must_change_pin
        and not (
          old.must_change_pin
          and not new.must_change_pin
          and new.id = auth.uid()
        )
      )
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
    )
  then
    raise exception 'Seuls les administrateurs peuvent modifier les champs protégés du profil';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_protect_admin_fields on public.profiles;
create trigger profiles_protect_admin_fields
  before update on public.profiles
  for each row execute function public.protect_profile_admin_fields();

create or replace function public.is_active_role(p_role public.user_role)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = p_role and is_active
  );
$$;

create or replace function public.is_active_producer(p_producer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = p_producer_id and role = 'producteur' and is_active
  );
$$;

create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and (
        public.is_admin()
        or o.boutique_id = auth.uid()
        or o.entered_by = auth.uid()
        or o.producer_id = auth.uid()
        or (
          o.status = 'pending'
          and o.producer_id is null
          and public.is_active_role('producteur')
        )
        or exists (
          select 1
          from public.deliveries d
          join public.profiles p on p.id = auth.uid()
          where d.order_id = o.id
            and d.status = 'open'
            and p.role = 'livreur'
            and p.is_active
            and lower(trim(p.zone)) = lower(trim(o.delivery_city))
        )
        or exists (
          select 1 from public.deliveries d
          where d.order_id = o.id and d.livreur_id = auth.uid()
        )
      )
  );
$$;

create or replace function public.can_view_delivery(p_delivery_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.deliveries d
    join public.orders o on o.id = d.order_id
    where d.id = p_delivery_id
      and (
        public.is_admin()
        or d.livreur_id = auth.uid()
        or d.relais_id = auth.uid()
        or o.entered_by = auth.uid()
        or o.boutique_id = auth.uid()
        or o.producer_id = auth.uid()
        or (
          d.status = 'open'
          and public.is_active_role('livreur')
          and exists (
            select 1
            from public.profiles p
            where p.id = auth.uid()
              and lower(trim(p.zone)) = lower(trim(o.delivery_city))
          )
        )
      )
  );
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
  v_phone text := new.raw_user_meta_data ->> 'phone';
  v_name text := new.raw_user_meta_data ->> 'full_name';
  v_city text := new.raw_user_meta_data ->> 'city';
begin
  if v_role not in ('boutique', 'producteur', 'livreur') then
    raise exception 'Rôle d’inscription non autorisé';
  end if;

  if v_phone !~ '^228[0-9]{8}$' or coalesce(length(trim(v_name)), 0) < 2 then
    raise exception 'Profil incomplet ou numéro invalide';
  end if;

  insert into public.profiles (id, phone, full_name, role, city, zone, is_active)
  values (
    new.id,
    v_phone,
    trim(v_name),
    v_role::public.user_role,
    nullif(trim(v_city), ''),
    case when v_role = 'livreur' then nullif(trim(v_city), '') else null end,
    v_role = 'boutique'
  );

  return new;
end;
$$;

create or replace function public.create_order(
  p_boutique_id uuid,
  p_delivery_city text,
  p_notes text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
begin
  if not (public.is_active_role('boutique') or public.is_active_role('relais')) then
    raise exception 'Seuls un commerçant actif ou un relais actif peuvent créer une demande';
  end if;
  if public.is_active_role('boutique') and p_boutique_id <> auth.uid() then
    raise exception 'Vous ne pouvez créer une demande que pour votre boutique';
  end if;
  if public.is_active_role('relais') and not exists (
    select 1 from public.profiles
    where id = p_boutique_id
      and role = 'boutique'
      and is_active
      and created_by = auth.uid()
  ) then
    raise exception 'Cette boutique ne fait pas partie de vos comptes relais';
  end if;
  if nullif(trim(p_delivery_city), '') is null then
    raise exception 'La ville de livraison est obligatoire';
  end if;
  if p_boutique_id is null then
    raise exception 'La boutique est obligatoire';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'La liste des produits est invalide';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Ajoutez entre 1 et 30 produits à la demande';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(product_name text, quantity numeric, unit text)
    where nullif(trim(item.product_name), '') is null
      or item.quantity is null
      or item.quantity <= 0
      or item.quantity > 1000000
  ) then
    raise exception 'Vérifiez les noms et quantités des produits';
  end if;

  insert into public.orders (boutique_id, entered_by, delivery_city, notes)
  values (
    p_boutique_id,
    case when public.is_active_role('relais') then auth.uid() else null end,
    trim(p_delivery_city),
    nullif(trim(p_notes), '')
  )
  returning id into v_order_id;

  insert into public.order_items (order_id, product_name, quantity, unit)
  select
    v_order_id,
    trim(item.product_name),
    item.quantity,
    coalesce(nullif(trim(item.unit), ''), 'kg')
  from jsonb_to_recordset(p_items) as item(product_name text, quantity numeric, unit text);

  return v_order_id;
end;
$$;

create or replace function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Commande introuvable ou accès refusé';
  end if;
  if not (public.is_active_role('boutique') or public.is_active_role('relais'))
    or (
      v_order.boutique_id <> auth.uid()
      and v_order.entered_by is distinct from auth.uid()
    )
  then
    raise exception 'Commande introuvable ou accès refusé';
  end if;
  if v_order.status not in ('pending', 'accepted') then
    raise exception 'Cette commande ne peut plus être annulée';
  end if;
  if exists (
    select 1 from public.deliveries
    where order_id = p_order_id
      and (livreur_id is not null or status <> 'open')
  ) then
    raise exception 'La livraison a déjà commencé : contactez l’administration';
  end if;

  delete from public.deliveries
  where order_id = p_order_id and status = 'open' and livreur_id is null;
  update public.orders set status = 'cancelled' where id = p_order_id;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user(  );

create or replace function public.accept_order(p_order_id uuid, p_total_fcfa integer)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rate numeric;
  v_grace_days integer;
  v_order_id uuid;
begin
  if not public.is_active_role('producteur') then
    raise exception 'Compte producteur inactif';
  end if;
  if p_total_fcfa is null or p_total_fcfa <= 0 then
    raise exception 'Le prix total doit être supérieur à zéro';
  end if;

  select value::numeric into v_rate from public.settings where key = 'commission_rate';
  select value::integer into v_grace_days from public.settings where key = 'commission_grace_days';
  if v_rate is null or v_rate < 0 or v_rate > 1 or v_grace_days is null or v_grace_days < 0 then
    raise exception 'Réglages de commission invalides';
  end if;

  if exists (
    select 1 from public.orders
    where producer_id = auth.uid()
      and commission_status = 'due'
      and paid_at < now() - make_interval(days => v_grace_days)
  ) then
    raise exception 'Commission en retard : acceptez-la après régularisation';
  end if;

  update public.orders
  set producer_id = auth.uid(),
      total_fcfa = p_total_fcfa,
      commission_fcfa = round(p_total_fcfa * v_rate)::integer,
      commission_status = 'none',
      status = 'accepted',
      accepted_at = now()
  where id = p_order_id and status = 'pending' and producer_id is null
  returning id into v_order_id;

  if v_order_id is null then
    raise exception 'Cette demande n’est plus disponible';
  end if;

  insert into public.deliveries (order_id, status)
  values (v_order_id, 'open');

  return v_order_id;
end;
$$;

create or replace function public.accept_delivery(p_delivery_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
begin
  if not public.is_active_role('livreur') then
    raise exception 'Compte livreur inactif';
  end if;

  select o.id into v_order_id
  from public.orders o
  join public.deliveries d on d.order_id = o.id
  join public.profiles p on p.id = auth.uid()
  where d.id = p_delivery_id
    and o.status = 'accepted'
    and d.status = 'open'
    and d.livreur_id is null
    and lower(trim(p.zone)) = lower(trim(o.delivery_city))
  for update of o;

  if v_order_id is null then
    raise exception 'Cette course n’est plus disponible dans votre zone';
  end if;

  update public.deliveries d
  set livreur_id = auth.uid(), status = 'accepted', accepted_at = now()
  where d.id = p_delivery_id
    and d.status = 'open'
    and d.livreur_id is null;

  if not found then
    raise exception 'Cette course n’est plus disponible';
  end if;

  return v_order_id;
end;
$$;

create or replace function public.set_delivery_status(
  p_delivery_id uuid,
  p_status public.delivery_status
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
begin
  if p_status not in ('picked_up', 'delivered') then
    raise exception 'Transition de course invalide';
  end if;

  select o.id into v_order_id
  from public.orders o
  join public.deliveries d on d.order_id = o.id
  where d.id = p_delivery_id
    and d.livreur_id = auth.uid()
    and (
      (p_status = 'picked_up' and d.status = 'accepted' and o.status = 'accepted')
      or (p_status = 'delivered' and d.status = 'picked_up' and o.status = 'in_delivery')
    )
  for update of o;

  if v_order_id is null then
    raise exception 'Transition impossible pour cette course';
  end if;

  update public.deliveries
  set status = p_status,
      delivered_at = case when p_status = 'delivered' then now() else delivered_at end
  where id = p_delivery_id
    and livreur_id = auth.uid()
    and status = case when p_status = 'picked_up' then 'accepted'::public.delivery_status else 'picked_up'::public.delivery_status end;

  if not found then
    raise exception 'Transition impossible pour cette course';
  end if;

  update public.orders
  set status = case when p_status = 'picked_up' then 'in_delivery' else 'delivered' end
  where id = v_order_id;
end;
$$;

create or replace function public.confirm_delivery_received(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_delivery_id uuid;
begin
  if not public.is_active_role('boutique') then
    raise exception 'Action réservée à une boutique active';
  end if;

  select id into v_order_id
  from public.orders
  where id = p_order_id
    and boutique_id = auth.uid()
    and status = 'in_delivery'
  for update;

  if v_order_id is null then
    raise exception 'Cette commande n’est pas en attente de confirmation de réception';
  end if;

  update public.deliveries
  set status = 'delivered', delivered_at = coalesce(delivered_at, now())
  where order_id = p_order_id
    and status = 'picked_up'
    and livreur_id is not null
  returning id into v_delivery_id;

  if v_delivery_id is null then
    raise exception 'La course n’est pas marquée comme enlevée';
  end if;

  update public.orders set status = 'delivered' where id = v_order_id;
end;
$$;

create or replace function public.confirm_order_payment(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
  set status = 'paid', paid_at = now(), commission_status = 'due'
  where id = p_order_id
    and producer_id = auth.uid()
    and status = 'delivered'
    and commission_status = 'none';

  if not found then
    raise exception 'Commande non livrée ou paiement déjà confirmé';
  end if;
end;
$$;

create or replace function public.report_commission(
  p_order_id uuid,
  p_method public.pay_method,
  p_tx_ref text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment_id uuid;
  v_amount integer;
begin
  update public.orders
  set commission_status = 'declared'
  where id = p_order_id
    and producer_id = auth.uid()
    and commission_status = 'due'
    and status = 'paid'
  returning commission_fcfa into v_amount;

  if v_amount is null or v_amount <= 0 then
    raise exception 'Aucune commission à déclarer pour cette commande';
  end if;

  insert into public.payments (order_id, kind, amount_fcfa, method, tx_ref, status, declared_by)
  values (p_order_id, 'commission', v_amount, p_method, nullif(trim(p_tx_ref), ''), 'declared', auth.uid())
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

create or replace function public.admin_confirm_payment(p_payment_id uuid, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_kind public.pay_kind;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’administration';
  end if;

  update public.payments
  set status = case when p_approved then 'confirmed' else 'rejected' end,
      confirmed_by = auth.uid()
  where id = p_payment_id and status = 'declared'
  returning order_id, kind into v_order_id, v_kind;

  if v_order_id is null then
    raise exception 'Paiement introuvable ou déjà traité';
  end if;

  if p_approved and v_kind = 'commission' then
    update public.orders set commission_status = 'settled' where id = v_order_id;
  elsif not p_approved and v_kind = 'commission' then
    update public.orders set commission_status = 'due' where id = v_order_id;
  end if;
end;
$$;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’administration';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Cette action ne peut pas modifier votre propre compte';
  end if;

  update public.profiles set is_active = p_active where id = p_user_id;
  if not found then
    raise exception 'Utilisateur introuvable';
  end if;
end;
$$;

create or replace function public.admin_dashboard_summary()
returns table (
  total_orders bigint,
  orders_in_progress bigint,
  commissions_due bigint,
  accounts_to_validate bigint,
  payments_to_review bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l’administration';
  end if;

  return query
  select
    (select count(*) from public.orders),
    (select count(*) from public.orders where status in ('pending', 'accepted', 'in_delivery')),
    (select coalesce(sum(commission_fcfa), 0)::bigint from public.orders where commission_status = 'due'),
    (select count(*) from public.profiles where role in ('producteur', 'livreur') and not is_active),
    (select count(*) from public.payments where status = 'declared');
end;
$$;

alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.stock_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.deliveries enable row level security;
alter table public.payments enable row level security;

drop policy if exists "profiles read own or admin" on public.profiles;
create policy "profiles read own or admin" on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.is_admin()
  or (created_by = auth.uid() and public.is_active_role('relais'))
);

drop policy if exists "profiles update own safe fields" on public.profiles;
create policy "profiles update own safe fields" on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

drop policy if exists "profiles admin full access" on public.profiles;
create policy "profiles admin full access" on public.profiles
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "settings read authenticated" on public.settings;
create policy "settings read authenticated" on public.settings
for select to authenticated using (true);

drop policy if exists "settings admin manage" on public.settings;
create policy "settings admin manage" on public.settings
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "stock read available or own" on public.stock_items;
create policy "stock read available or own" on public.stock_items
for select to authenticated
using (
  producer_id = auth.uid()
  or (
    is_available
    and public.is_active_producer(producer_id)
  )
);

drop policy if exists "stock producer insert" on public.stock_items;
create policy "stock producer insert" on public.stock_items
for insert to authenticated
with check (producer_id = auth.uid() and public.is_active_role('producteur'));

drop policy if exists "stock producer update" on public.stock_items;
create policy "stock producer update" on public.stock_items
for update to authenticated
using (producer_id = auth.uid() and public.is_active_role('producteur'))
with check (producer_id = auth.uid() and public.is_active_role('producteur'));

drop policy if exists "stock producer delete" on public.stock_items;
create policy "stock producer delete" on public.stock_items
for delete to authenticated
using (producer_id = auth.uid() and public.is_active_role('producteur'));

drop policy if exists "stock items admin full access" on public.stock_items;
create policy "stock items admin full access" on public.stock_items
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "orders_select" on public.orders;
drop policy if exists "orders_insert_boutique" on public.orders;
drop policy if exists "orders_update_limited" on public.orders;

drop policy if exists "orders read by parties and eligible roles" on public.orders;
create policy "orders read by parties and eligible roles" on public.orders
for select to authenticated using (public.can_view_order(id));

drop policy if exists "orders admin full access" on public.orders;
create policy "orders admin full access" on public.orders
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "boutique create own pending orders" on public.orders;
create policy "boutique create own pending orders" on public.orders
for insert to authenticated
with check (
  status = 'pending'
  and producer_id is null
  and total_fcfa is null
  and commission_fcfa is null
  and commission_status = 'none'
  and (
    (boutique_id = auth.uid() and entered_by is null and public.is_active_role('boutique'))
    or (
      entered_by = auth.uid()
      and public.is_active_role('relais')
      and exists (
        select 1 from public.profiles p
        where p.id = boutique_id and p.role = 'boutique' and p.is_active
      )
    )
  )
);

drop policy if exists "order items read by order parties" on public.order_items;
create policy "order items read by order parties" on public.order_items
for select to authenticated using (public.can_view_order(order_id));

drop policy if exists "order parties add items to pending orders" on public.order_items;
create policy "order parties add items to pending orders" on public.order_items
for insert to authenticated
with check (
  exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.status = 'pending'
      and (
        (o.boutique_id = auth.uid() and public.is_active_role('boutique'))
        or (o.entered_by = auth.uid() and public.is_active_role('relais'))
      )
  )
);

drop policy if exists "order items admin full access" on public.order_items;
create policy "order items admin full access" on public.order_items
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "deliveries read by assigned parties and eligible drivers" on public.deliveries;
create policy "deliveries read by assigned parties and eligible drivers" on public.deliveries
for select to authenticated using (public.can_view_delivery(id));

drop policy if exists "deliveries admin full access" on public.deliveries;
create policy "deliveries admin full access" on public.deliveries
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "payments read by parties" on public.payments;
create policy "payments read by parties" on public.payments
for select to authenticated
using (public.is_admin() or declared_by = auth.uid() or public.can_view_order(order_id));

drop policy if exists "payments admin full access" on public.payments;
create policy "payments admin full access" on public.payments
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "parties declare payments" on public.payments;
create policy "parties declare payments" on public.payments
for insert to authenticated
with check (
  declared_by = auth.uid()
  and status = 'declared'
  and public.can_view_order(order_id)
  and (
    (kind = 'commission' and public.is_active_role('producteur'))
    or (kind = 'order_payment' and public.is_active_role('boutique'))
  )
);

grant usage on schema public to authenticated;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant insert (id, phone, full_name, role, city, zone, is_active, must_change_pin, created_by, created_at)
  on public.profiles to authenticated;
grant update (phone, full_name, role, city, zone, is_active, must_change_pin, created_by, created_at)
  on public.profiles to authenticated;
grant delete on public.profiles to authenticated;
grant select on public.settings to authenticated;
grant insert, update, delete on public.settings to authenticated;
grant select, insert, update, delete on public.stock_items to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant usage on sequence public.order_no_seq to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
grant select, insert, update, delete on public.payments to authenticated;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.protect_profile_admin_fields() from public, anon, authenticated;
revoke all on function public.is_active_role(public.user_role) from public, anon;
revoke all on function public.is_active_producer(uuid) from public, anon;
revoke all on function public.can_view_order(uuid) from public, anon;
revoke all on function public.can_view_delivery(uuid) from public, anon;
revoke all on function public.accept_order(uuid, integer) from public, anon;
revoke all on function public.create_order(uuid, text, text, jsonb) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.accept_delivery(uuid) from public, anon;
revoke all on function public.set_delivery_status(uuid, public.delivery_status) from public, anon;
revoke all on function public.confirm_delivery_received(uuid) from public, anon;
revoke all on function public.confirm_order_payment(uuid) from public, anon;
revoke all on function public.report_commission(uuid, public.pay_method, text) from public, anon;
revoke all on function public.admin_confirm_payment(uuid, boolean) from public, anon;
revoke all on function public.admin_set_user_active(uuid, boolean) from public, anon;
revoke all on function public.admin_dashboard_summary() from public, anon;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_role(public.user_role) to authenticated;
grant execute on function public.is_active_producer(uuid) to authenticated;
grant execute on function public.can_view_order(uuid) to authenticated;
grant execute on function public.can_view_delivery(uuid) to authenticated;
grant execute on function public.accept_order(uuid, integer) to authenticated;
grant execute on function public.create_order(uuid, text, text, jsonb) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.accept_delivery(uuid) to authenticated;
grant execute on function public.set_delivery_status(uuid, public.delivery_status) to authenticated;
grant execute on function public.confirm_delivery_received(uuid) to authenticated;
grant execute on function public.confirm_order_payment(uuid) to authenticated;
grant execute on function public.report_commission(uuid, public.pay_method, text) to authenticated;
grant execute on function public.admin_confirm_payment(uuid, boolean) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.admin_dashboard_summary() to authenticated;
