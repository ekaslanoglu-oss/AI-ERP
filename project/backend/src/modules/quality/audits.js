// İç ve dış kalite denetimleri (K-118): plan → yapıldı (bulgular) → kapandı; planlıyken iptal.
// Tablolar: quality.audits (başlık), quality.audit_findings (bulgular). Bulgudan DÖF corrective-actions.js'te açılır; DÖF kapanınca bulgu orada kapanır.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { settingSql } from '../../core/app-settings.js';

export const AUDIT_TYPES=Object.freeze(['internal','customer','certification']);
export const AUDIT_STATUSES=Object.freeze(['planned','performed','closed','cancelled']);
// Bölümler system.job_titles.department ile aynı listedir.
export const DEPARTMENTS=Object.freeze(['production','quality','planning','sales','warehouse','purchasing','management','other']);
// Majör / minör uygunsuzluk DÖF kapanınca kapanır; gözlem ve iyileştirme fırsatı elle (notla) kapatılabilir.
export const FINDING_KINDS=Object.freeze(['major','minor','observation','improvement']);
export const CAPA_REQUIRED_KINDS=Object.freeze(['major','minor']);
export const MAX_FINDINGS=200;
export const MAX_FILES=50;
// Kalite ana ekranı: plan tarihine bu kadar gün kalan denetim "yaklaşan" sayılır (K-131).
// Gün sayısı sistem ayarıdır (audit_due_days, K-139).
// DNT-YYYY-NNNN.
export const formatAuditNumber=(year,value)=>`DNT-${year}-${String(value).padStart(4,'0')}`;

// Takvim günü (YYYY-MM-DD).
export function dayValue(value,code) {
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad(code);
 const [year,month,day]=value.split('-').map(Number), date=new Date(Date.UTC(year,month-1,day));
 if(year<2000 || year>2999 || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw bad(code);
 return value;
}
const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});

