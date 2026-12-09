// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
// purchasing public index: puan hesabı, girdi doğrulama, belge durumu (K-100).
import { EVALUATION_WEIGHTS,scoreEvaluation,evaluationCreateInput,CERTIFICATE_KINDS,certificateState,certificateInput } from '../../src/modules/purchasing/index.js';
const thisYear=Number(new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}).slice(0,4));
const code=error=>error.code;

test('Evaluation score: weights 40/30/15/15, manual 1–5 maps to 0–100, grade thresholds',()=>{
 assert.equal(Object.values(EVALUATION_WEIGHTS).reduce((a,b)=>a+b,0),100);
 // Tam puan ve en düşük puan.
 assert.deepEqual(scoreEvaluation({qualityRate:'100.00',deliveryRate:'100.00',priceScore:5,communicationScore:5}).score,'100.00');
 assert.deepEqual(scoreEvaluation({qualityRate:'0.00',deliveryRate:'0.00',priceScore:1,communicationScore:1}).score,'0.00');
 // 95×0.40 + 100×0.30 + 75×0.15 + 50×0.15 = 38 + 30 + 11.25 + 7.5 = 86.75 → A.
 assert.deepEqual([scoreEvaluation({qualityRate:'95.00',deliveryRate:'100.00',priceScore:4,communicationScore:3})].map(r=>[r.score,r.grade]),[['86.75','A']]);
 // Sınırlar: 80.00 A, 79.99 B, 60.00 B, 59.99 C (tam sayı aritmetiği, kayan nokta yok).
 const grade=(q,d)=>scoreEvaluation({qualityRate:q,deliveryRate:d,priceScore:5,communicationScore:5});
 // q×0.4 + d×0.3 + 30 = 80 → q=d=71.43 → 28.572+21.429+30=80.001 → 80.00.
 assert.deepEqual([grade('71.43','71.43').score,grade('71.43','71.43').grade],['80.00','A']);
 assert.deepEqual([grade('71.41','71.41').score,grade('71.41','71.41').grade],['79.99','B']);
 assert.deepEqual([grade('42.86','42.86').score,grade('42.86','42.86').grade],['60.00','B']);
 assert.deepEqual([grade('42.84','42.84').score,grade('42.84','42.84').grade],['59.99','C']);
});

test('Evaluation score: unmeasured automatic criteria redistribute their weight',()=>{
 // Teslim tarihi bilinen kabul yok: kalite 40, fiyat 15, iletişim 15 → (90×40 + 100×15 + 0×15)/70 = 72.857… → 72.86.
 const noDelivery=scoreEvaluation({qualityRate:'90',deliveryRate:null,priceScore:5,communicationScore:1});
 assert.deepEqual([noDelivery.score,noDelivery.grade,noDelivery.applied_weights],['72.86','B',{quality:40,price:15,communication:15}]);
 // Hiç kabul yok: yalnız elle puanlar (3 ve 4 → 50 ve 75 → 62.5).
 const manualOnly=scoreEvaluation({qualityRate:null,deliveryRate:null,priceScore:3,communicationScore:4});
 assert.deepEqual([manualOnly.score,manualOnly.grade,manualOnly.applied_weights],['62.50','B',{price:15,communication:15}]);
});

test('Evaluation input: supplier, year up to this year, manual scores 1–5, unknown fields rejected',()=>{
 const body={supplier_id:'5',year:thisYear,price_score:4,communication_score:5,notes:'  Fiyat iyi  '};
 assert.deepEqual(evaluationCreateInput(body),{supplierId:'5',year:thisYear,priceScore:4,communicationScore:5,notes:'Fiyat iyi'});
 assert.throws(()=>evaluationCreateInput({...body,year:thisYear+1}),e=>code(e)==='INVALID_YEAR');
 assert.throws(()=>evaluationCreateInput({...body,year:1999}),e=>code(e)==='INVALID_YEAR');
 assert.throws(()=>evaluationCreateInput({...body,year:'20x6'}),e=>code(e)==='INVALID_YEAR');
 assert.throws(()=>evaluationCreateInput({...body,price_score:0}),e=>code(e)==='INVALID_PRICE_SCORE');
 assert.throws(()=>evaluationCreateInput({...body,price_score:4.5}),e=>code(e)==='INVALID_PRICE_SCORE');
 assert.throws(()=>evaluationCreateInput({...body,communication_score:6}),e=>code(e)==='INVALID_COMMUNICATION_SCORE');
 assert.throws(()=>evaluationCreateInput({...body,supplier_id:5}),e=>code(e)==='INVALID_SUPPLIER');
 // Puan ve sınıf istemciden alınmaz (hesaplanır).
 assert.throws(()=>evaluationCreateInput({...body,score:'100'}),e=>code(e)==='UNKNOWN_FIELD');
});

test('Certificates: kinds, other needs a name, document no required, date checked, expiry state',()=>{
 assert.deepEqual(CERTIFICATE_KINDS,['as9100','iso9001','nadcap','iso14001','other']);
 assert.deepEqual(certificateInput({kind:'as9100',document_no:' AS-123 ',issuer:'TÜV',valid_until:'2027-03-31'}),
  {kind:'as9100',name:null,documentNo:'AS-123',issuer:'TÜV',validUntil:'2027-03-31',notes:null});
 assert.throws(()=>certificateInput({kind:'other',document_no:'X'}),e=>code(e)==='INVALID_CERTIFICATE_NAME');
 assert.throws(()=>certificateInput({kind:'as9100',name:'AS',document_no:'X'}),e=>code(e)==='INVALID_CERTIFICATE_NAME');
 assert.equal(certificateInput({kind:'other',name:'Malzeme onayı',document_no:'M-1'}).name,'Malzeme onayı');
 assert.throws(()=>certificateInput({kind:'iso27001',document_no:'X'}),e=>code(e)==='INVALID_CERTIFICATE_KIND');
 assert.throws(()=>certificateInput({kind:'as9100',document_no:'  '}),e=>code(e)==='INVALID_DOCUMENT_NO');
 assert.throws(()=>certificateInput({kind:'as9100',document_no:'X',valid_until:'2027-02-30'}),e=>code(e)==='INVALID_DATE');
 assert.throws(()=>certificateInput({kind:'as9100',document_no:'X',version:1}),e=>code(e)==='UNKNOWN_FIELD');
 assert.throws(()=>certificateInput({kind:'as9100',document_no:'X'},{update:true}),e=>code(e)==='INVALID_VERSION');
 // Durum: 30 gün ve daha az kalan "yaklaşıyor"; dünkü "süresi geçti"; bugün biten hâlâ geçerli sayılır (yaklaşıyor).
 const today='2026-12-08';
 assert.deepEqual([null,'2026-12-07','2026-12-08','2027-01-07','2027-01-08'].map(d=>certificateState(d,today)),['no_expiry','expired','expiring','expiring','valid']);
});
