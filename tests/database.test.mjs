import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db=new PGlite();
const admin='00000000-0000-4000-8000-000000000001';
let date; let periodDate; let id;
const query=(sql,args=[])=>db.query(sql,args);
const migration=(name)=>readFileSync(new URL(`../supabase/${name}`,import.meta.url),'utf8').replace(/^\uFEFF/,'');
const role=async(r,user='')=>{await db.exec('reset role');await query("select set_config('test.uid',$1,false)",[user]);await db.exec('set role '+r);};
const input=(time='09:00',serviceId='duplo')=>({name:'Cliente de teste',phone:'88999999999',serviceId,date,time,notes:'Teste',addons:[],amount:1,status:'concluido'});
before(async()=>{
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
 await db.exec(migration('001_admin.sql'));
 await db.exec(migration('002_booking_hours.sql'));
 await db.exec(migration('003_natural_daily_slots.sql'));
 await db.exec(migration('004_reliable_availability_blocks.sql'));
 await query('insert into auth.users values($1)',[admin]);await query('insert into public.admin_members values($1)',[admin]);
 const r=await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+1,current_date+7,interval '1 day') d where extract(dow from d)<>1 limit 1");date=r.rows[0].d;
 const p=await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+8,current_date+20,interval '1 day') d where extract(dow from d)<>1 limit 1");periodDate=p.rows[0].d;
});
after(()=>db.close());
test('catálogo público disponível; dados de clientes privados',async()=>{
 await role('anon');assert.equal((await query('select count(*) n from public.services')).rows[0].n,9);
 await assert.rejects(query('select * from public.appointments'),/permission denied/);
 await assert.rejects(query('select * from public.blocks'),/permission denied/);
 await assert.rejects(query('select * from public.admin_members'),/permission denied/);
});
test('reserva pública calcula preço real e impede elevar situação',async()=>{
 await role('anon');const r=await query('select public.create_booking($1::jsonb,false) id',[JSON.stringify(input())]);id=r.rows[0].id;
 await role('authenticated',admin);const a=(await query('select data from public.appointments where id=$1',[id])).rows[0].data;
 assert.equal(a.amount,145);assert.equal(a.status,'pendente');assert.equal(a.duration,120);
});
test('reserva e remarcação respeitam a duração; consulta só revela horários',async()=>{
 await role('anon');await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify(input('10:00','solazul'))]),/conflito/);
 const r=await query('select public.unavailable_times($1,$2) times',[date,'solazul']);assert.ok(r.rows[0].times.includes('10:00'));assert.ok(!r.rows[0].times.includes('11:00'));
 assert.ok(!JSON.stringify(r.rows).includes('Cliente'));
});
test('usuário autenticado comum não acessa admin nem cria bloqueios',async()=>{
 await role('authenticated','00000000-0000-4000-8000-000000000002');assert.equal((await query('select * from public.appointments')).rows.length,0);
 await assert.rejects(query('select public.update_booking($1,$2::jsonb)',[id,JSON.stringify({status:'concluido'})]),/administrativo/);
 await assert.rejects(query("select public.add_block($1,'dia','Folga')",[date]),/administrativo/);
 await assert.rejects(query('select public.create_booking($1::jsonb,true)',[JSON.stringify(input())]),/administrativo/);
 await assert.rejects(query('insert into public.admin_members values($1)',[admin]),/permission denied/);
});
test('admin registra sinal; sobrepagamento rejeitado e conclusão preserva preço',async()=>{
 await role('authenticated',admin);
 const today=(await query("select to_char((now() at time zone 'America/Fortaleza')::date,'YYYY-MM-DD') d")).rows[0].d;
 await query("select public.record_payment($1,50,$2,'Pix')",[id,today]);
 await assert.rejects(query("select public.record_payment($1,100,$2,'Pix')",[id,today]),/saldo/);
 await query('select public.update_booking($1,$2::jsonb)',[id,JSON.stringify({status:'concluido',amount:1,payments:[]})]);
 const a=(await query('select data from public.appointments where id=$1',[id])).rows[0].data;
 assert.equal(a.amount,145);assert.equal(a.payments[0].amount,50);assert.equal(a.status,'concluido');assert.equal(a.history.length,3);
});
test('bloqueio não sobrepõe atendimento; cancelamento preserva pagamento e libera horário',async()=>{
 await role('authenticated',admin);await assert.rejects(query("select public.add_block($1,'dia','Folga')",[date]),/atendimento/);
 await query('select public.update_booking($1,$2::jsonb)',[id,JSON.stringify({status:'cancelado'})]);
 const a=(await query('select data from public.appointments where id=$1',[id])).rows[0].data;assert.equal(a.payments[0].amount,50);
 await query("select public.add_block($1,'10:00','Compromisso')",[date]);
 await role('anon');await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify(input())]),/conflito/);
 const r=await query('select public.create_booking($1::jsonb,false)',[JSON.stringify(input('11:00','solazul'))]);assert.ok(r.rows.length);
});
test('adicionais duplicados e datas inválidas são rejeitados',async()=>{
 await role('anon');await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input('15:00','solazul'),addons:['tattoo-solar','tattoo-solar']})]),/duplicados/);
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input(),date:'2026-02-31'})]),/out of range/);
});
test('horário ausente é rejeitado e flag admin nula continua sendo solicitação pública',async()=>{
 await role('anon');
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input('15:00','bronze-turbo'),time:null})]),/vaga|horário/i);
 await assert.rejects(query('select public.create_booking($1::jsonb,null)',[JSON.stringify({...input('15:00','solazul'),phone:''})]),/telefone/i);
});
test('bronze natural reserva vagas numeradas e aceita bloquear uma vaga',async()=>{
 await role('anon');
 const n={...input('Vaga 1','bronze-turbo'),phone:'88911111111'};
 await query('select public.create_booking($1::jsonb,false)',[JSON.stringify(n)]);
 await query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...n,time:'Vaga 2'})]);
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify(n)]),/conflito/);
 const unavailable=(await query('select public.unavailable_times($1,$2) times',[date,'bronze-turbo'])).rows[0].times;
 assert.ok(unavailable.includes('Vaga 1'));assert.ok(unavailable.includes('Vaga 2'));
 await role('authenticated',admin);
 await query("select public.add_block($1,'Vaga 3','Pausa')",[date]);
 await role('anon');
 const afterBlock=(await query('select public.unavailable_times($1,$2) times',[date,'bronze-turbo'])).rows[0].times;
 assert.ok(afterBlock.includes('Vaga 1'));assert.ok(afterBlock.includes('Vaga 2'));assert.ok(afterBlock.includes('Vaga 3'));
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...n,time:'Vaga 3'})]),/conflito/);
});
test('bloqueios de período e horário ficam indisponíveis na agenda pública',async()=>{
 await role('authenticated',admin);
 await query("select public.add_block($1,'Manhã (08h-11h)','Pausa')",[periodDate]);
 await query("select public.add_block($1,'15:10','Compromisso')",[periodDate]);
 await role('anon');
 const timed=(await query('select public.unavailable_times($1,$2) times',[periodDate,'solazul'])).rows[0].times;
 assert.ok(timed.includes('08:00'));assert.ok(timed.includes('11:00'));assert.ok(timed.includes('15:00'));assert.ok(timed.includes('16:00'));assert.ok(!timed.includes('17:00'));
 const natural=(await query('select public.unavailable_times($1,$2) times',[periodDate,'bronze-turbo'])).rows[0].times;
 assert.ok(!natural.includes('Vaga 1'));
});