// Plan bilgisi: denetçi personel (auditor_staff_id) ya da elle yazılan ad (auditor_name), tam biri.
function planFields(body) {
 if(!AUDIT_TYPES.includes(body.audit_type)) throw bad('INVALID_AUDIT_TYPE');
 if(body.department!==undefined && body.department!==null && !DEPARTMENTS.includes(body.department)) throw bad('INVALID_DEPARTMENT');
 const staff=body.auditor_staff_id===undefined||body.auditor_staff_id===null||body.auditor_staff_id===''?null:bodyId(body.auditor_staff_id,'INVALID_AUDITOR');
 const name=optionalText(body.auditor_name,120,'INVALID_AUDITOR');
 if((staff===null)===(name===null)) throw bad('AUDITOR_REQUIRED');
 const organization=optionalText(body.organization,200,'INVALID_ORGANIZATION');
 if(body.audit_type!=='internal' && !organization) throw bad('ORGANIZATION_REQUIRED');
 return {auditType:body.audit_type,organization,department:body.department??null,scope:requiredText(body.scope,1000,'INVALID_SCOPE',{multiline:true}),
  clauses:optionalText(body.clauses,500,'INVALID_CLAUSES'),plannedOn:dayValue(body.planned_on,'INVALID_PLANNED_ON'),auditorStaffId:staff,auditorName:name};
}
const PLAN_KEYS=['audit_type','organization','department','scope','clauses','planned_on','auditor_staff_id','auditor_name'];
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function createInput(body) {plainBody(body,PLAN_KEYS);return planFields(body);}
export function updateInput(body) {plainBody(body,['version',...PLAN_KEYS]);return {version:versionValue(body.version),...planFields(body)};}
export function performInput(body) {
 plainBody(body,['version','performed_on','summary']);
 return {version:versionValue(body.version),performedOn:dayValue(body.performed_on,'INVALID_PERFORMED_ON'),summary:longText(body.summary,4000,'INVALID_SUMMARY')};
}
function findingFields(body) {
 if(!FINDING_KINDS.includes(body.kind)) throw bad('INVALID_FINDING_KIND');
 return {kind:body.kind,clause:optionalText(body.clause,100,'INVALID_CLAUSE'),description:requiredText(body.description,4000,'INVALID_FINDING_DESCRIPTION',{multiline:true})};
}
export function findingInput(body) {plainBody(body,['version','kind','clause','description']);return {version:versionValue(body.version),...findingFields(body)};}
export function findingUpdateInput(body) {
 plainBody(body,['version','finding_id','kind','clause','description']);
 return {version:versionValue(body.version),findingId:bodyId(body.finding_id,'INVALID_FINDING'),...findingFields(body)};
}
export function findingCloseInput(body) {
 plainBody(body,['version','finding_id','note']);
 return {version:versionValue(body.version),findingId:bodyId(body.finding_id,'INVALID_FINDING'),note:requiredText(body.note,1000,'INVALID_CLOSE_NOTE',{multiline:true})};
}
export function fileAddInput(body) {
 plainBody(body,['version','file_id','location','description']);
 const fileId=body.file_id===undefined||body.file_id===null?null:bodyId(body.file_id,'INVALID_FILE'), location=optionalText(body.location,300,'INVALID_DOCUMENT_LOCATION');
 if(!fileId && !location) throw bad('DOCUMENT_FILE_REQUIRED');
 return {version:versionValue(body.version),fileId,location,description:optionalText(body.description,200,'INVALID_FILE_DESCRIPTION')};
}
export function fileRemoveInput(body) {plainBody(body,['version','audit_file_id']);return {version:versionValue(body.version),auditFileId:bodyId(body.audit_file_id,'INVALID_FILE')};}
export function closeInput(body) {plainBody(body,['version','note']);return {version:versionValue(body.version),note:longText(body.note,1000,'INVALID_CLOSE_NOTE')};}
export function cancelInput(body) {plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_CANCEL_REASON',{multiline:true})};}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','type','limit','offset']);
 if(query.status!==undefined && !['active','attention',...AUDIT_STATUSES,'all'].includes(query.status)) throw bad('INVALID_FILTER');
 if(query.type!==undefined && query.type!=='' && !AUDIT_TYPES.includes(query.type)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'active',type:query.type||null,...paging(query)};
}
// Denetçi kendi bölümünü denetliyorsa uyarı (AS9100 9.2.2: denetçi kendi işini denetlemez). Engellemez.
export const independenceWarning=(auditType,department,auditorDepartment)=>auditType==='internal'&&department!==null&&auditorDepartment!==null&&department===auditorDepartment;

const COLUMNS=`a.id::text AS id,a.number,a.audit_type,a.organization,a.department,a.scope,a.clauses,a.planned_on::text AS planned_on,a.status,a.version,
 a.performed_on::text AS performed_on,a.summary,a.performed_at,a.closed_at,a.close_note,a.cancelled_at,a.cancel_reason,a.created_at,a.updated_at,
 a.auditor_staff_id::text AS auditor_staff_id,a.auditor_name,st.full_name AS staff_name,jt.department AS auditor_department,
 cu.full_name AS created_by_name,pu.full_name AS performed_by_name,clu.full_name AS closed_by_name,cau.full_name AS cancelled_by_name,
 (a.status='planned' AND a.planned_on<(now() AT TIME ZONE 'Europe/Istanbul')::date) AS overdue`;
const FROM=`quality.audits a LEFT JOIN system.staff st ON st.id=a.auditor_staff_id LEFT JOIN system.job_titles jt ON jt.id=st.job_title_id
 LEFT JOIN system.users cu ON cu.id=a.created_by LEFT JOIN system.users pu ON pu.id=a.performed_by
 LEFT JOIN system.users clu ON clu.id=a.closed_by LEFT JOIN system.users cau ON cau.id=a.cancelled_by`;
