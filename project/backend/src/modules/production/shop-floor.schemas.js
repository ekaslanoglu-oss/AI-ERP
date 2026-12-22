// Ortak girdi doğrulayıcıları.
import { paging,bad,plainBody,requiredText,optionalText,bodyId,onlyQuery,searchText } from '../../core/validation.js';
// İşaretli ondalık (ölçü değeri).
import { signedDecimal } from './plan.schemas.js';
// Sabit listeler.
export const DISPOSITIONS=Object.freeze(['scrap','rework','use_as_is','return']);
export const MAX_MEASUREMENTS=2000;
// Personel + PIN (her atölye komutunda). PIN biçimi: 4–6 rakam; biçim hatası PIN hakkında bilgi vermez.
function person(body) {
 if(typeof body.pin!=='string' || !/^[0-9]{4,6}$/.test(body.pin)) throw bad('INVALID_PIN');
 return {staffId:bodyId(body.staff_id,'INVALID_STAFF'),pin:body.pin};
}
// Boş metin → null; doluysa sınırlı metin.
const note=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
// Adet: tam sayı (parça), metin olarak.
function count(value,code) {
 if(typeof value!=='string' || !/^[0-9]{1,9}$/.test(value.trim())) throw bad(code);
 return String(Number(value.trim()));
}
const optionalId=(value,code)=>value===undefined||value===null||value===''?null:bodyId(value,code);
// Tek ölçüm: karakteristik + (değer veya uygun/uygun değil) + isteğe bağlı alet ve parça no.
function measurement(item,{piece=false}={}) {
 plainBody(item,['characteristic_id','piece_no','value','ok','instrument']);
 const hasValue=item.value!==undefined&&item.value!==null&&item.value!=='', hasOk=item.ok!==undefined&&item.ok!==null;
 if(hasValue===hasOk) throw bad('INVALID_MEASUREMENT');
 if(hasOk && typeof item.ok!=='boolean') throw bad('INVALID_MEASUREMENT');
 const pieceNo=piece?Number(item.piece_no):1;
 if(piece && (!Number.isInteger(pieceNo) || pieceNo<1 || pieceNo>1000000)) throw bad('INVALID_MEASUREMENT');
 return {characteristicId:bodyId(item.characteristic_id,'INVALID_MEASUREMENT'),pieceNo,value:hasValue?signedDecimal(item.value,'INVALID_MEASUREMENT'):null,
  ok:hasOk?item.ok:null,instrument:optionalText(item.instrument,50,'INVALID_MEASUREMENT')};
}
const measurements=(list,options)=>{
 if(list===undefined || list===null) return [];
 if(!Array.isArray(list) || list.length>MAX_MEASUREMENTS) throw bad('INVALID_MEASUREMENT');
 return list.map(item=>measurement(item,options));
};
// Başlat: tezgâhlı adımda makine.
// end_downtime (K-126): seçilen tezgâhta açık duruş varsa operatör "işi başlatınca duruş kapanır" uyarısını onayladı. Verilmezse hayır.
function endDowntime(body) {
 if(body.end_downtime===undefined || body.end_downtime===null) return false;
 if(typeof body.end_downtime!=='boolean') throw bad('INVALID_END_DOWNTIME');
 return body.end_downtime;
}
export function startInput(body) {
 plainBody(body,['staff_id','pin','machine_id','machine_reason','end_downtime']);
 // machine_reason: planlanandan farklı tezgâh seçildiyse gerekçe (K-061); servis zorunluluğu denetler.
 const reason=body.machine_reason===undefined||body.machine_reason===null||(typeof body.machine_reason==='string'&&!body.machine_reason.trim())?null:requiredText(body.machine_reason,500,'INVALID_REASON');
 return {...person(body),machineId:optionalId(body.machine_id,'INVALID_MACHINE'),machineReason:reason,endDowntime:endDowntime(body)};
}
// Yeni ayar: makine ve gerekçe (tezgâh, program veya bağlama değişikliği).
export function newSetupInput(body) {
 plainBody(body,['staff_id','pin','machine_id','reason','end_downtime']);
 if(body.reason===undefined || body.reason===null || (typeof body.reason==='string' && !body.reason.trim())) throw bad('REASON_REQUIRED');
 return {...person(body),machineId:optionalId(body.machine_id,'INVALID_MACHINE'),reason:requiredText(body.reason,500,'INVALID_REASON'),endDowntime:endDowntime(body)};
}
// Tezgâh duruşu başlatma (K-126): neden ve açıklama (nedende zorunluysa servis denetler). ARIZA nedeni arıza emri (BKM) açar.
export function downtimeStartInput(body) {
 plainBody(body,['staff_id','pin','reason_id','note']);
 return {...person(body),reasonId:bodyId(body.reason_id,'INVALID_REASON'),note:note(body.note,1000,'INVALID_NOTE')};
}
// Tezgâh duruşunu bitirme: yalnız personel + PIN.
export function downtimeEndInput(body) {
 plainBody(body,['staff_id','pin']);
 return person(body);
}
// Tablet tezgâh listesi süzgeci: tezgâh grubu.
export function machineListQuery(query={}) {
 onlyQuery(query,['machine_group_id']);
 return {machineGroupId:query.machine_group_id===undefined||query.machine_group_id===''?null:bodyId(query.machine_group_id,'INVALID_FILTER')};
}
// İlk parça ölçümü (parça no 1).
export function firstPieceMeasureInput(body) {
 plainBody(body,['staff_id','pin','measurements']);
 const list=measurements(body.measurements);
 if(!list.length) throw bad('INVALID_MEASUREMENT');
 return {...person(body),measurements:list};
}
// İlk parça kararı: onay veya red (red → uygunsuzluk açıklaması zorunlu).
export function firstPieceDecisionInput(body) {
 plainBody(body,['staff_id','pin','decision','note','nonconformance_description']);
 if(!['approved','rejected'].includes(body.decision)) throw bad('INVALID_DECISION');
 const description=note(body.nonconformance_description,2000,'INVALID_DESCRIPTION');
 if(body.decision==='rejected' && !description) throw bad('NONCONFORMANCE_DESCRIPTION_REQUIRED');
 return {...person(body),decision:body.decision,note:note(body.note,1000,'INVALID_NOTE'),description:body.decision==='rejected'?description:null};
}
// Adet kaydı: sağlam + hatalı (tam sayı), not, örnek ölçümleri; hatalı > 0 → uygunsuzluk açıklaması zorunlu.
export function recordInput(body) {
 plainBody(body,['staff_id','pin','good_quantity','nonconforming_quantity','notes','nonconformance_description','measurements']);
 const good=count(body.good_quantity,'INVALID_QUANTITY'), nonconforming=count(body.nonconforming_quantity??'0','INVALID_QUANTITY');
 if(Number(good)+Number(nonconforming)<=0) throw bad('INVALID_QUANTITY');
 const description=note(body.nonconformance_description,2000,'INVALID_DESCRIPTION');
 if(Number(nonconforming)>0 && !description) throw bad('NONCONFORMANCE_DESCRIPTION_REQUIRED');
 return {...person(body),good,nonconforming,notes:note(body.notes,1000,'INVALID_NOTE'),description:Number(nonconforming)>0?description:null,
  measurements:measurements(body.measurements,{piece:true})};
}
// Yalnız personel + PIN (kontrol onayı, adımı bitirme).
export function personInput(body) {
 plainBody(body,['staff_id','pin']);
 return person(body);
}
// Adımı bitirme: kalan adet varsa eksik kapatma gerekçesi (serviste zorunlu).
export function completeInput(body) {
 plainBody(body,['staff_id','pin','short_close_reason']);
 return {...person(body),reason:note(body.short_close_reason,1000,'INVALID_REASON')};
}
// Uygunsuzluk kararı (kalite).
export function dispositionInput(body) {
 plainBody(body,['staff_id','pin','disposition','note','customer_deviation_no','reason_id']);
 if(!DISPOSITIONS.includes(body.disposition)) throw bad('INVALID_DISPOSITION');
 // Neden (K-117): hurda / uygunsuzluk nedeni listesinden, isteğe bağlı.
 const reasonId=body.reason_id===undefined||body.reason_id===null||body.reason_id===''?null:bodyId(body.reason_id,'INVALID_REASON_CODE');
 return {...person(body),disposition:body.disposition,note:note(body.note,2000,'INVALID_NOTE'),deviationNo:optionalText(body.customer_deviation_no,100,'INVALID_DEVIATION_NO'),reasonId};
}
// Yeniden işlem sonrası kontrol: kabul edilen adet.
export function closeReworkInput(body) {
 plainBody(body,['staff_id','pin','accepted_quantity','note']);
 return {...person(body),accepted:count(body.accepted_quantity,'INVALID_ACCEPTED_QUANTITY'),note:note(body.note,2000,'INVALID_NOTE')};
}
// Kayıt iptali (ofis, kullanıcı oturumuyla): gerekçe zorunlu.
export function cancelEntryInput(body) {
 plainBody(body,['reason']);
 if(body.reason===undefined || body.reason===null || (typeof body.reason==='string' && !body.reason.trim())) throw bad('REASON_REQUIRED');
 return {reason:requiredText(body.reason,1000,'INVALID_REASON',{multiline:true})};
}
// Kendi PIN'ini belirleme (gövde users modülünde doğrulanır).
// Atölye panosu süzgeci.
export function boardQuery(query={}) {
 onlyQuery(query,['machine_group_id','q','offset']);
 return {offset:paging(query).offset,machineGroupId:optionalId(query.machine_group_id,'INVALID_FILTER'),q:searchText(query.q)};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / atölye komutlarının girdi şeması (Adım 11, K-044…K-049).
 * Her atölye komutu personel kimliği + PIN taşır; PIN yalnız doğrulamada kullanılır, istek özetine ve kayda girmez.
 * Adetler tam sayı (parça) metindir; ölçü değeri işaretli ondalık metin (en çok 4 hane), nitelik ölçüsü true/false.
 * Kural denetimleri (kısmi aktarım, ilk parça, kalite bölümü, tolerans) serviste DB durumuyla yapılır.
 */
