create or replace function public.get_restaurant_order_for_edit(
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_result jsonb;
begin

  select jsonb_build_object(
    'id', o.id,
    'order_number', o.order_number,
    'order_type', o.order_type,
    'table_number', o.table_number,
    'notes', o.notes,
    'status', o.status,
    'subtotal', o.subtotal,
    'total', o.total,
    'items',
      coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'product_id', i.product_id,
              'variant_id', i.variant_id,
              'product_name', i.product_name,
              'variant_name', i.variant_name,
              'quantity', i.quantity,
              'unit_price', i.unit_price,
              'line_total', i.line_total,
              'fruit_selections',
                coalesce(
                  i.fruit_selections,
                  '[]'::jsonb
                ),
              'customization',
                i.customization
            )
            order by i.created_at
          )
          from public.restaurant_order_items i
          where i.order_id = o.id
        ),
        '[]'::jsonb
      )
  )
  into v_result
  from public.restaurant_orders o
  where o.id = p_order_id
    and o.status not in (
      'paid',
      'cancelled'
    )
    and o.sale_id is null;

  if v_result is null then
    raise exception
      'El pedido ya fue pagado, cancelado o no existe.';
  end if;

  return v_result;

end;
$function$;

grant execute
on function public.get_restaurant_order_for_edit(uuid)
to authenticated;


create or replace function public.cancel_restaurant_order(
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_number bigint;
begin

  update public.restaurant_orders
  set
    status = 'cancelled',
    updated_at = now()
  where id = p_order_id
    and status not in (
      'paid',
      'cancelled'
    )
    and sale_id is null
  returning order_number
  into v_number;

  if not found then
    raise exception
      'El pedido ya fue pagado, cancelado o no existe.';
  end if;

  return jsonb_build_object(
    'success', true,
    'order_number', v_number
  );

end;
$function$;

grant execute
on function public.cancel_restaurant_order(uuid)
to authenticated;


create or replace function public.update_restaurant_order(
  p_order_id uuid,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_order_number bigint;
  v_subtotal numeric(12,2) := 0;

  v_item jsonb;
  v_variant_id uuid;
  v_quantity integer;

  v_unit_price numeric(12,2);
  v_product_id uuid;
  v_product_name text;
  v_variant_name text;

  v_line_total numeric(12,2);

  v_fruit_selections jsonb;
  v_customization jsonb;
begin

  select order_number
  into v_order_number
  from public.restaurant_orders
  where id = p_order_id
    and status not in (
      'paid',
      'cancelled'
    )
    and sale_id is null
  for update;

  if not found then
    raise exception
      'El pedido ya fue pagado, cancelado o no existe.';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception
      'El pedido debe tener al menos un producto.';
  end if;

  delete from public.restaurant_order_items
  where order_id = p_order_id;

  for v_item in
    select value
    from jsonb_array_elements(p_items)
  loop

    begin
      v_variant_id :=
        (v_item ->> 'variant_id')::uuid;

      v_quantity :=
        coalesce(
          (v_item ->> 'quantity')::integer,
          0
        );
    exception
      when others then
        raise exception
          'Uno de los productos es inválido.';
    end;

    if v_quantity < 1
       or v_quantity > 50 then
      raise exception
        'Cantidad inválida.';
    end if;

    select
      rv.sale_price,
      rp.id,
      rp.name,
      rv.name
    into
      v_unit_price,
      v_product_id,
      v_product_name,
      v_variant_name
    from public.restaurant_variants rv
    join public.restaurant_products rp
      on rp.id =
        rv.restaurant_product_id
    where rv.id = v_variant_id
      and rv.active = true
      and rp.active = true;

    if not found then
      raise exception
        'Uno de los productos ya no está disponible.';
    end if;

    v_fruit_selections :=
      case
        when jsonb_typeof(
          v_item -> 'fruit_selections'
        ) = 'array'
          then
            v_item -> 'fruit_selections'
        else
          '[]'::jsonb
      end;

    v_customization :=
      case
        when jsonb_typeof(
          v_item -> 'customization'
        ) = 'object'
          then
            v_item -> 'customization'
        else
          null
      end;

    v_line_total :=
      round(
        (
          v_unit_price *
          v_quantity
        )::numeric,
        2
      );

    insert into public.restaurant_order_items (
      order_id,
      product_id,
      variant_id,
      product_name,
      variant_name,
      quantity,
      unit_price,
      line_total,
      fruit_selections,
      customization
    )
    values (
      p_order_id,
      v_product_id,
      v_variant_id,
      v_product_name,
      v_variant_name,
      v_quantity,
      v_unit_price,
      v_line_total,
      v_fruit_selections,
      v_customization
    );

    v_subtotal :=
      v_subtotal +
      v_line_total;

  end loop;

  update public.restaurant_orders
  set
    subtotal = v_subtotal,
    total = v_subtotal,
    notes =
      nullif(
        trim(
          coalesce(
            p_notes,
            ''
          )
        ),
        ''
      ),

    -- Importante:
    -- si cocina ya lo tenía preparando/listo,
    -- al modificar vuelve a Pendiente.
    status = 'pending',
    updated_at = now()
  where id = p_order_id;

  return jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'order_number', v_order_number,
    'total', v_subtotal
  );

end;
$function$;

grant execute
on function public.update_restaurant_order(
  uuid,
  text,
  jsonb
)
to authenticated;
