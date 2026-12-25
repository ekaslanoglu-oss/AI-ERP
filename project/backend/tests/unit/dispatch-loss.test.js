import test from 'node:test';
import assert from 'node:assert/strict';
import {lossInput,lossBalance,presentDispatch} from '../../src/modules/external/dispatches.js';
import {computeFlow,createShopFloorService} from '../../src/modules/production/shop-floor.service.js';
const row={id:'9',status:'open',quantity:'100',received_quantity:'98',version:3};
const body={version:3,quantity:'2',reason:'  Tutanak 22  '};
const error=code=>e=>e.code===code;
test('Kayıp gerekçesi ve pozitif tam bakiye beyanı zorunlu',()=>{
 assert.equal(lossInput(body).reason,'Tutanak 22');
 assert.throws(()=>lossInput({...body,reason:'   '}),error('REASON_REQUIRED'));
 for(const quantity of ['0','-2',2,'2.00001'])assert.throws(()=>lossInput({...body,quantity}),error('INVALID_QUANTITY'));
 assert.throws(()=>lossInput({...body,loss_by:'7'}),error('UNKNOWN_FIELD'));
});
test('Eski sürüm, iptal ve ikinci kapatma reddedilir',()=>{
 assert.throws(()=>lossBalance({...row,version:4},body),error('VERSION_CONFLICT'));
 for(const status of ['closed','cancelled'])assert.throws(()=>lossBalance({...row,status},body),error('DISPATCH_STATUS_INVALID'));
});
test('Kısmi ya da fazla kayıp yazılamaz, ondalık kesinlik korunur',()=>{
 for(const quantity of ['1','3'])assert.throws(()=>lossBalance(row,{...body,quantity}),error('LOSS_BALANCE_CHANGED'));
 assert.equal(lossBalance(row,body),'2');
 assert.equal(lossBalance({...row,quantity:'99999999999999.9999',received_quantity:'99999999999999.9998'},{...body,quantity:'0.0001'}),'0.0001');
});
test('Açık bakiye ve gerçek dönüş miktarı ayrı tutulur',()=>{
 assert.equal(presentDispatch(row).outstanding_quantity,'2');
 const closed=presentDispatch({...row,status:'closed',lost_quantity:'2',loss_reason:'Tutanak'});
 assert.deepEqual([closed.received_quantity,closed.lost_quantity,closed.outstanding_quantity,closed.overdue],['98','2','0',false]);
});
const op={id:'1',status:'started',type_code:null,execution:'external_process',good_entries:'98',nc_entries:'0',external_accepted:'98',external_forwarded:'0',external_open:'0',external_sent:'100',external_lost:'2',entry_count:0};
const next={id:'2',status:'planned',type_code:'inspection',execution:'in_house',good_entries:'0',nc_entries:'0'};
test('Kayıp ne sağlam ne ret sayılır, depodan çıkan kadar aktarılır',()=>{
 for(const n of ['0','20','98']){
  const [a,b]=computeFlow('100',[{...op,external_forwarded:n},next],[]);
  assert.deepEqual([a.consumed,a.good,a.nonconforming,b.available],[1000000n,980000n,0n,BigInt(n)*10000n]);
 }
});
test('Tam kayıpta yeni parça üretilemez veya sevk edilemez',()=>{
 const [a,b]=computeFlow('100',[{...op,external_lost:'100',good_entries:'0',external_accepted:'0'},next],[]);
 assert.deepEqual([a.consumed,a.passed,b.available],[1000000n,0n,0n]);
});
test('Bekleyen GKK, açık uygunsuzluk veya stok varken adım kapanmaz',async()=>{
 for(const condition of ['gkk','ncr','stock','done']){
  let completed=0;
  const state={...op,external_forwarded:condition==='stock'?'0':'98'};
  if(condition==='gkk')Object.assign(state,{external_open:'98',good_entries:'0',external_accepted:'0',external_forwarded:'0'});
  const svc=createShopFloorService({
   workOrderHead:async()=>({id:'3',status:'released',quantity:'100'}),
   finishedTotals:async()=>[],operationStates:async()=>[state,next],completeOperation:async()=>{completed++;},audit:async()=>{}
  },{nonconformances:{forOperations:async()=>condition==='ncr'?[{operation_id:'1',status:'open',recovered_quantity:'0'}]:[]}});
  await svc.externalChanged({},{actorId:'4'},'3');
  assert.equal(completed,condition==='done'?1:0,condition);
 }
});
