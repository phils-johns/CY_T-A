begin;

alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.stock_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.deliveries enable row level security;
alter table public.payments enable row level security;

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
      new.id is distinct from old.id
      or new.phone is distinct from old.phone
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.must_change_pin is distinct from old.must_change_pin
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

drop policy if exists "profiles admin full access" on public.profiles;
create policy "profiles admin full access" on public.profiles
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "settings admin full access" on public.settings;
create policy "settings admin full access" on public.settings
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "stock items admin full access" on public.stock_items;
create policy "stock items admin full access" on public.stock_items
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "orders_select" on public.orders;
drop policy if exists "orders_insert_boutique" on public.orders;
drop policy if exists "orders_update_limited" on public.orders;
drop policy if exists "orders admin full access" on public.orders;
create policy "orders admin full access" on public.orders
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "order items admin full access" on public.order_items;
create policy "order items admin full access" on public.order_items
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "deliveries admin full access" on public.deliveries;
create policy "deliveries admin full access" on public.deliveries
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "payments admin full access" on public.payments;
create policy "payments admin full access" on public.payments
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

grant execute on function public.is_admin() to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.settings to authenticated;
grant select, insert, update, delete on public.stock_items to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
grant select, insert, update, delete on public.deliveries to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant usage on sequence public.order_no_seq to authenticated;

revoke all on function public.protect_profile_admin_fields() from public, anon, authenticated;

do $$
begin
  update public.profiles
  set role = 'admin', is_active = true
  where phone = '22872100411';

  if not found then
    raise exception 'Le profil 22872100411 est introuvable. Créez d’abord ce compte dans l’application.';
  end if;
end;
$$;

commit;
