// Yönetim gözden geçirmesi (YGG, K-123; AS9100 9.3): plan → yapıldı (dönem rakamları dondurulur, yorum ve kararlar) → kapandı; planlıyken iptal.
// Tablolar: quality.management_reviews (başlık), quality.management_review_participants (katılımcı personel), quality.management_review_actions (kararlar).
// Karardan DÖF corrective-actions.js'te açılır; DÖF kapanınca karar burada (closeActionByCapa) tamamlanır.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { dayValue } from './audits.js';
import { riskSummary } from './risks.js';
import { documentSummary } from './documents.js';
import { objectiveSummary } from './objectives.js';
import { complaintSummary } from './complaints.js';

export const REVIEW_STATUSES=Object.freeze(['planned','held','closed','cancelled']);
// Karar türü (AS9100 9.3.3 çıktıları): iyileştirme fırsatı, sistemde değişiklik, kaynak ihtiyacı, diğer.
export const ACTION_KINDS=Object.freeze(['improvement','change','resource','other']);
// Yorum başlıkları (AS9100 9.3.2 girdileri). Rakamı sistemden gelenler: previous_actions, nonconformities, audits, suppliers, delivery, risks (K-124 özeti).
export const COMMENT_KEYS=Object.freeze(['previous_actions','context_changes','customer_satisfaction','quality_objectives','process_performance','nonconformities',
 'monitoring','audits','suppliers','delivery','resources','risks','improvement']);
export const MAX_ACTIONS=200, MAX_PARTICIPANTS=50, MAX_COMMENT=4000, PREVIOUS_ITEMS=50;
// YGG-YYYY-NNNN.
export const formatReviewNumber=(year,value)=>`YGG-${year}-${String(value).padStart(4,'0')}`;

const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
// Katılımcılar: 1–50 tekil personel kimliği.
export function participantIds(value) {
 if(!Array.isArray(value) || !value.length) throw bad('PARTICIPANTS_REQUIRED');
 if(value.length>MAX_PARTICIPANTS) throw bad('TOO_MANY_PARTICIPANTS');
 const ids=value.map(v=>bodyId(v,'INVALID_PARTICIPANT'));
 if(new Set(ids).size!==ids.length) throw bad('DUPLICATE_PARTICIPANT');
 return ids;
}
// Dönem: başlangıç ≤ bitiş, en çok 3 yıl (1096 gün).
function periodFields(body) {
 const from=dayValue(body.period_from,'INVALID_PERIOD'), to=dayValue(body.period_to,'INVALID_PERIOD');
 if(from>to) throw bad('INVALID_PERIOD');
 if((Date.parse(to)-Date.parse(from))/86400000>=1096) throw bad('PERIOD_TOO_LONG');
 return {periodFrom:from,periodTo:to};
}
const PLAN_KEYS=['period_from','period_to','planned_on','agenda','participant_staff_ids'];
const planFields=body=>({...periodFields(body),plannedOn:dayValue(body.planned_on,'INVALID_PLANNED_ON'),agenda:longText(body.agenda,2000,'INVALID_AGENDA'),
 participants:participantIds(body.participant_staff_ids)});
// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
export function createInput(body) {plainBody(body,PLAN_KEYS);return planFields(body);}
export function updateInput(body) {plainBody(body,['version',...PLAN_KEYS]);return {version:versionValue(body.version),...planFields(body)};}
// Yorumlar: bilinen başlıklar, boş olan saklanmaz. Gönderilen nesne bütün yorumların yerine geçer.
export function commentsInput(body) {
 plainBody(body,['version','comments']);
 const raw=body.comments;
 if(!raw || typeof raw!=='object' || Array.isArray(raw)) throw bad('INVALID_COMMENTS');
 const comments={};
 for(const [key,value] of Object.entries(raw)) {
  if(!COMMENT_KEYS.includes(key)) throw bad('INVALID_COMMENTS');
  const text=longText(value,MAX_COMMENT,'INVALID_COMMENTS');
  if(text!==null) comments[key]=text;
 }
 return {version:versionValue(body.version),comments};
}
export function holdInput(body) {
 plainBody(body,['version','held_on','summary','participant_staff_ids']);
 return {version:versionValue(body.version),heldOn:dayValue(body.held_on,'INVALID_HELD_ON'),summary:longText(body.summary,4000,'INVALID_SUMMARY'),
  participants:body.participant_staff_ids===undefined?null:participantIds(body.participant_staff_ids)};
}
function actionFields(body) {
 if(!ACTION_KINDS.includes(body.kind)) throw bad('INVALID_ACTION_KIND');
 return {kind:body.kind,description:requiredText(body.description,2000,'INVALID_ACTION_DESCRIPTION',{multiline:true}),
  ownerStaffId:bodyId(body.owner_staff_id,'INVALID_ACTION_OWNER'),dueDate:dayValue(body.due_date,'INVALID_DUE_DATE')};
}
const ACTION_KEYS=['kind','description','owner_staff_id','due_date'];
export function actionInput(body) {plainBody(body,['version',...ACTION_KEYS]);return {version:versionValue(body.version),...actionFields(body)};}
export function actionUpdateInput(body) {
 plainBody(body,['version','action_id',...ACTION_KEYS]);
 return {version:versionValue(body.version),actionId:bodyId(body.action_id,'INVALID_ACTION'),...actionFields(body)};
}
export function actionCompleteInput(body) {
 plainBody(body,['version','action_id','note']);
 return {version:versionValue(body.version),actionId:bodyId(body.action_id,'INVALID_ACTION'),note:requiredText(body.note,1000,'INVALID_DONE_NOTE',{multiline:true})};
}
export function closeInput(body) {plainBody(body,['version','note']);return {version:versionValue(body.version),note:longText(body.note,1000,'INVALID_CLOSE_NOTE')};}
export function cancelInput(body) {plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_CANCEL_REASON',{multiline:true})};}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','limit','offset']);
 if(query.status!==undefined && !['active',...REVIEW_STATUSES,'all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'active',...paging(query)};
}
export function actionsQuery(query={}) {
 onlyQuery(query,['status','limit','offset']);
 if(query.status!==undefined && !['open','overdue','done','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {status:query.status??'open',...paging(query)};
}
// Zamanında teslim oranı (yüzde, 1 ondalık; termini olmayan sevkiyat sayılmaz). Sevkiyat yoksa null.
export function onTimeRate(onTime,late) {
 const total=onTime+late;
 return total?(Math.round(onTime*1000/total)/10).toFixed(1):null;
}

// Dönem rakamları (AS9100 9.3.2 girdileri). "now" ile biten sayılar hesap anındaki durumdur. Çağıranın transaction'ında; dönem günleri İstanbul saatiyle.
export async function computeFigures(t,{periodFrom,periodTo,reviewId=null}) {
 requireTransaction(t);
 const q=(sql,extra={})=>t.sequelize.query(sql,{replacements:{from:periodFrom,to:periodTo,reviewId,...extra},transaction:t,type:QueryTypes.SELECT});
 const local=column=>`(${column} AT TIME ZONE 'Europe/Istanbul')::date BETWEEN CAST(:from AS date) AND CAST(:to AS date)`;
 const between=column=>`${column} BETWEEN CAST(:from AS date) AND CAST(:to AS date)`;
 const today=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
 const [nc]=await q(`SELECT count(*)::int AS total,COALESCE(sum(quantity),0)::text AS quantity,
   count(*) FILTER (WHERE status<>'closed')::int AS open_now FROM quality.nonconformances WHERE ${local('detected_at')}`);
 const ncSource=await q(`SELECT source AS key,count(*)::int AS count FROM quality.nonconformances WHERE ${local('detected_at')} GROUP BY source ORDER BY source`);
 const ncDisposition=await q(`SELECT disposition AS key,count(*)::int AS count FROM quality.nonconformances WHERE ${local('detected_at')} AND disposition IS NOT NULL
   GROUP BY disposition ORDER BY disposition`);
 const [capa]=await q(`SELECT
   (SELECT count(*)::int FROM quality.corrective_actions WHERE status<>'cancelled' AND ${local('created_at')}) AS opened,
   (SELECT count(*)::int FROM quality.corrective_actions WHERE status='closed' AND ${local('closed_at')}) AS closed,
   (SELECT count(*)::int FROM quality.corrective_actions WHERE status='open') AS open_now,
   (SELECT count(*)::int FROM quality.corrective_actions WHERE status='open' AND due_date<${today}) AS overdue_now`);
 const auditTypes=await q(`SELECT audit_type AS key,count(*)::int AS count FROM quality.audits WHERE status IN ('performed','closed') AND ${between('performed_on')}
   GROUP BY audit_type ORDER BY audit_type`);
 const findingKinds=await q(`SELECT f.kind AS key,count(*)::int AS count FROM quality.audit_findings f JOIN quality.audits a ON a.id=f.audit_id
   WHERE a.status IN ('performed','closed') AND ${between('a.performed_on')} GROUP BY f.kind ORDER BY f.kind`);
 const [findingsOpen]=await q(`SELECT count(*)::int AS count FROM quality.audit_findings f JOIN quality.audits a ON a.id=f.audit_id WHERE f.status='open' AND a.status='performed'`);
 const [delivery]=await q(`SELECT count(*)::int AS shipped,
   count(*) FILTER (WHERE due.day IS NOT NULL AND s.shipped_on<=due.day)::int AS on_time,
   count(*) FILTER (WHERE due.day IS NOT NULL AND s.shipped_on>due.day)::int AS late,
   count(*) FILTER (WHERE due.day IS NULL)::int AS no_due_date
   FROM sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id
   CROSS JOIN LATERAL (SELECT COALESCE(l.due_date,o.due_date) AS day) due
   WHERE s.status='shipped' AND ${between('s.shipped_on')}`);
 const [inspection]=await q(`SELECT count(*)::int AS inspected,count(*) FILTER (WHERE inspection_result='accepted')::int AS accepted,
   count(*) FILTER (WHERE inspection_result='rejected')::int AS rejected,COALESCE(sum(rejected_quantity),0)::text AS rejected_quantity
   FROM sales.shipments WHERE inspection_result IS NOT NULL AND ${between('inspected_on')}`);
 const [returns]=await q(`SELECT count(*)::int AS count,COALESCE(sum(quantity),0)::text AS quantity FROM sales.returns WHERE status<>'cancelled' AND ${local('created_at')}`);
 const [suppliers]=await q(`SELECT count(*)::int AS evaluated,round(avg(score),1)::text AS average_score,
   count(*) FILTER (WHERE grade='A')::int AS a,count(*) FILTER (WHERE grade='B')::int AS b,count(*) FILTER (WHERE grade='C')::int AS c
   FROM purchasing.supplier_evaluations WHERE status='completed'
   AND period_year BETWEEN extract(year FROM CAST(:from AS date))::int AND extract(year FROM CAST(:to AS date))::int`);
 const previousWhere=`r.status IN ('held','closed') AND (CAST(:reviewId AS bigint) IS NULL OR r.id<>CAST(:reviewId AS bigint))`;
 const [previous]=await q(`SELECT count(*) FILTER (WHERE a.status='open')::int AS open,count(*) FILTER (WHERE a.status='open' AND a.due_date<${today})::int AS overdue,
   count(*) FILTER (WHERE a.status='done')::int AS done FROM quality.management_review_actions a JOIN quality.management_reviews r ON r.id=a.review_id WHERE ${previousWhere}`);
 const previousItems=await q(`SELECT r.number AS review_number,a.sequence,a.description,st.full_name AS owner,a.due_date::text AS due_date,(a.due_date<${today}) AS overdue
   FROM quality.management_review_actions a JOIN quality.management_reviews r ON r.id=a.review_id JOIN system.staff st ON st.id=a.owner_staff_id
   WHERE ${previousWhere} AND a.status='open' ORDER BY a.due_date,r.id,a.sequence LIMIT :limit`,{limit:PREVIOUS_ITEMS});
 const map=rows=>Object.fromEntries(rows.map(r=>[r.key,r.count]));
 const risks=await riskSummary(t), documents=await documentSummary(t), objectives=await objectiveSummary(t,{periodFrom,periodTo}), complaints=await complaintSummary(t,{periodFrom,periodTo});
 const [{computed}]=await q(`SELECT now() AS computed`);
 return {computed_at:iso(computed),period:{from:periodFrom,to:periodTo},
  nonconformities:{total:nc.total,quantity:nc.quantity,open_now:nc.open_now,by_source:map(ncSource),by_disposition:map(ncDisposition)},
  corrective_actions:{opened:capa.opened,closed:capa.closed,open_now:capa.open_now,overdue_now:capa.overdue_now},
  audits:{performed:auditTypes.reduce((s,r)=>s+r.count,0),by_type:map(auditTypes),findings:map(findingKinds),open_findings_now:findingsOpen.count},
  delivery:{shipped:delivery.shipped,on_time:delivery.on_time,late:delivery.late,no_due_date:delivery.no_due_date,on_time_rate:onTimeRate(delivery.on_time,delivery.late)},
  customer_inspections:{inspected:inspection.inspected,accepted:inspection.accepted,rejected:inspection.rejected,rejected_quantity:inspection.rejected_quantity},
  returns:{count:returns.count,quantity:returns.quantity},
  suppliers:{evaluated:suppliers.evaluated,average_score:suppliers.average_score??null,grades:{A:suppliers.a,B:suppliers.b,C:suppliers.c}},
  previous_actions:{open:previous.open,overdue:previous.overdue,done:previous.done,
   items:previousItems.map(r=>({review_number:r.review_number,sequence:r.sequence,description:r.description,owner:r.owner,due_date:r.due_date,overdue:r.overdue===true}))},
  risks,documents,objectives,complaints};
}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const COLUMNS=`r.id::text AS id,r.number,r.period_from::text AS period_from,r.period_to::text AS period_to,r.planned_on::text AS planned_on,r.agenda,r.status,r.version,
 r.comments,r.held_on::text AS held_on,r.summary,r.figures,r.held_at,r.closed_at,r.close_note,r.cancelled_at,r.cancel_reason,r.created_at,r.updated_at,
 cu.full_name AS created_by_name,hu.full_name AS held_by_name,clu.full_name AS closed_by_name,cau.full_name AS cancelled_by_name,
 (r.status='planned' AND r.planned_on<${TODAY}) AS overdue,
 (SELECT count(*)::int FROM quality.management_review_actions a WHERE a.review_id=r.id) AS actions_total,
 (SELECT count(*)::int FROM quality.management_review_actions a WHERE a.review_id=r.id AND a.status='open') AS actions_open,
 (SELECT count(*)::int FROM quality.management_review_actions a WHERE a.review_id=r.id AND a.status='open' AND a.due_date<${TODAY}) AS actions_overdue`;
const FROM=`quality.management_reviews r LEFT JOIN system.users cu ON cu.id=r.created_by LEFT JOIN system.users hu ON hu.id=r.held_by
 LEFT JOIN system.users clu ON clu.id=r.closed_by LEFT JOIN system.users cau ON cau.id=r.cancelled_by`;
const present=row=>({id:row.id,number:row.number,period:{from:row.period_from,to:row.period_to},planned_on:row.planned_on,agenda:row.agenda??null,
 status:row.status,version:row.version,overdue:row.overdue===true,
 held:row.held_on?{on:row.held_on,summary:row.summary??null,at:iso(row.held_at),by:row.held_by_name??null}:null,
 closed:row.closed_at?{at:iso(row.closed_at),by:row.closed_by_name??null,note:row.close_note??null}:null,
 cancelled:row.cancelled_at?{at:iso(row.cancelled_at),by:row.cancelled_by_name??null,reason:row.cancel_reason}:null,
 actions_summary:{total:row.actions_total,open:row.actions_open,overdue:row.actions_overdue},
 created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at)});
const presentAction=row=>({id:row.id,sequence:row.sequence,kind:row.kind,description:row.description,due_date:row.due_date,status:row.status,
 overdue:row.status==='open'&&row.overdue===true,owner:{staff_id:row.owner_staff_id,name:row.owner_name},created_at:iso(row.created_at),created_by:row.created_by_name??null,
 done:row.done_at?{at:iso(row.done_at),by:row.done_by_name??null,note:row.done_note}:null,
 capa:row.capa_id?{id:row.capa_id,number:row.capa_number,status:row.capa_status}:null});
const ACTION_COLUMNS=`a.id::text AS id,a.sequence,a.kind,a.description,a.due_date::text AS due_date,a.status,(a.due_date<${TODAY}) AS overdue,
 a.owner_staff_id::text AS owner_staff_id,st.full_name AS owner_name,a.created_at,cu.full_name AS created_by_name,a.done_at,du.full_name AS done_by_name,a.done_note,
 c.id::text AS capa_id,c.number AS capa_number,c.status AS capa_status`;
const ACTION_FROM=`quality.management_review_actions a JOIN system.staff st ON st.id=a.owner_staff_id LEFT JOIN system.users cu ON cu.id=a.created_by
 LEFT JOIN system.users du ON du.id=a.done_by LEFT JOIN quality.corrective_actions c ON c.management_review_action_id=a.id AND c.status<>'cancelled'`;

export function createManagementReviews(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.management_reviews',actorId:context.actor.id,requestId:context.requestId,...entry});
 async function detail(t,id) {
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t);
  if(!row) return null;
  const participants=await query(`SELECT st.id::text AS staff_id,st.full_name AS name,jt.name AS job_title FROM quality.management_review_participants p
   JOIN system.staff st ON st.id=p.staff_id LEFT JOIN system.job_titles jt ON jt.id=st.job_title_id WHERE p.review_id=CAST(:id AS bigint) ORDER BY st.full_name,st.id`,{id},t);
  const actions=await query(`SELECT ${ACTION_COLUMNS} FROM ${ACTION_FROM} WHERE a.review_id=CAST(:id AS bigint) ORDER BY a.sequence`,{id},t);
  // Planlıyken rakamlar canlı hesaplanır; yapıldı kaydında dondurulmuş hâli gösterilir.
  const live=row.status==='planned';
  const figures=live?await computeFigures(t,{periodFrom:row.period_from,periodTo:row.period_to,reviewId:row.id}):row.figures??null;
  return {...present(row),comments:row.comments??{},participants,actions:actions.map(presentAction),figures,figures_live:live};
 }
 // Komut yanıtı kısa (idempotency kaydı 64 KB): ekran ayrıntıyı GET ile okur.
 const result=async(t,id,status=200)=>{
  const [row]=await query(`SELECT id::text AS id,number,status,version FROM quality.management_reviews WHERE id=CAST(:id AS bigint)`,{id},t);
  return {status,body:{item:row}};
 };
 // Kilitli başlık: yoksa 404, sürüm farklıysa 409, durum beklenen değilse 409.
 async function locked(t,id,version,statuses,code) {
  const [row]=await write(`SELECT id::text AS id,number,status,version,period_from::text AS period_from,period_to::text AS period_to,planned_on::text AS planned_on,agenda,comments
   FROM quality.management_reviews WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,code);
  return row;
 }
 const bump=(t,id,actorId,set='',values={})=>write(`UPDATE quality.management_reviews SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId,...values},t);
 // Personel etkin olmalı (katılımcı / sorumlu). Zaten kayıtlı olan (pasife alınmış) kişi kalabilir.
 async function activeStaff(t,ids,code,keep=[]) {
  const check=ids.filter(id=>!keep.includes(id));
  if(!check.length) return;
  const rows=await query(`SELECT id::text AS id FROM system.staff WHERE id IN (:ids) AND active`,{ids:check},t);
  if(rows.length!==check.length) throw new HttpError(422,code);
 }
 async function participantsOf(t,id) {
  return (await query(`SELECT staff_id::text AS id FROM quality.management_review_participants WHERE review_id=CAST(:id AS bigint) ORDER BY staff_id`,{id},t)).map(r=>r.id);
 }
 async function setParticipants(t,id,ids,actorId) {
  const current=await participantsOf(t,id);
  await activeStaff(t,ids,'PARTICIPANT_NOT_ACTIVE',current);
  await write(`DELETE FROM quality.management_review_participants WHERE review_id=CAST(:id AS bigint) AND NOT (staff_id::text IN (:ids)) RETURNING id`,{id,ids},t);
  await write(`INSERT INTO quality.management_review_participants(created_by,review_id,staff_id)
   SELECT :actorId,CAST(:id AS bigint),CAST(x AS bigint) FROM unnest(CAST(:ids AS text[])) AS x ON CONFLICT (review_id,staff_id) DO NOTHING RETURNING id`,
   {actorId,id,ids:`{${ids.join(',')}}`},t);
  return current;
 }
 // Karar (kilitli) ve iptal edilmemiş DÖF'ü.
 async function action(t,reviewId,actionId) {
  const [row]=await write(`SELECT a.id::text AS id,a.sequence,a.kind,a.description,a.owner_staff_id::text AS owner_staff_id,a.due_date::text AS due_date,a.status
   FROM quality.management_review_actions a WHERE a.id=CAST(:actionId AS bigint) AND a.review_id=CAST(:reviewId AS bigint) FOR UPDATE`,{actionId,reviewId},t);
  if(!row) throw new HttpError(422,'INVALID_ACTION');
  const [capa]=await query(`SELECT number,status FROM quality.corrective_actions WHERE management_review_action_id=CAST(:id AS bigint) AND status<>'cancelled'`,{id:row.id},t);
  return {...row,capa:capa??null};
 }
 const planAudit=(input,participants)=>({period_from:input.periodFrom,period_to:input.periodTo,planned_on:input.plannedOn,agenda:input.agenda,participant_staff_ids:participants});
 const actionAudit=input=>({kind:input.kind,description:input.description,owner_staff_id:input.ownerStaffId,due_date:input.dueDate});
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status==='active') where.push(`r.status IN ('planned','held')`);
   else if(filter.status!=='all'){where.push('r.status=:status');values.status=filter.status;}
   if(filter.q){where.push(`(r.number ILIKE :q ESCAPE '\\' OR r.agenda ILIKE :q ESCAPE '\\' OR r.summary ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (r.status IN ('planned','held')) DESC,r.planned_on DESC,r.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  // Bütün YGG'lerin kararları (süresi geçen önce): açık / gecikmiş / tamamlanan.
  async actions(rawQuery) {
   const filter=actionsQuery(rawQuery), where=[`r.status IN ('held','closed')`], values={limit:filter.limit,offset:filter.offset};
   if(filter.status==='open') where.push(`a.status='open'`);
   else if(filter.status==='overdue') where.push(`a.status='open' AND a.due_date<${TODAY}`);
   else if(filter.status==='done') where.push(`a.status='done'`);
   const sql='WHERE '+where.join(' AND ');
   return transaction(async t=>{
    const rows=await query(`SELECT ${ACTION_COLUMNS},r.id::text AS review_id,r.number AS review_number FROM ${ACTION_FROM} JOIN quality.management_reviews r ON r.id=a.review_id
     ${sql} ORDER BY (a.status='open') DESC,a.due_date,a.id LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM quality.management_review_actions a JOIN quality.management_reviews r ON r.id=a.review_id ${sql}`,values,t);
    return {items:rows.map(row=>({...presentAction(row),review:{id:row.review_id,number:row.review_number}})),total,limit:filter.limit,offset:filter.offset};
   });
  },
  // Katılımcı / sorumlu seçimi için etkin personel.
  async staff() {
   const items=await transaction(t=>query(`SELECT s.id::text AS id,s.full_name,jt.name AS job_title FROM system.staff s LEFT JOIN system.job_titles jt ON jt.id=s.job_title_id
    WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`,{},t));
   return {items};
  },
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.create',parts:{body:input}},async t=>{
    await activeStaff(t,input.participants,'PARTICIPANT_NOT_ACTIVE');
    const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
    const number=formatReviewNumber(year,await nextNumber(t,{kind:'quality.management_review',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO quality.management_reviews(created_by,updated_by,number,period_from,period_to,planned_on,agenda)
     VALUES(:actorId,:actorId,:number,CAST(:from AS date),CAST(:to AS date),CAST(:on AS date),:agenda) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,from:input.periodFrom,to:input.periodTo,on:input.plannedOn,agenda:input.agenda},t);
    await setParticipants(t,id,input.participants,context.actor.id);
    await audit(t,context,{action:'quality.management-review.planned',entityId:id,after:{number,...planAudit(input,input.participants)}});
    return result(t,id,201);
   });
  },
  // Plan bilgisi yalnız planlıyken değişir.
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'REVIEW_NOT_PLANNED');
    const before=await setParticipants(t,targetId,input.participants,context.actor.id);
    await bump(t,targetId,context.actor.id,`period_from=CAST(:from AS date),period_to=CAST(:to AS date),planned_on=CAST(:on AS date),agenda=:agenda,`,
     {from:input.periodFrom,to:input.periodTo,on:input.plannedOn,agenda:input.agenda});
    await audit(t,context,{action:'quality.management-review.updated',entityId:targetId,
     before:{period_from:row.period_from,period_to:row.period_to,planned_on:row.planned_on,agenda:row.agenda,participant_staff_ids:before},
     after:{number:row.number,...planAudit(input,input.participants)}});
    return result(t,targetId);
   });
  },
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'REVIEW_NOT_PLANNED');
    await bump(t,targetId,context.actor.id,`status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,`,{reason:input.reason});
    await audit(t,context,{action:'quality.management-review.cancelled',entityId:targetId,before:{status:'planned'},after:{number:row.number,status:'cancelled',cancel_reason:input.reason}});
    return result(t,targetId);
   });
  },
  // Yorumlar planlıyken ve yapıldıktan sonra (kapanana kadar) yazılır; gönderilen nesne öncekinin yerine geçer.
  async saveComments(context,id,body) {
   const targetId=recordId(id), input=commentsInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.save-comments',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned','held'],'REVIEW_NOT_OPEN');
    await bump(t,targetId,context.actor.id,`comments=CAST(:comments AS jsonb),`,{comments:JSON.stringify(input.comments)});
    await audit(t,context,{action:'quality.management-review.comments-saved',entityId:targetId,before:{comments:row.comments??{}},after:{number:row.number,comments:input.comments}});
    return result(t,targetId);
   });
  },
  // Yapıldı: gün bugünden ileri olamaz; dönem rakamları bu anda hesaplanıp dondurulur. Katılımcılar verilirse (toplantıya gelenler) yenilenir.
  async hold(context,id,body) {
   const targetId=recordId(id), input=holdInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.hold',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['planned'],'REVIEW_NOT_PLANNED');
    const [{future}]=await query(`SELECT CAST(:on AS date)>${TODAY} AS future`,{on:input.heldOn},t);
    if(future) throw new HttpError(422,'HELD_IN_FUTURE');
    const before=input.participants?await setParticipants(t,targetId,input.participants,context.actor.id):null;
    const figures=await computeFigures(t,{periodFrom:row.period_from,periodTo:row.period_to,reviewId:targetId});
    await bump(t,targetId,context.actor.id,`status='held',held_on=CAST(:on AS date),summary=:summary,figures=CAST(:figures AS jsonb),held_at=now(),held_by=:actorId,`,
     {on:input.heldOn,summary:input.summary,figures:JSON.stringify(figures)});
    await audit(t,context,{action:'quality.management-review.held',entityId:targetId,before:{status:'planned',...(before?{participant_staff_ids:before}:{})},
     after:{number:row.number,status:'held',held_on:input.heldOn,summary:input.summary,...(input.participants?{participant_staff_ids:input.participants}:{})}});
    return result(t,targetId);
   });
  },
  // Karar yalnız yapılmış (kapanmamış) toplantıya girilir; sorumlu etkin personel.
  async addAction(context,id,body) {
   const targetId=recordId(id), input=actionInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.add-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['held'],'REVIEW_NOT_HELD');
    await activeStaff(t,[input.ownerStaffId],'ACTION_OWNER_NOT_ACTIVE');
    const [{next}]=await query(`SELECT COALESCE(max(sequence),0)+1 AS next FROM quality.management_review_actions WHERE review_id=CAST(:id AS bigint)`,{id:targetId},t);
    if(next>MAX_ACTIONS) throw new HttpError(422,'TOO_MANY_ACTIONS');
    const [{id:actionId}]=await write(`INSERT INTO quality.management_review_actions(created_by,updated_by,review_id,sequence,kind,description,owner_staff_id,due_date)
     VALUES(:actorId,:actorId,CAST(:id AS bigint),:next,:kind,:description,CAST(:owner AS bigint),CAST(:due AS date)) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,next,kind:input.kind,description:input.description,owner:input.ownerStaffId,due:input.dueDate},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.management-review.action-added',entityId:targetId,after:{number:row.number,action_id:actionId,sequence:next,...actionAudit(input)}});
    return result(t,targetId,201);
   });
  },
  // Açık ve DÖF'ü olmayan karar düzeltilir.
  async updateAction(context,id,body) {
   const targetId=recordId(id), input=actionUpdateInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.update-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['held'],'REVIEW_NOT_HELD');
    const current=await action(t,targetId,input.actionId);
    if(current.status!=='open') throw new HttpError(409,'ACTION_DONE');
    if(current.capa) throw new HttpError(409,'ACTION_HAS_CAPA');
    if(input.ownerStaffId!==current.owner_staff_id) await activeStaff(t,[input.ownerStaffId],'ACTION_OWNER_NOT_ACTIVE');
    await write(`UPDATE quality.management_review_actions SET kind=:kind,description=:description,owner_staff_id=CAST(:owner AS bigint),due_date=CAST(:due AS date),
     updated_at=now(),updated_by=:actorId WHERE id=CAST(:aid AS bigint) RETURNING id`,
     {kind:input.kind,description:input.description,owner:input.ownerStaffId,due:input.dueDate,actorId:context.actor.id,aid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.management-review.action-updated',entityId:targetId,
     before:{action_id:current.id,kind:current.kind,description:current.description,owner_staff_id:current.owner_staff_id,due_date:current.due_date},
     after:{number:row.number,action_id:current.id,sequence:current.sequence,...actionAudit(input)}});
    return result(t,targetId);
   });
  },
  // Karar notla tamamlanır; DÖF'ü olan karar yalnız DÖF kapanınca tamamlanır.
  async completeAction(context,id,body) {
   const targetId=recordId(id), input=actionCompleteInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.complete-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['held'],'REVIEW_NOT_HELD');
    const current=await action(t,targetId,input.actionId);
    if(current.status!=='open') throw new HttpError(409,'ACTION_DONE');
    if(current.capa) throw new HttpError(409,'ACTION_HAS_CAPA');
    await write(`UPDATE quality.management_review_actions SET status='done',done_at=now(),done_by=:actorId,done_note=:note,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:aid AS bigint) RETURNING id`,{actorId:context.actor.id,note:input.note,aid:current.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.management-review.action-completed',entityId:targetId,before:{action_id:current.id,status:'open'},
     after:{number:row.number,action_id:current.id,sequence:current.sequence,status:'done',done_note:input.note}});
    return result(t,targetId);
   });
  },
  // Kapanış: bütün kararlar tamamlanmış olmalı (kararsız toplantı da kapanır).
  async close(context,id,body) {
   const targetId=recordId(id), input=closeInput(body);
   return runCommand(transaction,context,{name:'quality.management-reviews.close',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['held'],'REVIEW_NOT_HELD');
    const [{open}]=await query(`SELECT count(*)::int AS open FROM quality.management_review_actions WHERE review_id=CAST(:id AS bigint) AND status='open'`,{id:targetId},t);
    if(open) throw new HttpError(422,'ACTIONS_OPEN');
    await bump(t,targetId,context.actor.id,`status='closed',closed_at=now(),closed_by=:actorId,close_note=:note,`,{note:input.note});
    await audit(t,context,{action:'quality.management-review.closed',entityId:targetId,before:{status:'held'},after:{number:row.number,status:'closed',close_note:input.note}});
    return result(t,targetId);
   });
  },
 });
}

