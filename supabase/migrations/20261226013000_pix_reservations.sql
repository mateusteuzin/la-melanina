-- Only bookings started through start_pix_booking get a deadline. Legacy requests,
-- admin bookings, payment history and the studio's opening hours stay untouched.
set lock_timeout = '5s';

create table melanina_private.pix_sessions (
  token uuid primary key,
  booking_id uuid not null unique references public.appointments(id),
  created_at timestamptz not null default now(),
  subscription jsonb
);
revoke all on melanina_private.pix_sessions from public, anon, authenticated;

-- A change of time, a payment, a report from the customer or an admin decision
-- permanently removes this hold from the expiration job (even if reopened later).
create function melanina_private.finish_pix_hold()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.data->>'status' <> 'pendente' or new.data->'payments' <> '[]'::jsonb
    or new.data ? 'pixReportedAt' or old.data->>'date' is distinct from new.data->>'date'
    or old.data->>'time' is distinct from new.data->>'time' then
    new.data := new.data - 'pixDeadline';
  end if;
  return new;
end;
$$;
revoke all on function melanina_private.finish_pix_hold() from public, anon, authenticated;
create trigger finish_pix_hold before update of data on public.appointments
for each row when (old.data ? 'pixDeadline')
execute function melanina_private.finish_pix_hold();

create index appointments_pix_holds on public.appointments (id) where data ? 'pixDeadline';

create function melanina_private.expire_pix_holds(only_id uuid default null)
returns integer language plpgsql set search_path = '' as $$
declare n integer;
begin
  if not exists (select from public.appointments where data ? 'pixDeadline'
      and (data->>'pixDeadline')::timestamptz <= clock_timestamp()
      and (only_id is null or id = only_id)) then return 0; end if;
  perform pg_advisory_xact_lock(761954201);
  update public.appointments
  set data = data || jsonb_build_object(
    'status', 'cancelado', 'pixExpiredAt', clock_timestamp(),
    'history', (data->'history') || jsonb_build_array(jsonb_build_object(
      'at', clock_timestamp(), 'message', 'Cancelamento automático. Prazo de 3 horas encerrado sem aviso de Pix ou pagamento registrado.')))
  where data ? 'pixDeadline' and (only_id is null or id = only_id)
    and (data->>'pixDeadline')::timestamptz <= clock_timestamp()
    and data->>'status' = 'pendente' and not data ? 'pixReportedAt'
    and data->'payments' = '[]'::jsonb;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function melanina_private.expire_pix_holds(uuid) from public, anon, authenticated;

-- A random capability, never the phone number or appointment id. Return only
-- checkout details. A customer's report never confirms a booking or adds money.
create function public.pix_booking(p_token uuid, p_report boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a jsonb; bid uuid;
begin
  select booking_id into bid from melanina_private.pix_sessions
    where token = p_token and created_at > now() - interval '24 hours';
  if bid is null then return null; end if;
  if p_report then
    perform pg_advisory_xact_lock(761954201);
    update public.appointments set data = data || jsonb_build_object(
      'pixReportedAt', clock_timestamp(),
      'history', (data->'history') || jsonb_build_array(jsonb_build_object(
        'at', clock_timestamp(), 'message', 'Cliente informou o Pix. Conferir comprovante e registrar o recebimento.')))
    where id = bid and data->>'status' = 'pendente' and data ? 'pixDeadline'
      and (data->>'pixDeadline')::timestamptz > clock_timestamp()
      and not data ? 'pixReportedAt' and data->'payments' = '[]'::jsonb;
  end if;
  perform melanina_private.expire_pix_holds(bid);
  select data into a from public.appointments where id = bid;
  return jsonb_build_object(
    'state', case
      when a->>'status' in ('cancelado','faltou') then
        case when a ? 'pixExpiredAt' then 'expired' else 'cancelled' end
      when a->>'status' in ('confirmado','concluido') then 'confirmed'
      when a->'payments' <> '[]'::jsonb then 'received'
      when a ? 'pixReportedAt' then 'review'
      when a ? 'pixDeadline' then 'waiting'
      else 'changed' end,
    'deadline', a->'pixDeadline', 'now', clock_timestamp(),
    'service', a->'serviceName', 'date', a->'date', 'time', a->'time', 'total', a->'amount'
  );
end;
$$;

create function public.start_pix_booking(p_input jsonb, p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare bid uuid; a jsonb;
begin
  if p_token is null or substr(p_token::text, 15, 1) <> '4' then raise exception 'Atualize o site e tente novamente.'; end if;
  perform pg_advisory_xact_lock(761954201);
  if exists (select from melanina_private.pix_sessions where token = p_token) then
    return public.pix_booking(p_token);
  end if;
  perform melanina_private.expire_pix_holds();
  bid := public.create_booking(p_input, false);
  select data into a from public.appointments where id = bid;
  if ((a->>'date')::date + case when a->>'category' = 'natural' then time '10:00'
      else (a->>'time')::time end) at time zone 'America/Fortaleza' <= clock_timestamp() then
    raise exception 'Este horário já passou. Escolha outro.';
  end if;
  insert into melanina_private.pix_sessions (token, booking_id) values (p_token, bid);
  update public.appointments set data = data || jsonb_build_object(
    'pixDeadline', clock_timestamp() + interval '3 hours') where id = bid;
  return public.pix_booking(p_token);
end;
$$;
revoke all on function public.start_pix_booking(jsonb, uuid), public.pix_booking(uuid, boolean) from public;
grant execute on function public.start_pix_booking(jsonb, uuid), public.pix_booking(uuid, boolean) to anon, authenticated;
