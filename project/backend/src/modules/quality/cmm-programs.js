// CMM programları (K-119): parça revizyonunun CMM ölçüm programı kaydı. Onay yok; aynı adla yeni revizyon eskisini geçersiz yapar.
// Dosya yüklenmez, yeri yazılır (yükleme Q08 kararından sonra). Geçerli programı olmayan revizyonda "CMM" adlı kontrol adımı atölyede başlatılmaz.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';

export const CMM_PROGRAM_STATUSES=Object.freeze(['active','obsolete']);
// Atölye ve takip tablosu: adı "CMM" içeren işlem türü CMM ölçüm adımıdır (K-119; takip tablosuyla aynı kural).
export const isCmmStepName=name=>/cmm/i.test(name??'');

const textNull=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
const detailFields=body=>({software:optionalText(body.software,60,'INVALID_SOFTWARE'),location:requiredText(body.location,300,'INVALID_PROGRAM_LOCATION'),
 programmerStaffId:bodyId(body.programmer_staff_id,'INVALID_PROGRAMMER'),notes:textNull(body.notes,1000,'INVALID_PROGRAM_NOTES')});
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function createInput(body) {
 plainBody(body,['part_revision_id','program_name','program_revision','software','location','programmer_staff_id','notes']);
 return {partRevisionId:bodyId(body.part_revision_id,'INVALID_PART_REVISION'),programName:requiredText(body.program_name,120,'INVALID_PROGRAM_NAME'),
  programRevision:requiredText(body.program_revision,30,'INVALID_PROGRAM_REVISION'),...detailFields(body)};
}
export function updateInput(body) {
 plainBody(body,['version','software','location','programmer_staff_id','notes']);
 return {version:versionValue(body.version),...detailFields(body)};
}
export function obsoleteInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_OBSOLETE_REASON',{multiline:true})};
}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','part_revision_id','limit','offset']);
 if(query.status!==undefined && !['active','obsolete','all'].includes(query.status)) throw bad('INVALID_FILTER');
 const revision=query.part_revision_id===undefined||query.part_revision_id===''?null:bodyId(query.part_revision_id,'INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'active',partRevisionId:revision,...paging(query)};
}

const COLUMNS=`g.id::text AS id,g.program_name,g.program_revision,g.software,g.location,g.notes,g.status,g.version,g.created_at,g.updated_at,g.obsoleted_at,g.obsolete_reason,
 g.superseded_by_id::text AS superseded_by_id,sg.program_revision AS superseded_by_revision,g.programmer_staff_id::text AS programmer_id,st.full_name AS programmer_name,
 cu.full_name AS created_by_name,ou.full_name AS obsoleted_by_name,
 r.id::text AS part_revision_id,r.revision,p.id::text AS part_id,p.part_no,p.name AS part_name,c.code AS customer_code`;
const FROM=`quality.cmm_programs g JOIN production.part_revisions r ON r.id=g.part_revision_id JOIN production.parts p ON p.id=r.part_id JOIN sales.customers c ON c.id=p.customer_id
 JOIN system.staff st ON st.id=g.programmer_staff_id LEFT JOIN system.users cu ON cu.id=g.created_by LEFT JOIN system.users ou ON ou.id=g.obsoleted_by
 LEFT JOIN quality.cmm_programs sg ON sg.id=g.superseded_by_id`;
const present=row=>({id:row.id,program_name:row.program_name,program_revision:row.program_revision,software:row.software??null,location:row.location,notes:row.notes??null,
 status:row.status,version:row.version,programmer:{id:row.programmer_id,name:row.programmer_name},
 part_revision:{id:row.part_revision_id,revision:row.revision??null,part:{id:row.part_id,part_no:row.part_no,name:row.part_name??null},customer_code:row.customer_code},
 created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
 obsolete:row.obsoleted_at?{at:iso(row.obsoleted_at),by:row.obsoleted_by_name??null,reason:row.obsolete_reason,
  superseded_by:row.superseded_by_id?{id:row.superseded_by_id,program_revision:row.superseded_by_revision}:null}:null});

