-- Opt-in Web Push. The device receives a generic notice only, without names,
-- phone numbers, booking references or any payment details.
create extension if not exists pg_net with schema extensions;
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'pix_push_worker');

alter table melanina_private.pix_sessions
  add column attempts smallint not null default 0,
  add column next_attempt timestamptz not null default now();

create function public.pix_push_key()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret::jsonb->>'publicKey' from vault.decrypted_secrets
    where name = 'pix_push_vapid';
$$;

create function public.subscribe_pix_expiry(p_token uuid, p_subscription jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare endpoint text := p_subscription->>'endpoint';
begin
  if endpoint is null or length(endpoint) > 2048 or
      endpoint !~ '^https://(fcm\.googleapis\.com/(fcm/send|wp)|updates\.push\.services\.mozilla\.com/wpush/v[12]|web\.push\.apple\.com)/[A-Za-z0-9_:=.-]+$' then
    raise exception 'Este navegador não é compatível com o aviso.';
  end if;
  update melanina_private.pix_sessions s
    set subscription = jsonb_build_object('endpoint',endpoint)
    from public.appointments a where a.id = s.booking_id and s.token = p_token
    and a.data->>'status' = 'pendente' and a.data ? 'pixDeadline'
    and (a.data->>'pixDeadline')::timestamptz > clock_timestamp();
  if not found then raise exception 'Prazo encerrado.'; end if;
end;
$$;
revoke all on function public.pix_push_key(), public.subscribe_pix_expiry(uuid,jsonb) from public;
grant execute on function public.pix_push_key(), public.subscribe_pix_expiry(uuid,jsonb) to anon, authenticated;

-- Only the worker can claim eligible jobs, with a short retry lease.
create function public.claim_pix_push(p_auth text, p_keys jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare keys jsonb; jobs jsonb;
begin
  if not exists (select from vault.decrypted_secrets where name='pix_push_worker' and decrypted_secret=p_auth) then
    return null;
  end if;
  perform pg_advisory_xact_lock(761954202);
  select decrypted_secret::jsonb into keys from vault.decrypted_secrets where name='pix_push_vapid';
  if keys is null then
    if p_keys is null then return '{"init":true}'::jsonb; end if;
    perform vault.create_secret(p_keys::text, 'pix_push_vapid');
    keys := p_keys;
  end if;
  with claimed as (
    update melanina_private.pix_sessions s set attempts = attempts+1, next_attempt = now() + interval '2 minutes'
    where booking_id in (
      select b.booking_id from melanina_private.pix_sessions b join public.appointments a on b.booking_id=a.id
      where b.subscription is not null and b.next_attempt <= now() and b.attempts < 4
        and a.data->>'status'='cancelado' and (a.data->>'pixExpiredAt')::timestamptz > now()-interval '30 minutes'
      order by b.created_at limit 10
    ) returning s.booking_id, s.subscription->>'endpoint' endpoint
  ) select jsonb_agg(to_jsonb(c)) into jobs from claimed c;
  return jsonb_build_object('keys',keys,'jobs',coalesce(jobs,'[]'::jsonb));
end;
$$;

create function public.finish_pix_push(p_done uuid[])
returns void language sql security definer set search_path = '' as $$
  update melanina_private.pix_sessions set subscription = null where booking_id = any(p_done);
$$;
revoke all on function public.claim_pix_push(text,jsonb), public.finish_pix_push(uuid[]) from public, anon, authenticated;
grant execute on function public.claim_pix_push(text,jsonb), public.finish_pix_push(uuid[]) to service_role;

-- Only wake the worker when a notice is due, or for initial key generation.
create function melanina_private.dispatch_pix_push()
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select from vault.secrets where name='pix_push_vapid') or exists (
    select from melanina_private.pix_sessions s join public.appointments a on s.booking_id=a.id
    where s.subscription is not null and s.next_attempt <= now() and s.attempts < 4
      and a.data->>'status'='cancelado' and (a.data->>'pixExpiredAt')::timestamptz > now()-interval '30 minutes'
  ) then
    perform net.http_post(
      url := 'https://hlzdlgdoabnzzwlhgqtn.supabase.co/functions/v1/pix-expiry',
      headers := jsonb_build_object('Content-Type','application/json','x-pix-worker',
        (select decrypted_secret from vault.decrypted_secrets where name='pix_push_worker')),
      body := '{}'::jsonb, timeout_milliseconds := 20000
    );
  end if;
end;
$$;
revoke all on function melanina_private.dispatch_pix_push() from public, anon, authenticated;
select cron.schedule('la-melanina-pix-push','* * * * *', $$select melanina_private.dispatch_pix_push()$$);
select melanina_private.dispatch_pix_push();
