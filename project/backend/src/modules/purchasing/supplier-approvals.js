// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim yardımcısı.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Belge süresi uyarısı (sertifikalarla aynı sistem ayarı: supplier_document_days).
import { readSetting } from '../../core/app-settings.js';
import { CERTIFICATE_WARNING_DAYS } from './supplier-certificates.js';
export const SUPPLIER_APPROVAL_STATUSES=Object.freeze(['pending','approved','rejected','revoked']);
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
function dateValue(value) {
 if(typeof value!=='string' || !DATE.test(value)) throw bad('INVALID_DATE');
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad('INVALID_DATE');
 return value;
}
// Onaylı kaydın bugünkü durumu: henüz başlamadı / geçerli / bitiyor / süresi geçti. Onaylı değilse durumun kendisi.
export function approvalState(row,today=todayIso(),days=CERTIFICATE_WARNING_DAYS) {
 if(row.status!=='approved') return row.status;
 if(row.valid_from>today) return 'not_started';
 if(row.valid_until<today) return 'expired';
 return row.valid_until<=addDays(today,days)?'expiring':'valid';
}
// Talep: tedarikçi, proses türü, belge no, veren kurum, geçerlilik (başlangıç ≤ bitiş), not.
export function supplierApprovalInput(body) {
 plainBody(body,['supplier_id','process_type_id','document_no','issuer','valid_from','valid_until','notes']);
 const input={supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER'),processTypeId:bodyId(body.process_type_id,'INVALID_PROCESS_TYPE'),
  documentNo:requiredText(body.document_no,100,'INVALID_DOCUMENT_NO'),issuer:optionalText(body.issuer,120,'INVALID_ISSUER'),
  validFrom:dateValue(body.valid_from),validUntil:dateValue(body.valid_until),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
 if(input.validFrom>input.validUntil) throw bad('INVALID_DATE');
 return input;
}
const reasonInput=(body,{required})=>{plainBody(body,['version',required?'reason':'note']);
 const key=required?'reason':'note', value=body[key];
 if(required && (value===undefined||value===null||(typeof value==='string'&&!value.trim()))) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:required?requiredText(value,1000,'INVALID_REASON'):optionalText(value,1000,'INVALID_NOTES')};};
const COLUMNS=`a.id::text AS id,a.supplier_id::text AS supplier_id,s.code AS supplier_code,p.legal_name AS supplier_name,
 a.process_type_id::text AS process_type_id,pt.name AS process_type_name,a.status,a.document_no,a.issuer,
 to_char(a.valid_from,'YYYY-MM-DD') AS valid_from,to_char(a.valid_until,'YYYY-MM-DD') AS valid_until,a.notes,a.version,
 a.created_at,cu.full_name AS created_by_name,a.decided_at,du.full_name AS decided_by_name,a.decision_note,a.revoked_at,ru.full_name AS revoked_by_name,a.revoke_reason`;
const FROM=`purchasing.supplier_approvals a JOIN purchasing.suppliers s ON s.id=a.supplier_id JOIN accounting.parties p ON p.id=s.party_id
 JOIN external.process_types pt ON pt.id=a.process_type_id LEFT JOIN system.users cu ON cu.id=a.created_by LEFT JOIN system.users du ON du.id=a.decided_by
 LEFT JOIN system.users ru ON ru.id=a.revoked_by`;
export const presentSupplierApproval=(row,today,days)=>({id:row.id,status:row.status,state:approvalState(row,today,days),
 supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},process_type:{id:row.process_type_id,name:row.process_type_name},
 document_no:row.document_no,issuer:row.issuer??null,valid_from:row.valid_from,valid_until:row.valid_until,notes:row.notes??null,
 created_at:iso(row.created_at),created_by:row.created_by_name??null,decided_at:iso(row.decided_at),decided_by:row.decided_by_name??null,decision_note:row.decision_note??null,
 revoked_at:iso(row.revoked_at),revoked_by:row.revoked_by_name??null,revoke_reason:row.revoke_reason??null,version:row.version});
