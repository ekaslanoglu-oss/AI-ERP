// Doküman yönetimi (K-130): kendi belgelerimiz, müşteri şartnamesi / standart ve teknik resim. Revizyonu ekleyenden BAŞKA biri onaylar; onaylanınca
// eski revizyon geçersiz olur. Belge müşteriye ve parça revizyonuna bağlanabilir; parça, iş emri, atölye ve müşteri ekranı geçerli revizyonu buradan okur.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { QUALITY_PERMISSIONS as P } from './policies.js';

export const DOCUMENT_CATEGORIES=Object.freeze(['procedure','instruction','form','plan','customer_spec','standard','drawing','other']);
const VIEWS=['active','attention','obsolete','all'];
const note=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
const idOrNull=(value,code)=>value===undefined||value===null||value===''?null:bodyId(value,code);
const META=['code','title','category','issuer','customer_id','part_revision_id','review_months','notes'], REVISION=['revision','change_note','file_id','location'];
function metaFields(body) {
 if(!DOCUMENT_CATEGORIES.includes(body.category)) throw bad('INVALID_DOCUMENT_CATEGORY');
 const months=body.review_months??null;
 if(months!==null && (!Number.isInteger(months) || months<1 || months>60)) throw bad('INVALID_REVIEW_MONTHS');
 const value={code:requiredText(body.code,60,'INVALID_DOCUMENT_CODE'),title:requiredText(body.title,200,'INVALID_DOCUMENT_TITLE'),category:body.category,
  issuer:optionalText(body.issuer,120,'INVALID_ISSUER'),customerId:idOrNull(body.customer_id,'INVALID_CUSTOMER'),
  partRevisionId:idOrNull(body.part_revision_id,'INVALID_PART_REVISION'),reviewMonths:months,notes:note(body.notes,1000,'INVALID_DOCUMENT_NOTES')};
 if(value.category==='drawing' && !value.partRevisionId) throw bad('DRAWING_PART_REQUIRED');
 return value;
}
function revisionFields(body) {
 const value={revision:requiredText(body.revision,30,'INVALID_DOCUMENT_REVISION'),changeNote:note(body.change_note,1000,'INVALID_CHANGE_NOTE'),
  fileId:idOrNull(body.file_id,'INVALID_FILE'),location:optionalText(body.location,300,'INVALID_DOCUMENT_LOCATION')};
 if(!value.fileId && !value.location) throw bad('DOCUMENT_FILE_REQUIRED');
 return value;
}
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function documentCreateInput(body) {plainBody(body,[...META,...REVISION]);return {...metaFields(body),...revisionFields(body)};}
export function documentUpdateInput(body) {plainBody(body,['version',...META]);return {version:versionValue(body.version),...metaFields(body)};}
export function documentRevisionInput(body) {plainBody(body,['version',...REVISION]);return {version:versionValue(body.version),...revisionFields(body)};}
export function documentDecisionInput(body,{required}) {
 plainBody(body,['version','revision_id','note']);
 return {version:versionValue(body.version),revisionId:bodyId(body.revision_id,'INVALID_DOCUMENT_REVISION'),
  note:required?requiredText(body.note,500,'INVALID_DECISION_NOTE',{multiline:true}):note(body.note,500,'INVALID_DECISION_NOTE')};
}
export function documentListQuery(query={}) {
 onlyQuery(query,['q','view','category','limit','offset']);
 const view=query.view??'active', category=query.category||null;
 if(!VIEWS.includes(view) || (category && !DOCUMENT_CATEGORIES.includes(category))) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),view,category,...paging(query)};
}
export function linkedQuery(query={}) {
 onlyQuery(query,['customer_id','part_revision_id','work_order_id']);
 const keys=Object.keys(query);
 if(keys.length!==1) throw bad('INVALID_FILTER');
 return {key:keys[0],id:bodyId(query[keys[0]],'INVALID_FILTER')};
}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const DUE=`(d.last_reviewed_on+make_interval(months=>d.review_months))::date`;
const OVERDUE=`(d.status='active' AND cr.id IS NOT NULL AND ${DUE}<${TODAY})`;
const COLUMNS=`d.id::text AS id,d.code,d.title,d.category,d.issuer,d.notes,d.review_months,d.last_reviewed_on::text AS last_reviewed_on,lu.full_name AS last_reviewed_by,
 ${DUE}::text AS review_due,COALESCE(${OVERDUE},false) AS review_overdue,d.status,d.version,d.created_at,d.updated_at,d.obsoleted_at,d.obsolete_reason,ou.full_name AS obsoleted_by,
 c.id::text AS customer_id,c.code AS customer_code,pa.legal_name AS customer_name,x.id::text AS part_revision_id,x.revision AS part_revision,p.part_no,
 cr.id::text AS current_id,cr.revision AS current_revision,cr.location AS current_location,cf.name AS current_file,cf.extension AS current_extension,pr.id::text AS pending_id,pr.revision AS pending_revision`;
