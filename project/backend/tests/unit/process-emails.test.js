// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
// external public index: tedarikçiye giden e-posta şablonu ve girdi kuralları (K-114).
import { EMAIL_DOCUMENTS,supplierEmailTemplate,emailSendInput } from '../../src/modules/external/index.js';
const code=error=>error.code;

test('Supplier email: document types, statuses and permissions',()=>{
 assert.deepEqual(Object.keys(EMAIL_DOCUMENTS),['purchase_order','supplier_quote','dispatch']);
 assert.deepEqual(EMAIL_DOCUMENTS.purchase_order.statuses,['approved','sent']);
 assert.equal(EMAIL_DOCUMENTS.purchase_order.title({status:'approved'}),'Satın alma siparişi');
 assert.equal(EMAIL_DOCUMENTS.supplier_quote.title({status:'draft'}),'Teklif talebi');
 assert.equal(EMAIL_DOCUMENTS.supplier_quote.permission,'purchasing.supplier-quotes.read');
});

test('Supplier email template: escapes HTML, no empty facts, subject with sender',()=>{
 const t=supplierEmailTemplate({title:'Teklif talebi',number:'TT-2026-0001',company:{short_name:'ADMASOL',phone:'0312',email:'info@example.test'},supplierName:'A & B <Ltd>',
  intro:'Teklif rica ederiz.',facts:[['Belge no','TT-2026-0001'],['Ödeme şartı',null]],rows:[[1,'Malzeme: <script>','40','10.01.2027']],note:'Not "1"'});
 assert.equal(t.subject,'TT-2026-0001 Teklif talebi — ADMASOL');
 assert.ok(t.htmlContent.includes('A &amp; B &lt;Ltd&gt;'));
 assert.ok(t.htmlContent.includes('Malzeme: &lt;script&gt;'));
 assert.ok(!t.htmlContent.includes('<script>'));
 assert.ok(!t.textContent.includes('Ödeme şartı'));
 assert.ok(t.textContent.includes('1. Malzeme: <script> — 40 adet — teslim 10.01.2027'));
});

test('Supplier email send input: document type, id, recipient, preview hash',()=>{
 const body={document_type:'supplier_quote',document_id:'5',recipient:'satis@tedarik.test',preview_hash:'a'.repeat(64)};
 assert.deepEqual(emailSendInput(body),{documentType:'supplier_quote',documentId:'5',recipient:'satis@tedarik.test',previewHash:'a'.repeat(64)});
 assert.throws(()=>emailSendInput({...body,document_type:'invoice'}),e=>code(e)==='INVALID_DOCUMENT_TYPE');
 assert.throws(()=>emailSendInput({...body,recipient:'x@'}),e=>code(e)==='INVALID_EMAIL');
 assert.throws(()=>emailSendInput({...body,preview_hash:'x'}),e=>code(e)==='EMAIL_PREVIEW_REQUIRED');
 assert.throws(()=>emailSendInput({...body,document_id:'abc'}),e=>code(e)==='INVALID_DOCUMENT');
 assert.throws(()=>emailSendInput({...body,cc:'x'}),e=>code(e)==='UNKNOWN_FIELD');
});