// corrective-actions.js için (çağıranın transaction'ında). DÖF açılırken karar: açık, toplantısı yapılmış; paylaşımlı kilit.
export async function actionForCapa(t,actionId) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT a.id::text AS id,a.sequence,a.description,a.status,r.id::text AS review_id,r.number AS review_number,r.status AS review_status
  FROM quality.management_review_actions a JOIN quality.management_reviews r ON r.id=a.review_id WHERE a.id=CAST(:id AS bigint) FOR SHARE OF a,r`,
  {replacements:{id:actionId},transaction:t,type:QueryTypes.SELECT});
 if(!row) throw new HttpError(422,'ACTION_NOT_FOUND');
 if(row.status!=='open' || row.review_status!=='held') throw new HttpError(409,'ACTION_DONE');
 return row;
}
// DÖF kapanınca kararı tamamlanır ve toplantının sürümü artar (çağıranın transaction'ında). Tamamlanan karar bilgisi döner (yoksa null).
export async function closeActionByCapa(t,{actionId,capaNumber,actorId}) {
 requireTransaction(t);
 const select=(sql,replacements)=>t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});
 const [row]=await select(`SELECT a.id::text AS id,a.sequence,a.status,r.id::text AS review_id,r.number FROM quality.management_review_actions a
  JOIN quality.management_reviews r ON r.id=a.review_id WHERE a.id=CAST(:id AS bigint) FOR UPDATE OF a,r`,{id:actionId});
 if(!row || row.status!=='open') return null;
 const note=`DÖF ${capaNumber} kapandı.`;
 await select(`UPDATE quality.management_review_actions SET status='done',done_at=now(),done_by=:actorId,done_note=:note,updated_at=now(),updated_by=:actorId
  WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.id,actorId,note});
 await select(`UPDATE quality.management_reviews SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.review_id,actorId});
 return {reviewId:row.review_id,reviewNumber:row.number,actionId:row.id,sequence:row.sequence,note};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / YGG doğrulama + veri erişimi + komutlar (K-123). Toplantı bir dönemi değerlendirir: planlıyken sistem rakamları (UYG, DÖF,
 * denetimler, zamanında teslim, müşteri muayenesi, iadeler, tedarikçi puanları, önceki YGG kararları) her okumada canlı hesaplanır; "yapıldı" kaydında
 * figures'a dondurulur. Her AS9100 9.3.2 başlığına yorum yazılır. Katılımcılar ve karar sorumluları personelden. Kararlar (sorumlu + son tarih; süresi
 * geçen "gecikmiş") notla ya da DÖF kapanınca (closeActionByCapa) tamamlanır; toplantı bütün kararlar tamamlanınca kapanır. Plan yalnız planlıyken
 * değişir, planlıyken iptal edilir. Komut yanıtı kısadır (kimlik, durum, sürüm). Her komut Idempotency-Key + sürüm kilidi + audit ile tek transaction'dadır.
 */
