import test from 'node:test';
import assert from 'node:assert/strict';
import { trackingRow } from '../../src/modules/production/tracking.js';

const wo={id:'1',number:'IE-2026-0001-001',status:'released',is_urgent:false,quantity:'50.0000',customer_code:'ASE-001',customer_name:'Örnek A.Ş.',customer_po:'PO-1',
 work_order_number:'IE-2026-0001',part_no:'PRT-1',part_name:'Braket',drawing_revision:'B',material_grade:'AL 7075',material_standard:'AMS 4078',material_size:'Ø40',due_date:'2026-12-01'};
let id=0;
const op=(step,over)=>({id:String(++id),work_order_id:'1',step_no:step,status:'planned',execution:'in_house',started_at:null,completed_at:null,code:null,category:'manual',
 name:'İşlem',planned_machine:null,started_by:null,setups:null,performers:null,measurements:0,...over});
const t=h=>`2026-11-1${h}T08:00:00.000Z`;

test('Tracking row: cells from steps (material, GKK, pre/post process, machining, checks, deburring, CMM, shipping)',()=>{
 const ops=[
  op(1,{code:'raw_material_order',category:'lifecycle',name:'Hammadde siparişi',status:'completed',started_at:t(0),completed_at:t(1)}),
  op(2,{code:'raw_material_inspection',category:'inspection',name:'Hammadde girdi kontrol',status:'completed',started_at:t(1),completed_at:t(1),started_by:'Kalite K.'}),
  op(3,{execution:'external_process',category:null,name:'Isıl işlem',status:'completed',started_at:t(2),completed_at:t(3)}),
  op(4,{category:'machining',name:'Frezeleme',status:'completed',started_at:t(4),completed_at:t(5),started_by:'Operatör A',performers:['Operatör B'],
   setups:[{machine:'CNC-001',first_piece:'approved',decided_at:t(4)}],measurements:6,planned_machine:'CNC-001'}),
  op(5,{category:'inspection',name:'Ara kontrol',status:'started',started_at:t(5)}),
  op(6,{code:'deburring',name:'Tesviye'}),
  op(7,{execution:'external_process',category:null,name:'Kaplama'}),
  op(8,{category:'inspection',name:'CMM ölçüm',measurements:12}),
  op(9,{code:'final_inspection',category:'inspection',name:'Son kontrol'}),
 ];
 const row=trackingRow(wo,ops,[{status:'shipped',quantity:'20.0000',shipped_on:'2026-11-18',inspection_result:'accepted',inspected_on:'2026-11-17'},{status:'draft',quantity:'5',inspection_result:null}]);
 assert.deepEqual([row.material_supply.state,row.material_supply.start,row.material_supply.end],['done',t(0),t(1)]);
 assert.deepEqual([row.gkk.state,row.gkk.by,row.gkk.number],['done',['Kalite K.'],null]);
 assert.deepEqual([row.pre_process.names,row.pre_process.state],[['Isıl işlem'],'done']);
 assert.deepEqual([row.post_process.names,row.post_process.state],[['Kaplama'],'pending']);
 assert.deepEqual([row.machining.machines,row.machining.by,row.machining.end],[['CNC-001'],['Operatör A','Operatör B'],t(5)]);
 assert.deepEqual([row.first_check.state,row.first_check.end],['done',t(4)]);
 assert.equal(row.mid_check.state,'active');assert.equal(row.deburring.state,'pending');assert.equal(row.final_check.state,'pending');
 assert.equal(row.cmm.names[0],'CMM ölçüm');
 // Manuel ölçüm CMM ölçümlerini saymaz.
 assert.equal(row.manual_measurement.count,6);
 assert.deepEqual([row.inspection.state,row.shipping.state,row.shipping.shipped],['done','partial','20']);
 assert.equal(row.invoice,null);assert.deepEqual(row.cmm_programming,{state:'missing',start:null,end:null,names:[],by:[]});
 // Geçerli CMM programı varsa tamam (K-119).
 assert.deepEqual(trackingRow(wo,ops,[],[],[{program_name:'ABC-123',program_revision:'B'}]).cmm_programming.names,['ABC-123 rev. B']);
});

test('Tracking row: work order without steps has empty cells and pending shipping',()=>{
 const row=trackingRow(wo,[],[]);
 assert.deepEqual([row.machining,row.gkk,row.first_check,row.manual_measurement,row.inspection],[null,null,null,null,null]);
 assert.equal(row.shipping.state,'pending');
});

test('Tracking row: dış proses firması gönderimlerden, alınan firma ve GKK no tahsisli lotlardan',()=>{
 const ops=[
  op(1,{code:'raw_material_order',category:'lifecycle',name:'Hammadde siparişi',status:'completed',started_at:t(0),completed_at:t(1)}),
  op(2,{execution:'external_process',category:null,name:'Isıl işlem',status:'started',started_at:t(2),suppliers:['Isıl A.Ş.']}),
  op(3,{category:'machining',name:'Frezeleme'}),
  op(4,{execution:'external_process',category:null,name:'Kaplama',suppliers:['Kaplama Ltd.','Eloksal A.Ş.']}),
  op(5,{execution:'external_process',category:null,name:'Boya',suppliers:['Kaplama Ltd.']}),
 ];
 const row=trackingRow(wo,ops,[],[{gkk_number:'GKK-2026-0004',supplier:'Metal A.Ş.'},{gkk_number:'GKK-2026-0007',supplier:'Metal A.Ş.'}]);
 assert.equal(row.pre_process.supplier,'Isıl A.Ş.');
 assert.equal(row.post_process.supplier,'Kaplama Ltd., Eloksal A.Ş.');
 assert.deepEqual([row.material_supply.state,row.material_supply.supplier],['done','Metal A.Ş.']);
 // GKK adımı yok ama lot var: hücre lot numaralarıyla tamamlanmış görünür.
 assert.deepEqual([row.gkk.state,row.gkk.number],['done','GKK-2026-0004, GKK-2026-0007']);
 const empty=trackingRow(wo,[op(1,{category:'machining',name:'Frezeleme'})],[]);
 assert.deepEqual([empty.gkk,empty.material_supply,empty.pre_process],[null,null,null]);
});

test('Tracking row: öncesi / sonrası prosesin aşamasından; bölümdeki her adım kendi durumuyla (1. op tamam, 2. op devam)',()=>{
 const ops=[
  // Kaplama "talaşlı imalat sonrası" ama işlem sırasında talaşlıdan önce yazılmış: yine sonrası sütununa gider.
  op(1,{execution:'external_process',category:null,name:'Kaplama',process_stage:'post'}),
  op(2,{category:'machining',name:'CNC Freze',status:'completed',started_at:t(1),completed_at:t(2)}),
  op(3,{category:'machining',name:'CNC Freze',status:'started',started_at:t(3)}),
  op(4,{category:'machining',name:'CNC Torna'}),
  op(5,{execution:'external_process',category:null,name:'Isıl işlem',process_stage:'pre'}),
  // Aşaması olmayan (fason) adım sıradan: talaşlıdan sonra → sonrası.
  op(6,{execution:'external_process',category:null,name:'Fason taşlama'}),
 ];
 const row=trackingRow(wo,ops,[]);
 assert.deepEqual(row.pre_process.names,['Isıl işlem']);
 assert.deepEqual(row.post_process.names,['Kaplama','Fason taşlama']);
 assert.deepEqual(row.machining.steps.map(s=>[s.step_no,s.state]),[[2,'done'],[3,'active'],[4,'pending']]);
 assert.equal(row.machining.state,'active');
});
