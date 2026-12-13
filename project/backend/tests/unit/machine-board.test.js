import test from 'node:test';
import assert from 'node:assert/strict';
// Çizelge hesaplayıcısı (Adım 25, K-108): production public index.
import { buildSchedule,minutesOf,place,workingIntervals,maintenanceBlocks,dayIntervals,offsetOf,sequenceInput,compatible,PRODUCTION_PERMISSIONS } from '../../src/modules/production/index.js';
// Takvim girdileri (machines public index).
import { weekInput,exceptionInput,exceptionRemoveInput,MACHINES_PERMISSIONS } from '../../src/modules/machines/index.js';
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';
const code=error=>error.code;
// 19.11.2026 Perşembe 10:30 Türkiye saati = 07:30 UTC. 20.11 Cuma tatil.
const thursday=new Date('2026-11-19T07:30:00Z');
const week=[1,2,3,4,5].map(weekday=>({weekday,start:'08:00',end:'16:00'}));
const calendar={shifts:week,exceptions:[{day:'2026-11-20',start:null,end:null}]};
const machines=[{id:'1',code:'CNC-001',name:null,machine_group_id:'10',machine_group_name:'3 eksen',schedule_version:null},
 {id:'2',code:'CNC-002',name:null,machine_group_id:'10',machine_group_name:'3 eksen',schedule_version:null}];
const row=(over)=>({operation_id:'op',work_order_id:'w',work_order_number:'IE-2026-0001-001',is_urgent:false,step_no:3,status:'planned',plan_machine_id:'1',
 setup_machine_id:null,machine_group_id:'10',machine_group_name:'3 eksen',slot_machine_id:null,slot_position:null,type_name:'Frezeleme',description:null,part_no:'PRT-1',
 part_name:null,quantity:'10',good:'0',nonconforming:'0',cycle_minutes:'6',setup_minutes:'30',started_at:null,first_piece_status:null,due_date:'2026-12-01',...over});
const at=iso=>new Date(iso).toISOString();
const span=item=>[item.operation_id,item.start,item.end];

test('Calendar: weekly shifts, holiday, special day, split shift and 24:00; intervals start now; work-minute offsets',()=>{
 const list=workingIntervals(calendar,thursday.getTime(),7);
 // Bugün 10:30'dan 16:00'ya, Cuma tatil, hafta sonu kapalı, Pazartesi 08:00.
 assert.deepEqual(list.slice(0,2).map(iv=>[iv.day,at(iv.start),at(iv.end)]),[['2026-11-19','2026-11-19T07:30:00.000Z','2026-11-19T13:00:00.000Z'],
  ['2026-11-23','2026-11-23T05:00:00.000Z','2026-11-23T13:00:00.000Z']]);
 const special={shifts:[{weekday:1,start:'08:00',end:'12:00'},{weekday:1,start:'13:00',end:'17:00'},{weekday:1,start:'22:00',end:'24:00'}],
  exceptions:[{day:'2026-11-30',start:'09:00',end:'11:00'}]};
 assert.deepEqual(dayIntervals(special,'2026-11-23').map(iv=>[at(iv.start),at(iv.end)]),[['2026-11-23T05:00:00.000Z','2026-11-23T09:00:00.000Z'],
  ['2026-11-23T10:00:00.000Z','2026-11-23T14:00:00.000Z'],['2026-11-23T19:00:00.000Z','2026-11-23T21:00:00.000Z']]);
 assert.deepEqual(dayIntervals(special,'2026-11-30').map(iv=>[at(iv.start),at(iv.end)]),[['2026-11-30T06:00:00.000Z','2026-11-30T08:00:00.000Z']]);
 // Mesai sonrası tüketim ertesi çalışma gününe geçer; offset firma takviminde çalışma dakikasıdır.
 const p=place(list,thursday.getTime(),400);
 assert.deepEqual([at(p.start),at(p.end)],['2026-11-19T07:30:00.000Z','2026-11-23T06:10:00.000Z']);
 assert.equal(offsetOf(list,p.end),400);
 assert.equal(place(list,thursday.getTime(),100000).end,null);
});