export function createCmmPrograms(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.cmm_programs',actorId:context.actor.id,requestId:context.requestId,...entry});
 const detail=async(t,id)=>{const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE g.id=CAST(:id AS bigint)`,{id},t);return row?present(row):null;};
 const result=async(t,id,status=200)=>({status,body:{item:await detail(t,id)}});
 async function activeStaff(t,id) {
  const [staff]=await query(`SELECT id::text AS id FROM system.staff WHERE id=CAST(:id AS bigint) AND active`,{id},t);
  if(!staff) throw new HttpError(422,'PROGRAMMER_NOT_ACTIVE');
 }
 async function locked(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,status,version,program_name,program_revision,software,location,programmer_staff_id::text AS programmer_id,notes,
   part_revision_id::text AS part_revision_id FROM quality.cmm_programs WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!=='active') throw new HttpError(409,'PROGRAM_OBSOLETE');
  return row;
 }
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status!=='all'){where.push('g.status=:status');values.status=filter.status;}
   if(filter.partRevisionId){where.push('g.part_revision_id=CAST(:rev AS bigint)');values.rev=filter.partRevisionId;}
   if(filter.q){where.push(`(g.program_name ILIKE :q ESCAPE '\\' OR p.part_no ILIKE :q ESCAPE '\\' OR p.name ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\'
    OR g.location ILIKE :q ESCAPE '\\' OR st.full_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY p.part_no,COALESCE(r.revision,''),lower(g.program_name),g.status,g.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  // Program kaydı için seçenekler: etkin parçaların revizyonları (arama) ve programı yazabilecek etkin personel.
  async options(raw={}) {
   onlyQuery(raw,['q']);
   const q=searchText(raw.q), where=['p.active'], values={};
   if(q){where.push(`(p.part_no ILIKE :q ESCAPE '\\' OR p.name ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR r.revision ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   return transaction(async t=>{
    const revisions=await query(`SELECT r.id::text AS id,r.revision,p.part_no,p.name AS part_name,c.code AS customer_code,
      (SELECT count(*)::int FROM quality.cmm_programs g WHERE g.part_revision_id=r.id AND g.status='active') AS active_programs
     FROM production.part_revisions r JOIN production.parts p ON p.id=r.part_id JOIN sales.customers c ON c.id=p.customer_id
     WHERE ${where.join(' AND ')} ORDER BY p.part_no,COALESCE(r.revision,''),r.id LIMIT 50`,values,t);
    const staff=await query(`SELECT s.id::text AS id,s.full_name,jt.name AS job_title FROM system.staff s JOIN system.job_titles jt ON jt.id=s.job_title_id
     WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`,{},t);
    return {part_revisions:revisions.map(x=>({id:x.id,revision:x.revision??null,part_no:x.part_no,part_name:x.part_name??null,customer_code:x.customer_code,active_programs:x.active_programs})),staff};
   });
  },
  // Kayıt: hemen geçerli. Aynı revizyonda aynı adla geçerli program varsa o geçersiz olur ve yenisine bağlanır.
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.cmm-programs.create',parts:{body:input},
    conflicts:{cmm_programs_revision_unique:'PROGRAM_REVISION_EXISTS',cmm_programs_active_unique:'VERSION_CONFLICT'}},async t=>{
    const [revision]=await write(`SELECT r.id::text AS id FROM production.part_revisions r JOIN production.parts p ON p.id=r.part_id
     WHERE r.id=CAST(:id AS bigint) AND p.active FOR SHARE OF r`,{id:input.partRevisionId},t);
    if(!revision) throw new HttpError(422,'PART_REVISION_NOT_FOUND');
    await activeStaff(t,input.programmerStaffId);
    const [same]=await query(`SELECT id FROM quality.cmm_programs WHERE part_revision_id=CAST(:rev AS bigint) AND lower(program_name)=lower(:name) AND lower(program_revision)=lower(:pr)`,
     {rev:revision.id,name:input.programName,pr:input.programRevision},t);
    if(same) throw new HttpError(409,'PROGRAM_REVISION_EXISTS');
    const [previous]=await write(`SELECT id::text AS id,program_revision,version FROM quality.cmm_programs WHERE part_revision_id=CAST(:rev AS bigint) AND lower(program_name)=lower(:name)
     AND status='active' FOR UPDATE`,{rev:revision.id,name:input.programName},t);
    const values={actorId:context.actor.id,rev:revision.id,name:input.programName,pr:input.programRevision,software:input.software,location:input.location,
     staff:input.programmerStaffId,notes:input.notes};
    // Eski program önce geçersiz olur (tek geçerli program indeksi), sonra yenisine bağlanır.
    if(previous) await write(`UPDATE quality.cmm_programs SET status='obsolete',obsoleted_at=now(),obsoleted_by=:actorId,obsolete_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:previous.id,actorId:context.actor.id,reason:`Yeni revizyon ${input.programRevision} kaydedildi.`},t);
    const [{id}]=await write(`INSERT INTO quality.cmm_programs(created_by,updated_by,part_revision_id,program_name,program_revision,software,location,programmer_staff_id,notes)
     VALUES(:actorId,:actorId,CAST(:rev AS bigint),:name,:pr,:software,:location,CAST(:staff AS bigint),:notes) RETURNING id::text AS id`,values,t);
    if(previous) {
     await write(`UPDATE quality.cmm_programs SET superseded_by_id=CAST(:id AS bigint) WHERE id=CAST(:old AS bigint) RETURNING id`,{id,old:previous.id},t);
     await audit(t,context,{action:'quality.cmm-program.superseded',entityId:previous.id,before:{status:'active',program_revision:previous.program_revision},
      after:{status:'obsolete',superseded_by:id,program_revision:input.programRevision}});
    }
    await audit(t,context,{action:'quality.cmm-program.created',entityId:id,after:{part_revision_id:revision.id,program_name:input.programName,program_revision:input.programRevision,
     software:input.software,location:input.location,programmer_staff_id:input.programmerStaffId,notes:input.notes,replaced:previous?.id??null}});
    return result(t,id,201);
   });
  },
  // Düzeltme: yazılım, yer, yazan, not (ad ve revizyon değişmez; yeni revizyon yeni kayıttır).
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.cmm-programs.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(input.programmerStaffId!==row.programmer_id) await activeStaff(t,input.programmerStaffId);
    await write(`UPDATE quality.cmm_programs SET software=:software,location=:location,programmer_staff_id=CAST(:staff AS bigint),notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,software:input.software,location:input.location,staff:input.programmerStaffId,notes:input.notes,actorId:context.actor.id},t);
    await audit(t,context,{action:'quality.cmm-program.updated',entityId:targetId,before:{software:row.software,location:row.location,programmer_staff_id:row.programmer_id,notes:row.notes},
     after:{program_name:row.program_name,program_revision:row.program_revision,software:input.software,location:input.location,programmer_staff_id:input.programmerStaffId,notes:input.notes}});
    return result(t,targetId);
   });
  },
  // Elle geçersiz yapma (gerekçeli).
  async obsolete(context,id,body) {
   const targetId=recordId(id), input=obsoleteInput(body);
   return runCommand(transaction,context,{name:'quality.cmm-programs.obsolete',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    await write(`UPDATE quality.cmm_programs SET status='obsolete',obsoleted_at=now(),obsoleted_by=:actorId,obsolete_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id,reason:input.reason},t);
    await audit(t,context,{action:'quality.cmm-program.obsoleted',entityId:targetId,before:{status:'active'},after:{program_name:row.program_name,program_revision:row.program_revision,status:'obsolete',reason:input.reason}});
    return result(t,targetId);
   });
  },
 });
}