test('weekly configuration supports Monday, weekend slots and 20:30 bookings',async()=>{
 await role('authenticated',admin);
 await db.exec('reset role');
 await db.exec(migration('005_flexible_weekly_hours.sql'));
 await role('authenticated',admin);
 const config=(await query('select public.get_booking_hours() h')).rows[0].h;
 assert.deepEqual(config.cabine,['14:30','15:30','16:30','17:30','18:30','19:30','20:30']);
 assert.deepEqual(config.cabineSaturday,['14:00','15:00','16:00','17:00']);
 assert.deepEqual(config.cabineSunday,['08:00','09:00','10:00','11:00']);
 const monday=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+21,current_date+28,interval '1 day') d where extract(dow from d)=1 limit 1")).rows[0].d;
 await role('anon');
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input('20:30','solazul'),date:monday})]),/fechado/);
 await role('authenticated',admin);
 await query('select public.save_booking_hours($1::jsonb)',[JSON.stringify({...config,openDays:[0,1,2,3,4,5,6]})]);
 await role('anon');
 await query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input('20:30','solazul'),date:monday})]);
 const taken=(await query('select public.unavailable_times($1,$2) times',[monday,'solazul'])).rows[0].times;
 assert.ok(taken.includes('20:30'));
 for(const [dow,valid,invalid] of [[6,'14:00','14:30'],[0,'08:00','20:30']]) {
  const day=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+30,current_date+37,interval '1 day') d where extract(dow from d)=$1 limit 1",[dow])).rows[0].d;
  await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input(invalid,'solazul'),date:day})]),/dispon/);
  await query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input(valid,'solazul'),date:day})]);
 }
 await role('authenticated',admin);
 await assert.rejects(query('select public.save_booking_hours($1::jsonb)',[JSON.stringify({...config,openDays:[7]})]),/semana/);
 await query('select public.save_booking_hours($1::jsonb)',[JSON.stringify({...config,openDays:[]})]);
 await role('anon');
 const closed=(await query('select public.unavailable_times($1,$2) times',[monday,'solazul'])).rows[0].times;
 assert.deepEqual(closed,config.cabine);
});

