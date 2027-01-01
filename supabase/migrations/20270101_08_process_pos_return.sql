create unique index if not exists order_returns_return_number_unique_idx
  on public.order_returns (return_number)
  where return_number is not null;

create or replace function public.process_pos_return(
  p_order_id uuid,
  p_return_number text,
  p_refund_amount numeric,
  p_refund_method text,
  p_reason text,
  p_notes text,
  p_restock_items boolean,
  p_fully_returned boolean,
  p_actor_email text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_staff_role text;
  v_existing_return public.order_returns%rowtype;
  v_order public.orders%rowtype;
  v_order_status text;
  v_return_id uuid;
  v_item jsonb;
  v_order_item public.order_items%rowtype;
  v_product public.products%rowtype;
  v_quantity integer;
  v_unit_price numeric(12,2);
  v_subtotal numeric(12,2);
  v_returned_quantity integer;
  v_stock_before integer;
begin
  v_staff_role := public.current_staff_role();
  if v_staff_role not in ('admin', 'cashier') then
    raise exception 'Only admin and cashier staff can process POS returns' using errcode = '42501';
  end if;

  if p_order_id is null or coalesce(p_return_number, '') = '' then
    raise exception 'Order ID and return number are required';
  end if;
  if p_refund_amount is null or p_refund_amount < 0 or p_refund_amount > 9999999999.99 then
    raise exception 'Refund amount is invalid';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one return item is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_return_number, 0));

  select * into v_existing_return
  from public.order_returns
  where return_number = p_return_number
  limit 1;

  if found then
    if v_existing_return.order_id <> p_order_id then
      raise exception 'Return number % is already associated with a different order', p_return_number;
    end if;
    select status::text into v_order_status
    from public.orders
    where id = p_order_id;
    return jsonb_build_object(
      'order_status', v_order_status,
      'return_id', v_existing_return.id,
      'idempotent_replay', true
    );
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    raise exception 'Order % was not found', p_order_id;
  end if;
  if lower(v_order.status::text) in ('cancelled', 'canceled', 'void', 'voided') then
    raise exception 'Cancelled or voided orders cannot be returned';
  end if;

  insert into public.order_returns (
    order_id,
    return_number,
    refund_amount,
    refund_method,
    reason,
    restock_items,
    notes,
    status,
    created_by
  )
  values (
    p_order_id,
    p_return_number,
    p_refund_amount,
    coalesce(p_refund_method, 'Cash'),
    coalesce(p_reason, ''),
    coalesce(p_restock_items, false),
    coalesce(p_notes, ''),
    'completed',
    auth.uid()
  )
  returning id into v_return_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_quantity := (v_item ->> 'quantity')::integer;
      v_unit_price := (v_item ->> 'unit_price')::numeric(12,2);
      v_subtotal := (v_item ->> 'subtotal')::numeric(12,2);
    exception when others then
      raise exception 'Return item quantity, unit_price, and subtotal must be numeric';
    end;

    if v_quantity <= 0 or v_unit_price < 0 or v_subtotal < 0 then
      raise exception 'Return item values are invalid';
    end if;

    select * into v_order_item
    from public.order_items
    where id = (v_item ->> 'order_item_id')::bigint
      and order_id = p_order_id
    for update;
    if not found then
      raise exception 'An order item does not belong to order %', p_order_id;
    end if;

    if v_order_item.product_id <> (v_item ->> 'product_id')::bigint then
      raise exception 'Return item product does not match the saved order item';
    end if;

    select coalesce(sum(ori.quantity), 0)::integer into v_returned_quantity
    from public.order_return_items ori
    join public.order_returns orr on orr.id = ori.return_id
    where orr.order_id = p_order_id
      and ori.order_item_id = v_order_item.id;
    if v_returned_quantity + v_quantity > v_order_item.quantity then
      raise exception 'Return quantity exceeds the quantity purchased for order item %', v_order_item.id;
    end if;

    insert into public.order_return_items (
      return_id,
      product_id,
      order_item_id,
      quantity,
      unit_price,
      subtotal
    )
    values (
      v_return_id,
      v_order_item.product_id,
      v_order_item.id,
      v_quantity,
      v_unit_price,
      v_subtotal
    );

    if coalesce(p_restock_items, false) then
      select * into v_product
      from public.products
      where id = v_order_item.product_id
      for update;
      if not found then
        raise exception 'Product % was not found', v_order_item.product_id;
      end if;

      v_stock_before := v_product.stock;
      update public.products
      set stock = v_stock_before + v_quantity
      where id = v_product.id;

      insert into public.inventory_logs (
        product_id,
        product_title,
        change_amount,
        stock_before,
        stock_after,
        reason,
        reference_id,
        actor_email,
        notes
      )
      values (
        v_product.id,
        v_product.title,
        v_quantity,
        v_stock_before,
        v_stock_before + v_quantity,
        'return',
        p_return_number,
        p_actor_email,
        coalesce(p_notes, '')
      );
    end if;
  end loop;

  v_order_status := case when p_fully_returned then 'Cancelled' else 'Partially Returned' end;
  update public.orders
  set status = v_order_status::public.order_status
  where id = p_order_id;

  return jsonb_build_object(
    'order_status', v_order_status,
    'return_id', v_return_id,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.process_pos_return(
  uuid,
  text,
  numeric,
  text,
  text,
  text,
  boolean,
  boolean,
  text,
  jsonb
) from public;
grant execute on function public.process_pos_return(
  uuid,
  text,
  numeric,
  text,
  text,
  text,
  boolean,
  boolean,
  text,
  jsonb
) to authenticated;
