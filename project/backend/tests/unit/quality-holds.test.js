import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput,decideInput,listQuery,formatHoldNumber } from '../../src/modules/quality/holds.js';
import { computeFlow } from '../../src/modules/production/shop-floor.service.js';

const code=fn=>{try{fn();}catch(e){return e.code??e.message;}return 'OK';};

test('Hold input: target, quantity only for shipping, reason required',()=>{
 assert.deepEqual(createInput({target_type:'stock_lot',target_id:'5',reason:' Sertifika hatalı '}),{targetType:'stock_lot',targetId:'5',quantity:null,reason:'Sertifika hatalı'});
 assert.equal(createInput({target_type:'shipping',target_id:'7',quantity:'40',reason:'x'}).quantity,'40');
 assert.equal(code(()=>createInput({target_type:'shipping',target_id:'7',reason:'x'})),'INVALID_QUANTITY');
 assert.equal(code(()=>createInput({target_type:'shipping',target_id:'7',quantity:'1.5',reason:'x'})),'INVALID_QUANTITY');
 assert.equal(code(()=>createInput({target_type:'wip_lot',target_id:'7',quantity:'4',reason:'x'})),'QUANTITY_NOT_ALLOWED');
 assert.equal(code(()=>createInput({target_type:'work_order',target_id:'7',reason:'x'})),'INVALID_TARGET_TYPE');
 assert.equal(code(()=>createInput({target_type:'stock_lot',target_id:'7',reason:'  '})),'INVALID_HOLD_REASON');
 assert.equal(code(()=>createInput({target_type:'stock_lot',target_id:'x',reason:'a'})),'INVALID_TARGET');
 assert.equal(formatHoldNumber(2026,12),'BLK-2026-0012');
});

test('Hold decision: note required; rejected quantity only with rejection',()=>{
 assert.deepEqual(decideInput({version:1,decision:'rejected',note:'5 parça çapak',rejected_quantity:'5'}),{version:1,decision:'rejected',note:'5 parça çapak',rejectedQuantity:'5'});
 assert.equal(decideInput({version:1,decision:'released',note:'Sertifika düzeltildi'}).rejectedQuantity,null);
 assert.equal(code(()=>decideInput({version:1,decision:'released',note:'a',rejected_quantity:'1'})),'INVALID_REJECTED_QUANTITY');
 assert.equal(code(()=>decideInput({version:1,decision:'rejected',note:'a',rejected_quantity:'0'})),'INVALID_REJECTED_QUANTITY');
 assert.equal(code(()=>decideInput({version:1,decision:'ok',note:'a'})),'INVALID_DECISION');
 assert.equal(code(()=>decideInput({version:1,decision:'released'})),'INVALID_DECISION_NOTE');
 assert.equal(code(()=>decideInput({decision:'released',note:'a'})),'INVALID_VERSION');
 assert.equal(listQuery({}).status,'active');
 assert.equal(code(()=>listQuery({status:'open'})),'INVALID_FILTER');
 assert.equal(code(()=>listQuery({target_type:'x'})),'INVALID_FILTER');
});

test('Rejected hold quantity leaves good, counts as nonconforming; recovery returns it',()=>{
 const step={id:'1',status:'completed',type_code:'inspection',execution:'in_house',good_entries:'40',nc_entries:'0'};
 const shipping={id:'2',status:'planned',type_code:'shipping',execution:'in_house',good_entries:'0',nc_entries:'0',shipped_quantity:'0'};
 const report={operation_id:'1',source:'quality_hold',quantity:'5',recovered_quantity:'0',status:'open'};
 const [a,b]=computeFlow('40',[step,shipping],[report]);
 assert.deepEqual([a.good,a.nonconforming,a.passed,b.available,a.open_nonconformances],[350000n,50000n,350000n,350000n,1]);
 const [c]=computeFlow('40',[step,shipping],[{...report,recovered_quantity:'5',status:'closed'}]);
 assert.deepEqual([c.good,c.passed],[400000n,400000n]);
});
