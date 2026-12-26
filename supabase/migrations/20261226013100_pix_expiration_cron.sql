create extension if not exists pg_cron;
select cron.schedule('la-melanina-expire-pix', '* * * * *',
  $$select melanina_private.expire_pix_holds()$$);
-- Session capabilities are short-lived. Never delete an appointment or a receipt.
select cron.schedule('la-melanina-clean-pix-sessions', '17 * * * *',
  $$delete from melanina_private.pix_sessions where created_at < now() - interval '24 hours'$$);
