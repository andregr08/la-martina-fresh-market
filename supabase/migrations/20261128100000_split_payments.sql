-- ============================================================
-- PAGOS DIVIDIDOS - LA MARTINA FRESH MARKET
-- ============================================================

create table if not exists public.sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  payment_method text not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now(),

  constraint sale_payments_method_check
    check (payment_method in ('cash', 'card', 'transfer')),

  constraint sale_payments_amount_check
    check (amount > 0)
);

create index if not exists sale_payments_sale_id_idx
on public.sale_payments(sale_id);

grant select on public.sale_payments to authenticated;

alter table public.sale_payments enable row level security;

drop policy if exists "Authenticated can read sale payments"
on public.sale_payments;

create policy "Authenticated can read sale payments"
on public.sale_payments
for select
to authenticated
using (true);


-- ============================================================
-- PERMITIR 'split' EN SALES.PAYMENT_METHOD
-- ============================================================

do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t
      on t.oid = c.conrelid
    join pg_namespace n
      on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'sales'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid)
        ilike '%payment_method%'
  loop
    execute format(
      'alter table public.sales drop constraint %I',
      r.conname
    );
  end loop;
end
$$;

alter table public.sales
drop constraint if exists sales_payment_method_check_v2;

alter table public.sales
add constraint sales_payment_method_check_v2
check (
  payment_method in (
    'cash',
    'card',
    'transfer',
    'split'
  )
);


-- ============================================================
-- PERMITIR 'split' EN RESTAURANT_ORDERS
-- ============================================================

do $$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t
      on t.oid = c.conrelid
    join pg_namespace n
      on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'restaurant_orders'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid)
        ilike '%payment_method%'
  loop
    execute format(
      'alter table public.restaurant_orders drop constraint %I',
      r.conname
    );
  end loop;
end
$$;

alter table public.restaurant_orders
drop constraint if exists restaurant_orders_payment_method_check_v2;

alter table public.restaurant_orders
add constraint restaurant_orders_payment_method_check_v2
check (
  payment_method is null
  or payment_method in (
    'cash',
    'card',
    'transfer',
    'split'
  )
);


-- ============================================================
-- REGISTRAR VENTA DE RESTAURANTE CON PAGO DIVIDIDO
--
-- Se reutiliza register_restaurant_sale para conservar:
-- inventario, recetas, tickets, folios, caja, etc.
--
-- Se llama internamente como tarjeta para evitar registrar
-- TODO el total como efectivo. Después se guarda el desglose
-- correcto en sale_payments.
-- ============================================================

create or replace function public.register_restaurant_split_sale(
  p_items jsonb,
  p_payments jsonb,
  p_discount numeric,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_result jsonb;
  v_sale_id uuid;
  v_total numeric(12,2);
  v_payment_total numeric(12,2);
  v_payment jsonb;
  v_method text;
  v_amount numeric(12,2);
begin

  if p_payments is null
     or jsonb_typeof(p_payments) <> 'array'
     or jsonb_array_length(p_payments) = 0 then
    raise exception 'Agrega al menos un método de pago.';
  end if;

  -- Crear la venta usando toda la lógica que ya existe.
  -- "card" se usa solo como método temporal interno.
  select public.register_restaurant_sale(
    p_items => p_items,
    p_payment_method => 'card',
    p_discount => p_discount,
    p_notes => p_notes
  )
  into v_result;

  v_sale_id :=
    (v_result ->> 'sale_id')::uuid;

  v_total :=
    round(
      (v_result ->> 'total')::numeric,
      2
    );

  select
    round(
      coalesce(
        sum(
          (value ->> 'amount')::numeric
        ),
        0
      ),
      2
    )
  into v_payment_total
  from jsonb_array_elements(
    p_payments
  );

  if v_payment_total <> v_total then
    raise exception
      'La suma de los pagos (%) no coincide con el total de la venta (%).',
      v_payment_total,
      v_total;
  end if;

  delete from public.sale_payments
  where sale_id = v_sale_id;

  for v_payment in
    select value
    from jsonb_array_elements(
      p_payments
    )
  loop

    v_method :=
      v_payment ->> 'payment_method';

    v_amount :=
      round(
        (v_payment ->> 'amount')::numeric,
        2
      );

    if v_method not in (
      'cash',
      'card',
      'transfer'
    ) then
      raise exception
        'Método de pago inválido: %',
        v_method;
    end if;

    if v_amount > 0 then
      insert into public.sale_payments (
        sale_id,
        payment_method,
        amount
      )
      values (
        v_sale_id,
        v_method,
        v_amount
      );
    end if;

  end loop;

  update public.sales
  set payment_method = 'split'
  where id = v_sale_id;

  return v_result ||
    jsonb_build_object(
      'payment_method',
      'split',
      'payments',
      p_payments
    );

end;
$function$;

grant execute
on function public.register_restaurant_split_sale(
  jsonb,
  jsonb,
  numeric,
  text
)
to authenticated;


-- ============================================================
-- CERRAR PEDIDOS COMO PAGO DIVIDIDO
-- ============================================================

create or replace function public.close_restaurant_orders_split(
  p_order_ids uuid[],
  p_sale_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
begin

  perform public.close_restaurant_orders(
    p_order_ids => p_order_ids,
    p_payment_method => 'card',
    p_sale_id => p_sale_id
  );

  update public.restaurant_orders
  set payment_method = 'split'
  where id = any(p_order_ids);

end;
$function$;

grant execute
on function public.close_restaurant_orders_split(
  uuid[],
  uuid
)
to authenticated;
