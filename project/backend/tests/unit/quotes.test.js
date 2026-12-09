// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Test edilen şema ve biçimleyiciler.
import { decimalValue,quoteCreateInput,quoteUpdateInput,quoteActionInput,formatQuoteNumber,displayQuoteNumber,paymentTermsText } from '../../src/modules/sales/quotes.schemas.js';
import { presentQuote,presentDocument,presentCommandResult } from '../../src/modules/sales/quotes.presenter.js';
import { ibanValue,companyProfileInput } from '../../src/modules/settings/company-profile.schemas.js';
// 400 hata kodunu yakalar.
const code=work=>{try{work();return null;}catch(error){return error.code;}};
// Geçerli tam belge (güncelleme).
const header={version:3,currency:'USD',vat_rate:'20',validity_days:3,lead_time_value:60,lead_time_unit:'business_day',delivery_place:null,freight_by:'supplier',
 payment_terms:null,customer_rfq_no:'2026-1',contact_name:null,contact_email:null,notes:null};

test('Quote numbers: prefix + year + four-digit sequence; print number adds revision and line count',()=>{
 assert.equal(formatQuoteNumber('ABC',1),'ABC-001');assert.equal(formatQuoteNumber('ABC',12),'ABC-012');
 assert.equal(formatQuoteNumber('ABC',1000),'ABC-1000');
 assert.equal(displayQuoteNumber('ABC-012',0,9),'ABC-012-9KLM');
 assert.equal(displayQuoteNumber('ABC-012',2,9),'ABC-012-R2-9KLM');
 assert.equal(paymentTermsText(30),'Fatura tarihinden itibaren 30 gün içerisinde');
 assert.equal(paymentTermsText(0),'Peşin');
});

test('Decimals are strings only; scale, sign and size are enforced',()=>{
 assert.equal(decimalValue('016.50',{scale:4},'X'),'16.50');
 assert.equal(decimalValue(' 3 ',{scale:2},'X'),'3');
 for(const value of [16.5,'1,5','-1','1e3','1.23456','',null,'123456789012345']) assert.equal(code(()=>decimalValue(value,{scale:4},'BAD')),'BAD',String(value));
 assert.equal(code(()=>decimalValue('0.0000',{scale:4,positive:true},'BAD')),'BAD');
 assert.equal(code(()=>decimalValue('100.01',{scale:2,max:100},'BAD')),'BAD');
});

test('Quote inputs: defaults on create, full document on update, lead time pair, cost fields flagged',()=>{
 const created=quoteCreateInput({customer_id:'5',lines:[{part_no:'P-1',quantity:'280',unit_price:'16.5'}]});
 assert.deepEqual(created.header,{});assert.equal(created.lines[0].price_source,'manual');assert.equal(created.lines[0].hasCosting,false);
 assert.equal(created.lines[0].margin_percent,undefined);
 // Malzeme cinsi ve ham ölçü (K-102): isteğe bağlı, kırpılır, en çok 100 karakter.
 assert.deepEqual([created.lines[0].material_grade,created.lines[0].material_size],[null,null]);
 const withMaterial=quoteCreateInput({customer_id:'5',lines:[{part_no:'P-1',quantity:'1',unit_price:'1',material_grade:' AL 7075-T6 ',material_size:'Ø30 x 120 mm'}]});
 assert.deepEqual([withMaterial.lines[0].material_grade,withMaterial.lines[0].material_size],['AL 7075-T6','Ø30 x 120 mm']);
 assert.equal(code(()=>quoteCreateInput({customer_id:'5',lines:[{part_no:'P-1',quantity:'1',unit_price:'1',material_size:'x'.repeat(101)}]})),'INVALID_MATERIAL');
 assert.equal(code(()=>quoteCreateInput({lines:[]})),'INVALID_CUSTOMER_ID');
 assert.equal(code(()=>quoteCreateInput({customer_id:'5',status:'sent'})),'UNKNOWN_FIELD');
 // Güncelleme tam belgedir: eksik zorunlu başlık reddedilir.
 assert.equal(code(()=>quoteUpdateInput({...header,currency:undefined,lines:[]})),'INVALID_CURRENCY');
 assert.equal(code(()=>quoteUpdateInput({...header,lead_time_unit:null,lines:[]})),'INVALID_LEAD_TIME');
 assert.equal(code(()=>quoteUpdateInput({...header,lines:[{part_no:'P',quantity:'1',unit_price:2}]})),'INVALID_UNIT_PRICE');
 assert.equal(code(()=>quoteUpdateInput({...header,lines:Array.from({length:101},()=>({part_no:'P',quantity:'1',unit_price:'1'}))})),'INVALID_LINES');
 // Hesaplanan kalemde gelen fiyat yok sayılır; dış proses açıklama ister.
 const calculated=quoteUpdateInput({...header,lines:[{part_no:'P',quantity:'10',price_source:'calculated',unit_price:'999',margin_percent:'20',
  cost_components:[{kind:'material',basis:'per_piece',quantity:'1',unit_cost:'5'}]}]}).lines[0];
 assert.deepEqual([calculated.unit_price,calculated.hasCosting,calculated.margin_percent],[null,true,'20']);
 assert.equal(code(()=>quoteUpdateInput({...header,lines:[{part_no:'P',quantity:'1',unit_price:'1',cost_components:[{kind:'external_process',basis:'per_lot',quantity:'1',unit_cost:'5'}]}]})),'INVALID_COST_COMPONENT');
 // Genel gider yüzdesi: yalnız overhead, ≤ 1000, birim tutar 0 (verilmezse 0).
 const percent=items=>quoteUpdateInput({...header,lines:[{part_no:'P',quantity:'1',unit_price:'1',cost_components:items}]}).lines[0].cost_components;
 assert.deepEqual(percent([{kind:'overhead',basis:'percent',quantity:'15'}]),[{kind:'overhead',description:null,basis:'percent',quantity:'15',unit_cost:'0'}]);
 assert.equal(percent([{kind:'overhead',basis:'percent',quantity:'15',unit_cost:'0.000'}])[0].unit_cost,'0');
 for(const item of [{kind:'tooling',basis:'percent',quantity:'5'},{kind:'overhead',basis:'percent',quantity:'1001'},{kind:'overhead',basis:'percent',quantity:'5',unit_cost:'2'}])
  assert.equal(code(()=>percent([item])),'INVALID_COST_COMPONENT',JSON.stringify(item));
 // Ret/iptal gerekçe ister; kabul referans ve not alır.
 assert.equal(code(()=>quoteActionInput({version:1},{reason:true})),'REASON_REQUIRED');
 assert.deepEqual(quoteActionInput({version:1,reference:' PO-1 '},{reference:true}),{version:1,reference:'PO-1',note:null});
 assert.equal(code(()=>quoteActionInput({version:1,reason:'x'})),'UNKNOWN_FIELD');
});