test('migração restaura manhãs da cabine e preserva bloqueios da tarde',async()=>{
 await role('postgres');
 await db.exec(migration('005_flexible_weekly_hours.sql'));
 await db.exec(migration('006_restore_cabin_mornings.sql'));
 await db.exec(migration('006_restore_cabin_mornings.sql'));
 const hours=(await query('select data from public.booking_hours where id')).rows[0].data;
 for (const key of ['cabine','cabineSaturday']) {
  for (const time of ['08:00','09:00','10:00','11:00']) assert.ok(hours[key].includes(time));
  assert.equal(hours[key].length,new Set(hours[key]).size);
 }
 assert.ok(hours.cabine.includes('20:30'));
 await role('authenticated',admin);
 const future=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+60,current_date+66,interval '1 day') d where extract(dow from d)=2 limit 1")).rows[0].d;
 await query("select public.add_block($1,'Tarde (15h-19h)','Pausa')",[future]);
 await role('anon');
 const times=(await query('select public.unavailable_times($1,$2) times',[future,'solazul'])).rows[0].times;
 for (const time of ['08:00','09:00','10:00','11:00']) assert.ok(!times.includes(time));
 assert.ok(times.includes('15:30'));
});

test('Bronze Duplo só aceita manhã na reserva e remarcação',async()=>{
 await role('postgres');
 await db.exec(migration('007_duplo_morning_only.sql'));
 const future=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+80,current_date+86,interval '1 day') d where extract(dow from d)=2 limit 1")).rows[0].d;
 await role('anon');
 const booking={...input('09:00'),date:future,phone:'88922223333'};
 const created=(await query('select public.create_booking($1::jsonb,false) id',[JSON.stringify(booking)])).rows[0].id;
 await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...booking,time:'18:30'})]),/manhã/);
 const times=(await query('select public.unavailable_times($1,$2) times',[future,'duplo'])).rows[0].times;
 assert.ok(times.includes('18:30'));assert.ok(!times.includes('11:00'));
 await role('authenticated',admin);
 await assert.rejects(query('select public.update_booking($1,$2::jsonb)',[created,JSON.stringify({time:'18:30'})]),/manhã/);
 await assert.rejects(query('select public.create_booking($1::jsonb,true)',[JSON.stringify({...booking,time:'18:30'})]),/manhã/);
});