test('Maintenance blocks: open breakdown stops the rest of the work day; plan dates repeat with average duration or the whole day',()=>{
 const blocks=maintenanceBlocks(calendar,thursday.getTime(),{active:[{machine_id:'2',kind:'breakdown',number:'BKM-2026-0001'}],
  plans:[{machine_id:'1',name:'Yağ',next_due_on:'2026-11-10',interval_days:7,in_progress:false,duration_minutes:90},
   {machine_id:'2',name:'Genel',next_due_on:'2026-11-24',interval_days:365,in_progress:false,duration_minutes:null}]},14);
 assert.deepEqual(blocks.map(b=>[b.machine_id,b.kind,b.label,at(b.start),at(b.end)]),[
  ['2','breakdown','BKM-2026-0001','2026-11-19T07:30:00.000Z','2026-11-19T13:00:00.000Z'],
  // Gecikmiş plan bugün; 7 gün sonra (26.11) tekrar; 3.12 14 günlük ufkun (2.12'ye kadar) dışında.
  ['1','maintenance','Yağ','2026-11-19T05:00:00.000Z','2026-11-19T06:30:00.000Z'],['1','maintenance','Yağ','2026-11-26T05:00:00.000Z','2026-11-26T06:30:00.000Z'],
  ['2','maintenance','Genel','2026-11-24T05:00:00.000Z','2026-11-24T13:00:00.000Z']]);
 // Süren planlı bakım ayrıca etkin engeldir; planın o tarihi atlanır.
 const going=maintenanceBlocks(calendar,thursday.getTime(),{plans:[{machine_id:'1',name:'Yağ',next_due_on:'2026-11-19',interval_days:30,in_progress:true,duration_minutes:60}]},14);
 assert.deepEqual(going,[]);
});

test('Durations: setup + remaining × cycle; started step without setup; unknown cycle',()=>{
 assert.equal(minutesOf(row({})),90);
 assert.equal(minutesOf(row({status:'started',good:'4',nonconforming:'1'})),30);
 assert.equal(minutesOf(row({cycle_minutes:null})),null);
});

test('Schedule: started first, priority (urgent, due), estimates, unassigned group steps, broken machine status, late work orders',()=>{
 const schedule=buildSchedule({calendar,machines,now:thursday,rows:[
  row({operation_id:'a',status:'started',setup_machine_id:'1',good:'4',nonconforming:'1',started_at:'2026-11-19T06:00:00Z',first_piece_status:'approved'}),
  row({operation_id:'b',work_order_id:'w2',work_order_number:'IE-2026-0002-001',due_date:'2026-11-19'}),
  row({operation_id:'c',work_order_id:'w3',work_order_number:'IE-2026-0003-001',is_urgent:true,due_date:'2026-12-20',cycle_minutes:null}),
  row({operation_id:'d',work_order_id:'w4',work_order_number:'IE-2026-0004-001',plan_machine_id:null,machine_group_id:'99',machine_group_name:'Taşlama'}),
 ],maintenance:{active:[{machine_id:'2',kind:'breakdown',number:'BKM-1'}]}});
 const [m1,m2]=schedule.machines;
 assert.deepEqual([m1.status,m2.status],['running','down']);
 // Başlamış adım: kalan 5 × 6 = 30 dk; sonra acil (birim süre yok → 60 dk, tahmini değil); sonra termin.
 assert.deepEqual(m1.items.map(span),[['a','2026-11-19T07:30:00.000Z','2026-11-19T08:00:00.000Z'],['c','2026-11-19T08:00:00.000Z','2026-11-19T09:00:00.000Z'],
  ['b','2026-11-19T09:00:00.000Z','2026-11-19T10:30:00.000Z']]);
 assert.deepEqual(m1.items.map(i=>[i.position,i.estimated,i.start_offset,i.end_offset]),[[1,true,0,30],[2,false,30,90],[3,true,90,180]]);
 assert.deepEqual([m1.current.length,m1.queue.length,m1.load_minutes],[1,2,180]);
 assert.equal(m2.blocks[0].kind,'breakdown');
 assert.deepEqual(schedule.unassigned.map(g=>[g.machine_group_name,g.items.map(i=>i.operation_id)]),[['Taşlama',['d']]]);
 // b'nin termini bugün, bitişi bugün → gecikme yok; terminden sonra biterse gecikme.
 assert.deepEqual(schedule.work_orders.map(w=>[w.number,w.late,w.estimated]),[['IE-2026-0002-001',false,true],['IE-2026-0001-001',false,true],['IE-2026-0003-001',false,false]]);
 const late=buildSchedule({calendar,machines,now:thursday,rows:[row({operation_id:'x',quantity:'100',due_date:'2026-11-19'})]});
 assert.deepEqual([late.work_orders[0].late,late.machines[0].items[0].late],[true,true]);
 assert.deepEqual(late.calendar.days.slice(0,2),[{date:'2026-11-19',minutes:330,start_offset:0},{date:'2026-11-23',minutes:480,start_offset:330}]);
});

