// Risk ve fırsat kaydı (K-124; AS9100 6.1): olasılık × etki (1–25), önlem sonrası puan, seviyeye göre gözden geçirme aralığı, önlemler (sorumlu + son tarih),
// önlemden DÖF. Tablolar: quality.risks, quality.risk_reviews (değiştirilemez geçmiş), quality.risk_actions. DÖF kapanınca önlem burada (closeRiskActionByCapa) tamamlanır.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { dayValue } from './audits.js';

export const RISK_KINDS=Object.freeze(['risk','opportunity']);
export const RISK_CATEGORIES=Object.freeze(['supplier','equipment','personnel','customer','quality','safety','finance','other']);
export const RISK_STATUSES=Object.freeze(['active','closed']);
export const RISK_LEVELS=Object.freeze(['high','medium','low']);
// Seviye: puan ≥ 15 yüksek, 8–14 orta, altı düşük. Gözden geçirme aralığı (ay): yüksek 3, orta 6, düşük 12.
export const HIGH_FROM=15, MEDIUM_FROM=8;
export const REVIEW_MONTHS=Object.freeze({high:3,medium:6,low:12});
export const MAX_ACTIONS=100;
export const riskLevel=score=>score>=HIGH_FROM?'high':score>=MEDIUM_FROM?'medium':'low';
// Geçerli puan: önlem sonrası puan varsa o, yoksa ilk puan.
export const effectiveScore=({likelihood,impact,residualLikelihood=null,residualImpact=null})=>residualLikelihood!==null?residualLikelihood*residualImpact:likelihood*impact;
// RSK-YYYY-NNNN.
export const formatRiskNumber=(year,value)=>`RSK-${year}-${String(value).padStart(4,'0')}`;

const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
const scoreValue=(value,code='INVALID_SCORE')=>{if(!Number.isInteger(value)||value<1||value>5) throw bad(code);return value;};
// Puanlar: olasılık ve etki zorunlu; önlem sonrası olasılık / etki ikisi birlikte ya da hiç.
function scoreFields(body) {
 const given=v=>v!==undefined&&v!==null;
 if(given(body.residual_likelihood)!==given(body.residual_impact)) throw bad('RESIDUAL_INCOMPLETE');
 return {likelihood:scoreValue(body.likelihood),impact:scoreValue(body.impact),
  residualLikelihood:given(body.residual_likelihood)?scoreValue(body.residual_likelihood):null,residualImpact:given(body.residual_impact)?scoreValue(body.residual_impact):null};
}
function infoFields(body) {
 if(!RISK_KINDS.includes(body.kind)) throw bad('INVALID_RISK_KIND');
 if(!RISK_CATEGORIES.includes(body.category)) throw bad('INVALID_RISK_CATEGORY');
 return {kind:body.kind,category:body.category,title:requiredText(body.title,200,'INVALID_RISK_TITLE'),description:longText(body.description,4000,'INVALID_RISK_DESCRIPTION'),
  ownerStaffId:bodyId(body.owner_staff_id,'INVALID_RISK_OWNER')};
}
const INFO_KEYS=['kind','category','title','description','owner_staff_id'], SCORE_KEYS=['likelihood','impact','residual_likelihood','residual_impact'];
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function createInput(body) {plainBody(body,[...INFO_KEYS,...SCORE_KEYS]);return {...infoFields(body),...scoreFields(body)};}
export function updateInput(body) {plainBody(body,['version',...INFO_KEYS]);return {version:versionValue(body.version),...infoFields(body)};}
export function reviewInput(body) {
 plainBody(body,['version','reviewed_on','note',...SCORE_KEYS]);
 return {version:versionValue(body.version),reviewedOn:dayValue(body.reviewed_on,'INVALID_REVIEWED_ON'),...scoreFields(body),
  note:requiredText(body.note,2000,'INVALID_REVIEW_NOTE',{multiline:true})};
}
const actionFields=body=>({description:requiredText(body.description,2000,'INVALID_ACTION_DESCRIPTION',{multiline:true}),
 ownerStaffId:bodyId(body.owner_staff_id,'INVALID_ACTION_OWNER'),dueDate:dayValue(body.due_date,'INVALID_DUE_DATE')});
