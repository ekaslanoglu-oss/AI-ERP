// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Akış hesabı ve ondalık yardımcıları.
import { computeFlow,units,unitsText } from '../../src/modules/production/shop-floor.service.js';
// Atölye girdi şemaları.
import { recordInput,firstPieceDecisionInput,firstPieceMeasureInput,dispositionInput,startInput,newSetupInput,completeInput } from '../../src/modules/production/shop-floor.schemas.js';
// PIN yardımcıları.
import { validPin,enteredPin,weakPin,hashPin,verifyPin,lockMinutes } from '../../src/modules/users/pin.js';
// Ortak scrypt (eski kısa PIN özeti üretmek için).
import { hashSecret } from '../../src/core/security/kdf.js';
// Plan şeması (ölçüler).
import { planInput } from '../../src/modules/production/plan.schemas.js';
// Uygunsuzluk numarası.
import { formatNonconformanceNumber } from '../../src/modules/quality/index.js';
const code=work=>{try{work();return null;}catch(error){return error.code;}};
const person={staff_id:'7',pin:'4826'};

test('Decimal units: exact sums and text round trip',()=>{
 assert.equal(units('280.0000'),2800000n);assert.equal(units('0.5'),5000n);assert.equal(units('-1.25'),-12500n);
 assert.equal(unitsText(2800000n),'280');assert.equal(unitsText(5000n),'0.5');assert.equal(unitsText(0n),'0');assert.equal(unitsText(-12500n),'-1.25');
});

test('Partial transfer: each quantity step is limited by the previous good count; order steps carry no quantity',()=>{
 const op=(id,type_code,good='0',nc='0')=>({id,type_code,good_entries:good,nc_entries:nc});
 const flow=computeFlow('100.0000',[op('1','raw_material_order'),op('2','raw_material_inspection','100'),op('3',null,'40','2'),op('4','deburring','30')],
  [{operation_id:'3',source:'first_piece',quantity:'1',recovered_quantity:'0',status:'closed'},{operation_id:'3',source:'production',quantity:'2',recovered_quantity:'1',status:'closed'},
   {operation_id:'4',source:'production',quantity:'1',recovered_quantity:'0',status:'open'}]);
 assert.equal(flow[0].quantity_step,false);assert.equal(flow[0].available,null);
 assert.equal(unitsText(flow[1].available),'100');
 // Adım 3: kullanılabilir 100; sağlam 40 + kurtarılan 1 = 41; tüketilen 40 + 2 + 1 (reddedilen ilk parça) = 43.
 assert.deepEqual([unitsText(flow[2].available),unitsText(flow[2].good),unitsText(flow[2].consumed),unitsText(flow[2].nonconforming)],['100','41','43','3']);
 // Adım 4 adım 3'ün sağlamı kadar ilerler; açık uygunsuzluk sayılır.
 assert.deepEqual([unitsText(flow[3].available),flow[3].open_nonconformances],['41',1]);
});

test('First articles belong to the lot: series machining gets the rest, accepted first articles rejoin at the first non-machining step',()=>{
 const op=(id,type_code,good='0',extra={})=>({id,type_code,good_entries:good,nc_entries:'0',planned_quantity:null,execution:'in_house',category:'manual',...extra});
 const machining={category:'machining'};
 const flow=computeFlow('10.0000',[op('1','raw_material_inspection','10',{category:'inspection'}),op('2','first_article_production','2',{...machining,planned_quantity:'2.0000'}),
  op('3','first_article_inspection','2',{category:'inspection',planned_quantity:'2.0000'}),op('4',null,'8',machining),op('5',null,'7',machining),op('6','deburring','9'),op('7','final_inspection','0',{category:'inspection'})],[]);
 // Kafile 10: ilk ürün 2 → seri frezeleme 8 → ikinci talaşlı 8 (7 sağlam) → tesviyede 7 + 2 ilk ürün = 9 → son kontrol 9.
 assert.deepEqual(flow.map(f=>[f.side_step,unitsText(f.available)]),[[false,'10'],[true,'2'],[true,'2'],[false,'8'],[false,'8'],[false,'9'],[false,'9']]);
 // Reddedilen ilk ürün geri katılmaz: 2 üretildi, 1 kabul → tesviyede 8 + 1.
 const rejected=computeFlow('10',[op('2','first_article_production','2',{...machining,planned_quantity:'2'}),op('3','first_article_inspection','1',{category:'inspection'}),op('4',null,'8',machining),op('6','deburring')],[]);
 assert.deepEqual(rejected.map(f=>unitsText(f.available)),['2','2','8','9']);
 // Planda katılma adımı işaretliyse (ilk ürün yalnız ilk operasyondan geçti) ilk ürünler o adımda katılır: ikinci talaşlı adım 8 + 2 = 10.
 const joined=computeFlow('10',[op('2','first_article_production','2',{...machining,planned_quantity:'2'}),op('3','first_article_inspection','2',{category:'inspection'}),
  op('4',null,'8',machining),op('5',null,'10',{...machining,first_articles_join:true}),op('6','deburring')],[]);
 assert.deepEqual(joined.map(f=>unitsText(f.available)),['2','2','8','10','10']);
 // Planlanan adet yoksa ilk ürün üretiminin sınırı kafile; planlanan kafileyi aşamaz.
 assert.equal(unitsText(computeFlow('10',[op('1','first_article_production')],[])[0].available),'10');
 assert.equal(unitsText(computeFlow('3',[op('1','first_article_production','0',{planned_quantity:'5'})],[])[0].available),'3');
});

