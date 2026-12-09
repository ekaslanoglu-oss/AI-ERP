// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Sipariş girdi şemaları.
import { dateValue,convertInput,orderUpdateInput,lineInfoInput,setPoInput,changeDueInput,cancelInput } from '../../src/modules/sales/orders.schemas.js';
// Teklif kopyalama girdisi.
import { quoteCopyInput } from '../../src/modules/sales/quotes.schemas.js';
// İş emri numaraları ve production şemaları.
import { formatOrderWorkOrderNumber,formatWorkOrderNumber,markUrgentInput,workOrderListQuery,partUpdateInput } from '../../src/modules/production/schemas.js';
// Dış proses türü şeması.
import { processTypeCreateInput } from '../../src/modules/settings/process-types.schemas.js';
// Hata kodunu yakalar.
const code=work=>{try{work();return null;}catch(error){return error.code;}};

test('Work order numbers: order IE-YYYY-NNNN, line suffix three digits',()=>{
 assert.equal(formatOrderWorkOrderNumber(2026,1),'IE-2026-0001');
 assert.equal(formatOrderWorkOrderNumber(2026,12345),'IE-2026-12345');
 assert.equal(formatWorkOrderNumber('IE-2026-0001',1),'IE-2026-0001-001');
 assert.equal(formatWorkOrderNumber('IE-2026-0001',100),'IE-2026-0001-100');
});

test('Dates are real calendar days',()=>{
 assert.equal(dateValue('2026-12-31','X'),'2026-12-31');
 for(const value of ['2026-02-30','2026-13-01','26-01-01','1999-01-01',20261231,null]) assert.equal(code(()=>dateValue(value,'X')),'X',String(value));
});

test('Conversion input: PO optional (K-105), quote line ids unique',()=>{
 // PO sonradan gelebilir: boş veya verilmemiş → null ("PO bekleniyor"); doluysa en çok 100 karakter.
 assert.deepEqual(convertInput({}),{customer_po:null,order_date:null,quoteLineIds:null});
 assert.equal(convertInput({customer_po:'  '}).customer_po,null);
 assert.equal(code(()=>convertInput({customer_po:'x'.repeat(101)})),'INVALID_CUSTOMER_PO');
 // Sonradan PO girme: zorunlu.
 assert.equal(code(()=>setPoInput({version:1})),'INVALID_CUSTOMER_PO');
 assert.deepEqual(setPoInput({version:1,customer_po:' PO-9 '}),{version:1,customer_po:'PO-9'});
 assert.equal(code(()=>convertInput({customer_po:'P',quote_line_ids:['1','1']})),'INVALID_LINES');
 assert.equal(code(()=>convertInput({customer_po:'P',quote_line_ids:[]})),'INVALID_LINES');
 assert.equal(code(()=>convertInput({customer_po:'P',unit_price:'1'})),'UNKNOWN_FIELD');
 assert.deepEqual(convertInput({customer_po:' PO-1 '}),{customer_po:'PO-1',order_date:null,quoteLineIds:null});
});

test('Draft update: price and part fields cannot be sent; quantity is a string decimal; processes validated',()=>{
 const base={version:0,customer_po:'P',order_date:'2026-11-09',lines:[{quote_line_id:'1',quantity:'5'}]};
 assert.equal(orderUpdateInput(base).lines[0].due_date,null);
 assert.equal(code(()=>orderUpdateInput({...base,lines:[{quote_line_id:'1',quantity:'5',unit_price:'1'}]})),'UNKNOWN_FIELD');
 assert.equal(code(()=>orderUpdateInput({...base,lines:[{quote_line_id:'1',quantity:5}]})),'INVALID_QUANTITY');
 assert.equal(code(()=>orderUpdateInput({...base,lines:[{quote_line_id:'1',quantity:'5',processes:[{process_type_id:'1',stage:'mid'}]}]})),'INVALID_PROCESS');
 assert.equal(code(()=>orderUpdateInput({...base,lines:Array.from({length:101},()=>({quote_line_id:'1',quantity:'1'}))})),'INVALID_LINES');
 assert.equal(code(()=>orderUpdateInput({...base,freight_by:'x'})),'INVALID_FREIGHT');
});

test('Confirmed line info, due change and cancel need their fields',()=>{
 assert.equal(code(()=>lineInfoInput({version:1,quantity:'2'})),'UNKNOWN_FIELD');
 assert.equal(lineInfoInput({version:1,lot_no:' K-1 '}).lot_no,'K-1');
 assert.equal(code(()=>changeDueInput({version:1,due_date:'2026-12-01'})),'REASON_REQUIRED');
 // Sipariş termini zorunlu; kalemde null = sipariş terminine uy.
 assert.equal(code(()=>changeDueInput({version:1,due_date:null,reason:'r'})),'INVALID_DUE_DATE');
 assert.equal(changeDueInput({version:1,due_date:null,reason:'r'},{nullable:true}).due_date,null);
 assert.equal(orderUpdateInput({version:0,customer_po:'P',order_date:'2026-11-09',due_date:'2026-12-01',lines:[]}).header.due_date,'2026-12-01');
 assert.equal(code(()=>cancelInput({version:1,reason:'  '})),'REASON_REQUIRED');
 assert.equal(code(()=>quoteCopyInput({a:1})),'UNKNOWN_FIELD');
 assert.equal(quoteCopyInput(undefined),undefined);
});

test('Production and process type inputs',()=>{
 assert.deepEqual(markUrgentInput({version:0,urgent:false,note:'x'}),{version:0,urgent:false,note:null});
 assert.equal(code(()=>markUrgentInput({version:0,urgent:'true'})),'INVALID_URGENT');
 assert.equal(workOrderListQuery({}).status,'open');
 assert.equal(code(()=>workOrderListQuery({status:'done'})),'INVALID_FILTER');
 assert.equal(code(()=>partUpdateInput({version:0,part_no:'X',active:true})),'UNKNOWN_FIELD');
 assert.equal(code(()=>processTypeCreateInput({name:'Kaplama',default_stage:'during'})),'INVALID_STAGE');
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / sipariş, iş emri ve dış proses türü girdi şemaları (Adım 09; DB gerektirmez).
 */