const present=row=>({id:row.id,number:row.number,audit_type:row.audit_type,organization:row.organization??null,department:row.department??null,scope:row.scope,
 clauses:row.clauses??null,planned_on:row.planned_on,status:row.status,version:row.version,overdue:row.overdue===true,
 auditor:row.auditor_staff_id?{staff_id:row.auditor_staff_id,name:row.staff_name,department:row.auditor_department??null}:{staff_id:null,name:row.auditor_name,department:null},
 independence_warning:independenceWarning(row.audit_type,row.department??null,row.auditor_staff_id?row.auditor_department??null:null),
 performed:row.performed_on?{on:row.performed_on,summary:row.summary??null,at:iso(row.performed_at),by:row.performed_by_name??null}:null,
 closed:row.closed_at?{at:iso(row.closed_at),by:row.closed_by_name??null,note:row.close_note??null}:null,
 cancelled:row.cancelled_at?{at:iso(row.cancelled_at),by:row.cancelled_by_name??null,reason:row.cancel_reason}:null,
 created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
 ...(row.findings_total!==undefined?{findings:{total:row.findings_total,open:row.findings_open,major:row.findings_major,minor:row.findings_minor}}:{})});
const presentFinding=row=>({id:row.id,sequence:row.sequence,kind:row.kind,clause:row.clause??null,description:row.description,status:row.status,
 capa_required:CAPA_REQUIRED_KINDS.includes(row.kind),created_at:iso(row.created_at),created_by:row.created_by_name??null,
 closed:row.closed_at?{at:iso(row.closed_at),by:row.closed_by_name??null,note:row.close_note}:null,
 capa:row.capa_id?{id:row.capa_id,number:row.capa_number,status:row.capa_status}:null});

