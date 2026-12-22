// OEE raporu (Adım 41, K-127) birim testleri: süzgeç, örnek gün, gün sınırında kırpılan duruş, föysüz adet, %100 üstü performans,
// grup / firma toplamı (oran ortalaması değil), şimdiden ve tezgâhın tanımlanmasından kırpma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOee,oeeQuery,metrics,dayStart,istanbulDay,MAX_DAYS } from '../../src/modules/mes/oee.js';
import { MES_PERMISSIONS } from '../../src/modules/mes/index.js';
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';

const H=3600000, M=60000;
const code=fn=>{try{fn();}catch(error){return error.code;}return null;};
const at=(date,hour)=>dayStart(date)+hour*H;
const machine=(id,group='1',extra={})=>({id,code:'CNC-'+id,name:null,machine_group_id:group,machine_group_name:group===null?null:group==='1'?'5 eksen':'Torna',created_at:0,...extra});

test('Süzgeç: varsayılan son 7 gün, İstanbul günü, gelecek / ters / uzun dönem reddedilir',()=>{
 const now=Date.parse('2026-12-22T21:30:00Z'); // İstanbul'da 23 Aralık 00:30
 assert.equal(istanbulDay(now),'2026-12-23');
 assert.deepEqual(oeeQuery({},now),{from:'2026-12-17',to:'2026-12-23',days:7,machineGroupId:null});
 assert.deepEqual(oeeQuery({from:'2026-12-01',to:'2026-12-01',machine_group_id:'4'},now),{from:'2026-12-01',to:'2026-12-01',days:1,machineGroupId:'4'});
 for(const query of [{to:'2026-12-24'},{from:'2026-12-10',to:'2026-12-09'},{from:'2026-02-30'},{from:'22.12.2026'},{x:'1'},{machine_group_id:'a'}])
  assert.equal(code(()=>oeeQuery(query,now)),'INVALID_FILTER',JSON.stringify(query));
 assert.equal(code(()=>oeeQuery({from:'2026-09-01',to:'2026-12-22'},now)),'PERIOD_TOO_LONG');
 assert.equal(oeeQuery({from:'2026-09-23',to:'2026-12-23'},now).days,MAX_DAYS);
});

test('Örnek gün: 24 saat, 1 sa arıza + 30 dk planlı bakım, 30 adet × 10 dk + 60 dk ayar, 3 hatalı',()=>{
 const date='2026-12-20', nowMs=at('2026-12-21',12);
 const result=computeOee({from:date,days:1,nowMs,machines:[machine('1')],
  downtime:[{machine_id:'1',category:'unplanned',started_at:at(date,9),ended_at:at(date,10)},{machine_id:'1',category:'planned',started_at:at(date,14),ended_at:at(date,14.5)}],
  output:[{machine_id:'1',day:date,good:'27.0000',nonconforming:'3.0000',ideal_minutes:'300.00',missing_cycle_quantity:'0'}],
  setups:[{machine_id:'1',day:date,setup_minutes:'60.00'}]});
 const m=result.machines[0];
 assert.deepEqual([m.planned_minutes,m.unplanned_downtime_minutes,m.planned_downtime_minutes,m.run_minutes,m.ideal_minutes],[1440,60,30,1350,360]);
 assert.deepEqual([m.good_quantity,m.nonconforming_quantity],['27','3']);
 assert.equal(m.availability,0.9375);           // 1350 / 1440
 assert.equal(m.performance,0.2667);            // 360 / 1350 (boş saatler performans kaybı)
 assert.equal(m.quality,0.9);
 assert.equal(m.oee,Math.round(0.9375*(360/1350)*0.9*10000)/10000);
 assert.deepEqual(result.totals.oee,m.oee);
 assert.equal(result.daily.length,1);
});