test('Schedule: group steps go to the machine that finishes first (broken machine avoided); pinned steps keep their order ahead of automatic ones',()=>{
 const free=row({plan_machine_id:null});
 let s=buildSchedule({calendar,machines,now:thursday,rows:[{...free,operation_id:'g1'},{...free,operation_id:'g2',work_order_id:'w2',work_order_number:'IE-2026-0002-001'}]});
 assert.deepEqual(s.machines.map(m=>m.items.map(i=>i.operation_id)),[['g1'],['g2']]);
 s=buildSchedule({calendar,machines,now:thursday,rows:[{...free,operation_id:'g1'},{...free,operation_id:'g2',work_order_id:'w2',work_order_number:'IE-2026-0002-001'}],
  maintenance:{active:[{machine_id:'2',kind:'breakdown',number:'BKM-1'}]}});
 assert.deepEqual(s.machines.map(m=>m.items.map(i=>i.operation_id)),[['g1','g2'],[]]);
 // Elle sıra: CNC-002'ye konan p2, p1 önce; otomatik adım arkada. Planın tezgâhından farklı tezgâha da konabilir.
 s=buildSchedule({calendar,machines,now:thursday,rows:[row({operation_id:'auto',plan_machine_id:'2',is_urgent:true}),
  row({operation_id:'p1',work_order_id:'w2',work_order_number:'IE-2026-0002-001',slot_machine_id:'2',slot_position:2}),
  row({operation_id:'p2',work_order_id:'w3',work_order_number:'IE-2026-0003-001',slot_machine_id:'2',slot_position:1})]});
 assert.deepEqual(s.machines[1].items.map(i=>[i.operation_id,i.pinned,i.position]),[['p2',true,1],['p1',true,2],['auto',false,3]]);
});

test('Schedule: a step waits for the previous step of its work order on another machine; a manual order that contradicts it is flagged',()=>{
 const s=buildSchedule({calendar,machines,now:thursday,rows:[row({operation_id:'s1',step_no:1,quantity:'20'}),row({operation_id:'s2',step_no:2,plan_machine_id:'2'})]});
 const [first]=s.machines[0].items, [second]=s.machines[1].items;
 assert.equal(second.start,first.end);
 // Aynı tezgâhta adım 2 adım 1'den önce elle sıralanmış: kilitlenme yerine adım 2 bağımlılık yok sayılarak yerleşir.
 const c=buildSchedule({calendar,machines,now:thursday,rows:[row({operation_id:'s1',step_no:1,slot_machine_id:'1',slot_position:2}),
  row({operation_id:'s2',step_no:2,slot_machine_id:'1',slot_position:1})]});
 assert.deepEqual(c.machines[0].items.map(i=>[i.operation_id,i.dependency_ignored]),[['s2',true],['s1',false]]);
 // Ufku aşan iş: bitiş bilinmiyor.
 const long=buildSchedule({calendar,machines,now:thursday,days:7,rows:[row({operation_id:'big',quantity:'10000'})]});
 assert.deepEqual([long.machines[0].items[0].beyond_horizon,long.work_orders[0].unknown,long.work_orders[0].finish],[true,true,null]);
});

