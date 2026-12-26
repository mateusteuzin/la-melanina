import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conflicts, monthlySummary, validateBooking, seedServices, defaultBookingHours, hoursForDay } from '../src/admin/domain.ts';

const appointment = { id:'a', name:'Ana', phone:'', serviceId:'duplo', serviceName:'Bronze Duplo', date:'2026-10-07', time:'09:00', duration:120, category:'cabine', amount:145, status:'confirmado', notes:'', addons:[], payments:[{id:'p',amount:50,date:'2026-09-30',method:'Pix'}], history:[], createdAt:'' } as any;
test('reserva de duas horas impede sobreposição e libera o horário final', () => {
 assert.equal(conflicts([appointment], [], {...appointment,id:'b',time:'10:00',duration:45}), true);
 assert.equal(conflicts([appointment], [], {...appointment,id:'b',time:'11:00',duration:45}), false);
});
test('cancelamento libera vaga; natural usa um recurso independente', () => {
 assert.equal(conflicts([{...appointment,status:'cancelado'}], [], {...appointment,id:'b'}), false);
 assert.equal(conflicts([appointment], [], {...appointment,id:'b',category:'natural',time:'Manhã (08h-11h)'}), false);
});
test('bloqueio do dia inteiro impede reservas', () => {
 assert.equal(conflicts([], [{id:'x',date:'2026-10-07',time:'dia',reason:'Folga'}], appointment), true);
});
test('bloqueios por hora e período respeitam a duração do atendimento', () => {
 const hourBlock=[{id:'x',date:appointment.date,time:'10:00',reason:'Compromisso'}];
 assert.equal(conflicts([],hourBlock,appointment),true);
 assert.equal(conflicts([],hourBlock,{...appointment,time:'11:00',duration:45}),false);
 const morningBlock=[{id:'x',date:appointment.date,time:'Manhã (08h-11h)',reason:'Pausa'}];
 assert.equal(conflicts([],morningBlock,{...appointment,time:'11:00',duration:45}),true);
 assert.equal(conflicts([],morningBlock,{...appointment,time:'15:00',duration:45}),false);
});
test('bloqueio de vaga natural não se confunde com períodos de relógio', () => {
 const natural={...appointment,category:'natural',time:'Vaga 1'} as any;
 assert.equal(conflicts([],[{id:'x',date:natural.date,time:'Vaga 1',reason:'Pausa'}],natural),true);
 assert.equal(conflicts([],[{id:'x',date:natural.date,time:'Manhã (08h-11h)',reason:'Pausa'}],{...natural,time:'Vaga 2'}),false);
});
test('financeiro atribui recebimento ao mês do pagamento e ignora previsão cancelada', () => {
 const result = monthlySummary([appointment,{...appointment,id:'c',status:'cancelado',payments:[]}], '2026-10');
 assert.equal(result.received, 0); assert.equal(result.expected,95);
 assert.equal(monthlySummary([appointment],'2026-09').received,50);
});
test('valida nome, data real, segunda-feira fechada e horários permitidos', () => {
 assert.throws(() => validateBooking({...appointment,name:''},seedServices), /nome/i);
 assert.throws(() => validateBooking({...appointment,date:'2026-02-31'},seedServices), /data/i);
 assert.throws(() => validateBooking({...appointment,date:'2026-10-12'},seedServices), /fechado/i);
 assert.throws(() => validateBooking({...appointment,time:'03:00'},seedServices), /horário/i);
});
test('bronze natural usa vagas numeradas e reserva apenas uma cliente por vaga', () => {
 const natural={...appointment,serviceId:'bronze-turbo',category:'natural',time:'Vaga 1'} as any;
 assert.doesNotThrow(()=>validateBooking(natural,seedServices));
 assert.doesNotThrow(()=>validateBooking({...natural,time:'Vaga 2'},seedServices));
 assert.throws(()=>validateBooking({...natural,time:'08:10'},seedServices),/reservas/i);
 assert.equal(conflicts([natural],[],{...natural,id:'b',time:'Vaga 2'}),false);
 assert.equal(conflicts([natural],[],{...natural,id:'b'}),true);
});