test('agenda administrativa consulta vagas, exclui a própria reserva e protege acesso',async()=>{
 await role('postgres');await db.exec(migration('008_admin_availability.sql'));
 const date=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+100,current_date+106,interval '1 day') d where extract(dow from d)=2 limit 1")).rows[0].d;
 await role('anon');await assert.rejects(query('select public.admin_available_times($1,$2,null)',[date,'duplo']),/permission denied/);
 await role('authenticated','00000000-0000-4000-8000-000000000002');await assert.rejects(query('select public.admin_available_times($1,$2,null)',[date,'duplo']),/administrativo/);
 await role('authenticated',admin);
 const booking={...input('09:00'),date};
 const id=(await query('select public.create_booking($1::jsonb,true) id',[JSON.stringify(booking)])).rows[0].id;
 const available=async(service='duplo',exclude=null)=>(await query('select public.admin_available_times($1,$2,$3) times',[date,service,exclude])).rows[0].times;
 assert.ok(!(await available()).includes('09:00'));
 assert.ok((await available('duplo',id)).includes('09:00'));
 assert.ok(!(await available('duplo',id)).includes('18:30'));
 assert.ok(!(await available('solazul')).includes('10:00'));
 await query("select public.add_block($1,'15:30','Pausa')",[date]);
 assert.ok(!(await available('solazul')).includes('15:30'));
 assert.ok((await available('solazul')).includes('18:30'));
 await query('select public.update_booking($1,$2::jsonb)',[id,JSON.stringify({time:'11:00'})]);
 assert.ok((await available()).includes('09:00'));
 await role('postgres');
 await query("update public.appointments set data=jsonb_set(data,'{time}','\"18:30\"'::jsonb) where id=$1",[id]);
 await role('authenticated',admin);
 await query('select public.update_booking($1,$2::jsonb)',[id,JSON.stringify({status:'cancelado'})]);
});

test("novos serviços e adicionais respeitam autorização e preservam reservas históricas", async () => {
  const service = {
    id: "novo-bronze",
    name: "Novo bronze",
    price: 99,
    duration: 45,
    category: "cabine",
    active: true,
    desc: "Novo serviço",
  };
  const addon = { id: "novo-adicional", name: "Novo adicional", price: 12.5 };
  await role("authenticated", "00000000-0000-4000-8000-000000000002");
  await assert.rejects(
    query("insert into public.services values($1,$2::jsonb)", [
      service.id,
      JSON.stringify(service),
    ]),
    /row-level security/,
  );
  await assert.rejects(
    query("insert into public.addons values($1,$2::jsonb)", [addon.id, JSON.stringify(addon)]),
    /row-level security/,
  );
  await role("authenticated", admin);
  await db.exec("begin");
  try {
    await query("insert into public.services values($1,$2::jsonb)", [
      service.id,
      JSON.stringify(service),
    ]);
    await query("insert into public.addons values($1,$2::jsonb)", [
      addon.id,
      JSON.stringify(addon),
    ]);
    const booking = { ...input("09:00", service.id), addons: [addon.id] };
    const created = (
      await query("select public.create_booking($1::jsonb,true) id", [JSON.stringify(booking)])
    ).rows[0].id;
    const before = (await query("select data from public.appointments where id=$1", [created]))
      .rows[0].data;
    assert.equal(before.amount, 111.5);
    await query("update public.services set data=$2::jsonb where id=$1", [
      service.id,
      JSON.stringify({
        ...service,
        name: "Nome atualizado",
        price: 200,
        duration: 60,
        active: false,
      }),
    ]);
    await query("update public.addons set data=$2::jsonb where id=$1", [
      addon.id,
      JSON.stringify({ ...addon, name: "Adicional atualizado", price: 25 }),
    ]);
    assert.deepEqual(
      (await query("select data from public.appointments where id=$1", [created])).rows[0].data,
      before,
    );
    await role("anon");
    assert.equal(
      (await query("select data from public.addons where id=$1", [addon.id])).rows[0].data.price,
      25,
    );
  } finally {
    await db.exec("rollback");
  }
});