const FROM=`quality.documents d LEFT JOIN sales.customers c ON c.id=d.customer_id LEFT JOIN accounting.parties pa ON pa.id=c.party_id
 LEFT JOIN production.part_revisions x ON x.id=d.part_revision_id LEFT JOIN production.parts p ON p.id=x.part_id
 LEFT JOIN quality.document_revisions cr ON cr.document_id=d.id AND cr.status='released' LEFT JOIN core.files cf ON cf.id=cr.file_id
 LEFT JOIN quality.document_revisions pr ON pr.document_id=d.id AND pr.status='pending'
 LEFT JOIN system.users lu ON lu.id=d.last_reviewed_by LEFT JOIN system.users ou ON ou.id=d.obsoleted_by`;
const present=(row,editor)=>({id:row.id,code:row.code,title:row.title,category:row.category,issuer:row.issuer??null,notes:row.notes??null,status:row.status,version:row.version,
 customer:row.customer_id?{id:row.customer_id,code:row.customer_code,name:row.customer_name}:null,
 part_revision:row.part_revision_id?{id:row.part_revision_id,part_no:row.part_no,revision:row.part_revision??null}:null,
 review:{months:row.review_months??null,last_on:row.last_reviewed_on??null,last_by:row.last_reviewed_by??null,due:row.review_due??null,overdue:row.review_overdue===true},
 current:row.current_id?{id:row.current_id,revision:row.current_revision,file:row.current_file?{name:row.current_file,extension:row.current_extension}:null,location:row.current_location??null}:null,
 pending:editor&&row.pending_id?{id:row.pending_id,revision:row.pending_revision}:null,
 obsolete:row.obsoleted_at?{at:iso(row.obsoleted_at),by:row.obsoleted_by??null,reason:row.obsolete_reason}:null,created_at:iso(row.created_at),updated_at:iso(row.updated_at)});
// Yalnız okuma izni olan geçerli revizyonu görür; onay bekleyen, reddedilen ve eski revizyonlar yönetenlere açıktır (yanlışlıkla eski belge kullanılmasın).
const isEditor=auth=>[P.documentsCreate,P.documentsRelease,P.documentsObsolete].some(code=>auth.permissions.includes(code));