test('cabine oferece manhã de terça a domingo mesmo com bloqueio da tarde', () => {
 const block = [{id:'b',date:appointment.date,time:'Tarde (15h-19h)',reason:'Pausa'}];
 for (const day of [0,2,3,4,5,6]) {
  for (const time of ['08:00','09:00','10:00','11:00']) {
   assert.ok(hoursForDay(defaultBookingHours,'cabine',day).includes(time));
   assert.equal(conflicts([],block,{...appointment,time,duration:45}),false);
  }
 }
 assert.equal(conflicts([],block,{...appointment,time:'15:00',duration:45}),true);
});

test('Bronze Duplo rejeita tarde e noite sem restringir outros serviços',()=>{
 assert.doesNotThrow(()=>validateBooking({...appointment,time:'11:00'},seedServices));
 for(const time of ['12:00','15:00','18:30']) assert.throws(()=>validateBooking({...appointment,time},seedServices),/manhã/);
 assert.doesNotThrow(()=>validateBooking({...appointment,serviceId:'solazul',time:'18:30'},seedServices));
});


test('consulta mensal distingue passado, fechado, bloqueado e dias a consultar', async () => {
 const {monthDays}=await import('../src/admin/month-availability.ts');
 const service=seedServices.find(s=>s.id==='solazul')!;
 const result=monthDays('2026-12',service,defaultBookingHours,[{id:'b',date:'2026-12-08',time:'dia',reason:'Folga'}],'2026-12-06');
 assert.equal(result.length,31);
 assert.equal(result[0].status,'past');
 assert.equal(result[5].status,'loading');
 assert.equal(result[6].status,'closed');
 assert.equal(result[7].status,'blocked');
});

test('consulta mensal limita concorrência e não confunde falha com esgotado', async () => {
 const {queryMonth}=await import('../src/admin/month-availability.ts');
 let running=0,max=0;const results:any[]=[];
 const days=Array.from({length:12},(_,i)=>({date:String(i),status:'loading' as const}));
 await queryMonth(days,async date=>{running++;max=Math.max(max,running);await new Promise(r=>setTimeout(r,2));running--;if(date==='3')throw new Error('offline');return Array.from({length:Number(date)%4},(_,i)=>String(i));},day=>results.push(day),()=>false);
 assert.equal(max,4);assert.equal(results.length,12);
 assert.equal(results.find(d=>d.date==='0').status,'full');assert.equal(results.find(d=>d.date==='1').status,'low');assert.equal(results.find(d=>d.date==='3').status,'error');assert.equal(results.find(d=>d.date==='7').status,'free');
 let calls=0;await queryMonth(days,async()=>{calls++;return [];},()=>{},()=>true);assert.equal(calls,0);
});


test('bronze natural aceita reservas 13 e 14 e rejeita 15', () => {
 const natural={...appointment,serviceId:'bronze-turbo',category:'natural'} as any;
 for(const time of ['Vaga 13','Vaga 14']) assert.doesNotThrow(()=>validateBooking({...natural,time},seedServices));
 assert.throws(()=>validateBooking({...natural,time:'Vaga 15'},seedServices),/14/);
});

test('semana da agenda inclui domingo e atravessa a virada do ano', async () => {
  const { weekOf, moveDay } = await import('../src/admin/agenda.ts');
  assert.deepEqual(weekOf('2027-01-01'), [
    '2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02'
  ]);
  assert.equal(moveDay('2027-01-01', -7), '2026-12-25');
  assert.equal(weekOf('2026-12-27')[0], '2026-12-27');
});

test('busca ignora acentos e formatação do telefone e procura no serviço', async () => {
  const { matches } = await import('../src/admin/agenda.ts');
  assert.ok(matches('vITORIA', 'Vitória Lima'));
  assert.ok(matches('(88) 9999-1234', 'Ana', '558899991234'));
  assert.ok(matches('duplo', 'Ana', '', 'Bronze Duplo'));
  assert.equal(matches('outra 2', 'Ana', '882'), false);
});