test('Inputs: weekly shifts, special day, sequence; machine compatibility',()=>{
 assert.deepEqual(weekInput({version:0,shifts:[{weekday:2,start_local:'13:00',end_local:'17:00'},{weekday:2,start_local:'08:00',end_local:'12:00'},{weekday:6,start_local:'22:00',end_local:'24:00'}]}).shifts,
  [{weekday:2,start:'08:00',end:'12:00'},{weekday:2,start:'13:00',end:'17:00'},{weekday:6,start:'22:00',end:'24:00'}]);
 assert.throws(()=>weekInput({version:0,shifts:[{weekday:1,start_local:'08:00',end_local:'12:00'},{weekday:1,start_local:'11:00',end_local:'15:00'}]}),e=>code(e)==='SHIFTS_OVERLAP');
 assert.throws(()=>weekInput({version:0,shifts:[{weekday:8,start_local:'08:00',end_local:'12:00'}]}),e=>code(e)==='INVALID_WEEKDAY');
 for(const [a,b] of [['12:00','08:00'],['24:00','24:00'],['8:00','12:00'],['08:00','12:30:00']]) assert.throws(()=>weekInput({version:0,shifts:[{weekday:1,start_local:a,end_local:b}]}),e=>code(e)==='INVALID_SHIFT_TIME');
 assert.deepEqual(exceptionInput({version:3,day:'2026-12-31',note:'Yılbaşı'}),{version:3,day:'2026-12-31',start:null,end:null,note:'Yılbaşı'});
 assert.deepEqual(exceptionInput({version:3,day:'2026-12-26',start_local:'08:00',end_local:'12:00'}).start,'08:00');
 assert.throws(()=>exceptionInput({version:3,day:'2026-02-30'}),e=>code(e)==='INVALID_DATE');
 assert.throws(()=>exceptionInput({version:3,day:'2026-12-26',start_local:'08:00'}),e=>code(e)==='INVALID_SHIFT_TIME');
 assert.equal(exceptionRemoveInput({version:1,exception_id:'5'}).exceptionId,'5');
 assert.deepEqual(sequenceInput({version:null,operation_ids:['3','1']}),{version:null,operationIds:['3','1']});
 assert.throws(()=>sequenceInput({version:0,operation_ids:['3','3']}),e=>code(e)==='DUPLICATE_OPERATION');
 assert.throws(()=>sequenceInput({version:0,operation_ids:'3'}),e=>code(e)==='INVALID_SCHEDULE_OPERATIONS');
 assert.equal(compatible({machine_group_id:'10',machine_id:'1'},{id:'2',machine_group_id:'10'}),true);
 assert.equal(compatible({machine_group_id:'10',machine_id:null},{id:'3',machine_group_id:'11'}),false);
 assert.equal(compatible({machine_group_id:null,machine_id:'1'},{id:'2',machine_group_id:'10'}),false);
 const codes=ADMIN_PERMISSIONS.map(([p])=>p);
 for(const p of [MACHINES_PERMISSIONS.calendarsRead,MACHINES_PERMISSIONS.calendarsUpdate,PRODUCTION_PERMISSIONS.scheduleRead,PRODUCTION_PERMISSIONS.scheduleUpdate]) assert.ok(codes.includes(p),p);
});