// production modülü için (çağıranın transaction'ında): iş emrinin parça revizyonunda geçerli CMM programı yoksa 409 CMM_PROGRAM_MISSING.
// Program satırı paylaşımlı kilitlenir: başlatma sırasında aynı program geçersiz yapılamaz.
export function createCmmProgramGuard() {
 return Object.freeze({
  async assertProgramForWorkOrder(workOrderId,t) {
   requireTransaction(t);
   const rows=await t.sequelize.query(`SELECT g.id FROM production.work_orders w JOIN quality.cmm_programs g ON g.part_revision_id=w.part_revision_id
    WHERE w.id=CAST(:id AS bigint) AND g.status='active' LIMIT 1 FOR SHARE OF g`,{replacements:{id:workOrderId},transaction:t,type:QueryTypes.SELECT});
   if(!rows.length) throw new HttpError(409,'CMM_PROGRAM_MISSING');
  },
  // Takip tablosu: iş emri başına geçerli programlar (ad + revizyon).
  async programsForWorkOrders(ids,t) {
   if(!ids.length) return [];
   return t.sequelize.query(`SELECT w.id::text AS work_order_id,g.program_name,g.program_revision,g.created_at FROM production.work_orders w
    JOIN quality.cmm_programs g ON g.part_revision_id=w.part_revision_id WHERE w.id IN (:ids) AND g.status='active' ORDER BY lower(g.program_name)`,
    {replacements:{ids},transaction:t,type:QueryTypes.SELECT});
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / CMM programı doğrulama + veri erişimi + komutlar (K-119). Program parça revizyonuna bağlıdır; ad + revizyon tekildir,
 * aynı adla tek geçerli program olur (yeni revizyon eskisini geçersiz yapar ve superseded_by_id ile bağlar). Onay adımı yoktur. Dosya yüklenmez,
 * yeri yazılır. createCmmProgramGuard: atölyede adı "CMM" içeren kontrol adımı başlatılırken geçerli program aranır; takip tablosu "CMM programlama"
 * hücresi buradan doldurulur. Her komut Idempotency-Key + sürüm kilidi + audit ile tek transaction'dadır.
 */
