import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectInput,MAX_INSPECTION_MEASUREMENTS } from '../../src/modules/sales/shipments.js';
import { orderUpdateInput,lineInfoInput } from '../../src/modules/sales/orders.schemas.js';
import { computeFlow } from '../../src/modules/production/shop-floor.service.js';

const code=fn=>{try{fn();}catch(e){return e.code??e.message;}return 'OK';};
const base={version:2,result:'accepted',inspected_on:'2026-12-21'};

// K-122: müşteri / denetçi muayenesi girdisi.
test('Inspection input: rejected quantity and rejection need a reason; measurements are value or pass/fail, unique per balloon and piece',()=>{
 const input=inspectInput({...base,inspector_name:' TAI ',note:' 2 parça çapaklı ',rejected_quantity:'2',
  measurements:[{characteristic_id:'7',piece_no:1,value:' 20.0100 '},{characteristic_id:'8',piece_no:1,attribute_ok:false},{characteristic_id:'7',piece_no:2,value:'-0.5'}]});
 assert.deepEqual([input.inspectorName,input.note,input.rejectedQuantity],['TAI','2 parça çapaklı','2']);
 assert.deepEqual(input.measurements,[{characteristic_id:'7',piece_no:1,value:'20.0100',attribute_ok:null},{characteristic_id:'8',piece_no:1,value:null,attribute_ok:false},
  {characteristic_id:'7',piece_no:2,value:'-0.5',attribute_ok:null}]);
 assert.deepEqual([inspectInput(base).rejectedQuantity,inspectInput(base).measurements],[null,[]]);
 assert.equal(inspectInput({...base,rejected_quantity:''}).rejectedQuantity,null);
 assert.equal(code(()=>inspectInput({...base,rejected_quantity:'2'})),'REASON_REQUIRED');
 assert.equal(code(()=>inspectInput({...base,result:'rejected'})),'REASON_REQUIRED');
 assert.equal(code(()=>inspectInput({...base,rejected_quantity:'0',note:'a'})),'INVALID_REJECTED_QUANTITY');
 assert.equal(code(()=>inspectInput({...base,rejected_quantity:2,note:'a'})),'INVALID_REJECTED_QUANTITY');
 assert.equal(code(()=>inspectInput({...base,result:'partial'})),'INVALID_RESULT');
 const m=item=>code(()=>inspectInput({...base,measurements:[item]}));
 assert.equal(m({characteristic_id:'7',piece_no:1}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:1,value:'1',attribute_ok:true}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:0,value:'1'}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:1,value:'1,5'}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:1,value:20}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:1,attribute_ok:'yes'}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'x',piece_no:1,value:'1'}),'INVALID_MEASUREMENT');
 assert.equal(m({characteristic_id:'7',piece_no:1,value:'1',instrument:'kumpas'}),'UNKNOWN_FIELD');
 assert.equal(code(()=>inspectInput({...base,measurements:[{characteristic_id:'7',piece_no:1,value:'1'},{characteristic_id:'7',piece_no:1,value:'2'}]})),'DUPLICATE_MEASUREMENT');
 assert.equal(code(()=>inspectInput({...base,measurements:{}})),'INVALID_MEASUREMENT');
 const many=Array.from({length:MAX_INSPECTION_MEASUREMENTS+1},(_,i)=>({characteristic_id:'7',piece_no:i+1,value:'1'}));
 assert.equal(code(()=>inspectInput({...base,measurements:many})),'INVALID_MEASUREMENT');
});

test('Order line inspection requirement: boolean, defaults to false',()=>{
 const line={quote_line_id:'3',quantity:'10',due_date:null,lot_no:null,material_grade:null,material_size:null,processes:[]};
 const update=flag=>orderUpdateInput({version:1,customer_po:null,order_date:'2026-12-21',due_date:null,delivery_place:null,freight_by:null,payment_terms:null,notes:null,
  lines:[{...line,...(flag===undefined?{}:{customer_inspection_required:flag})}]});
 assert.equal(update(undefined).lines[0].customer_inspection_required,false);
 assert.equal(update(true).lines[0].customer_inspection_required,true);
 assert.equal(code(()=>update('true')),'INVALID_CUSTOMER_INSPECTION');
 assert.equal(lineInfoInput({version:1,customer_inspection_required:true}).customer_inspection_required,true);
 assert.equal(code(()=>lineInfoInput({version:1,customer_inspection_required:1})),'INVALID_CUSTOMER_INSPECTION');
});

test('Customer inspection rejection leaves good like a quality hold rejection',()=>{
 const step={id:'1',status:'completed',type_code:'inspection',execution:'in_house',good_entries:'50',nc_entries:'0'};
 const shipping={id:'2',status:'planned',type_code:'shipping',execution:'in_house',good_entries:'0',nc_entries:'0',shipped_quantity:'0'};
 const [a,b]=computeFlow('50',[step,shipping],[{operation_id:'1',source:'customer_inspection',quantity:'2',recovered_quantity:'0',status:'open'}]);
 assert.deepEqual([a.good,a.nonconforming,b.available],[480000n,20000n,480000n]);
});