test('capacidade natural sobe para 14 sem alterar histórico e mantém bloqueios e cancelamentos',async()=>{
 await role('postgres');await db.exec('begin');
 try {
  const before=JSON.stringify((await query('select id,data from public.appointments order by id')).rows);
  const hours=(await query('select data from public.booking_hours where id')).rows[0].data;
  await db.exec(migration('migrations/20261213171624_natural_fourteen_reservations.sql'));
  assert.equal(JSON.stringify((await query('select id,data from public.appointments order by id')).rows),before);
  const updated=(await query('select data from public.booking_hours where id')).rows[0].data;
  assert.equal(updated.natural.length,14);assert.deepEqual({...updated,natural:[]},{...hours,natural:[]});
  const date=(await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+180,current_date+186,interval '1 day') d where extract(dow from d)=2 limit 1")).rows[0].d;
  await role('authenticated',admin);
  await query('select public.save_booking_hours($1::jsonb)',[JSON.stringify(updated)]);
  const block=(await query("select public.add_block($1,'Vaga 14','Teste de capacidade') id",[date])).rows[0].id;
  assert.ok((await query('select public.unavailable_times($1,$2) times',[date,'bronze-turbo'])).rows[0].times.includes('Vaga 14'));
  await query('delete from public.blocks where id=$1',[block]);
  const ids=[];
  for(let i=1;i<=14;i++) {
   await role('authenticated',admin);
   const payload={...input('Vaga '+i,'bronze-turbo'),date,phone:'88'+String(900000000+i)};
   const id=(await query('select public.create_booking($1::jsonb,false) id',[JSON.stringify(payload)])).rows[0].id;ids.push(id);
  }
  assert.equal((await query('select public.unavailable_times($1,$2) times',[date,'bronze-turbo'])).rows[0].times.length,14);
  await query('select public.update_booking($1,$2::jsonb)',[ids[13],JSON.stringify({status:'cancelado'})]);
  assert.ok(!(await query('select public.unavailable_times($1,$2) times',[date,'bronze-turbo'])).rows[0].times.includes('Vaga 14'));
  await assert.rejects(query('select public.create_booking($1::jsonb,false)',[JSON.stringify({...input('Vaga 15','bronze-turbo'),date})]),/14 vagas/);
 } finally {await db.exec('rollback');}
});

test('cancelamento e devolução são atômicos, restritos ao admin e sem duplicidade', async () => {
  await role('postgres');
  await db.exec('begin');
  try {
    await db.exec(migration('migrations/20261226000809_cancel_booking_refunds.sql'));
    const day = (await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+100,current_date+106,interval '1 day') d where extract(dow from d)=3 limit 1")).rows[0].d;
    const today = (await query("select to_char(now() at time zone 'America/Fortaleza','YYYY-MM-DD') d")).rows[0].d;
    await role('authenticated', admin);
    const bookingId = (await query('select public.create_booking($1::jsonb,true) id',
      [JSON.stringify({ ...input('09:00', 'solazul'), date: day })])).rows[0].id;
    const read = async () => (await query('select data from public.appointments where id=$1', [bookingId])).rows[0].data;
    const cancel = (history, ids) => query('select public.cancel_booking($1,$2,$3::text[],$4::jsonb)',
      [bookingId, history, ids, JSON.stringify({ time: '18:00', status: 'confirmado', payments: [], amount: 1 })]);
    const rejected = async (action, pattern) => {
      await db.exec('savepoint invalid_input');
      await assert.rejects(action(), pattern);
      await db.exec('rollback to savepoint invalid_input');
    };
    await query("select public.record_payment($1,15,$2,'Pix')", [bookingId, today]);
    await query("select public.record_payment($1,10,$2,'Dinheiro')", [bookingId, today]);
    const before = await read();
    const h = before.history.length;
    const [first, second] = before.payments.map(p => p.id);
    await role('anon');
    await rejected(() => cancel(h, [first]), /permission denied/);
    await role('authenticated', '00000000-0000-4000-8000-000000000002');
    await rejected(() => cancel(h, [first]), /administrativo/);
    await role('authenticated', admin);
    await rejected(() => cancel(h - 1, []), /reserva mudou/);
    await rejected(() => cancel(h, [first, 'outro']), /inválido/);
    await rejected(() => cancel(h, [first, first]), /já registrada/);
    assert.deepEqual(await read(), before);
    await cancel(h, [first]);
    const after = await read();
    assert.equal(after.status, 'cancelado');
    assert.equal(after.time, before.time);
    assert.equal(after.amount, before.amount);
    assert.equal(after.history.length, h + 2);
    assert.deepEqual(after.payments.slice(0, 2), before.payments);
    assert.equal(after.payments[2].refundOf, first);
    assert.equal(after.payments[2].amount, -15);
    assert.equal(after.payments[2].date, today);
    await rejected(() => cancel(h, [first]), /reserva mudou/);
    await rejected(() => cancel(h + 2, [first]), /já registrada/);
    await rejected(() => cancel(h + 2, [after.payments[2].id]), /inválido/);
    await cancel(h + 2, [second]);
    const final = await read();
    assert.equal(final.payments.reduce((sum,p) => sum + p.amount, 0), 0);
    assert.equal(final.history.length, h + 3);
    await query('select public.update_booking($1,$2::jsonb)', [bookingId, JSON.stringify({ status: 'confirmado' })]);
    await query("select public.record_payment($1,15,$2,'Pix')", [bookingId, today]);
    const reopened = await read();
    await cancel(reopened.history.length, []);
    assert.deepEqual((await read()).payments, reopened.payments);
  } finally {
    await db.exec('rollback');
  }
});