// YGG rakamları (çağıranın transaction'ında).
export async function documentSummary(t) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT count(*) FILTER (WHERE d.status='active' AND cr.id IS NOT NULL)::int AS active,count(*) FILTER (WHERE pr.id IS NOT NULL)::int AS pending,
  count(*) FILTER (WHERE ${OVERDUE})::int AS review_overdue FROM quality.documents d LEFT JOIN quality.document_revisions cr ON cr.document_id=d.id AND cr.status='released'
  LEFT JOIN quality.document_revisions pr ON pr.document_id=d.id AND pr.status='pending'`,{transaction:t,type:QueryTypes.SELECT});
 return row;
}

export function createDocuments(db,{files}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,action,entityId,entry)=>appendAudit(t,{action:'quality.document.'+action,entityType:'quality.documents',entityId,actorId:context.actor.id,requestId:context.requestId,...entry});
 // Komut yanıtı kısa; ekran ayrıntıyı GET ile okur.
 const result=async(t,id,status=200)=>({status,body:{item:(await query(`SELECT id::text AS id,code,status,version FROM quality.documents WHERE id=CAST(:id AS bigint)`,{id},t))[0]}});
 async function locked(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,code,title,category,issuer,customer_id::text AS customer_id,part_revision_id::text AS part_revision_id,review_months,notes,status,version
   FROM quality.documents WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!=='active') throw new HttpError(409,'DOCUMENT_OBSOLETE');
  return row;
 }
 const bump=(t,id,context,set='',values={})=>write(`UPDATE quality.documents SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId:context.actor.id,...values},t);
 // Parça revizyonu seçildiyse müşteri parçadan gelir; farklı müşteri yazılamaz.
 async function links(t,input,previous=null) {
  let customerId=input.customerId;
  if(input.partRevisionId) {
   const [row]=await query(`SELECT p.customer_id::text AS customer_id FROM production.part_revisions x JOIN production.parts p ON p.id=x.part_id WHERE x.id=CAST(:id AS bigint)`,{id:input.partRevisionId},t);
   if(!row) throw new HttpError(422,'PART_REVISION_NOT_FOUND');
   if(customerId && customerId!==row.customer_id) throw new HttpError(422,'DOCUMENT_CUSTOMER_MISMATCH');
   customerId=row.customer_id;
  } else if(customerId && customerId!==previous) {
   const [row]=await query(`SELECT c.id FROM sales.customers c JOIN accounting.parties a ON a.id=c.party_id WHERE c.id=CAST(:id AS bigint) AND a.active`,{id:customerId},t);
   if(!row) throw new HttpError(422,'INVALID_CUSTOMER');
  }
  return customerId;
 }
 async function addRevision(t,context,documentId,input) {
  if(input.fileId) await files.claim(t,input.fileId,context.actor.id);
  const [row]=await write(`INSERT INTO quality.document_revisions(created_by,document_id,revision,change_note,file_id,location)
   VALUES(:actorId,CAST(:documentId AS bigint),:revision,:changeNote,CAST(:fileId AS bigint),:location) RETURNING id::text AS id`,
   {actorId:context.actor.id,documentId,revision:input.revision,changeNote:input.changeNote,fileId:input.fileId,location:input.location},t);
  return row.id;
 }
 const conflicts={documents_code_unique:'DOCUMENT_CODE_EXISTS',document_revisions_name_unique:'DOCUMENT_REVISION_EXISTS',document_revisions_pending_unique:'DOCUMENT_REVISION_PENDING',
  document_revisions_file_unique:'FILE_NOT_AVAILABLE'};
 const metaValues=(input,customerId)=>({code:input.code,title:input.title,category:input.category,issuer:input.issuer,customerId,partRevisionId:input.partRevisionId,reviewMonths:input.reviewMonths,notes:input.notes});
 const metaAudit=(input,customerId)=>({code:input.code,title:input.title,category:input.category,issuer:input.issuer,customer_id:customerId,part_revision_id:input.partRevisionId,review_months:input.reviewMonths,notes:input.notes});
 // Karar verilecek revizyon: onay bekliyor olmalı ve ekleyen başka biri olmalı.
 async function deciding(t,id,revisionId,actorId) {
  const [row]=await write(`SELECT id::text AS id,revision,status,created_by::text AS created_by FROM quality.document_revisions WHERE id=CAST(:revisionId AS bigint) AND document_id=CAST(:id AS bigint) FOR UPDATE`,{id,revisionId},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.status!=='pending') throw new HttpError(409,'DOCUMENT_REVISION_DECIDED');
  if(row.created_by===String(actorId)) throw new HttpError(403,'DOCUMENT_SELF_APPROVAL');
  return row;
 }
 return Object.freeze({
  upload:(context,name,stream)=>files.save(context,name,stream),
  async list(rawQuery,auth) {
   const filter=documentListQuery(rawQuery), editor=isEditor(auth), where=[], values={limit:filter.limit,offset:filter.offset};
   if(!editor) where.push('cr.id IS NOT NULL');
   if(filter.view==='obsolete') where.push(`d.status='obsolete'`);
   else if(filter.view!=='all') where.push(`d.status='active'`);
   if(filter.view==='attention') where.push(`(${editor?'pr.id IS NOT NULL OR ':''}${OVERDUE})`);
   if(filter.category){where.push('d.category=:category');values.category=filter.category;}
   if(filter.q){where.push(`(d.code ILIKE :q ESCAPE '\\' OR d.title ILIKE :q ESCAPE '\\' OR d.issuer ILIKE :q ESCAPE '\\' OR p.part_no ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR pa.legal_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY lower(d.code),d.id LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(row=>present(row,editor)),total,limit:filter.limit,offset:filter.offset,uploads_enabled:files.enabled};
   });
  },
  async options(raw={}) {
   onlyQuery(raw,['q']);
   const q=searchText(raw.q), values=q?{q:likePattern(q)}:{};
   return transaction(async t=>({uploads_enabled:files.enabled,
    customers:await query(`SELECT c.id::text AS id,c.code,a.legal_name AS name FROM sales.customers c JOIN accounting.parties a ON a.id=c.party_id WHERE a.active ORDER BY c.code LIMIT 500`,{},t),
    part_revisions:await query(`SELECT x.id::text AS id,x.revision,p.part_no,p.name AS part_name,c.code AS customer_code FROM production.part_revisions x JOIN production.parts p ON p.id=x.part_id
     JOIN sales.customers c ON c.id=p.customer_id WHERE p.active ${q?`AND (p.part_no ILIKE :q ESCAPE '\\' OR p.name ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\')`:''} ORDER BY p.part_no,COALESCE(x.revision,''),x.id LIMIT 50`,values,t)}));
  },
  // Diğer modüllerin ekranları: müşterinin, parça revizyonunun veya iş emrinin geçerli belgeleri. İş emri hem parçasının hem müşterisinin genel belgelerini görür.
  async linked(raw) {
   const {key,id}=linkedQuery(raw);
   const where={customer_id:'d.customer_id=CAST(:id AS bigint)',part_revision_id:'d.part_revision_id=CAST(:id AS bigint)',
    work_order_id:`EXISTS (SELECT 1 FROM production.work_orders w JOIN production.part_revisions wx ON wx.id=w.part_revision_id JOIN production.parts wp ON wp.id=wx.part_id
     WHERE w.id=CAST(:id AS bigint) AND (d.part_revision_id=w.part_revision_id OR (d.part_revision_id IS NULL AND d.customer_id=wp.customer_id)))`}[key];
   return transaction(async t=>({items:(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE d.status='active' AND cr.id IS NOT NULL AND ${where}
    ORDER BY (d.part_revision_id IS NULL),lower(d.code) LIMIT 200`,{id},t)).map(row=>present(row,false))}));
  },
  async detail(id,auth) {
   const value=recordId(id), editor=isEditor(auth);
   return transaction(async t=>{
    const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE d.id=CAST(:id AS bigint) ${editor?'':'AND cr.id IS NOT NULL'}`,{id:value},t);
    found(row);
    const revisions=await query(`SELECT r.id::text AS id,r.revision,r.change_note,r.location,r.status,r.created_at,r.decided_at,r.decision_note,r.obsoleted_at,r.created_by::text AS created_by_id,
     cu.full_name AS created_by,du.full_name AS decided_by,f.name AS file_name,f.extension,f.size_bytes::text AS file_size FROM quality.document_revisions r JOIN system.users cu ON cu.id=r.created_by
     LEFT JOIN system.users du ON du.id=r.decided_by LEFT JOIN core.files f ON f.id=r.file_id WHERE r.document_id=CAST(:id AS bigint) ${editor?'':`AND r.status='released'`} ORDER BY r.id DESC`,{id:value},t);
    return {item:{...present(row,editor),uploads_enabled:files.enabled,revisions:revisions.map(r=>({id:r.id,revision:r.revision,change_note:r.change_note??null,location:r.location??null,status:r.status,
     file:r.file_name?{name:r.file_name,extension:r.extension,size:Number(r.file_size)}:null,created_by:r.created_by,created_at:iso(r.created_at),own:r.created_by_id===String(auth.id),
     decided_by:r.decided_by??null,decided_at:iso(r.decided_at),decision_note:r.decision_note??null,obsoleted_at:iso(r.obsoleted_at)}))}};
   });
  },
  async file(revisionId,auth) {
   const [row]=await query(`SELECT r.file_id::text AS file_id,r.status,d.status AS document_status FROM quality.document_revisions r JOIN quality.documents d ON d.id=r.document_id WHERE r.id=CAST(:id AS bigint)`,{id:recordId(revisionId)});
   if(!row?.file_id || (!isEditor(auth) && (row.status!=='released' || row.document_status!=='active'))) throw new HttpError(404,'NOT_FOUND');
   return files.read(row.file_id);
  },
  async create(context,body) {
   const input=documentCreateInput(body);
   return runCommand(transaction,context,{name:'quality.documents.create',parts:{body:input},conflicts},async t=>{
    const customerId=await links(t,input);
    const [{id}]=await write(`INSERT INTO quality.documents(created_by,updated_by,code,title,category,issuer,customer_id,part_revision_id,review_months,notes)
     VALUES(:actorId,:actorId,:code,:title,:category,:issuer,CAST(:customerId AS bigint),CAST(:partRevisionId AS bigint),CAST(:reviewMonths AS integer),:notes) RETURNING id::text AS id`,
     {...metaValues(input,customerId),actorId:context.actor.id},t);
    await addRevision(t,context,id,input);
    await audit(t,context,'created',id,{after:{...metaAudit(input,customerId),revision:input.revision,file_id:input.fileId,location:input.location}});
    return result(t,id,201);
   });
  },
  async update(context,id,body) {
   const targetId=recordId(id), input=documentUpdateInput(body);
   return runCommand(transaction,context,{name:'quality.documents.update',parts:{id:targetId,body:input},conflicts},async t=>{
    const row=await locked(t,targetId,input.version), customerId=await links(t,input,row.customer_id);
    await bump(t,targetId,context,`code=:code,title=:title,category=:category,issuer=:issuer,customer_id=CAST(:customerId AS bigint),part_revision_id=CAST(:partRevisionId AS bigint),
     review_months=CAST(:reviewMonths AS integer),notes=:notes,`,metaValues(input,customerId));
    const {id:_id,status:_status,version:_version,...before}=row;
    await audit(t,context,'updated',targetId,{before,after:metaAudit(input,customerId)});
    return result(t,targetId);
   });
  },
  async revise(context,id,body) {
   const targetId=recordId(id), input=documentRevisionInput(body);
   return runCommand(transaction,context,{name:'quality.documents.revise',parts:{id:targetId,body:input},conflicts},async t=>{
    await locked(t,targetId,input.version);
    await addRevision(t,context,targetId,input);
    await bump(t,targetId,context);
    await audit(t,context,'revision-added',targetId,{after:{revision:input.revision,change_note:input.changeNote,file_id:input.fileId,location:input.location}});
    return result(t,targetId);
   });
  },
  // Onay: revizyon geçerli olur, önceki geçersiz; belge o gün gözden geçirilmiş sayılır.
  async release(context,id,body) {
   const targetId=recordId(id), input=documentDecisionInput(body,{required:false});
   return runCommand(transaction,context,{name:'quality.documents.release',parts:{id:targetId,body:input}},async t=>{
    await locked(t,targetId,input.version);
    const row=await deciding(t,targetId,input.revisionId,context.actor.id);
    const [old]=await write(`UPDATE quality.document_revisions SET status='obsolete',obsoleted_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE document_id=CAST(:id AS bigint) AND status='released' RETURNING revision`,{id:targetId,actorId:context.actor.id},t);
    await write(`UPDATE quality.document_revisions SET status='released',decided_at=now(),decided_by=:actorId,decision_note=:note,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:revisionId AS bigint) RETURNING id`,{revisionId:row.id,actorId:context.actor.id,note:input.note},t);
    await bump(t,targetId,context,`last_reviewed_on=${TODAY},last_reviewed_by=:actorId,`);
    await audit(t,context,'released',targetId,{before:{revision:old?.revision??null},after:{revision:row.revision,note:input.note}});
    return result(t,targetId);
   });
  },
  async reject(context,id,body) {
   const targetId=recordId(id), input=documentDecisionInput(body,{required:true});
   return runCommand(transaction,context,{name:'quality.documents.reject',parts:{id:targetId,body:input}},async t=>{
    await locked(t,targetId,input.version);
    const row=await deciding(t,targetId,input.revisionId,context.actor.id);
    await write(`UPDATE quality.document_revisions SET status='rejected',decided_at=now(),decided_by=:actorId,decision_note=:note,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:revisionId AS bigint) RETURNING id`,{revisionId:row.id,actorId:context.actor.id,note:input.note},t);
    await bump(t,targetId,context);
    await audit(t,context,'rejected',targetId,{after:{revision:row.revision,note:input.note}});
    return result(t,targetId);
   });
  },
  // Gözden geçirildi, değişiklik gerekmiyor: süre bugünden yeniden başlar.
  async review(context,id,body) {
   const targetId=recordId(id);plainBody(body,['version','note']);
   const input={version:versionValue(body.version),note:note(body.note,500,'INVALID_DECISION_NOTE')};
   return runCommand(transaction,context,{name:'quality.documents.review',parts:{id:targetId,body:input}},async t=>{
    await locked(t,targetId,input.version);
    const [current]=await query(`SELECT revision FROM quality.document_revisions WHERE document_id=CAST(:id AS bigint) AND status='released'`,{id:targetId},t);
    if(!current) throw new HttpError(409,'DOCUMENT_NOT_RELEASED');
    await bump(t,targetId,context,`last_reviewed_on=${TODAY},last_reviewed_by=:actorId,`);
    await audit(t,context,'reviewed',targetId,{after:{revision:current.revision,note:input.note}});
    return result(t,targetId);
   });
  },
  async obsolete(context,id,body) {
   const targetId=recordId(id);plainBody(body,['version','reason']);
   const input={version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_OBSOLETE_REASON',{multiline:true})};
   return runCommand(transaction,context,{name:'quality.documents.obsolete',parts:{id:targetId,body:input}},async t=>{
    await locked(t,targetId,input.version);
    const [pending]=await query(`SELECT id FROM quality.document_revisions WHERE document_id=CAST(:id AS bigint) AND status='pending'`,{id:targetId},t);
    if(pending) throw new HttpError(409,'DOCUMENT_REVISION_PENDING');
    await bump(t,targetId,context,`status='obsolete',obsoleted_at=now(),obsoleted_by=:actorId,obsolete_reason=:reason,`,{reason:input.reason});
    await audit(t,context,'obsoleted',targetId,{before:{status:'active'},after:{status:'obsolete',reason:input.reason}});
    return result(t,targetId);
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / doküman yönetimi (K-130; AS9100 7.5). Dosya içeriği files modülünün deposundadır (public index). linked: müşteri, parça revizyonu
 * ve iş emri ekranlarının ortak ucu. Belge türleri yalnız burada denetlenir (veritabanında sabit liste yok). Her komut Idempotency-Key + sürüm + audit ile tek transaction'dadır.
 */
