// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim yardımcısı.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Bugün (Türkiye saati, YYYY-MM-DD). suppliers.js bu dosyayı içe aktardığı için döngü kurulmaz, burada ayrıca tanımlanır.
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
import { APP_SETTINGS,readSetting,settingSql } from '../../core/app-settings.js';
// Belge türleri (K-100). 'other' türünde belge adı zorunludur.
export const CERTIFICATE_KINDS=Object.freeze(['as9100','iso9001','nadcap','iso14001','other']);
// Geçerliliğin bitmesine bu kadar gün veya daha az kalan belge "yaklaşıyor" sayılır (varsayılan; sistem ayarı: supplier_document_days).
export const CERTIFICATE_WARNING_DAYS=APP_SETTINGS.supplier_document_days.default;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
// Gün ekleme (YYYY-MM-DD, UTC hesap; saat dilimi kayması yok).
const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
// Belgenin durumu: süresiz / geçerli / yaklaşıyor / süresi geçti.
export function certificateState(validUntil,today=todayIso(),days=CERTIFICATE_WARNING_DAYS) {
 if(!validUntil) return 'no_expiry';
 if(validUntil<today) return 'expired';
 return validUntil<=addDays(today,days)?'expiring':'valid';
}
function dateValue(value) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !DATE.test(value) || Number.isNaN(Date.parse(value+'T00:00:00Z')) || new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value) throw bad('INVALID_DATE');
 return value;
}
export function certificateInput(body,{update=false}={}) {
 plainBody(body,[...(update?['version']:[]),'kind','name','document_no','issuer','valid_until','notes']);
 if(!CERTIFICATE_KINDS.includes(body.kind)) throw bad('INVALID_CERTIFICATE_KIND');
 const name=optionalText(body.name,120,'INVALID_CERTIFICATE_NAME');
 if((body.kind==='other')!==(name!==null)) throw bad('INVALID_CERTIFICATE_NAME');
 return {...(update?{version:versionValue(body.version)}:{}),kind:body.kind,name,documentNo:requiredText(body.document_no,100,'INVALID_DOCUMENT_NO'),
  issuer:optionalText(body.issuer,120,'INVALID_ISSUER'),validUntil:dateValue(body.valid_until),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
const COLUMNS=`c.id::text AS id,c.supplier_id::text AS supplier_id,c.kind,c.name,c.document_no,c.issuer,to_char(c.valid_until,'YYYY-MM-DD') AS valid_until,c.notes,c.active,
 c.version,c.created_at,c.updated_at,u.full_name AS updated_by_name`;
export const presentCertificate=(row,today,days)=>({id:row.id,kind:row.kind,name:row.name??null,document_no:row.document_no,issuer:row.issuer??null,
 valid_until:row.valid_until??null,state:certificateState(row.valid_until,today,days),notes:row.notes??null,updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,version:row.version});
// Tedarikçinin etkin belgeleri (çağıranın transaction'ında; tedarikçi ayrıntısı).
export async function listCertificates(db,t,supplierId) {
 const rows=await db.query(`SELECT ${COLUMNS} FROM purchasing.supplier_certificates c LEFT JOIN system.users u ON u.id=c.updated_by
  WHERE c.supplier_id=CAST(:supplierId AS bigint) AND c.active ORDER BY c.valid_until NULLS LAST,c.kind,c.id`,{replacements:{supplierId},transaction:t,type:QueryTypes.SELECT});
 const today=todayIso(), days=await readSetting(db,'supplier_document_days',t);
 return rows.map(row=>presentCertificate(row,today,days));
}
// Tedarikçi listesi için özet sütunu: etkin belge sayısı, süresi geçen ve yaklaşan.
export const CERTIFICATE_SUMMARY_SQL=`(SELECT jsonb_build_object('count',count(*),
  'expired',count(*) FILTER (WHERE c.valid_until<(now() AT TIME ZONE 'Europe/Istanbul')::date),
  'expiring',count(*) FILTER (WHERE c.valid_until>=(now() AT TIME ZONE 'Europe/Istanbul')::date AND c.valid_until<=(now() AT TIME ZONE 'Europe/Istanbul')::date+${settingSql('supplier_document_days')}))
 FROM purchasing.supplier_certificates c WHERE c.supplier_id=s.id AND c.active) AS certificate_summary`;
const auditView=input=>({kind:input.kind,name:input.name??null,document_no:input.documentNo??input.document_no,issuer:input.issuer??null,
 valid_until:input.validUntil!==undefined?input.validUntil:input.valid_until??null,notes:input.notes??null});
// Sertifika servisi: ekleme, güncelleme, kaldırma (pasife alma). Tedarikçi kartı güncelleme izniyle.
export function createSupplierCertificates(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const conflicts={supplier_certificates_document_unique:'CERTIFICATE_EXISTS'};
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'purchasing.supplier_certificates',actorId:context.actor.id,requestId:context.requestId});
 // Tedarikçi var olmalı (silinmez; pasif tedarikçinin belgesi de güncellenebilir).
 async function supplierOf(t,id) {
  const [row]=await write('SELECT id::text AS id,code FROM purchasing.suppliers WHERE id=CAST(:id AS bigint) FOR SHARE',{id},t);
  return found(row);
 }
 // Belge bu tedarikçinin olmalı; kaldırılmış belge değişmez.
 async function certificateOf(t,supplierId,id) {
  await write('SELECT id FROM purchasing.supplier_certificates WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM purchasing.supplier_certificates c LEFT JOIN system.users u ON u.id=c.updated_by
   WHERE c.id=CAST(:id AS bigint) AND c.supplier_id=CAST(:supplierId AS bigint)`,{id,supplierId},t);
  const certificate=found(row);
  if(!certificate.active) throw new HttpError(409,'CERTIFICATE_REMOVED');
  return certificate;
 }
 return Object.freeze({
  async add(context,supplierId,body) {
   const targetId=recordId(supplierId), input=certificateInput(body);
   return runCommand(transaction,context,{name:'purchasing.suppliers.certificates.add',parts:{id:targetId,body:input},conflicts},async t=>{
    const supplier=await supplierOf(t,targetId);
    const [row]=await write(`INSERT INTO purchasing.supplier_certificates(created_by,updated_by,supplier_id,kind,name,document_no,issuer,valid_until,notes)
     VALUES(:actorId,:actorId,CAST(:supplierId AS bigint),:kind,:name,:documentNo,:issuer,CAST(:validUntil AS date),:notes) RETURNING id::text AS id,version`,
     {actorId:context.actor.id,supplierId:targetId,...input},t);
    await audit(t,context,{action:'purchasing.supplier-certificate.added',entityId:row.id,after:{supplier_code:supplier.code,...auditView(input)}});
    return {status:201,body:{id:row.id,version:row.version}};
   });
  },
  async update(context,supplierId,id,body) {
   const targetSupplier=recordId(supplierId), targetId=recordId(id), input=certificateInput(body,{update:true});
   return runCommand(transaction,context,{name:'purchasing.suppliers.certificates.update',parts:{supplierId:targetSupplier,id:targetId,body:input},conflicts},async t=>{
    const supplier=await supplierOf(t,targetSupplier), current=await certificateOf(t,targetSupplier,targetId); sameVersion(current,input.version);
    const row=updated((await write(`UPDATE purchasing.supplier_certificates SET kind=:kind,name=:name,document_no=:documentNo,issuer=:issuer,valid_until=CAST(:validUntil AS date),
     notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version AND active RETURNING id::text AS id,version`,
     {...input,actorId:context.actor.id,id:targetId},t))[0]);
    await audit(t,context,{action:'purchasing.supplier-certificate.updated',entityId:targetId,
     before:{supplier_code:supplier.code,...auditView(current)},after:{supplier_code:supplier.code,...auditView(input)}});
    return {status:200,body:{id:row.id,version:row.version}};
   });
  },
  // Kaldırma: belge pasife alınır (geçmiş ve audit kalır); gerekçe isteğe bağlı.
  async remove(context,supplierId,id,body) {
   const targetSupplier=recordId(supplierId), targetId=recordId(id);
   plainBody(body,['version','reason']);
   const input={version:versionValue(body.version),reason:optionalText(body.reason,500,'INVALID_REASON')};
   return runCommand(transaction,context,{name:'purchasing.suppliers.certificates.remove',parts:{supplierId:targetSupplier,id:targetId,body:input}},async t=>{
    const supplier=await supplierOf(t,targetSupplier), current=await certificateOf(t,targetSupplier,targetId); sameVersion(current,input.version);
    updated((await write(`UPDATE purchasing.supplier_certificates SET active=false,removed_at=now(),removed_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) AND version=:version AND active RETURNING id`,{actorId:context.actor.id,id:targetId,version:input.version},t))[0]);
    await audit(t,context,{action:'purchasing.supplier-certificate.removed',entityId:targetId,reason:input.reason,before:{supplier_code:supplier.code,...auditView(current)}});
    return {status:200,body:{id:targetId,active:false}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / tedarikçi sertifikaları (Adım 22, K-100). Tablo purchasing.supplier_certificates.
 * Onay kanıtı belge no + veren kuruluş + geçerlilik olarak tutulur (dosya eki Q08 kararından sonra, Adım 28). Süresi geçen ve 30 gün içinde bitecek belgeler
 * tedarikçi listesinde ve ayrıntıda uyarı olarak görünür; onay durumunu (K-075) kendiliğinden değiştirmez.
 * Yönetim purchasing.suppliers.update izniyle; okuma tedarikçi ayrıntısıyla (purchasing.suppliers.read). Komutlar Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