test('PIN: new PINs are exactly 6 digits (old 4–5 digit PINs still verify), weak patterns rejected, lock time doubles up to 60 min',async()=>{
 // K-071: yeni PIN tam 6 rakam; girişte eski 4–5 haneli PIN de kabul edilir (doğruysa değiştirilmesi istenir).
 assert.equal(validPin('482619'),true);assert.equal(validPin('4826'),false);assert.equal(validPin('4826193'),false);assert.equal(validPin(482619),false);assert.equal(validPin('48a619'),false);
 assert.equal(enteredPin('4826'),true);assert.equal(enteredPin('482'),false);assert.equal(enteredPin('4826193'),false);
 for(const pin of ['111111','123456','987654','000000','1111']) assert.equal(weakPin(pin),true,pin);
 assert.equal(weakPin('482619'),false);
 await assert.rejects(hashPin('4826'));
 const hash=await hashPin('482619');
 assert.match(hash,/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/);assert.ok(!hash.includes('482619'));
 assert.equal(await verifyPin('482619',hash),true);assert.equal(await verifyPin('482610',hash),false);assert.equal(await verifyPin('482619',null),false);
 // Eski (4 haneli) PIN özeti de doğrulanır.
 assert.equal(await verifyPin('4826',await hashSecret('4826')),true);
 // Ardışık kilitlerde süre katlanır: 15, 30, 60, 60 dakika.
 assert.deepEqual([0,1,2,5].map(lockMinutes),[15,30,60,60]);
});

test('Shop floor inputs: person + PIN, whole-number quantities, nonconformance description, measurement shape',()=>{
 assert.equal(code(()=>startInput({staff_id:'7',pin:'12'})),'INVALID_PIN');
 assert.equal(code(()=>startInput({...person,price:'1'})),'UNKNOWN_FIELD');
 assert.equal(code(()=>newSetupInput({...person,reason:' '})),'REASON_REQUIRED');
 assert.equal(code(()=>recordInput({...person,good_quantity:'0',nonconforming_quantity:'0'})),'INVALID_QUANTITY');
 assert.equal(code(()=>recordInput({...person,good_quantity:'1.5'})),'INVALID_QUANTITY');
 assert.equal(code(()=>recordInput({...person,good_quantity:'5',nonconforming_quantity:'1'})),'NONCONFORMANCE_DESCRIPTION_REQUIRED');
 const parsed=recordInput({...person,good_quantity:'05',nonconforming_quantity:'1',nonconformance_description:' Çap büyük ',
  measurements:[{characteristic_id:'3',piece_no:2,value:'10.02'},{characteristic_id:'4',piece_no:2,ok:false}]});
 assert.deepEqual([parsed.good,parsed.nonconforming,parsed.description],['5','1','Çap büyük']);
 assert.deepEqual(parsed.measurements.map(m=>[m.pieceNo,m.value,m.ok]),[[2,'10.02',null],[2,null,false]]);
 assert.equal(code(()=>recordInput({...person,good_quantity:'1',measurements:[{characteristic_id:'3',piece_no:1,value:'1',ok:true}]})),'INVALID_MEASUREMENT');
 assert.equal(code(()=>recordInput({...person,good_quantity:'1',measurements:[{characteristic_id:'3',piece_no:1,value:1.5}]})),'INVALID_MEASUREMENT');
 assert.equal(code(()=>firstPieceMeasureInput({...person,measurements:[]})),'INVALID_MEASUREMENT');
 assert.equal(code(()=>firstPieceDecisionInput({...person,decision:'rejected'})),'NONCONFORMANCE_DESCRIPTION_REQUIRED');
 assert.equal(firstPieceDecisionInput({...person,decision:'approved',nonconformance_description:'x'}).description,null);
 assert.equal(code(()=>dispositionInput({...person,disposition:'keep'})),'INVALID_DISPOSITION');
 assert.equal(completeInput(person).reason,null);assert.equal(completeInput({...person,short_close_reason:' Malzeme yetmedi '}).reason,'Malzeme yetmedi');
});