// Tedarikçi ayrıntısı için (çağıranın transaction'ında): bütün kayıtlar, en yeni geçerlilik önce.
export async function listSupplierApprovals(db,t,supplierId) {
 const rows=await db.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE a.supplier_id=CAST(:supplierId AS bigint) ORDER BY lower(pt.name),a.valid_until DESC,a.id DESC`,
  {replacements:{supplierId},transaction:t,type:QueryTypes.SELECT});
 const today=todayIso(), days=await readSetting(db,'supplier_document_days',t);
 return rows.map(row=>presentSupplierApproval(row,today,days));
}
// Tedarikçinin proses türleri listesine eklenen özet (suppliers.js COLUMNS): bugünü kapsayan onaylı kaydın en geç bitişi ve bekleyen talep sayısı.
export const PROCESS_APPROVAL_SQL=`'approved_until',(SELECT to_char(max(a.valid_until),'YYYY-MM-DD') FROM purchasing.supplier_approvals a WHERE a.supplier_id=s.id AND a.process_type_id=pt.id
  AND a.status='approved' AND a.valid_from<=(now() AT TIME ZONE 'Europe/Istanbul')::date AND a.valid_until>=(now() AT TIME ZONE 'Europe/Istanbul')::date),
 'pending_approvals',(SELECT count(*) FROM purchasing.supplier_approvals a WHERE a.supplier_id=s.id AND a.process_type_id=pt.id AND a.status='pending')`;
// Proses türü onay durumu (uyarı): onaylı / bitiyor / onay yok.
export function processApprovalState(type,today=todayIso(),days=CERTIFICATE_WARNING_DAYS) {
 if(!type.approved_until) return 'missing';
 return type.approved_until<=addDays(today,days)?'expiring':'approved';
}
export function createSupplierApprovals(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'purchasing.supplier_approvals',...entry,actorId:context.actor.id,requestId:context.requestId});
 const get=async(id,t)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE a.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const locked=async(t,id,version,statuses)=>{
  await write('SELECT id FROM purchasing.supplier_approvals WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const row=found(await get(id,t));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'SUPPLIER_APPROVAL_STATUS_INVALID');
  return row;
 };
 const view=row=>({supplier_code:row.supplier_code,process_type:row.process_type_name,document_no:row.document_no,valid_from:row.valid_from,valid_until:row.valid_until});
 // Durum değişikliği: yalnız durum, karar / geri alma alanları ve sürüm.
 async function decide(context,id,body,{name,from,to,required,set,action}) {
  const targetId=recordId(id), input=reasonInput(body,{required});
  return runCommand(transaction,context,{name:'purchasing.supplier-approvals.'+name,parts:{id:targetId,body:input}},async t=>{
   const row=await locked(t,targetId,input.version,from);
   await write(`UPDATE purchasing.supplier_approvals SET status=:to,${set},version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
    {to,reason:input.reason,actorId:context.actor.id,id:targetId},t);
   await audit(t,context,{action,entityId:targetId,reason:input.reason,before:{status:row.status,...view(row)},after:{status:to,...view(row)}});
   return {status:200,body:{id:targetId,status:to,version:row.version+1}};
  });
 }
 return Object.freeze({
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','supplier_id','process_type_id','limit','offset']);
   if(rawQuery.status!==undefined && ![...SUPPLIER_APPROVAL_STATUSES,'all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), where=[], values={limit:page.limit+1,offset:page.offset};
   if(rawQuery.status && rawQuery.status!=='all'){where.push('a.status=:status');values.status=rawQuery.status;}
   if(rawQuery.supplier_id!==undefined){where.push('a.supplier_id=CAST(:supplierId AS bigint)');values.supplierId=bodyId(rawQuery.supplier_id,'INVALID_FILTER');}
   if(rawQuery.process_type_id!==undefined){where.push('a.process_type_id=CAST(:processTypeId AS bigint)');values.processTypeId=bodyId(rawQuery.process_type_id,'INVALID_FILTER');}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${where.length?'WHERE '+where.join(' AND '):''}
    ORDER BY (a.status='pending') DESC,a.valid_until,a.id DESC LIMIT :limit OFFSET :offset`,values,t));
   const today=todayIso(), days=await readSetting(db,'supplier_document_days');
   return {items:rows.slice(0,page.limit).map(row=>presentSupplierApproval(row,today,days)),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>({item:presentSupplierApproval(found(await get(value,t)),todayIso(),await readSetting(db,'supplier_document_days',t))}));
  },
  // Talep: proses türü tedarikçi kartında seçili olmalı (tedarikçinin yapabildiği dış proses).
  async create(context,body) {
   const input=supplierApprovalInput(body);
   return runCommand(transaction,context,{name:'purchasing.supplier-approvals.create',parts:{body:input}},async t=>{
    const [supplier]=await write('SELECT id::text AS id,code FROM purchasing.suppliers WHERE id=CAST(:id AS bigint) FOR SHARE',{id:input.supplierId},t);
    if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
    const [link]=await query(`SELECT pt.name FROM purchasing.supplier_process_types x JOIN external.process_types pt ON pt.id=x.process_type_id
     WHERE x.supplier_id=CAST(:supplierId AS bigint) AND x.process_type_id=CAST(:processTypeId AS bigint)`,input,t);
    if(!link) throw new HttpError(422,'PROCESS_TYPE_NOT_ON_SUPPLIER');
    const [row]=await write(`INSERT INTO purchasing.supplier_approvals(created_by,updated_by,supplier_id,process_type_id,document_no,issuer,valid_from,valid_until,notes)
     VALUES(:actorId,:actorId,CAST(:supplierId AS bigint),CAST(:processTypeId AS bigint),:documentNo,:issuer,CAST(:validFrom AS date),CAST(:validUntil AS date),:notes)
     RETURNING id::text AS id`,{actorId:context.actor.id,...input},t);
    await audit(t,context,{action:'purchasing.supplier-approval.requested',entityId:row.id,after:{status:'pending',supplier_code:supplier.code,process_type:link.name,
     document_no:input.documentNo,issuer:input.issuer,valid_from:input.validFrom,valid_until:input.validUntil}});
    return {status:201,body:{id:row.id,status:'pending',version:0}};
   });
  },
  // Onay (not isteğe bağlı) ve ret (gerekçe zorunlu): bekleyen talep. Talebi açan da onaylayabilir (izni varsa).
  approve:(context,id,body)=>decide(context,id,body,{name:'approve',from:['pending'],to:'approved',required:false,
   set:'decided_at=now(),decided_by=:actorId,decision_note=:reason',action:'purchasing.supplier-approval.approved'}),
  reject:(context,id,body)=>decide(context,id,body,{name:'reject',from:['pending'],to:'rejected',required:true,
   set:'decided_at=now(),decided_by=:actorId,decision_note=:reason',action:'purchasing.supplier-approval.rejected'}),
  // Geri alma: onaylı kayıt, gerekçe zorunlu.
  revoke:(context,id,body)=>decide(context,id,body,{name:'revoke',from:['approved'],to:'revoked',required:true,
   set:'revoked_at=now(),revoked_by=:actorId,revoke_reason=:reason',action:'purchasing.supplier-approval.revoked'}),
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / tedarikçi proses onay kayıtları (K-113; tablo purchasing.supplier_approvals). Tedarikçinin yapabildiği bir dış proses türü için
 * belge no, veren kurum ve geçerlilik aralığıyla talep açılır; yetkili onaylar veya gerekçeyle reddeder; onaylı kayıt gerekçeyle geri alınır.
 * Dış proses gönderimini engellemez (açık soru Q14): tedarikçi kartı proses türü başına "onaylı / bitiyor / onay yok" uyarısı gösterir.
 */