test('Cost fields and the costing section are returned only with the costing permission',()=>{
 const row={id:'1',number:'ABC20260001',revision:0,status:'sent',expired:true,currency:'TRY',vat_rate:'20.00',validity_days:3,line_count:1,subtotal:'10.00',vat_amount:'2.00',total:'12.00',
  customer_id:'2',customer_code:'ABC-001',customer_name:'ABC',customer_party_id:'3',customer_active:true,prepared_by:'4',prepared_by_name:'Ad',version:2};
 const line={id:'9',line_no:1,part_no:'P',quantity:'1.0000',unit_price:'10.0000',line_total:'10.00',price_source:'calculated',margin_percent:'20.00',unit_cost:'8.3333',
  suggested_unit_price:'10.00',cost_components:[{kind:'material'}]};
 const hidden=presentQuote(row,[line],{costing:false}), shown=presentQuote(row,[line],{costing:true});
 assert.equal(hidden.display_status,'expired');assert.equal(hidden.lines[0].margin_percent,undefined);assert.equal(hidden.lines[0].cost_components,undefined);
 assert.equal(shown.lines[0].unit_cost,'8.3333');
 assert.equal(presentDocument({number:'X',costing:[{line_no:1}]},{costing:false}).costing,undefined);
 assert.deepEqual(Object.keys(presentCommandResult(row).item).sort(),['id','number','revision','status','version']);
});

test('IBAN is normalized and checked with mod-97; one bank account per currency',()=>{
 assert.equal(ibanValue('tr33 0006 1005 1978 6457 8413 26'),'TR330006100519786457841326');
 for(const value of ['TR330006100519786457841327','TR3300061005197864578413','DE00',123]) assert.equal(code(()=>ibanValue(value)),'INVALID_IBAN',String(value));
 const base={version:0,legal_name:'Örnek Ltd.',short_name:'ÖRNEK',address:'Adres'};
 const account={currency:'TRY',bank_name:'Banka',iban:'TR330006100519786457841326'};
 assert.equal(companyProfileInput({...base,bank_accounts:[account]}).bankAccounts[0].iban,'TR330006100519786457841326');
 assert.equal(code(()=>companyProfileInput({...base,bank_accounts:[account,{...account}]})),'DUPLICATE_CURRENCY');
 assert.equal(code(()=>companyProfileInput({...base,form_published_on:'2023-02-30'})),'INVALID_FORM_DATE');
 assert.equal(companyProfileInput({...base,tax_id:'008 183 3958'}).profile.tax_id,'0081833958');
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testi (DB gerekmez). Adım 08 teklif ve firma profili girdi kuralları: numara ve çıktı numarası
 * biçimi, varsayılan ödeme koşulu, string ondalık kuralı (float reddi), güncellemenin tam belge olması, termin çifti,
 * hesaplanan kalemde fiyatın yok sayılması, gerekçe zorunluluğu, maliyet alanlarının izne bağlı gösterimi, IBAN mod-97 ve
 * para birimi başına tek hesap. Veriler uydurmadır.
 */
