// Bitmiş ürün deposu ve fazla üretim (K-132): adet hesabı ve girdi doğrulama (DB gerektirmez).
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFlow,finishedNeed,units } from '../../src/modules/production/shop-floor.service.js';
import { finishedStoreInput,finishedRequestInput,finishedDecisionInput,formatFinishedNumber } from '../../src/modules/stock/index.js';
const op=(id,extra={})=>({id,step_no:Number(id),execution:'in_house',category:'machining',type_code:null,planned_quantity:null,good_entries:'0',nc_entries:'0',extra_entries:'0',...extra});
const shipping=op('9',{type_code:'shipping',category:'lifecycle',shipped_quantity:'0'});
const n=value=>Number(value)/10000, stock=(received,stored=0)=>({received:units(String(received)),stored:units(String(stored))});

test('Overproduction enters at the first processing step only and flows on',()=>{
 const inspection=op('1',{category:'inspection',type_code:'raw_material_inspection',good_entries:'100'});
 const flow=computeFlow('100',[inspection,op('2',{good_entries:'105',extra_entries:'5'}),op('3',{good_entries:'20'}),op('4'),shipping],[]);
 assert.deepEqual(flow.map(x=>x.extra_allowed),[true,true,false,false,false]);
 assert.deepEqual(flow.map(x=>n(x.available)),[100,105,105,20,0]);
 // Dış prosesten sonraki adımda fazla üretim yok.
 const external=op('1',{execution:'external_process',category:null});
 assert.deepEqual(computeFlow('100',[external,op('2'),shipping],[]).map(x=>x.extra_allowed),[false,false,false]);
});
test('Pulled pieces reduce production; scrapped pieces may be replaced from stock',()=>{
 const a=computeFlow('100',[op('1'),shipping],[],stock(30));
 assert.deepEqual(a.map(x=>n(x.available)),[70,30]);
 assert.equal(n(finishedNeed('100',a,[],stock(30))),70);
 // 100 işlendi, 5 hatalı; 5 depodan çekildi: üretilecek adet artmaz, 100 sevk edilebilir.
 const nc=[{operation_id:'1',source:'production',quantity:'5',recovered_quantity:'0',status:'closed'}], done=[op('1',{good_entries:'95',nc_entries:'5'}),shipping];
 assert.equal(n(finishedNeed('100',computeFlow('100',done,nc),nc,stock(0))),5);
 const b=computeFlow('100',done,nc,stock(5));
 assert.deepEqual(b.map(x=>n(x.available)),[100,100]);
 assert.equal(n(finishedNeed('100',b,nc,stock(5))),0);
 // Depoya giren adet sevk edilebilirden düşer ve iş emrinin ihtiyacını azaltmaz.
 const c=computeFlow('100',[op('1',{good_entries:'105',extra_entries:'5'}),shipping],[],stock(0,5));
 assert.deepEqual([n(c[1].available),n(finishedNeed('100',c,[],stock(0,5)))],[100,0]);
 // Depo verisi yoksa eski hesap aynen kalır.
 assert.deepEqual(computeFlow('100',done,nc).map(x=>n(x.available)),[100,95]);
});
test('First article pieces are not counted twice in the need',()=>{
 const flow=computeFlow('10',[op('1',{type_code:'first_article_production',planned_quantity:'1',good_entries:'1'}),op('2',{type_code:'first_article_inspection',category:'inspection',good_entries:'1'}),
  op('3',{good_entries:'9'}),op('4',{category:'manual',first_articles_join:true}),shipping],[]);
 assert.equal(n(finishedNeed('10',flow,[],stock(0))),0);
 assert.deepEqual(flow.map(x=>n(x.available)),[1,1,9,10,0]);
});
test('Inputs: rejection needs a reason; defective quantity only on rejection',()=>{
 assert.equal(formatFinishedNumber(2026,7),'BMU-2026-0007');
 const base={work_order_id:'1',quantity:'2',location_id:'3',stored_on:'2026-12-25'};
 assert.equal(finishedStoreInput(base).notes,null);
 for(const [change,code] of [[{quantity:'0'},'INVALID_QUANTITY'],[{location_id:'x'},'INVALID_LOCATION'],[{stored_on:'25.12.2026'},'INVALID_DATE']]) assert.throws(()=>finishedStoreInput({...base,...change}),{code});
 assert.throws(()=>finishedRequestInput({lot_id:'1',work_order_id:'2',quantity:'1',extra:1}));
 assert.throws(()=>finishedDecisionInput({version:0,decision:'rejected'}),{code:'REASON_REQUIRED'});
 assert.throws(()=>finishedDecisionInput({version:0,decision:'approved',defective_quantity:'1'}),{code:'INVALID_DECISION'});
 assert.equal(finishedDecisionInput({version:0,decision:'rejected',note:'Pas',defective_quantity:'1'}).defective,'1');
});
