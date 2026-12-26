// Ortak tanım listesi servisi ve alan ayrıştırıcıları.
import { createDefinitionService,text,flag } from '../../core/definitions.js';
// İstemciye gösterilebilir hata ve girdi doğrulayıcıları.
import { HttpError } from '../../core/http-error.js';
import { bad,bodyId } from '../../core/validation.js';
export const MAX_ORDER_REQUIREMENTS=50;
const KINDS=['material','part','subcontract','external_process','service'];
// FRM-05 "F. Kalite, muayene ve belgelendirme" tablosundaki satır (1–12); boş: yalnız şart listesinde yazar.
const formRow={cast:'smallint',parse:value=>{if(value===undefined||value===null||value==='') return null;
 if(!/^([1-9]|1[0-2])$/.test(String(value))) throw bad('INVALID_FORM_ROW');return String(value);}};
// Hazır şart listesi (K-144): metin, hangi kalem türlerinde kendiliğinden geleceği, mal kabulde / dönüşte sertifika no beklenip beklenmediği.
export const buildQualityRequirements=db=>createDefinitionService(db,{name:'purchasing.quality-requirements',action:'purchasing.quality-requirement',
 table:'purchasing.quality_requirements',entityType:'purchasing.quality_requirements',from:'purchasing.quality_requirements t',order:'t.active DESC,t.id',
 select:`t.id::text AS id,t.name,${KINDS.map(k=>'t.for_'+k).join(',')},t.certificate_required,t.form_row::text AS form_row,t.active,t.version`,
 fields:{name:text(300,'INVALID_NAME'),...Object.fromEntries(KINDS.map(k=>['for_'+k,flag('INVALID_LINE_KIND')])),certificate_required:flag('INVALID_CERTIFICATE'),form_row:formRow},
 conflicts:{quality_requirements_name_unique:'DUPLICATE_NAME'},
 // Boşluğu doldurulmamış şart (ör. saklama süresi "___") tedarikçiye gitmesin.
 check:async(_t,values)=>{if(values.active!==false && values.name.includes('___')) throw new HttpError(422,'REQUIREMENT_TEXT_INCOMPLETE');}});
// Sipariş gövdesindeki şart kimlikleri. Alan yoksa null: yeni siparişte türe göre kendiliğinden, taslak güncellemede olduğu gibi.
export function requirementIds(value) {
 if(value===undefined||value===null) return null;
 if(!Array.isArray(value)||value.length>MAX_ORDER_REQUIREMENTS) throw bad('INVALID_QUALITY_REQUIREMENT');
 const ids=value.map(id=>bodyId(id,'INVALID_QUALITY_REQUIREMENT'));
 if(new Set(ids).size!==ids.length) throw bad('INVALID_QUALITY_REQUIREMENT');
 return ids;
}
// Kalem (alias) için sertifika bekleniyor mu: siparişin sertifikalı şartlarından biri bu türe ait (türü siparişte hiç olmayan elle eklenmiş şart bütün kalemler içindir).
export const certificateExpectedSql=alias=>`EXISTS (SELECT 1 FROM purchasing.order_requirements qr WHERE qr.order_id=${alias}.order_id AND qr.certificate_required
 AND (${alias}.kind=ANY(qr.line_kinds) OR NOT EXISTS (SELECT 1 FROM purchasing.order_lines qx WHERE qx.order_id=${alias}.order_id AND qx.kind=ANY(qr.line_kinds))))`;
// Siparişin şartları (çağıranın transaction'ında). Şart metni siparişe kopyalanır; yalnız taslak kaydedilirken yenilenir.
export function createOrderRequirements(query,write) {
 const list=(t,orderId)=>query(`SELECT requirement_id::text AS id,name,line_kinds,certificate_required,form_row FROM purchasing.order_requirements
  WHERE order_id=CAST(:orderId AS bigint) ORDER BY sort_order`,{orderId},t);
 return Object.freeze({
  list,
  // ids null: kinds'e uyan etkin şartlar. Verilen şart etkin olmalı; pasife alınmış şart yalnız siparişte zaten varsa eski metniyle kalır.
  async save(t,{orderId,ids,kinds,actorId}) {
   const current=await list(t,orderId);
   const all=(await query(`SELECT id::text AS id,name,${KINDS.map(k=>'for_'+k).join(',')},certificate_required,form_row,active FROM purchasing.quality_requirements ORDER BY id`,{},t))
    .map(r=>({...r,line_kinds:KINDS.filter(k=>r['for_'+k])}));
   const chosen=ids===null?all.filter(r=>r.active&&r.line_kinds.some(k=>kinds.includes(k))):ids.map(id=>{
    const found=all.find(r=>r.id===id), kept=current.find(r=>r.id===id);
    if(!found || (!found.active && !kept)) throw new HttpError(422,'INVALID_QUALITY_REQUIREMENT');
    return found.active?found:kept;
   });
   if(chosen.length>MAX_ORDER_REQUIREMENTS) throw new HttpError(422,'INVALID_QUALITY_REQUIREMENT');
   await write('DELETE FROM purchasing.order_requirements WHERE order_id=CAST(:orderId AS bigint) RETURNING id',{orderId},t);
   let sort=0;
   for(const r of chosen) await write(`INSERT INTO purchasing.order_requirements(created_by,updated_by,order_id,requirement_id,sort_order,name,line_kinds,certificate_required,form_row)
     VALUES(:actorId,:actorId,CAST(:orderId AS bigint),CAST(:id AS bigint),:sort,:name,string_to_array(:lineKinds,','),:certificate,CAST(:formRow AS smallint)) RETURNING id`,
    {actorId,orderId,id:r.id,sort:++sort,name:r.name,lineKinds:r.line_kinds.join(','),certificate:r.certificate_required,formRow:r.form_row??null},t);
   return {before:current.map(r=>r.name),after:chosen.map(r=>r.name)};
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / satın almada kalite şartları (K-144; AS9100 8.4.3). Hazır liste Tanımlar ekranında yönetilir (purchasing.quality-requirements.manage);
 * sipariş taslağı kaydedilince metinler purchasing.order_requirements'a kopyalanır, bu yüzden liste değişse de onaylı / gönderilmiş sipariş değişmez.
 * Sertifika beklenip gelmemesi yalnız uyarıdır; mal kabul ve dönüş engellenmez (GKK'da sertifikasız malzeme lotu zaten serbest bırakılamaz).
 */
