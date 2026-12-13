-- Extend only natural-bronze capacity. Preserve appointments and other opening hours.
set lock_timeout = '5s';
select pg_advisory_xact_lock(761954201);
do $migration$
declare f record; definition text;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='melanina_private' and p.proname='validate_booking')
 or (n.nspname='public' and p.proname in ('unavailable_times','save_booking_hours','add_block')) loop
  definition:=pg_get_functiondef(f.oid);
  definition:=replace(definition,'1[0-2]','1[0-4]');
  definition:=replace(definition,'<>12','<>14');
  definition:=regexp_replace(definition,'>=12([ )])',E'>=14\\1','g');
  definition:=replace(definition,'12 vagas','14 vagas');
  definition:=replace(definition,'1 a 12.','1 a 14.');
  definition:=replace(definition,'''Vaga 11'',''Vaga 12'']','''Vaga 11'',''Vaga 12'',''Vaga 13'',''Vaga 14'']');
  execute definition;
 end loop;
 update public.booking_hours set data=jsonb_set(data,'{natural}',
  (select jsonb_agg('Vaga '||i order by i) from generate_series(1,14) i)) where id;
end;
$migration$;
