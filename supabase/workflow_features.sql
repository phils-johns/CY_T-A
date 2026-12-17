begin;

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
  if p_boutique_id is null then
    raise exception 'La boutique est obligatoire';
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

  if v_kind = 'commission' then
    update public.orders
    set commission_status = case when p_approved then 'settled' else 'due' end
    where id = v_order_id;
  end if;
end;
$$;

revoke all on function public.create_order(uuid, text, text, jsonb) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.confirm_delivery_received(uuid) from public, anon;
revoke all on function public.accept_delivery(uuid) from public, anon;
revoke all on function public.set_delivery_status(uuid, public.delivery_status) from public, anon;
revoke all on function public.admin_confirm_payment(uuid, boolean) from public, anon;
revoke all on function public.can_view_order(uuid) from public, anon;
revoke all on function public.can_view_delivery(uuid) from public, anon;
grant execute on function public.create_order(uuid, text, text, jsonb) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.confirm_delivery_received(uuid) to authenticated;
grant execute on function public.accept_delivery(uuid) to authenticated;
grant execute on function public.set_delivery_status(uuid, public.delivery_status) to authenticated;
grant execute on function public.can_view_order(uuid) to authenticated;
grant execute on function public.can_view_delivery(uuid) to authenticated;
grant execute on function public.admin_confirm_payment(uuid, boolean) to authenticated;

commit;