test('Plan characteristics: variable needs nominal and ordered limits; attribute has no values; number format',()=>{
 const op=characteristics=>({version:0,operations:[{execution:'in_house',operation_type_id:'1',characteristics}]});
 assert.equal(code(()=>planInput(op([{balloon_no:'1',kind:'variable',nominal:'10',lower_limit:'10.1',upper_limit:'9.9'}]))),'INVALID_LIMITS');
 assert.equal(code(()=>planInput(op([{balloon_no:'1',kind:'variable',nominal:'10',lower_limit:'9.9'}]))),'INVALID_LIMITS');
 assert.equal(code(()=>planInput(op([{balloon_no:'1',kind:'attribute',nominal:'1'}]))),'INVALID_CHARACTERISTIC');
 assert.equal(code(()=>planInput(op([{balloon_no:'',kind:'attribute'}]))),'INVALID_CHARACTERISTIC');
 assert.deepEqual(planInput(op([{balloon_no:'4',kind:'variable',nominal:'-0.5',lower_limit:'-0.55',upper_limit:'-0.45',unit:'mm'}])).operations[0].characteristics[0],
  {balloon_no:'4',description:null,kind:'variable',nominal:'-0.5',lower_limit:'-0.55',upper_limit:'-0.45',unit:'mm',instrument:null,is_key:false,key_interval:null});
 assert.equal(formatNonconformanceNumber(2026,7),'UYG-2026-0007');
 // İlk parça onayını kapatma işareti: boolean, verilmezse kapalı değil.
 assert.equal(planInput(op([])).operations[0].first_piece_waived,false);
 assert.equal(planInput({version:0,operations:[{execution:'in_house',operation_type_id:'1',first_piece_waived:true}]}).operations[0].first_piece_waived,true);
 assert.equal(code(()=>planInput({version:0,operations:[{execution:'in_house',operation_type_id:'1',first_piece_waived:'yes'}]})),'INVALID_OPERATION');
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / atölye takibi, PIN ve ölçü girdileri (Adım 11; DB gerektirmez). Kısmi aktarım hesabı (K-045), PIN kuralları (K-044),
 * ölçü ve uygunsuzluk girdileri (K-048, K-049).
 */

// K-078 / K-088: dış proses dönüşünün GKK kabulü depoya girer; sonraki adım yalnız depodan üretime verilen adedi kullanır.
test('Semi-finished bridge: next step uses only the quantity issued from stock; the rest is held',()=>{
 const external={id:'1',type_code:null,execution:'external_process',good_entries:'35',nc_entries:'5',external_open:'60',external_accepted:'35',external_rejected:'5'};
 const flow=computeFlow('100.0000',[{...external,external_forwarded:'20'},{id:'2',type_code:'final_inspection',execution:'in_house',good_entries:'0',nc_entries:'0'}],[]);
 assert.deepEqual([flow[0].good,flow[0].waiting,flow[0].passed].map(unitsText),['35','15','20']);
 assert.deepEqual([flow[1].available,flow[1].held].map(unitsText),['20','15']);
 // Henüz hiç verilmediyse sonraki adım kullanamaz; eski kayıt gibi tamamı verildiyse depoda bekleyen yok.
 const none=computeFlow('100.0000',[{...external},{id:'2',type_code:'final_inspection',good_entries:'0',nc_entries:'0'}],[]);
 assert.deepEqual([none[1].available,none[1].held].map(unitsText),['0','35']);
 const all=computeFlow('100.0000',[{...external,external_forwarded:'35'},{id:'2',type_code:'final_inspection',good_entries:'0',nc_entries:'0'}],[]);
 assert.deepEqual([all[1].available,all[1].held].map(unitsText),['35','0']);
 // İçeride yapılan adımda depo yoktur.
 assert.equal(computeFlow('10',[{id:'1',type_code:'deburring',good_entries:'10',nc_entries:'0'}],[])[0].waiting,0n);
});

test('Skipped step (K-136) is transparent: the previous good count passes on; first articles rejoin at the next step when the chosen step is skipped',()=>{
 const op=(id,type_code,good='0',extra={})=>({id,type_code,good_entries:good,nc_entries:'0',planned_quantity:null,execution:'in_house',category:'manual',...extra});
 const available=list=>list.map(f=>f.available===null?null:unitsText(f.available));
 assert.deepEqual(available(computeFlow('10',[op('1',null,'8'),op('2',null,'0',{skipped:true}),op('3','shipping')],[])),['10',null,'8']);
 assert.deepEqual(available(computeFlow('10',[op('1',null,'0',{skipped:true}),op('2',null,'4'),op('3','shipping')],[])),[null,'10','4']);
 const machining={category:'machining'};
 const flow=join=>computeFlow('10',[op('1','first_article_production','2',{...machining,planned_quantity:'2'}),op('2','first_article_inspection','2',{planned_quantity:'2'}),
  op('3',null,'8',machining),op('4',null,'0',{...machining,first_articles_join:true,skipped:join}),op('5',null,'0',machining)],[]);
 assert.deepEqual(available(flow(true)),['2','2','8',null,'10']);assert.deepEqual(available(flow(false)).slice(3),['10','0']);
});