export function createAudits(db,{files}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.audits',actorId:context.actor.id,requestId:context.requestId,...entry});
 async function detail(t,id) {
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE a.id=CAST(:id AS bigint)`,{id},t);
  if(!row) return null;
  // Bulgunun iptal edilmemiş DÖF'ü (en çok bir).
  const findings=await query(`SELECT f.id::text AS id,f.sequence,f.kind,f.clause,f.description,f.status,f.created_at,f.closed_at,f.close_note,
    cu.full_name AS created_by_name,clu.full_name AS closed_by_name,c.id::text AS capa_id,c.number AS capa_number,c.status AS capa_status
   FROM quality.audit_findings f LEFT JOIN system.users cu ON cu.id=f.created_by LEFT JOIN system.users clu ON clu.id=f.closed_by
   LEFT JOIN quality.corrective_actions c ON c.audit_finding_id=f.id AND c.status<>'cancelled'
   WHERE f.audit_id=CAST(:id AS bigint) ORDER BY f.sequence`,{id},t);
  const attached=await query(`SELECT af.id::text AS id,af.location,af.description,af.created_at,u.full_name AS created_by_name,f.name,f.extension,f.size_bytes::text AS size
   FROM quality.audit_files af LEFT JOIN core.files f ON f.id=af.file_id LEFT JOIN system.users u ON u.id=af.created_by
   WHERE af.audit_id=CAST(:id AS bigint) AND af.removed_at IS NULL ORDER BY af.id`,{id},t);
  return {...present(row),findings:findings.map(presentFinding),uploads_enabled:files.enabled,
   files:attached.map(f=>({id:f.id,file:f.name?{name:f.name,extension:f.extension,size:Number(f.size)}:null,location:f.location??null,description:f.description??null,
    created_at:iso(f.created_at),created_by:f.created_by_name??null}))};
 }
 const result=async(t,id,status=200)=>({status,body:{item:await detail(t,id)}});
 // Kilitli başlık: yoksa 404, sürüm farklıysa 409, durum beklenen değilse 409.
 async function locked(t,id,version,statuses,code) {
  const [row]=await write(`SELECT id::text AS id,number,status,version,audit_type,organization,department,scope,clauses,planned_on::text AS planned_on,
   auditor_staff_id::text AS auditor_staff_id,auditor_name FROM quality.audits WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,code);
  return row;
 }
 const bump=(t,id,actorId,set='',values={})=>write(`UPDATE quality.audits SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId,...values},t);
 // Denetçi personeli etkin olmalı.
 async function activeStaff(t,id) {
  const [staff]=await query(`SELECT s.id::text AS id FROM system.staff s WHERE s.id=CAST(:id AS bigint) AND s.active`,{id},t);
  if(!staff) throw new HttpError(422,'AUDITOR_NOT_ACTIVE');
  return staff;
 }
 // Bulgu (kilitli) ve iptal edilmemiş DÖF'ü.
 async function finding(t,auditId,findingId) {
  const [row]=await write(`SELECT f.id::text AS id,f.sequence,f.kind,f.clause,f.description,f.status FROM quality.audit_findings f
   WHERE f.id=CAST(:findingId AS bigint) AND f.audit_id=CAST(:auditId AS bigint) FOR UPDATE`,{findingId,auditId},t);
  if(!row) throw new HttpError(422,'INVALID_FINDING');
  const [capa]=await query(`SELECT number,status FROM quality.corrective_actions WHERE audit_finding_id=CAST(:id AS bigint) AND status<>'cancelled'`,{id:row.id},t);
  return {...row,capa:capa??null};
 }
 const planValues=input=>({auditType:input.auditType,organization:input.organization,department:input.department,scope:input.scope,clauses:input.clauses,
  plannedOn:input.plannedOn,staff:input.auditorStaffId,name:input.auditorName});
 const planAudit=input=>({audit_type:input.auditType,organization:input.organization,department:input.department,scope:input.scope,clauses:input.clauses,
  planned_on:input.plannedOn,auditor_staff_id:input.auditorStaffId,auditor_name:input.auditorName});
 const OPEN=['planned','performed'];// dosya eklenip kaldırılabilen durumlar
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status==='active') where.push(`a.status IN ('planned','performed')`);
   // Bekleyen iş: gecikmiş / yaklaşan plan ve yapılmış ama kapanmamış denetim (en eski plan önce).
   else if(filter.status==='attention') {where.push(`(a.status='performed' OR (a.status='planned' AND a.planned_on<=(now() AT TIME ZONE 'Europe/Istanbul')::date+${settingSql('audit_due_days')}))`);}
   else if(filter.status!=='all'){where.push('a.status=:status');values.status=filter.status;}
   if(filter.type){where.push('a.audit_type=:type');values.type=filter.type;}
   if(filter.q){where.push(`(a.number ILIKE :q ESCAPE '\\' OR a.scope ILIKE :q ESCAPE '\\' OR a.organization ILIKE :q ESCAPE '\\' OR a.clauses ILIKE :q ESCAPE '\\'
    OR a.auditor_name ILIKE :q ESCAPE '\\' OR st.full_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS},
      (SELECT count(*)::int FROM quality.audit_findings f WHERE f.audit_id=a.id) AS findings_total,
      (SELECT count(*)::int FROM quality.audit_findings f WHERE f.audit_id=a.id AND f.status='open') AS findings_open,
      (SELECT count(*)::int FROM quality.audit_findings f WHERE f.audit_id=a.id AND f.kind='major') AS findings_major,
      (SELECT count(*)::int FROM quality.audit_findings f WHERE f.audit_id=a.id AND f.kind='minor') AS findings_minor
     FROM ${FROM} ${sql} ORDER BY (a.status IN ('planned','performed')) DESC,${filter.status==='attention'?'a.planned_on,a.id':'a.planned_on DESC,a.id DESC'} LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  // Denetçi seçimi için etkin personel ve bölümü (bağımsızlık uyarısı ekranda da gösterilir).
  async auditors() {
   const items=await transaction(t=>query(`SELECT s.id::text AS id,s.full_name,jt.name AS job_title,jt.department FROM system.staff s JOIN system.job_titles jt ON jt.id=s.job_title_id
    WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`,{},t));
   return {items};
  },
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.audits.create',parts:{body:input}},async t=>{
    if(input.auditorStaffId) await activeStaff(t,input.auditorStaffId);
    const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
    const number=formatAuditNumber(year,await nextNumber(t,{kind:'quality.audit',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO quality.audits(created_by,updated_by,number,audit_type,organization,department,scope,clauses,planned_on,auditor_staff_id,auditor_name)
     VALUES(:actorId,:actorId,:number,:auditType,:organization,:department,:scope,:clauses,CAST(:plannedOn AS date),CAST(:staff AS bigint),:name) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,...planValues(input)},t);
    await audit(t,context,{action:'quality.audit.planned',entityId:id,after:{number,...planAudit(input)}});
    return result(t,id,201);
   });
  },
  // Plan bilgisi yalnız planlıyken değişir.
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.audits.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'AUDIT_NOT_PLANNED');
    if(input.auditorStaffId && input.auditorStaffId!==row.auditor_staff_id) await activeStaff(t,input.auditorStaffId);
    await bump(t,targetId,context.actor.id,`audit_type=:auditType,organization=:organization,department=:department,scope=:scope,clauses=:clauses,
     planned_on=CAST(:plannedOn AS date),auditor_staff_id=CAST(:staff AS bigint),auditor_name=:name,`,planValues(input));
    await audit(t,context,{action:'quality.audit.updated',entityId:targetId,
     before:{audit_type:row.audit_type,organization:row.organization,department:row.department,scope:row.scope,clauses:row.clauses,planned_on:row.planned_on,
      auditor_staff_id:row.auditor_staff_id,auditor_name:row.auditor_name},after:{number:row.number,...planAudit(input)}});
    return result(t,targetId);
   });
  },
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'quality.audits.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'AUDIT_NOT_PLANNED');
    await bump(t,targetId,context.actor.id,`status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,`,{reason:input.reason});
    await audit(t,context,{action:'quality.audit.cancelled',entityId:targetId,before:{status:'planned'},after:{number:row.number,status:'cancelled',cancel_reason:input.reason}});
    return result(t,targetId);
   });
  },
  // Yapıldı: tarih bugünden ileri olamaz; ardından bulgu girilir.
  async perform(context,id,body) {
   const targetId=recordId(id), input=performInput(body);
   return runCommand(transaction,context,{name:'quality.audits.perform',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'AUDIT_NOT_PLANNED');
    const [{future}]=await query(`SELECT CAST(:on AS date)>(now() AT TIME ZONE 'Europe/Istanbul')::date AS future`,{on:input.performedOn},t);
    if(future) throw new HttpError(422,'PERFORMED_IN_FUTURE');
    await bump(t,targetId,context.actor.id,`status='performed',performed_on=CAST(:on AS date),summary=:summary,performed_at=now(),performed_by=:actorId,`,
     {on:input.performedOn,summary:input.summary});
    await audit(t,context,{action:'quality.audit.performed',entityId:targetId,before:{status:'planned'},after:{number:row.number,status:'performed',performed_on:input.performedOn,summary:input.summary}});
    return result(t,targetId);
   });
  },
  // Bulgu yalnız yapılmış (kapanmamış) denetime girilir.
  async recordFinding(context,id,body) {
   const targetId=recordId(id), input=findingInput(body);
   return runCommand(transaction,context,{name:'quality.audits.record-finding',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['performed'],'AUDIT_NOT_PERFORMED');
    const [{next}]=await query(`SELECT COALESCE(max(sequence),0)+1 AS next FROM quality.audit_findings WHERE audit_id=CAST(:id AS bigint)`,{id:targetId},t);
    if(next>MAX_FINDINGS) throw new HttpError(422,'TOO_MANY_FINDINGS');
    const [{id:findingId}]=await write(`INSERT INTO quality.audit_findings(created_by,updated_by,audit_id,sequence,kind,clause,description)
     VALUES(:actorId,:actorId,CAST(:id AS bigint),:next,:kind,:clause,:description) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,next,kind:input.kind,clause:input.clause,description:input.description},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.audit.finding-recorded',entityId:targetId,after:{number:row.number,finding_id:findingId,sequence:next,kind:input.kind,clause:input.clause,description:input.description}});
    return result(t,targetId,201);
   });
  },
  // Açık ve DÖF'ü olmayan bulgu düzeltilir (yanlış girişi düzeltmek için tür de değişebilir).
  async updateFinding(context,id,body) {
   const targetId=recordId(id), input=findingUpdateInput(body);
   return runCommand(transaction,context,{name:'quality.audits.update-finding',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['performed'],'AUDIT_NOT_PERFORMED');
    const current=await finding(t,targetId,input.findingId);
    if(current.status!=='open') throw new HttpError(409,'FINDING_CLOSED');
    if(current.capa) throw new HttpError(409,'FINDING_HAS_CAPA');
    await write(`UPDATE quality.audit_findings SET kind=:kind,clause=:clause,description=:description,updated_at=now(),updated_by=:actorId WHERE id=CAST(:fid AS bigint) RETURNING id`,
     {kind:input.kind,clause:input.clause,description:input.description,actorId:context.actor.id,fid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.audit.finding-updated',entityId:targetId,before:{finding_id:current.id,kind:current.kind,clause:current.clause,description:current.description},
     after:{number:row.number,finding_id:current.id,sequence:current.sequence,kind:input.kind,clause:input.clause,description:input.description}});
    return result(t,targetId);
   });
  },
  // Gözlem / iyileştirme fırsatı notla kapanır; majör / minör yalnız DÖF kapanınca kapanır. Açık DÖF'ü olan bulgu elle kapanmaz.
  async closeFinding(context,id,body) {
   const targetId=recordId(id), input=findingCloseInput(body);
   return runCommand(transaction,context,{name:'quality.audits.close-finding',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['performed'],'AUDIT_NOT_PERFORMED');
    const current=await finding(t,targetId,input.findingId);
    if(current.status!=='open') throw new HttpError(409,'FINDING_CLOSED');
    if(CAPA_REQUIRED_KINDS.includes(current.kind)) throw new HttpError(422,'FINDING_NEEDS_CAPA');
    if(current.capa) throw new HttpError(409,'FINDING_HAS_CAPA');
    await write(`UPDATE quality.audit_findings SET status='closed',closed_at=now(),closed_by=:actorId,close_note=:note,updated_at=now(),updated_by=:actorId WHERE id=CAST(:fid AS bigint) RETURNING id`,
     {actorId:context.actor.id,note:input.note,fid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.audit.finding-closed',entityId:targetId,before:{finding_id:current.id,status:'open'},after:{number:row.number,finding_id:current.id,sequence:current.sequence,status:'closed',close_note:input.note}});
    return result(t,targetId);
   });
  },
  upload:(context,name,stream)=>files.save(context,name,stream),
  // Denetime bağlı ve kaldırılmamış dosyanın içeriği.
  async file(auditFileId) {
   const [row]=await query(`SELECT file_id::text AS file_id FROM quality.audit_files WHERE id=CAST(:id AS bigint) AND removed_at IS NULL`,{id:recordId(auditFileId)});
   if(!row?.file_id) throw new HttpError(404,'NOT_FOUND');
   return files.read(row.file_id);
  },
  // Dosya kapanmamış denetime eklenir ve kaldırılır; kaldırılan kayıt ve dosyası saklanır, listede görünmez.
  async addFile(context,id,body) {
   const targetId=recordId(id), input=fileAddInput(body);
   return runCommand(transaction,context,{name:'quality.audits.add-file',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,OPEN,'AUDIT_FILES_LOCKED');
    const [{count}]=await query(`SELECT count(*)::int AS count FROM quality.audit_files WHERE audit_id=CAST(:id AS bigint) AND removed_at IS NULL`,{id:targetId},t);
    if(count>=MAX_FILES) throw new HttpError(422,'TOO_MANY_FILES');
    const file=input.fileId?await files.claim(t,input.fileId,context.actor.id):null;
    const [{id:auditFileId}]=await write(`INSERT INTO quality.audit_files(created_by,audit_id,file_id,location,description)
     VALUES(:actorId,CAST(:id AS bigint),CAST(:fileId AS bigint),:location,:description) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,fileId:input.fileId,location:input.location,description:input.description},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.audit.file-added',entityId:targetId,after:{number:row.number,audit_file_id:auditFileId,file_id:input.fileId,name:file?.name??null,location:input.location,description:input.description}});
    return result(t,targetId,201);
   });
  },
  async removeFile(context,id,body) {
   const targetId=recordId(id), input=fileRemoveInput(body);
   return runCommand(transaction,context,{name:'quality.audits.remove-file',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,OPEN,'AUDIT_FILES_LOCKED');
    const [removed]=await write(`UPDATE quality.audit_files SET removed_at=now(),removed_by=:actorId,updated_at=now(),updated_by=:actorId,version=version+1
     WHERE id=CAST(:fileId AS bigint) AND audit_id=CAST(:id AS bigint) AND removed_at IS NULL RETURNING file_id::text AS file_id,location,description`,{id:targetId,fileId:input.auditFileId,actorId:context.actor.id},t);
    if(!removed) throw new HttpError(422,'INVALID_FILE');
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.audit.file-removed',entityId:targetId,before:{audit_file_id:input.auditFileId,...removed},after:{number:row.number}});
    return result(t,targetId);
   });
  },
  // Kapanış: bütün bulgular kapanmış olmalı (bulgusuz denetim de kapanır).
  async close(context,id,body) {
   const targetId=recordId(id), input=closeInput(body);
   return runCommand(transaction,context,{name:'quality.audits.close',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['performed'],'AUDIT_NOT_PERFORMED');
    const [{open}]=await query(`SELECT count(*)::int AS open FROM quality.audit_findings WHERE audit_id=CAST(:id AS bigint) AND status='open'`,{id:targetId},t);
    if(open) throw new HttpError(422,'FINDINGS_OPEN');
    await bump(t,targetId,context.actor.id,`status='closed',closed_at=now(),closed_by=:actorId,close_note=:note,`,{note:input.note});
    await audit(t,context,{action:'quality.audit.closed',entityId:targetId,before:{status:'performed'},after:{number:row.number,status:'closed',close_note:input.note}});
    return result(t,targetId);
   });
  },
 });
}