export function actionInput(body) {plainBody(body,['version','description','owner_staff_id','due_date']);return {version:versionValue(body.version),...actionFields(body)};}
export function actionUpdateInput(body) {
 plainBody(body,['version','action_id','description','owner_staff_id','due_date']);
 return {version:versionValue(body.version),actionId:bodyId(body.action_id,'INVALID_ACTION'),...actionFields(body)};
}
export function actionCompleteInput(body) {
 plainBody(body,['version','action_id','note']);
 return {version:versionValue(body.version),actionId:bodyId(body.action_id,'INVALID_ACTION'),note:requiredText(body.note,1000,'INVALID_DONE_NOTE',{multiline:true})};
}
export function closeInput(body) {plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_CLOSE_REASON',{multiline:true})};}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','level','category','kind','attention','limit','offset']);
 if(query.status!==undefined && ![...RISK_STATUSES,'all'].includes(query.status)) throw bad('INVALID_FILTER');
 for(const [key,list] of [['level',RISK_LEVELS],['category',RISK_CATEGORIES],['kind',RISK_KINDS],['attention',['review_overdue','action_overdue']]])
  if(query[key]!==undefined && query[key]!=='' && !list.includes(query[key])) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'active',level:query.level||null,category:query.category||null,kind:query.kind||null,attention:query.attention||null,...paging(query)};
}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Geçerli puan ve seviye (SQL).
const SCORE=`COALESCE(r.residual_likelihood*r.residual_impact,r.likelihood*r.impact)`;
const LEVEL=`CASE WHEN ${SCORE}>=${HIGH_FROM} THEN 'high' WHEN ${SCORE}>=${MEDIUM_FROM} THEN 'medium' ELSE 'low' END`;
const COLUMNS=`r.id::text AS id,r.number,r.kind,r.category,r.title,r.description,r.likelihood,r.impact,r.residual_likelihood,r.residual_impact,
 r.review_due::text AS review_due,r.last_reviewed_on::text AS last_reviewed_on,r.status,r.version,r.closed_at,r.close_reason,r.created_at,r.updated_at,
 r.owner_staff_id::text AS owner_staff_id,st.full_name AS owner_name,cu.full_name AS created_by_name,clu.full_name AS closed_by_name,
 (r.status='active' AND r.review_due<${TODAY}) AS review_overdue,
 (SELECT count(*)::int FROM quality.risk_actions a WHERE a.risk_id=r.id) AS actions_total,
 (SELECT count(*)::int FROM quality.risk_actions a WHERE a.risk_id=r.id AND a.status='open') AS actions_open,
 (SELECT count(*)::int FROM quality.risk_actions a WHERE a.risk_id=r.id AND a.status='open' AND a.due_date<${TODAY}) AS actions_overdue`;