test('Pix do site expira em três horas, sem tocar em pedidos antigos, remarcados ou pagos', async () => {
  await role('postgres');
  await db.exec('begin');
  try {
    const snapshot = async () => JSON.stringify((await query('select * from public.appointments order by id')).rows);
    const old = await snapshot();
    await db.exec(migration('migrations/20261213171624_natural_fourteen_reservations.sql'));
    await db.exec(migration('migrations/20261226013000_pix_reservations.sql'));
    assert.equal(await snapshot(), old);
    const day = (await query("select to_char(d,'YYYY-MM-DD') d from generate_series(current_date+210,current_date+216,interval '1 day') d where extract(dow from d)=3 limit 1")).rows[0].d;
    const today = (await query("select to_char(now() at time zone 'America/Fortaleza','YYYY-MM-DD') d")).rows[0].d;
    const spec = i => JSON.stringify({...input('Vaga ' + i,'bronze-turbo'),date:day,phone:String(88945000000+i),pixReportedAt:today,payments:[{amount:15}]});
    const tokens = Array.from({length:12}, () => crypto.randomUUID());
    const start = async i => (await query('select public.start_pix_booking($1,$2) result',[spec(i),tokens[i]])).rows[0].result;
    const report = async (i,flag=true) => (await query('select public.pix_booking($1,$2) result',[tokens[i],flag])).rows[0].result;
    const records = async () => (await query('select data from public.appointments where data->>\'date\'=$1',[day])).rows.map(r => r.data);
    const expire = async () => (await query('select melanina_private.expire_pix_holds() n')).rows[0].n;
    const fail = async fn => {
      await db.exec('savepoint invalid_attempt');
      await assert.rejects(fn(), /permission denied/);
      await db.exec('rollback to savepoint invalid_attempt');
    };
    await role('anon');
    await fail(() => query('select * from melanina_private.pix_sessions'));
    await fail(expire);
    assert.equal(await report(0), null);
    for (let i=1; i<=8; i++) {
      const hold = await start(i);
      assert.equal(hold.state,'waiting');
      assert.ok(Math.abs(Date.parse(hold.deadline)-Date.parse(hold.now)-10800000)<2000);
      assert.deepEqual(Object.keys(hold).sort(),['date','deadline','now','service','state','time','total']);
      assert.equal((await start(i)).deadline, hold.deadline);
    }
    const unavailable = async () => (await query('select public.unavailable_times($1,$2) times',[day,'power'])).rows[0].times;
    assert.equal((await unavailable()).length,8);
    assert.equal((await report(2)).state,'review');
    assert.equal((await report(2)).state,'review');
    await role('authenticated',admin);
    const first = await records();
    const uid = i => first.find(a => a.time==='Vaga '+i).id;
    assert.deepEqual(first.find(a=>a.id===uid(2)).payments,[]);
    assert.equal(first.find(a=>a.id===uid(2)).history.length,2);
    await query('select public.create_booking($1,true)',[spec(9)]);
    const edit = (i,patch) => query('select public.update_booking($1,$2)',[uid(i),JSON.stringify(patch)]);
    await edit(3,{status:'confirmado'});
    await edit(4,{time:'Vaga 14'});
    await query("select public.record_payment($1,15,$2,'Pix')",[uid(5),today]);
    await edit(6,{status:'cancelado'});
    await edit(7,{notes:'Edição que não muda o prazo'});
    await role('postgres');
    assert.equal(await expire(),0);
    await query("update public.appointments set data=jsonb_set(data,'{pixDeadline}',to_jsonb(now()-interval '1 minute')) where data ? 'pixDeadline'");
    await role('anon');
    assert.equal((await report(1)).state,'expired');
    assert.equal((await report(3)).state,'confirmed');
    assert.equal((await report(4)).state,'changed');
    assert.equal((await report(5)).state,'received');
    assert.equal((await report(6)).state,'cancelled');
    await role('postgres');
    assert.equal(await expire(),2);
    assert.equal(await expire(),0);
    assert.equal((await records()).filter(a=>a.pixExpiredAt).length,3);
    assert.equal((await records()).filter(a=>a.pixDeadline).length,0);
    await role('anon');
    assert.deepEqual(await unavailable(),['Vaga 2','Vaga 3','Vaga 5','Vaga 9','Vaga 14']);
    assert.equal((await report(7,false)).state,'expired');
    assert.equal((await report(2)).state,'review');
    await query('select public.create_booking($1,false)',[spec(1)]);
    assert.ok((await unavailable()).includes('Vaga 1'));

    // Run the queue locally with fake Vault, cron and network. No notification
    // or HTTP call is issued, even for the simulated expired reservation.
    await role('postgres');
    await db.exec(`
      create role service_role;
      create schema vault;
      create table vault.secrets(name text primary key, decrypted_secret text);
      create view vault.decrypted_secrets as select * from vault.secrets;
      create function vault.create_secret(text,text) returns void language sql as
        $$insert into vault.secrets values($2,$1)$$;
      create schema net;
      create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
        returns int language sql as $$select 1$$;
      create schema cron;
      create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
    `);
    await db.exec(migration('migrations/20261226013100_pix_expiration_cron.sql').replace(/^create extension.*$/gm,''));
    await db.exec(migration('migrations/20261226013200_pix_expiry_notifications.sql').replace(/^create extension.*$/gm,''));
    const secret = (await query("select decrypted_secret from vault.secrets where name='pix_push_worker'")).rows[0].decrypted_secret;
    const claim = async auth => (await query("select public.claim_pix_push($1,$2) batch", [auth,JSON.stringify({publicKey:'demo',privateKey:'local-only'})])).rows[0].batch;
    await role('anon');
    await fail(() => claim(secret));
    await start(10);
    await start(11);
    const subscribe = i => query("select public.subscribe_pix_expiry($1,$2)",[tokens[i],JSON.stringify({endpoint:'https://fcm.googleapis.com/fcm/send/fake'})]);
    await subscribe(10);
    await subscribe(11);
    await report(11);
    await role('postgres');
    await query("update public.appointments set data=jsonb_set(data,'{pixDeadline}',to_jsonb(now()-interval '1 minute')) where data ? 'pixDeadline'");
    assert.equal(await expire(),1);
    await role('service_role');
    assert.equal(await claim('invalid'),null);
    const batch = await claim(secret);
    assert.equal(batch.jobs.length,1);
    assert.equal(batch.jobs[0].endpoint,'https://fcm.googleapis.com/fcm/send/fake');
    assert.deepEqual((await claim(secret)).jobs,[]);
    await query('select public.finish_pix_push($1)',[[batch.jobs[0].booking_id]]);
    await role('anon');
    assert.equal((await query('select public.pix_push_key() k')).rows[0].k,'demo');
  } finally {
    await db.exec('rollback');
  }
});