// corrective-actions.js için (çağıranın transaction'ında). DÖF açılırken bulgu: açık, denetimi yapılmış; paylaşımlı kilit.
export async function findingForCapa(t,findingId) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT f.id::text AS id,f.sequence,f.kind,f.description,f.status,a.id::text AS audit_id,a.number AS audit_number,a.status AS audit_status
  FROM quality.audit_findings f JOIN quality.audits a ON a.id=f.audit_id WHERE f.id=CAST(:id AS bigint) FOR SHARE OF f,a`,{replacements:{id:findingId},transaction:t,type:QueryTypes.SELECT});
 if(!row) throw new HttpError(422,'FINDING_NOT_FOUND');
 if(row.status!=='open' || row.audit_status!=='performed') throw new HttpError(409,'FINDING_CLOSED');
 return row;
}
// DÖF kapanınca bulgusu kapanır ve denetimin sürümü artar (çağıranın transaction'ında). Kapanan bulgu bilgisi döner (yoksa null).
export async function closeFindingByCapa(t,{findingId,capaNumber,actorId}) {
 requireTransaction(t);
 const select=(sql,replacements)=>t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});
 const [row]=await select(`SELECT f.id::text AS id,f.sequence,f.status,a.id::text AS audit_id,a.number,a.status AS audit_status FROM quality.audit_findings f JOIN quality.audits a ON a.id=f.audit_id
  WHERE f.id=CAST(:id AS bigint) FOR UPDATE OF f,a`,{id:findingId});
 if(!row || row.status!=='open') return null;
 const note=`DÖF ${capaNumber} kapandı.`;
 await select(`UPDATE quality.audit_findings SET status='closed',closed_at=now(),closed_by=:actorId,close_note=:note,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id:row.id,actorId,note});
 await select(`UPDATE quality.audits SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.audit_id,actorId});
 return {auditId:row.audit_id,auditNumber:row.number,findingId:row.id,sequence:row.sequence,note};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / denetim doğrulama + veri erişimi + komutlar (K-118). İç denetim ve dış (müşteri, belgelendirme kuruluşu) denetimi tek kayıt
 * türüdür. Plan bilgisi yalnız planlıyken değişir; denetçi personel listesinden seçilir ya da adı yazılır. İç denetimde denetçinin görev bölümü denetlenen
 * bölümle aynıysa independence_warning döner (engellemez). Bulgular yapılmış denetime girilir; majör / minör bulgu DÖF ile kapanır (DÖF kapanınca
 * closeFindingByCapa), gözlem / iyileştirme notla. Denetim bütün bulgular kapanınca kapanır. Bulgu komutları da denetimin sürümüyle kilitlenir.
 * Dosyalar (K-131) kapanmamış denetime eklenir (quality.audit_files); içerik files modülünün deposundadır. 'attention' görünümü Kalite ana ekranını besler.
 * Her komut Idempotency-Key + sürüm kilidi + audit ile tek transaction'dadır.
 */