const FROM=`quality.risks r JOIN system.staff st ON st.id=r.owner_staff_id LEFT JOIN system.users cu ON cu.id=r.created_by LEFT JOIN system.users clu ON clu.id=r.closed_by`;
const scores=(l,i)=>({likelihood:l,impact:i,score:l*i,level:riskLevel(l*i)});
const present=row=>{
 const residual=row.residual_likelihood!==null&&row.residual_likelihood!==undefined?scores(row.residual_likelihood,row.residual_impact):null, initial=scores(row.likelihood,row.impact);
 return {id:row.id,number:row.number,kind:row.kind,category:row.category,title:row.title,description:row.description??null,status:row.status,version:row.version,
  owner:{staff_id:row.owner_staff_id,name:row.owner_name},initial,residual,level:(residual??initial).level,score:(residual??initial).score,
  review:{due:row.review_due,overdue:row.review_overdue===true,last_on:row.last_reviewed_on??null},
  actions_summary:{total:row.actions_total,open:row.actions_open,overdue:row.actions_overdue},
  closed:row.closed_at?{at:iso(row.closed_at),by:row.closed_by_name??null,reason:row.close_reason}:null,
  created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
};
const ACTION_COLUMNS=`a.id::text AS id,a.sequence,a.description,a.due_date::text AS due_date,a.status,(a.due_date<${TODAY}) AS overdue,
 a.owner_staff_id::text AS owner_staff_id,st.full_name AS owner_name,a.created_at,cu.full_name AS created_by_name,a.done_at,du.full_name AS done_by_name,a.done_note,
 c.id::text AS capa_id,c.number AS capa_number,c.status AS capa_status`;
const ACTION_FROM=`quality.risk_actions a JOIN system.staff st ON st.id=a.owner_staff_id LEFT JOIN system.users cu ON cu.id=a.created_by
 LEFT JOIN system.users du ON du.id=a.done_by LEFT JOIN quality.corrective_actions c ON c.risk_action_id=a.id AND c.status<>'cancelled'`;
const presentAction=row=>({id:row.id,sequence:row.sequence,description:row.description,due_date:row.due_date,status:row.status,overdue:row.status==='open'&&row.overdue===true,
 owner:{staff_id:row.owner_staff_id,name:row.owner_name},created_at:iso(row.created_at),created_by:row.created_by_name??null,
 done:row.done_at?{at:iso(row.done_at),by:row.done_by_name??null,note:row.done_note}:null,capa:row.capa_id?{id:row.capa_id,number:row.capa_number,status:row.capa_status}:null});

// Etkin kayıtların özeti (Risk ekranı üstü ve YGG rakamları; çağıranın transaction'ında).
export async function riskSummary(t) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT count(*)::int AS active,
   count(*) FILTER (WHERE r.kind='risk' AND ${LEVEL}='high')::int AS high,count(*) FILTER (WHERE r.kind='risk' AND ${LEVEL}='medium')::int AS medium,
   count(*) FILTER (WHERE r.kind='risk' AND ${LEVEL}='low')::int AS low,count(*) FILTER (WHERE r.kind='opportunity')::int AS opportunities,
   count(*) FILTER (WHERE r.review_due<${TODAY})::int AS review_overdue,
   (SELECT count(*)::int FROM quality.risk_actions a JOIN quality.risks x ON x.id=a.risk_id WHERE x.status='active' AND a.status='open') AS actions_open,
   (SELECT count(*)::int FROM quality.risk_actions a JOIN quality.risks x ON x.id=a.risk_id WHERE x.status='active' AND a.status='open' AND a.due_date<${TODAY}) AS actions_overdue
  FROM quality.risks r WHERE r.status='active'`,{transaction:t,type:QueryTypes.SELECT});
 return row;
}

export function createRisks(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.risks',actorId:context.actor.id,requestId:context.requestId,...entry});
 async function detail(t,id) {
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t);
  if(!row) return null;
  const reviews=await query(`SELECT v.id::text AS id,v.reviewed_on::text AS reviewed_on,v.likelihood,v.impact,v.residual_likelihood,v.residual_impact,v.note,
   v.next_review_due::text AS next_review_due,v.created_at,u.full_name AS created_by_name FROM quality.risk_reviews v LEFT JOIN system.users u ON u.id=v.created_by
   WHERE v.risk_id=CAST(:id AS bigint) ORDER BY v.id DESC`,{id},t);
  const actions=await query(`SELECT ${ACTION_COLUMNS} FROM ${ACTION_FROM} WHERE a.risk_id=CAST(:id AS bigint) ORDER BY a.sequence`,{id},t);
  return {...present(row),actions:actions.map(presentAction),
   reviews:reviews.map(v=>({id:v.id,reviewed_on:v.reviewed_on,initial:scores(v.likelihood,v.impact),residual:v.residual_likelihood!==null?scores(v.residual_likelihood,v.residual_impact):null,
    note:v.note,next_review_due:v.next_review_due,created_at:iso(v.created_at),created_by:v.created_by_name??null}))};
 }
 // Komut yanıtı kısa (idempotency kaydı 64 KB): ekran ayrıntıyı GET ile okur.
 const result=async(t,id,status=200)=>{
  const [row]=await query(`SELECT id::text AS id,number,status,version,review_due::text AS review_due FROM quality.risks WHERE id=CAST(:id AS bigint)`,{id},t);
  return {status,body:{item:row}};
 };
 async function locked(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,number,status,version,kind,category,title,description,owner_staff_id::text AS owner_staff_id,likelihood,impact,
   residual_likelihood,residual_impact,review_due::text AS review_due FROM quality.risks WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!=='active') throw new HttpError(409,'RISK_CLOSED');
  return row;
 }
 const bump=(t,id,actorId,set='',values={})=>write(`UPDATE quality.risks SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId,...values},t);
 async function activeStaff(t,id,code) {
  const [row]=await query(`SELECT id::text AS id FROM system.staff WHERE id=CAST(:id AS bigint) AND active`,{id},t);
  if(!row) throw new HttpError(422,code);
 }
 // Sonraki gözden geçirme günü: başlangıç günü + seviyenin aralığı.
 async function nextReview(t,base,input) {
  const months=REVIEW_MONTHS[riskLevel(effectiveScore(input))];
  const [{day}]=await query(`SELECT (CAST(:base AS date)+make_interval(months=>CAST(:months AS int)))::date::text AS day`,{base,months},t);
  return day;
 }
 async function action(t,riskId,actionId) {
  const [row]=await write(`SELECT a.id::text AS id,a.sequence,a.description,a.owner_staff_id::text AS owner_staff_id,a.due_date::text AS due_date,a.status
   FROM quality.risk_actions a WHERE a.id=CAST(:actionId AS bigint) AND a.risk_id=CAST(:riskId AS bigint) FOR UPDATE`,{actionId,riskId},t);
  if(!row) throw new HttpError(422,'INVALID_ACTION');
  const [capa]=await query(`SELECT number,status FROM quality.corrective_actions WHERE risk_action_id=CAST(:id AS bigint) AND status<>'cancelled'`,{id:row.id},t);
  return {...row,capa:capa??null};
 }
 const scoreAudit=input=>({likelihood:input.likelihood,impact:input.impact,residual_likelihood:input.residualLikelihood,residual_impact:input.residualImpact});
 const infoAudit=input=>({kind:input.kind,category:input.category,title:input.title,description:input.description,owner_staff_id:input.ownerStaffId});
 const actionAudit=input=>({description:input.description,owner_staff_id:input.ownerStaffId,due_date:input.dueDate});
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status!=='all'){where.push('r.status=:status');values.status=filter.status;}
   if(filter.level){where.push(`${LEVEL}=:level`);values.level=filter.level;}
   if(filter.category){where.push('r.category=:category');values.category=filter.category;}
   if(filter.kind){where.push('r.kind=:kind');values.kind=filter.kind;}
   if(filter.attention==='review_overdue') where.push(`r.status='active' AND r.review_due<${TODAY}`);
   if(filter.attention==='action_overdue') where.push(`EXISTS (SELECT 1 FROM quality.risk_actions a WHERE a.risk_id=r.id AND a.status='open' AND a.due_date<${TODAY})`);
   if(filter.q){where.push(`(r.number ILIKE :q ESCAPE '\\' OR r.title ILIKE :q ESCAPE '\\' OR r.description ILIKE :q ESCAPE '\\' OR st.full_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (r.status='active') DESC,${SCORE} DESC,r.review_due,r.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  summary:()=>transaction(async t=>({summary:await riskSummary(t)})),
  async staff() {
   const items=await transaction(t=>query(`SELECT s.id::text AS id,s.full_name,jt.name AS job_title FROM system.staff s LEFT JOIN system.job_titles jt ON jt.id=s.job_title_id
    WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`,{},t));
   return {items};
  },
  // Yeni kayıt: ilk gözden geçirme günü bugün + seviyenin aralığı.
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.risks.create',parts:{body:input}},async t=>{
    await activeStaff(t,input.ownerStaffId,'RISK_OWNER_NOT_ACTIVE');
    const [{year,today}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year,${TODAY}::text AS today`,{},t);
    const due=await nextReview(t,today,input);
    const number=formatRiskNumber(year,await nextNumber(t,{kind:'quality.risk',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO quality.risks(created_by,updated_by,number,kind,category,title,description,owner_staff_id,likelihood,impact,residual_likelihood,residual_impact,review_due)
     VALUES(:actorId,:actorId,:number,:kind,:category,:title,:description,CAST(:owner AS bigint),:l,:i,:rl,:ri,CAST(:due AS date)) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,kind:input.kind,category:input.category,title:input.title,description:input.description,owner:input.ownerStaffId,
      l:input.likelihood,i:input.impact,rl:input.residualLikelihood,ri:input.residualImpact,due},t);
    await audit(t,context,{action:'quality.risk.created',entityId:id,after:{number,...infoAudit(input),...scoreAudit(input),review_due:due}});
    return result(t,id,201);
   });
  },
  // Bilgi düzeltme (puanlar gözden geçirmeyle değişir).
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.risks.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(input.ownerStaffId!==row.owner_staff_id) await activeStaff(t,input.ownerStaffId,'RISK_OWNER_NOT_ACTIVE');
    await bump(t,targetId,context.actor.id,`kind=:kind,category=:category,title=:title,description=:description,owner_staff_id=CAST(:owner AS bigint),`,
     {kind:input.kind,category:input.category,title:input.title,description:input.description,owner:input.ownerStaffId});
    await audit(t,context,{action:'quality.risk.updated',entityId:targetId,
     before:{kind:row.kind,category:row.category,title:row.title,description:row.description,owner_staff_id:row.owner_staff_id},after:{number:row.number,...infoAudit(input)}});
    return result(t,targetId);
   });
  },
  // Gözden geçirme: gün bugünden ileri olamaz; puanlar yenilenir, geçmişe yazılır, sonraki gün = gözden geçirme günü + seviyenin aralığı.
  async review(context,id,body) {
   const targetId=recordId(id), input=reviewInput(body);
   return runCommand(transaction,context,{name:'quality.risks.review',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const [{future}]=await query(`SELECT CAST(:on AS date)>${TODAY} AS future`,{on:input.reviewedOn},t);
    if(future) throw new HttpError(422,'REVIEWED_IN_FUTURE');
    const due=await nextReview(t,input.reviewedOn,input);
    await write(`INSERT INTO quality.risk_reviews(created_by,risk_id,reviewed_on,likelihood,impact,residual_likelihood,residual_impact,note,next_review_due)
     VALUES(:actorId,CAST(:id AS bigint),CAST(:on AS date),:l,:i,:rl,:ri,:note,CAST(:due AS date)) RETURNING id`,
     {actorId:context.actor.id,id:targetId,on:input.reviewedOn,l:input.likelihood,i:input.impact,rl:input.residualLikelihood,ri:input.residualImpact,note:input.note,due},t);
    await bump(t,targetId,context.actor.id,`likelihood=:l,impact=:i,residual_likelihood=:rl,residual_impact=:ri,last_reviewed_on=CAST(:on AS date),review_due=CAST(:due AS date),`,
     {l:input.likelihood,i:input.impact,rl:input.residualLikelihood,ri:input.residualImpact,on:input.reviewedOn,due});
    await audit(t,context,{action:'quality.risk.reviewed',entityId:targetId,
     before:{likelihood:row.likelihood,impact:row.impact,residual_likelihood:row.residual_likelihood,residual_impact:row.residual_impact,review_due:row.review_due},
     after:{number:row.number,reviewed_on:input.reviewedOn,...scoreAudit(input),note:input.note,review_due:due}});
    return result(t,targetId);
   });
  },
  async addAction(context,id,body) {
   const targetId=recordId(id), input=actionInput(body);
   return runCommand(transaction,context,{name:'quality.risks.add-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    await activeStaff(t,input.ownerStaffId,'ACTION_OWNER_NOT_ACTIVE');
    const [{next}]=await query(`SELECT COALESCE(max(sequence),0)+1 AS next FROM quality.risk_actions WHERE risk_id=CAST(:id AS bigint)`,{id:targetId},t);
    if(next>MAX_ACTIONS) throw new HttpError(422,'TOO_MANY_ACTIONS');
    const [{id:actionId}]=await write(`INSERT INTO quality.risk_actions(created_by,updated_by,risk_id,sequence,description,owner_staff_id,due_date)
     VALUES(:actorId,:actorId,CAST(:id AS bigint),:next,:description,CAST(:owner AS bigint),CAST(:due AS date)) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,next,description:input.description,owner:input.ownerStaffId,due:input.dueDate},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.risk.action-added',entityId:targetId,after:{number:row.number,action_id:actionId,sequence:next,...actionAudit(input)}});
    return result(t,targetId,201);
   });
  },
  async updateAction(context,id,body) {
   const targetId=recordId(id), input=actionUpdateInput(body);
   return runCommand(transaction,context,{name:'quality.risks.update-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const current=await action(t,targetId,input.actionId);
    if(current.status!=='open') throw new HttpError(409,'ACTION_DONE');
    if(current.capa) throw new HttpError(409,'ACTION_HAS_CAPA');
    if(input.ownerStaffId!==current.owner_staff_id) await activeStaff(t,input.ownerStaffId,'ACTION_OWNER_NOT_ACTIVE');
    await write(`UPDATE quality.risk_actions SET description=:description,owner_staff_id=CAST(:owner AS bigint),due_date=CAST(:due AS date),updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:aid AS bigint) RETURNING id`,{description:input.description,owner:input.ownerStaffId,due:input.dueDate,actorId:context.actor.id,aid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.risk.action-updated',entityId:targetId,
     before:{action_id:current.id,description:current.description,owner_staff_id:current.owner_staff_id,due_date:current.due_date},
     after:{number:row.number,action_id:current.id,sequence:current.sequence,...actionAudit(input)}});
    return result(t,targetId);
   });
  },
  async completeAction(context,id,body) {
   const targetId=recordId(id), input=actionCompleteInput(body);
   return runCommand(transaction,context,{name:'quality.risks.complete-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const current=await action(t,targetId,input.actionId);
    if(current.status!=='open') throw new HttpError(409,'ACTION_DONE');
    if(current.capa) throw new HttpError(409,'ACTION_HAS_CAPA');
    await write(`UPDATE quality.risk_actions SET status='done',done_at=now(),done_by=:actorId,done_note=:note,updated_at=now(),updated_by=:actorId WHERE id=CAST(:aid AS bigint) RETURNING id`,
     {actorId:context.actor.id,note:input.note,aid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.risk.action-completed',entityId:targetId,before:{action_id:current.id,status:'open'},
     after:{number:row.number,action_id:current.id,sequence:current.sequence,status:'done',done_note:input.note}});
    return result(t,targetId);
   });
  },
  // Kapanış (risk artık yok / fırsat değerlendirildi): gerekçe zorunlu, bütün önlemler tamamlanmış olmalı.
  async close(context,id,body) {
   const targetId=recordId(id), input=closeInput(body);
   return runCommand(transaction,context,{name:'quality.risks.close',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const [{open}]=await query(`SELECT count(*)::int AS open FROM quality.risk_actions WHERE risk_id=CAST(:id AS bigint) AND status='open'`,{id:targetId},t);
    if(open) throw new HttpError(422,'ACTIONS_OPEN');
    await bump(t,targetId,context.actor.id,`status='closed',closed_at=now(),closed_by=:actorId,close_reason=:reason,`,{reason:input.reason});
    await audit(t,context,{action:'quality.risk.closed',entityId:targetId,before:{status:'active'},after:{number:row.number,status:'closed',close_reason:input.reason}});
    return result(t,targetId);
   });
  },
 });
}

// corrective-actions.js için (çağıranın transaction'ında). DÖF açılırken önlem: açık, kaydı etkin; paylaşımlı kilit.
export async function riskActionForCapa(t,actionId) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT a.id::text AS id,a.sequence,a.description,a.status,r.id::text AS risk_id,r.number AS risk_number,r.status AS risk_status
  FROM quality.risk_actions a JOIN quality.risks r ON r.id=a.risk_id WHERE a.id=CAST(:id AS bigint) FOR SHARE OF a,r`,
  {replacements:{id:actionId},transaction:t,type:QueryTypes.SELECT});
 if(!row) throw new HttpError(422,'ACTION_NOT_FOUND');
 if(row.status!=='open' || row.risk_status!=='active') throw new HttpError(409,'ACTION_DONE');
 return row;
}
// DÖF kapanınca önlemi tamamlanır ve kaydın sürümü artar (çağıranın transaction'ında). Tamamlanan önlem bilgisi döner (yoksa null).
export async function closeRiskActionByCapa(t,{actionId,capaNumber,actorId}) {
 requireTransaction(t);
 const select=(sql,replacements)=>t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});
 const [row]=await select(`SELECT a.id::text AS id,a.sequence,a.status,r.id::text AS risk_id,r.number FROM quality.risk_actions a JOIN quality.risks r ON r.id=a.risk_id
  WHERE a.id=CAST(:id AS bigint) FOR UPDATE OF a,r`,{id:actionId});
 if(!row || row.status!=='open') return null;
 const note=`DÖF ${capaNumber} kapandı.`;
 await select(`UPDATE quality.risk_actions SET status='done',done_at=now(),done_by=:actorId,done_note=:note,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id:row.id,actorId,note});
 await select(`UPDATE quality.risks SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.risk_id,actorId});
 return {riskId:row.risk_id,riskNumber:row.number,actionId:row.id,sequence:row.sequence,note};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / risk ve fırsat kaydı doğrulama + veri erişimi + komutlar (K-124). Puan = olasılık × etki (1–25); ≥ 15 yüksek, 8–14 orta, altı
 * düşük. Önlem sonrası puan isteğe bağlı; varsa seviye ve gözden geçirme aralığı ondan hesaplanır (yüksek 3, orta 6, düşük 12 ay). Gözden geçirme puanları
 * yeniler, değiştirilemez geçmişe yazar ve sonraki günü kurar; günü geçen kayıt "gözden geçirme gecikti" görünür. Önlemler (sorumlu personel + son tarih)
 * notla ya da DÖF kapanınca tamamlanır; kayıt gerekçeyle ve bütün önlemler tamamken kapanır. Kaynak listesi RISK_CATEGORIES. Komut yanıtı kısadır.
 * Her komut Idempotency-Key + sürüm kilidi + audit ile tek transaction'dadır.
 */
