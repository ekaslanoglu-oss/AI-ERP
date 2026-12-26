// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim yardımcısı.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,optionalText,booleanValue,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Cari taraf kuralları (accounting public index).
import { partyCreateInput,partyUpdateInput,presentParty,PARTY_CONFLICTS,logSensitiveRead } from '../accounting/index.js';
// Kod adayları müşteri koduyla aynı kural (K-074): unvanın ilk üç harfi, doluysa unvandan başka üç harf (sales public index).
import { customerCodeCandidates } from '../sales/index.js';
// Onay kanıtı belgeleri (K-100): ayrıntıda liste, listede uyarı özeti.
import { readSetting } from '../../core/app-settings.js';
import { listCertificates,CERTIFICATE_SUMMARY_SQL } from './supplier-certificates.js';
// Proses türü başına onay kaydı özeti (K-113; uyarı, gönderimi engellemez).
import { PROCESS_APPROVAL_SQL,processApprovalState } from './supplier-approvals.js';
// Onay durumları (K-075): onaylı ve şartlı onaylı tedarikçiye gönderim yapılır; onaysız veya geçerlilik tarihi geçmiş tedarikçiye yapılmaz.
export const APPROVAL_STATUSES=Object.freeze(['approved','conditional','not_approved']);
const CODE=/^[A-Z]{3}$/, DATE=/^\d{4}-\d{2}-\d{2}$/;
// Bugün (Türkiye saati, YYYY-MM-DD).
export const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
// Etkin onay: durum + geçerlilik. 'expired' süresi geçmiş onaydır (gönderim yapılamaz).
export function effectiveApproval(row,today=todayIso()) {
 if(row.approval_status==='not_approved') return 'not_approved';
 if(row.approval_valid_until && row.approval_valid_until<today) return 'expired';
 return row.approval_status;
}
// Gönderim yapılabilir mi: etkin tedarikçi ve geçerli (şartlı) onay.
export const canReceiveWork=(row,today)=>row.active===true&&['approved','conditional'].includes(effectiveApproval(row,today));
const CONFLICTS=Object.freeze({...PARTY_CONFLICTS,suppliers_party_unique:'PARTY_ALREADY_SUPPLIER',suppliers_code_unique:'SUPPLIER_CODE_TAKEN'});
const COLUMNS=`s.id::text AS id,s.party_id::text AS party_id,s.code,s.active,s.performs_subcontract,s.notes,s.approval_status,
 to_char(s.approval_valid_until,'YYYY-MM-DD') AS approval_valid_until,s.approval_note,s.approval_changed_at,au.full_name AS approval_changed_by_name,s.version,s.created_at,s.updated_at,
 p.legal_name,p.kind AS party_kind,p.country_code,p.tax_id,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',pt.id::text,'name',pt.name,'stage',pt.default_stage,'active',pt.active,${PROCESS_APPROVAL_SQL}) ORDER BY lower(pt.name))
  FROM purchasing.supplier_process_types x JOIN external.process_types pt ON pt.id=x.process_type_id WHERE x.supplier_id=s.id),'[]'::jsonb) AS process_types,
 ${CERTIFICATE_SUMMARY_SQL}`;
const FROM=`purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id LEFT JOIN system.users au ON au.id=s.approval_changed_by`;
// Yanıt biçimi (liste ve ayrıntı ortak alanları).
export const presentSupplier=(row,today,days)=>({id:row.id,code:row.code,legal_name:row.legal_name,active:row.active===true,performs_subcontract:row.performs_subcontract===true,
 notes:row.notes??null,process_types:(row.process_types??[]).map(({approved_until,pending_approvals,...type})=>({...type,
  approval:{state:processApprovalState({approved_until},today,days),valid_until:approved_until??null,pending:Number(pending_approvals??0)}})),
 approval:{status:row.approval_status,effective:effectiveApproval(row,today),valid_until:row.approval_valid_until??null,note:row.approval_note??null,
  changed_at:iso(row.approval_changed_at),changed_by:row.approval_changed_by_name??null},
 can_receive_work:canReceiveWork(row,today),
 certificate_summary:{count:Number(row.certificate_summary?.count??0),expired:Number(row.certificate_summary?.expired??0),expiring:Number(row.certificate_summary?.expiring??0)},
 version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)});
