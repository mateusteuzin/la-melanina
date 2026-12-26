-- Register a cancellation and any amounts already returned outside the app.
-- Preserve every receipt. Each reversal refers to one full original payment.
create function public.cancel_booking(
  p_id uuid, p_expected_history integer, p_payment_ids text[], p_patch jsonb
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a jsonb;
  receipt jsonb;
  payment_id text;
  recorded_on text := to_char(now() at time zone 'America/Fortaleza', 'YYYY-MM-DD');
begin
  if not public.is_studio_admin() then
    raise exception 'Acesso administrativo necessário.';
  end if;

  perform pg_advisory_xact_lock(761954201);
  select data into a from public.appointments where id = p_id for update;
  if a is null then raise exception 'Agendamento não encontrado.'; end if;
  if p_expected_history is null or jsonb_array_length(a->'history') is distinct from p_expected_history then
    raise exception 'A reserva mudou. Atualize a agenda e confira os pagamentos.';
  end if;
  if p_payment_ids is null or cardinality(p_payment_ids) > jsonb_array_length(a->'payments') then
    raise exception 'Seleção de pagamentos inválida.';
  end if;

  if a->>'status' <> 'cancelado' then
    -- Reuse the usual checks and history. Never move a booking when cancelling.
    perform public.update_booking(p_id, jsonb_build_object(
      'status', 'cancelado', 'name', p_patch->>'name',
      'phone', p_patch->>'phone', 'notes', p_patch->>'notes'
    ));
    select data into a from public.appointments where id = p_id;
  elsif cardinality(p_payment_ids) = 0 then
    raise exception 'Este agendamento já foi cancelado.';
  end if;

  foreach payment_id in array p_payment_ids loop
    select p into receipt from jsonb_array_elements(a->'payments') p
      where p->>'id' = payment_id and not (p ? 'refundOf') and (p->>'amount')::numeric > 0;
    if receipt is null or exists (
      select 1 from jsonb_array_elements(a->'payments') p where p->>'refundOf' = payment_id
    ) then
      raise exception 'Pagamento inválido ou devolução já registrada.';
    end if;

    a := jsonb_set(a, '{payments}', (a->'payments') || jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'refundOf', payment_id, 'amount', -(receipt->>'amount')::numeric,
      'date', recorded_on, 'method', receipt->>'method'
    )));
    a := jsonb_set(a, '{history}', (a->'history') || jsonb_build_array(jsonb_build_object(
      'at', now(), 'by', auth.uid(), 'paymentId', payment_id,
      'message', 'Devolução registrada de R$ ' || replace(round((receipt->>'amount')::numeric, 2)::text, '.', ',')
        || ' (' || (receipt->>'method') || ')'
    )));
  end loop;
  if cardinality(p_payment_ids) > 0 then
    update public.appointments set data = a where id = p_id;
  end if;
end;
$$;

revoke all on function public.cancel_booking(uuid, integer, text[], jsonb) from public, anon, authenticated;
grant execute on function public.cancel_booking(uuid, integer, text[], jsonb) to authenticated;