test('Gün sınırı ve şimdi: gece yarısını aşan duruş iki güne bölünür; bugün şimdiye kadar; açık duruş şimdiye kadar sayılır',()=>{
 const nowMs=at('2026-12-21',6);
 const result=computeOee({from:'2026-12-20',days:2,nowMs,machines:[machine('1')],
  downtime:[{machine_id:'1',category:'unplanned',started_at:at('2026-12-20',22),ended_at:at('2026-12-21',2)},{machine_id:'1',category:'planned',started_at:at('2026-12-21',5),ended_at:null}]});
 const [first,second]=result.daily;
 assert.deepEqual([first.date,first.planned_minutes,first.unplanned_downtime_minutes],['2026-12-20',1440,120]);
 assert.deepEqual([second.date,second.planned_minutes,second.unplanned_downtime_minutes,second.planned_downtime_minutes],['2026-12-21',360,120,60]);
 // Üretim yok: performans 0, kalite tanımsız, OEE 0.
 assert.deepEqual([second.performance,second.quality,second.oee],[0,null,0]);
});

test('Tezgâh dönemin ortasında tanımlandı: önceki saat planlanan süreye girmez; o güne kadar tanımsız',()=>{
 const result=computeOee({from:'2026-12-20',days:2,nowMs:at('2026-12-22',0),machines:[machine('1','1',{created_at:at('2026-12-21',12)})]});
 assert.deepEqual(result.daily.map(d=>[d.planned_minutes,d.availability,d.oee]),[[0,null,null],[720,1,0]]);
});

test('Föy süresi eksik adet ayrı sayılır; %100 üstü performans gösterilir ama OEE\'de 1\'de kesilir',()=>{
 const date='2026-12-20';
 const result=computeOee({from:date,days:1,nowMs:at(date,2),machines:[machine('1')],
  output:[{machine_id:'1',day:date,good:'10',nonconforming:'0',ideal_minutes:'180',missing_cycle_quantity:'4.5'}]});
 const m=result.machines[0];
 assert.deepEqual([m.run_minutes,m.ideal_minutes,m.missing_cycle_quantity,m.performance,m.oee],[120,180,'4.5',1.5,1]);
});

test('Grup ve firma toplamı: süreler ve adetler toplanır (oran ortalaması değil); grupsuz tezgâh ayrı grup',()=>{
 const date='2026-12-20', nowMs=at('2026-12-21',0);
 const result=computeOee({from:date,days:1,nowMs,machines:[machine('1'),machine('2'),machine('3','2'),machine('4',null)],
  downtime:[{machine_id:'1',category:'unplanned',started_at:at(date,0),ended_at:at(date,24)}],
  output:[{machine_id:'2',day:date,good:'100',nonconforming:'0',ideal_minutes:'720'},{machine_id:'3',day:date,good:'5',nonconforming:'5',ideal_minutes:'1440'},
   {machine_id:'9',day:date,good:'1',nonconforming:'0',ideal_minutes:'1'}]});
 const five=result.groups.find(g=>g.id==='1');
 assert.deepEqual([five.machines,five.planned_minutes,five.unplanned_downtime_minutes,five.run_minutes,five.ideal_minutes],[2,2880,1440,1440,720]);
 assert.deepEqual([five.availability,five.performance,five.quality,five.oee],[0.5,0.5,1,0.25]);
 // Oran ortalaması olsaydı: (0 + 0.5) / 2 = 0.25 kullanılabilirlik… toplam 0.5 doğru.
 assert.deepEqual(result.groups.map(g=>g.name),['5 eksen','Torna',null]);
 assert.equal(result.totals.machines,4);
 assert.equal(result.totals.planned_minutes,4*1440);
 assert.equal(result.totals.good_quantity,'105');      // listede olmayan tezgâhın (9) kaydı sayılmaz
 assert.equal(result.totals.quality,Math.round(105/110*10000)/10000);
});

test('Duruş planlanan süreyi aşamaz; boş tezgâh listesi boş rapor',()=>{
 const date='2026-12-20';
 const capped=metrics({planned:60*M,plannedDown:50*M,unplannedDown:30*M,ideal:0,good:0n,nonconforming:0n,missingCycle:0n});
 assert.equal(capped.run_minutes,0);
 assert.equal(capped.availability,0);
 const empty=computeOee({from:date,days:2,nowMs:at('2026-12-22',0),machines:[]});
 assert.deepEqual([empty.machines,empty.groups,empty.totals.availability,empty.daily.length],[[],[],null,2]);
});

test('İzin: mes.oee.read yönetici listesinde',()=>{
 assert.equal(MES_PERMISSIONS.oeeRead,'mes.oee.read');
 assert.ok(ADMIN_PERMISSIONS.some(([permission])=>permission==='mes.oee.read'));
});