test('lista elimina períodos vazios e ordena as reservas naturais numericamente', async () => {
  const { appointmentGroups, dailyTotals } = await import('../src/admin/agenda.ts');
  const natural = {...appointment,category:'natural',time:'Vaga 11',status:'cancelado'};
  const second = {...natural,id:'b',time:'Vaga 2',status:'pendente',payments:[]};
  const list = [natural,appointment,second];
  const groups = appointmentGroups(list,true);
  assert.deepEqual(groups.map(([name])=>name), ['Manhã','Bronze natural']);
  assert.deepEqual(groups[1][1].map(a=>a.time), ['Vaga 2','Vaga 11']);
  assert.equal(appointmentGroups(list,false).length,1);
  assert.deepEqual(dailyTotals(list,appointment.date),{booked:2,pending:1,balance:240,received:0});
  assert.equal(dailyTotals(list,'2026-09-30').received,100);
});

test('bloqueio diário por categoria preserva a disponibilidade dos demais serviços', async () => {
  const {monthDays}=await import('../src/admin/month-availability.ts');
  const blocks = [
    {id:'1',date:'2026-12-26',time:'Cabine',reason:'Fechado'},
    {id:'2',date:'2026-12-27',time:'Bronze natural',reason:'Fechado'}
  ];
  for (const s of seedServices) {
    const month=monthDays('2026-12',s,defaultBookingHours,blocks,'2026-12-25');
    assert.equal(month[25].status,s.category==='cabine'?'blocked':'loading');
    assert.equal(month[26].status,s.category==='natural'?'blocked':'loading');
  }
});

test('sinal devolvido sai do período original sem duplicar o desconto no mês da devolução', async () => {
  const { dailyTotals } = await import('../src/admin/agenda.ts');
  const { paid, retainedPayments } = await import('../src/admin/domain.ts');
  const kept = { id: 'k', amount: 10, date: '2026-10-01', method: 'Pix' };
  const canceled = { ...appointment, status: 'cancelado', payments: [...appointment.payments, kept] };
  assert.equal(monthlySummary([canceled], '2026-09').received, 50);
  assert.equal(paid(canceled), 60);
  const reversed = {
    ...canceled,
    payments: [...canceled.payments, { id: 'r', refundOf: 'p', date: '2026-10-02', method: 'Pix', amount: -50 }],
  };
  assert.deepEqual(retainedPayments(reversed), [kept]);
  assert.equal(paid(reversed), 10);
  assert.equal(monthlySummary([reversed], '2026-09').received, 0);
  assert.equal(monthlySummary([reversed], '2026-10').received, 10);
  assert.equal(monthlySummary([reversed], '2026-10').expected, 0);
  assert.equal(dailyTotals([reversed], '2026-09-30').received, 0);
  assert.equal(dailyTotals([reversed], '2026-10-02').received, 0);
  assert.equal(reversed.payments.length, 3);
});

test('cancelados aparecem apenas no filtro de cancelados e o aviso de Pix não entra no caixa', async () => {
  const { matchesSituation, dailyTotals, pixStatus, cancellationText } = await import('../src/admin/agenda.ts');
  const pending = { ...appointment, status: 'pendente', payments: [], pixReportedAt: '2026-09-30T19:42Z' };
  const cancelled = { ...pending, status: 'cancelado', pixExpiredAt: '2026-09-30T23:00Z' };
  assert.equal(matchesSituation(cancelled, 'todos'), false);
  assert.equal(matchesSituation(cancelled, 'cancelado'), true);
  assert.equal(matchesSituation(pending, 'todos'), true);
  assert.equal(dailyTotals([pending,cancelled], pending.date).booked,1);
  assert.equal(dailyTotals([pending,cancelled], pending.date).received,0);
  assert.match(pixStatus(pending),/conferir/);
  assert.match(cancellationText(cancelled),/3 horas/);
  assert.doesNotMatch(cancellationText({...cancelled,pixExpiredAt:undefined}),/3 horas/);
});