// --- Girdi şemaları ---
function codeValue(value) {
 const text=typeof value==='string'?value.trim().toLocaleUpperCase('tr-TR'):value;
 if(typeof text!=='string' || !CODE.test(text)) throw bad('INVALID_SUPPLIER_CODE');
 return text;
}
function processTypeIds(value) {
 if(!Array.isArray(value) || value.length>50) throw bad('INVALID_PROCESS_TYPES');
 const ids=value.map(item=>bodyId(item,'INVALID_PROCESS_TYPES'));
 if(new Set(ids).size!==ids.length) throw bad('INVALID_PROCESS_TYPES');
 return ids;
}
const notesValue=value=>optionalText(value,1000,'INVALID_NOTES');
export function supplierListQuery(query={}) {
 onlyQuery(query,['q','active','usable','process_type_id','limit','offset']);
 if(query.active!==undefined && !['true','false','all'].includes(query.active)) throw bad('INVALID_FILTER');
 if(query.usable!==undefined && !['true','false'].includes(query.usable)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),active:query.active??'true',usable:query.usable==='true',
  processTypeId:query.process_type_id===undefined?null:bodyId(query.process_type_id,'INVALID_FILTER'),...paging(query)};
}
export function supplierCreateInput(body) {
 plainBody(body,['party','party_id','code','performs_subcontract','process_type_ids','notes']);
 if((body.party===undefined)===(body.party_id===undefined)) throw bad('PARTY_REQUIRED');
 return {...(body.party!==undefined?{party:partyCreateInput(body.party)}:{partyId:bodyId(body.party_id,'INVALID_PARTY_ID')}),
  code:body.code===undefined||body.code===null||body.code===''?null:codeValue(body.code),
  performsSubcontract:body.performs_subcontract===undefined?false:booleanValue(body.performs_subcontract,'INVALID_SUBCONTRACT'),
  processTypeIds:body.process_type_ids===undefined?[]:processTypeIds(body.process_type_ids),notes:notesValue(body.notes)};
}
export function supplierUpdateInput(body) {
 plainBody(body,['version','party','active','performs_subcontract','process_type_ids','notes']);
 if(!['party','active','performs_subcontract','process_type_ids','notes'].some(key=>body[key]!==undefined)) throw bad('NO_CHANGES');
 return {version:versionValue(body.version),...(body.party!==undefined?{party:partyUpdateInput(body.party)}:{}),
  ...(body.active!==undefined?{active:booleanValue(body.active,'INVALID_ACTIVE')}:{}),
  ...(body.performs_subcontract!==undefined?{performsSubcontract:booleanValue(body.performs_subcontract,'INVALID_SUBCONTRACT')}:{}),
  ...(body.process_type_ids!==undefined?{processTypeIds:processTypeIds(body.process_type_ids)}:{}),
  ...(body.notes!==undefined?{notes:notesValue(body.notes)}:{})};
}
export function approvalInput(body) {
 plainBody(body,['version','status','valid_until','note']);
 if(!APPROVAL_STATUSES.includes(body.status)) throw bad('INVALID_APPROVAL_STATUS');
 let validUntil=null;
 if(body.valid_until!==undefined && body.valid_until!==null && body.valid_until!=='') {
  if(typeof body.valid_until!=='string' || !DATE.test(body.valid_until) || Number.isNaN(Date.parse(body.valid_until+'T00:00:00Z'))) throw bad('INVALID_DATE');
  validUntil=body.valid_until;
 }
 const note=optionalText(body.note,1000,'INVALID_NOTES');
 // Onaysız / şartlı karar gerekçesiz kaydedilmez; onaysız tedarikçide geçerlilik tarihi anlamsızdır.
 if(body.status!=='approved' && !note) throw bad('REASON_REQUIRED');
 if(body.status==='not_approved' && validUntil) throw bad('INVALID_DATE');
 return {version:versionValue(body.version),status:body.status,validUntil,note};
}
// Tedarikçi servisi. parties: accounting taraf işlemleri; processTypes: settings dış proses türü okuyucusu.
export function createSuppliers(db,{parties,processTypes}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'purchasing.suppliers',actorId:context.actor.id,requestId:context.requestId});
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.suppliers WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 async function detail(t,id) {
  const row=found(await get(id,t)), party=await parties.get(t,row.party_id);
  return {...presentSupplier(row,todayIso(),await readSetting(db,'supplier_document_days',t)),party:presentParty(party,{detail:true}),certificates:await listCertificates(db,t,row.id)};
 }
 // Seçilen türler var olmalı; yeni seçilen pasif tür eklenmez (mevcut bağ korunur).
 async function checkProcessTypes(t,ids,current=[]) {
  if(!ids.length) return;
  const rows=await processTypes.getMany(ids,t), byId=new Map(rows.map(row=>[String(row.id),row]));
  for(const id of ids) {
   const row=byId.get(id);
   if(!row || (!row.active && !current.includes(id))) throw new HttpError(422,'INVALID_PROCESS_TYPES');
  }
 }
 async function setProcessTypes(t,context,supplierId,ids) {
  const current=(await query(`SELECT process_type_id::text AS id FROM purchasing.supplier_process_types WHERE supplier_id=CAST(:id AS bigint)`,{id:supplierId},t)).map(row=>row.id);
  const added=ids.filter(id=>!current.includes(id)), removed=current.filter(id=>!ids.includes(id));
  if(removed.length) await write(`DELETE FROM purchasing.supplier_process_types WHERE supplier_id=CAST(:id AS bigint) AND process_type_id IN (:removed) RETURNING id`,{id:supplierId,removed},t);
  for(const processTypeId of added) await write(`INSERT INTO purchasing.supplier_process_types(created_by,supplier_id,process_type_id)
   VALUES(:actorId,CAST(:id AS bigint),CAST(:processTypeId AS bigint)) RETURNING id`,{actorId:context.actor.id,id:supplierId,processTypeId},t);
  return {before:current,after:ids,changed:added.length+removed.length>0};
 }
 const takenCodes=(codes,t)=>codes.length?query(`SELECT code FROM purchasing.suppliers WHERE code IN (:codes)`,{codes},t).then(rows=>rows.map(row=>row.code)):Promise.resolve([]);
 return Object.freeze({
  // Liste: arama (kod, unvan), etkinlik, gönderime uygunluk (usable=true: etkin ve geçerli onaylı) ve dış proses türü süzgeci.
  async list(rawQuery) {
   const filter=supplierListQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset,today:todayIso()};
   if(filter.active!=='all') where.push(filter.active==='true'?'s.active':'NOT s.active');
   if(filter.usable) where.push(`s.active AND s.approval_status IN ('approved','conditional') AND (s.approval_valid_until IS NULL OR s.approval_valid_until>=CAST(:today AS date))`);
   if(filter.processTypeId){where.push('EXISTS (SELECT 1 FROM purchasing.supplier_process_types x WHERE x.supplier_id=s.id AND x.process_type_id=CAST(:processTypeId AS bigint))');values.processTypeId=filter.processTypeId;}
   if(filter.q){where.push(`(s.code ILIKE :q ESCAPE '\\' OR p.legal_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const days=await readSetting(db,'supplier_document_days',t);
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY s.active DESC,s.code LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(row=>presentSupplier(row,values.today,days)),total,limit:filter.limit,offset:filter.offset};
   });
  },
  // Kod önerisi: unvandan ilk boş üç harf (müşteri koduyla aynı kural, ayrı ad alanı).
  async codePreview(rawQuery) {
   onlyQuery(rawQuery,['legal_name','code']);
   const requested=rawQuery.code?codeValue(rawQuery.code):null, candidates=customerCodeCandidates(rawQuery.legal_name??'');
   return transaction(async t=>{
    const list=[...new Set([requested,...candidates].filter(Boolean))], taken=new Set(await takenCodes(list,t));
    const first=requested??candidates[0]??null;
    return {requested:first,taken:first?taken.has(first):false,code:list.find(code=>!taken.has(code))??null};
   });
  },
  // Ayrıntı: şahıs tarafın kimlik numarası okunuyorsa hassas okuma kaydı yazılır (accounting kuralı).
  async detail(context,id) {
   const value=recordId(id);
   return {item:await transaction(async t=>{
    const item=await detail(t,value);
    await logSensitiveRead(t,context,item.party,{resourceType:'purchasing.suppliers',resourceId:item.id,purpose:'Tedarikçi ayrıntısı: şahıs kimlik numarası'});
    return item;
   })};
  },
  // Yeni tedarikçi: yeni veya var olan cari taraf + kod + yapabildiği dış prosesler. Onay durumu ayrı izinle belirlenir; başlangıçta onaysızdır.
  async create(context,body) {
   const input=supplierCreateInput(body);
   return runCommand(transaction,context,{name:'purchasing.suppliers.create',parts:{body:input},conflicts:CONFLICTS},async t=>{
    let partyId, legalName;
    if(input.party){partyId=await parties.create(t,input.party,context);legalName=input.party.legal_name;}
    else {
     const party=await parties.get(t,input.partyId,{lock:true});
     if(!party) throw new HttpError(422,'UNKNOWN_PARTY');
     if(!party.active) throw new HttpError(422,'PARTY_INACTIVE');
     partyId=party.id;legalName=party.legal_name;
    }
    await checkProcessTypes(t,input.processTypeIds);
    // Kod seçimi sıraya girer (aynı anda iki kart aynı kodu almasın); verilen kod doluysa 409.
    await write(`SELECT pg_advisory_xact_lock(hashtext('purchasing.supplier-code'))`,{},t);
    let code=input.code;
    if(code){if((await takenCodes([code],t)).length) throw new HttpError(409,'SUPPLIER_CODE_TAKEN');}
    else {
     const candidates=customerCodeCandidates(legalName), taken=new Set(await takenCodes(candidates,t));
     code=candidates.find(candidate=>!taken.has(candidate));
     if(!code) throw bad('SUPPLIER_CODE_REQUIRED');
    }
    const [row]=await write(`INSERT INTO purchasing.suppliers(created_by,updated_by,party_id,code,performs_subcontract,notes)
     VALUES(:actorId,:actorId,CAST(:partyId AS bigint),:code,:subcontract,:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,partyId,code,subcontract:input.performsSubcontract,notes:input.notes},t);
    const types=await setProcessTypes(t,context,row.id,input.processTypeIds);
    await audit(t,context,{action:'purchasing.supplier.created',entityId:row.id,after:{code,party_id:String(partyId),performs_subcontract:input.performsSubcontract,
     process_type_ids:types.after,approval_status:'not_approved'}});
    return {status:201,body:{item:await detail(t,row.id)}};
   });
  },
  // Güncelleme: taraf (unvan, vergi, adres, yetkili), etkinlik, fason işareti, dış proses türleri, not.
  async update(context,id,body) {
   const targetId=recordId(id), input=supplierUpdateInput(body);
   return runCommand(transaction,context,{name:'purchasing.suppliers.update',parts:{id:targetId,body:input},conflicts:CONFLICTS},async t=>{
    const current=found(await get(targetId,t,{lock:true})); sameVersion(current,input.version);
    const partyChanged=input.party?(await parties.update(t,current.party_id,input.party,context)).changed:false;
    let types={changed:false};
    if(input.processTypeIds){await checkProcessTypes(t,input.processTypeIds,(current.process_types??[]).map(item=>item.id));types=await setProcessTypes(t,context,targetId,input.processTypeIds);}
    const fields={}, before={}, after={};
    for(const [key,column] of [['active','active'],['performsSubcontract','performs_subcontract'],['notes','notes']])
     if(input[key]!==undefined && input[key]!==(current[column]??null)){fields[column]=input[key];before[column]=current[column]??null;after[column]=input[key];}
    if(!partyChanged && !types.changed && !Object.keys(fields).length) return {status:200,body:{item:await detail(t,targetId)}};
    const sets=Object.keys(fields).map(column=>`${column}=:${column}`);
    updated((await write(`UPDATE purchasing.suppliers SET ${[...sets,'version=version+1','updated_at=now()','updated_by=:actorId'].join(',')}
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id`,{...fields,id:targetId,version:input.version,actorId:context.actor.id},t))[0]);
    if(types.changed){before.process_type_ids=types.before;after.process_type_ids=types.after;}
    if(Object.keys(after).length) await audit(t,context,{action:fields.active===false?'purchasing.supplier.deactivated':fields.active===true?'purchasing.supplier.reactivated':'purchasing.supplier.updated',
     entityId:targetId,before:{code:current.code,...before},after:{code:current.code,...after}});
    return {status:200,body:{item:await detail(t,targetId)}};
   });
  },
  // Onay durumu (K-075): onaylı / şartlı onaylı (gerekçe) / onaysız (gerekçe); isteğe bağlı geçerlilik tarihi. Ayrı izin (onaylı tedarikçi listesi).
  async setApproval(context,id,body) {
   const targetId=recordId(id), input=approvalInput(body);
   return runCommand(transaction,context,{name:'purchasing.suppliers.set-approval',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(targetId,t,{lock:true})); sameVersion(current,input.version);
    updated((await write(`UPDATE purchasing.suppliers SET approval_status=:status,approval_valid_until=CAST(:validUntil AS date),approval_note=:note,approval_changed_at=now(),
     approval_changed_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id`,
     {status:input.status,validUntil:input.validUntil,note:input.note,actorId:context.actor.id,id:targetId,version:input.version},t))[0]);
    await audit(t,context,{action:'purchasing.supplier.approval-changed',entityId:targetId,reason:input.note,
     before:{code:current.code,approval_status:current.approval_status,approval_valid_until:current.approval_valid_until??null},
     after:{code:current.code,approval_status:input.status,approval_valid_until:input.validUntil}});
    return {status:200,body:{item:await detail(t,targetId)}};
   });
  },
 });
}
// external modülü için: gönderimde tedarikçiyi kilitli okur (etkinlik, onay, yapabildiği türler).
export function createSupplierReader(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return Object.freeze({
  async getForWork(t,id) {
   requireTransaction(t);
   await query('SELECT id FROM purchasing.suppliers WHERE id=CAST(:id AS bigint) FOR SHARE',{id},t);
   const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id=CAST(:id AS bigint)`,{id},t);
   return row?{...row,effective:effectiveApproval(row),can_receive_work:canReceiveWork(row)}:null;
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / tedarikçi kartı (K-038, K-075). Tablolar purchasing.suppliers ve purchasing.supplier_process_types.
 * Tedarikçi cari tarafa bağlıdır (accounting kurallarıyla açılır/güncellenir); kod üç harf ve tekildir (müşteri koduyla aynı aday kuralı, ayrı ad alanı).
 * Onay durumu ayrı izinle (purchasing.supplier-approvals.approve) belirlenir: onaylı / şartlı onaylı / onaysız + isteğe bağlı geçerlilik tarihi.
 * Onaysız, süresi geçmiş veya pasif tedarikçiye dış proses gönderilemez (external modülü createSupplierReader ile denetler).
 * Onay kanıtı belgeleri (K-100) ayrıntıda listelenir, listede süresi geçen / yaklaşan özeti görünür (supplier-certificates.js). Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
