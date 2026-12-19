// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
// purchasing public index: tedarikçi teklifi girdi kuralları (K-112).
import { formatSupplierQuoteNumber,SUPPLIER_QUOTE_STATUSES,quoteCreateInput,quoteAnswerInput } from '../../src/modules/purchasing/index.js';
const code=error=>error.code;
const material={kind:'material',item_id:'7',request_id:'3',quantity:'12.5'};
const service={kind:'service',description:'Isıl işlem raporu',quantity:'1'};

test('Supplier quote number and statuses',()=>{
 assert.equal(formatSupplierQuoteNumber(2026,7),'TT-2026-0007');
 assert.equal(formatSupplierQuoteNumber(2026,12345),'TT-2026-12345');
 assert.deepEqual(SUPPLIER_QUOTE_STATUSES,['draft','requested','answered','selected','not_selected','cancelled']);
});

test('Quote request input: 1–10 distinct suppliers, order line rules, no price, distinct requests',()=>{
 const body={supplier_ids:['1','2'],reply_by:'2026-12-31',notes:'  Acil  ',lines:[material,service]};
 const input=quoteCreateInput(body);
 assert.deepEqual(input.supplierIds,['1','2']);
 assert.equal(input.replyBy,'2026-12-31');
 assert.equal(input.notes,'Acil');
 assert.deepEqual(input.lines.map(l=>[l.kind,l.itemId,l.requestId,l.quantity,l.unitPrice,l.description]),
  [['material','7','3','12.5',null,null],['service',null,null,'1',null,'Isıl işlem raporu']]);
 // Tedarikçi zorunlu, en çok 10, tekrar yok.
 assert.throws(()=>quoteCreateInput({...body,supplier_ids:[]}),e=>code(e)==='SUPPLIERS_REQUIRED');
 assert.throws(()=>quoteCreateInput({...body,supplier_ids:undefined}),e=>code(e)==='SUPPLIERS_REQUIRED');
 assert.throws(()=>quoteCreateInput({...body,supplier_ids:Array.from({length:11},(_,i)=>String(i+1))}),e=>code(e)==='TOO_MANY_SUPPLIERS');
 assert.throws(()=>quoteCreateInput({...body,supplier_ids:['1','1']}),e=>code(e)==='DUPLICATE_SUPPLIER');
 assert.throws(()=>quoteCreateInput({...body,supplier_ids:['x']}),e=>code(e)==='INVALID_SUPPLIER');
 // Fiyat teklif isteğinde verilmez (tedarikçi cevabıyla girilir).
 assert.throws(()=>quoteCreateInput({...body,lines:[{...material,unit_price:'5'}]}),e=>code(e)==='LINE_FIELD_NOT_ALLOWED');
 assert.equal(quoteCreateInput({...body,lines:[{...material,unit_price:''}]}).lines[0].unitPrice,null);
 // Kalem kuralları sipariş kalemiyle aynı.
 assert.throws(()=>quoteCreateInput({...body,lines:[]}),e=>code(e)==='LINES_REQUIRED');
 assert.throws(()=>quoteCreateInput({...body,lines:[{...service,description:''}]}),e=>code(e)==='DESCRIPTION_REQUIRED');
 assert.throws(()=>quoteCreateInput({...body,lines:[{kind:'subcontract',operation_id:'4',quantity:'1'}]}),e=>code(e)==='INVALID_MATERIAL_SOURCE');
 assert.throws(()=>quoteCreateInput({...body,lines:[{...material,quantity:'0'}]}),e=>code(e)==='INVALID_QUANTITY');
 assert.throws(()=>quoteCreateInput({...body,lines:[material,{...material,item_id:'8'}]}),e=>code(e)==='DUPLICATE_PURCHASE_REQUEST');
 assert.throws(()=>quoteCreateInput({...body,reply_by:'2026-02-30'}),e=>code(e)==='INVALID_DATE');
 assert.throws(()=>quoteCreateInput({...body,extra:1}),e=>code(e)==='UNKNOWN_FIELD');
 // Tüm türler kabul (malzeme, hazır parça, fason, dış proses, hizmet).
 const kinds=quoteCreateInput({...body,lines:[material,service,{kind:'part',operation_id:'9',quantity:'2'},
  {kind:'subcontract',operation_id:'4',material_from:'ours',quantity:'3'},{kind:'external_process',operation_id:'5',quantity:'4'}]}).lines;
 assert.deepEqual(kinds.map(l=>l.kind),['material','service','part','subcontract','external_process']);
});

test('Quote answer input: currency, every line once, price optional per line but at least one, lead days 0–3650',()=>{
 const body={version:2,currency:'EUR',supplier_reference:' Q-77 ',valid_until:'2027-01-15',payment_terms:'30 gün',delivery_terms:'',
  lines:[{id:'10',unit_price:'12.50',lead_days:14},{id:'11',unit_price:'',lead_days:''}]};
 const input=quoteAnswerInput(body);
 assert.deepEqual([input.version,input.currency,input.supplierReference,input.validUntil,input.paymentTerms,input.deliveryTerms],[2,'EUR','Q-77','2027-01-15','30 gün',null]);
 assert.deepEqual(input.lines,[{id:'10',unitPrice:'12.50',leadDays:14},{id:'11',unitPrice:null,leadDays:null}]);
 // Sıfır fiyat (bedelsiz) geçerli; teslim süresi metin olarak da gelebilir.
 assert.deepEqual(quoteAnswerInput({...body,lines:[{id:'10',unit_price:'0',lead_days:'7'}]}).lines,[{id:'10',unitPrice:'0',leadDays:7}]);
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:''},{id:'11'}]}),e=>code(e)==='QUOTE_PRICE_REQUIRED');
 assert.throws(()=>quoteAnswerInput({...body,currency:'GBP'}),e=>code(e)==='INVALID_CURRENCY');
 assert.throws(()=>quoteAnswerInput({...body,currency:undefined}),e=>code(e)==='INVALID_CURRENCY');
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:'-1'}]}),e=>code(e)==='INVALID_PRICE');
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:'1',lead_days:3651}]}),e=>code(e)==='INVALID_LEAD_DAYS');
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:'1',lead_days:1.5}]}),e=>code(e)==='INVALID_LEAD_DAYS');
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:'1'},{id:'10',unit_price:'2'}]}),e=>code(e)==='DUPLICATE_LINE');
 assert.throws(()=>quoteAnswerInput({...body,lines:[{id:'10',unit_price:'1',quantity:'3'}]}),e=>code(e)==='UNKNOWN_FIELD');
 assert.throws(()=>quoteAnswerInput({...body,lines:[]}),e=>code(e)==='LINES_REQUIRED');
 assert.throws(()=>quoteAnswerInput({...body,version:-1}),e=>code(e)==='INVALID_VERSION');
 assert.throws(()=>quoteAnswerInput({...body,supplier_reference:'x'.repeat(81)}),e=>code(e)==='INVALID_SUPPLIER_REFERENCE');
});
