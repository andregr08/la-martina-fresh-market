-- ============================================================
-- EDITAR GASTOS
-- ============================================================

create or replace function public.update_expense(
  p_expense_id uuid,
  p_category_id uuid,
  p_amount numeric,
  p_description text,
  p_payment_method text,
  p_notes text,
  p_expense_date timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_result jsonb;
begin

  if p_expense_id is null then
    raise exception 'Gasto inválido.';
  end if;

  if p_category_id is null then
    raise exception 'Selecciona una categoría.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El importe debe ser mayor a cero.';
  end if;

  if trim(coalesce(p_description, '')) = '' then
    raise exception 'La descripción es obligatoria.';
  end if;

  if p_payment_method not in (
    'cash',
    'card',
    'transfer'
  ) then
    raise exception 'Método de pago inválido.';
  end if;

  update public.expenses
  set
    category_id = p_category_id,
    amount = round(p_amount, 2),
    description = trim(p_description),
    payment_method = p_payment_method,
    notes = nullif(trim(coalesce(p_notes, '')), ''),
    expense_date = p_expense_date
  where id = p_expense_id;

  if not found then
    raise exception 'No se encontró el gasto.';
  end if;

  select jsonb_build_object(
    'success', true,
    'id', e.id,
    'amount', e.amount,
    'description', e.description,
    'payment_method', e.payment_method,
    'expense_date', e.expense_date
  )
  into v_result
  from public.expenses e
  where e.id = p_expense_id;

  return v_result;

end;
$function$;

grant execute
on function public.update_expense(
  uuid,
  uuid,
  numeric,
  text,
  text,
  text,
  timestamptz
)
to authenticated;
