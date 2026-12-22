// Tezgâh duruşu (Adım 40, K-126) birim testleri: girdi kuralları, pano durum önceliği, iş başlatmada açık duruş kuralı (DB'siz).
import test from 'node:test';
import assert from 'node:assert/strict';
import { recordInput,correctInput,listQuery,instantValue,noteValue,createDowntimeOperations } from '../../src/modules/mes/downtime.js';
import { startInput,newSetupInput,downtimeStartInput,downtimeEndInput,machineListQuery } from '../../src/modules/production/shop-floor.schemas.js';
import { withDowntime } from '../../src/modules/production/machine-board.js';
import { MES_PERMISSIONS } from '../../src/modules/mes/index.js';
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';

const code=fn=>{try{fn();}catch(error){return error.code;}return null;};

test('Zaman: saat dilimli ISO zorunlu; UTC milisaniyeye çevrilir',()=>{
 assert.equal(instantValue('2026-12-22T08:30:00+03:00','X'),'2026-12-22T05:30:00.000Z');
 assert.equal(instantValue('2026-12-22T05:30Z','X'),'2026-12-22T05:30:00.000Z');
 for(const bad of ['2026-12-22T08:30:00','2026-12-22','22.12.2026 08:30','2026-13-40T99:99:00Z',null,5]) assert.equal(code(()=>instantValue(bad,'INVALID_AT')),'INVALID_AT',String(bad));
 assert.equal(noteValue('  '),null);
 assert.equal(noteValue('Takım kırıldı\nyenisi bekleniyor'),'Takım kırıldı\nyenisi bekleniyor');
});

test('Ofis girdileri: geçmişe kayıt, düzeltme, liste süzgeci',()=>{
 const record=recordInput({machine_id:'5',reason_id:'2',started_at:'2026-12-22T08:00:00+03:00',ended_at:'2026-12-22T09:15:00+03:00',note:''});
 assert.deepEqual(record,{machineId:'5',reasonId:'2',startedAt:'2026-12-22T05:00:00.000Z',endedAt:'2026-12-22T06:15:00.000Z',note:null});
 assert.equal(code(()=>recordInput({machine_id:'5',reason_id:'2',started_at:'2026-12-22T08:00:00+03:00'})),'INVALID_ENDED_AT');
 assert.equal(code(()=>recordInput({machine_id:'5',reason_id:'2',started_at:'x',ended_at:'y',extra:1})),'UNKNOWN_FIELD');
 const corrected=correctInput({version:3,reason_id:'2',started_at:'2026-12-22T05:00:00.000Z',ended_at:null,note:null,correction_reason:'Saat yanlış girilmiş'});
 assert.deepEqual([corrected.version,corrected.endedAt,corrected.correctionReason],[3,null,'Saat yanlış girilmiş']);
 assert.equal(code(()=>correctInput({version:3,reason_id:'2',started_at:'2026-12-22T05:00:00.000Z',correction_reason:''})),'INVALID_CORRECTION_REASON');
 assert.deepEqual(listQuery({machine_id:'7',from:'2026-12-01',to:'2026-12-22',open:'true'}),{machineId:'7',reasonId:null,from:'2026-12-01',to:'2026-12-22',open:true,limit:50,offset:0});
 for(const query of [{from:'2026-12-22',to:'2026-12-01'},{open:'yes'},{from:'22.12.2026'},{unknown:'1'}]) assert.equal(code(()=>listQuery(query)),'INVALID_FILTER',JSON.stringify(query));
});

test('Atölye girdileri: end_downtime yalnız boolean; duruş başlat / bitir; tezgâh süzgeci',()=>{
 const pin={staff_id:'3',pin:'482619'};
 assert.equal(startInput({...pin,machine_id:'5'}).endDowntime,false);
 assert.equal(startInput({...pin,machine_id:'5',end_downtime:true}).endDowntime,true);
 assert.equal(newSetupInput({...pin,machine_id:'5',reason:'Program değişti',end_downtime:true}).endDowntime,true);
 assert.equal(code(()=>startInput({...pin,machine_id:'5',end_downtime:'true'})),'INVALID_END_DOWNTIME');
 assert.deepEqual(downtimeStartInput({...pin,reason_id:'9',note:' '}),{staffId:'3',pin:'482619',reasonId:'9',note:null});
 assert.equal(code(()=>downtimeStartInput({...pin})),'INVALID_REASON');
 assert.equal(code(()=>downtimeStartInput({staff_id:'3',pin:'12',reason_id:'9'})),'INVALID_PIN');
 assert.deepEqual(downtimeEndInput(pin),{staffId:'3',pin:'482619'});
 assert.equal(code(()=>downtimeEndInput({...pin,note:'x'})),'UNKNOWN_FIELD');
 assert.deepEqual(machineListQuery({}),{machineGroupId:null});
 assert.deepEqual(machineListQuery({machine_group_id:'4'}),{machineGroupId:'4'});
});

test('Pano: arıza (down) duruşun önünde; duruş ayar / çalışıyor / boşta durumunun önünde; durum adları değişmez',()=>{
 const reason={id:'1',code:'MALZEME',name:'Malzeme bekleme',category:'unplanned',system_role:null};
 const open=new Map([['1',{id:'10',reason,note:null,started_at:'2026-12-22T05:00:00.000Z',minutes:40,source:'shop_floor',maintenance_order:null}],
  ['2',{id:'11',reason:{...reason,code:'ARIZA',system_role:'breakdown'},note:null,started_at:'2026-12-22T05:00:00.000Z',minutes:5,source:'maintenance',maintenance_order:{id:'7',number:'BKM-2026-0001',kind:'breakdown'}}]]);
 const board=withDowntime({machines:[{id:'1',status:'running'},{id:'2',status:'down'},{id:'3',status:'setup'},{id:'4',status:'idle'}]},open);
 assert.deepEqual(board.machines.map(m=>[m.id,m.status,m.downtime?.reason.code??null]),[['1','stopped','MALZEME'],['2','down','ARIZA'],['3','setup',null],['4','idle',null]]);
 assert.equal(board.machines[1].downtime.maintenance_order.number,'BKM-2026-0001');
});

test('İş başlatmada açık duruş: onaysız 409, bakıma bağlı duruş bakım hatası, onaylıda kapanır, eşzamanlı kapanmış duruş işi durdurmaz',async()=>{
 // Sahte DB: openOn sorgusu ve kapatma UPDATE'i. Tüm sorgular transaction ister.
 let openRow=null, updateResult=[], audits=0;
 const db={query:async(sql)=>{
  if(sql.startsWith('INSERT INTO core.audit_logs')){audits++;return [{id:String(audits)}];}
  if(sql.includes('UPDATE mes.downtime_logs')) return updateResult;
  if(sql.includes('WHERE d.machine_id=') && sql.includes('ended_at IS NULL')) return openRow?[openRow]:[];
  if(sql.includes('WHERE d.id=')) return [{...openRow,ended_at:new Date(),minutes:40}];
  return [];
 }};
 const t={sequelize:db,id:'tx'}, context={actor:{id:'1',permissions:[]},requestId:'r'};
 const ops=createDowntimeOperations(db), staff={id:'3',full_name:'Operatör'};
 assert.equal(await ops.closeForWork(t,context,{machineId:'5',confirm:false,staff}),null,'açık duruş yoksa engel yok');
 openRow={id:'10',machine_id:'5',maintenance_order_id:null,started_at:new Date(),ended_at:null,reason_code:'MALZEME',machine_code:'CNC-1',source:'shop_floor'};
 await assert.rejects(ops.closeForWork(t,context,{machineId:'5',confirm:false,staff}),{code:'MACHINE_DOWNTIME_OPEN'});
 openRow={...openRow,maintenance_order_id:'7'};
 await assert.rejects(ops.closeForWork(t,context,{machineId:'5',confirm:true,staff}),{code:'MACHINE_UNDER_MAINTENANCE'});
 openRow={...openRow,maintenance_order_id:null};
 // Eşzamanlı başka başlatma satırı kapattı: UPDATE satır döndürmez, iş yine başlar (null).
 updateResult=[];
 assert.equal(await ops.closeForWork(t,context,{machineId:'5',confirm:true,staff}),null);
 updateResult=[{id:'10',version:1}];
 const closed=await ops.closeForWork(t,context,{machineId:'5',confirm:true,staff});
 assert.deepEqual([closed.id,closed.minutes,audits],['10',40,1]);
});

test('İzinler: mes izinleri yönetici listesinde',()=>{
 const codes=ADMIN_PERMISSIONS.map(([code])=>code);
 for(const permission of Object.values(MES_PERMISSIONS)) assert.ok(codes.includes(permission),permission);
});
