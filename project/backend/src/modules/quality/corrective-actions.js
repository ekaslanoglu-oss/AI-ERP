// DÖF (CAPA, K-094): uygunsuzluk (UYG) raporundan açılan düzeltici/önleyici faaliyet; 8D adımları, kanıt notu, etkinlik kararı, kapanış.
// Tablolar: quality.corrective_actions (başlık), quality.corrective_action_steps (adımlar), quality.capa_evidence (kanıt), quality.corrective_action_reviews (etkinlik).
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { findingForCapa,closeFindingByCapa } from './audits.js';
import { actionForCapa,closeActionByCapa } from './management-reviews.js';
import { riskActionForCapa,closeRiskActionByCapa } from './risks.js';
import { objectiveMissForCapa } from './objectives.js';
import { complaintForCapa } from './complaints.js';

// Yöntemler (adım listeleri). Yeni yöntem veya adım buraya eklenir; açılmış DÖF'ün adımları açılıştaki listenin kopyasıdır, sonraki değişiklik onları bozmaz.
// beforeReview: etkinlik kararından önce tamamlanmış olmalı. reopenFrom: "etkin değil" kararında bu adımdan sonrası yeniden açılır.
export const CAPA_METHODS=Object.freeze({
 '8d':Object.freeze({name:'8D',reopenFrom:'D4',steps:Object.freeze([
  {code:'D1',title:'Ekip',hint:'DÖF ekibi: ad, görev (kalite, üretim, planlama…) ve ekip lideri.',beforeReview:true},
  {code:'D2',title:'Problemin tanımı',hint:'Ne, nerede, ne zaman, kaç adet, nasıl fark edildi (5N1K). Müşteri şikâyeti varsa numarası.',beforeReview:true},
  {code:'D3',title:'Geçici önlem',hint:'Müşteriyi korumak için hemen alınan önlem: ayıklama, stok/sevk kontrolü, ek kontrol.',beforeReview:true},
  {code:'D4',title:'Kök neden analizi',hint:'Oluşma ve kaçma (fark edilmeme) nedeni; 5 Neden, balık kılçığı.',beforeReview:true},
  {code:'D5',title:'Kalıcı düzeltici faaliyet',hint:'Kök nedeni gideren faaliyet, sorumlusu ve termini.',beforeReview:true},
  {code:'D6',title:'Uygulama ve doğrulama',hint:'Faaliyetin uygulandığının kanıtı ve ilk sonuçlar.',beforeReview:true},
  {code:'D7',title:'Tekrarın önlenmesi',hint:'Benzer parça/proseslere yayma; talimat, FMEA, kontrol planı, eğitim güncellemesi.',beforeReview:true},
  {code:'D8',title:'Kapanış ve ekibin takdiri',hint:'Sonuç özeti, öğrenilenler, ekibe teşekkür.',beforeReview:false},
 ])}),
});
// Kaynak türleri: UYG raporu (27 Kasım kararı) ve denetim bulgusu (K-118); müşteri şikâyeti (K-142).
export const CAPA_SOURCES=Object.freeze(['nonconformance','audit_finding','management_review','risk','objective','customer_complaint']);
export const CAPA_STATUSES=Object.freeze(['open','closed','cancelled']);
export const EFFECTIVENESS=Object.freeze(['effective','not_effective']);
// DÖF-YYYY-NNNN.
export const formatCapaNumber=(year,value)=>`DÖF-${year}-${String(value).padStart(4,'0')}`;
const STEP_CODE=/^[A-Za-z0-9_]{1,10}$/;

// Takvim günü (YYYY-MM-DD) veya null.
function dueDateValue(value) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad('INVALID_DUE_DATE');
 const [year,month,day]=value.split('-').map(Number), date=new Date(Date.UTC(year,month-1,day));
 if(year<2000 || year>2999 || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw bad('INVALID_DUE_DATE');
 return value;
}
const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
const stepCode=value=>{if(typeof value!=='string'||!STEP_CODE.test(value)) throw bad('INVALID_STEP');return value;};

// Gövde doğrulayıcıları (DB gerektirmez; birim testli).
// Kaynak: nonconformance_id, audit_finding_id, management_review_action_id, risk_action_id, objective_miss_id ya da customer_complaint_id (tam biri).
export function createInput(body) {
 plainBody(body,['nonconformance_id','audit_finding_id','management_review_action_id','risk_action_id','objective_miss_id','customer_complaint_id','title','owner_user_id','due_date','method']);
 const method=body.method??'8d';
 if(!Object.hasOwn(CAPA_METHODS,method)) throw bad('INVALID_METHOD');
 const given=value=>value!==undefined&&value!==null;
 if([body.nonconformance_id,body.audit_finding_id,body.management_review_action_id,body.risk_action_id,body.objective_miss_id,body.customer_complaint_id].filter(given).length!==1) throw bad('INVALID_SOURCE');
 return {nonconformanceId:given(body.nonconformance_id)?bodyId(body.nonconformance_id,'INVALID_NONCONFORMANCE'):null,
  auditFindingId:given(body.audit_finding_id)?bodyId(body.audit_finding_id,'INVALID_FINDING'):null,
  reviewActionId:given(body.management_review_action_id)?bodyId(body.management_review_action_id,'INVALID_ACTION'):null,
  riskActionId:given(body.risk_action_id)?bodyId(body.risk_action_id,'INVALID_ACTION'):null,
  objectiveMissId:given(body.objective_miss_id)?bodyId(body.objective_miss_id,'MISS_NOT_FOUND'):null,
  complaintId:given(body.customer_complaint_id)?bodyId(body.customer_complaint_id,'COMPLAINT_NOT_FOUND'):null,title:requiredText(body.title,200,'INVALID_TITLE'),
  ownerUserId:bodyId(body.owner_user_id,'INVALID_OWNER'),dueDate:dueDateValue(body.due_date),method};
}
export function assignInput(body) {
 plainBody(body,['version','title','owner_user_id','due_date']);
 return {version:versionValue(body.version),title:requiredText(body.title,200,'INVALID_TITLE'),ownerUserId:bodyId(body.owner_user_id,'INVALID_OWNER'),dueDate:dueDateValue(body.due_date)};
}
export function stepInput(body) {
 plainBody(body,['version','code','content','completed']);
 const input={version:versionValue(body.version),code:stepCode(body.code),content:longText(body.content,4000,'INVALID_STEP_CONTENT'),completed:booleanValue(body.completed,'INVALID_STEP')};
 if(input.completed && !input.content) throw bad('STEP_CONTENT_REQUIRED');
 return input;
}
export function evidenceInput(body) {
 plainBody(body,['step_code','note','reference']);
 return {stepCode:body.step_code===undefined||body.step_code===null?null:stepCode(body.step_code),note:requiredText(body.note,2000,'INVALID_EVIDENCE',{multiline:true}),
  reference:optionalText(body.reference,300,'INVALID_EVIDENCE')};
}
export function reviewInput(body) {
 plainBody(body,['version','result','note']);
 if(!EFFECTIVENESS.includes(body.result)) throw bad('INVALID_EFFECTIVENESS');
 return {version:versionValue(body.version),result:body.result,note:requiredText(body.note,2000,'INVALID_EFFECTIVENESS_NOTE',{multiline:true})};
}
export function closeInput(body) {
 plainBody(body,['version','note']);
 return {version:versionValue(body.version),note:longText(body.note,1000,'INVALID_CLOSE_NOTE')};
}
export function cancelInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:requiredText(body.reason,500,'INVALID_CANCEL_REASON',{multiline:true})};
}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','owner','limit','offset']);
 if(query.status!==undefined && !['open','closed','cancelled','all'].includes(query.status)) throw bad('INVALID_FILTER');
 if(query.owner!==undefined && query.owner!=='me') throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',mine:query.owner==='me',...paging(query)};
}

const COLUMNS=`a.id::text AS id,a.number,a.source_type,a.method,a.title,a.status,a.due_date::text AS due_date,a.version,a.effectiveness_result,a.effectiveness_at,
 a.closed_at,a.close_note,a.cancelled_at,a.cancel_reason,a.created_at,a.updated_at,
 a.owner_user_id::text AS owner_id,ow.full_name AS owner_name,cu.full_name AS created_by_name,eu.full_name AS effectiveness_by_name,
 clu.full_name AS closed_by_name,cau.full_name AS cancelled_by_name,
 (a.status='open' AND a.due_date IS NOT NULL AND a.due_date<(now() AT TIME ZONE 'Europe/Istanbul')::date) AS overdue,
 n.id::text AS nc_id,n.number AS nc_number,n.status AS nc_status,n.quantity::text AS nc_quantity,n.description AS nc_description,n.disposition AS nc_disposition,n.detected_at AS nc_detected_at,
 w.number AS work_order_number,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,c.code AS customer_code,
 af.id::text AS af_id,af.sequence AS af_sequence,af.kind AS af_kind,af.clause AS af_clause,af.description AS af_description,af.status AS af_status,
 au.id::text AS au_id,au.number AS au_number,au.audit_type AS au_type,au.organization AS au_organization,
 ra.id::text AS ra_id,ra.sequence AS ra_sequence,ra.kind AS ra_kind,ra.description AS ra_description,ra.status AS ra_status,mr.id::text AS mr_id,mr.number AS mr_number,
 rka.id::text AS rka_id,rka.sequence AS rka_sequence,rka.description AS rka_description,rka.status AS rka_status,rk.id::text AS rk_id,rk.number AS rk_number,rk.title AS rk_title,
 om.id::text AS om_id,ob.id::text AS ob_id,ob.number AS ob_number,ob.title AS ob_title,
 ck.id::text AS ck_id,ck.number AS ck_number,ck.description AS ck_description,ckc.code AS ck_customer_code`;
const FROM=`quality.corrective_actions a JOIN system.users ow ON ow.id=a.owner_user_id LEFT JOIN system.users cu ON cu.id=a.created_by
 LEFT JOIN system.users eu ON eu.id=a.effectiveness_by LEFT JOIN system.users clu ON clu.id=a.closed_by LEFT JOIN system.users cau ON cau.id=a.cancelled_by
 LEFT JOIN quality.nonconformances n ON n.id=a.nonconformance_id LEFT JOIN production.work_orders w ON w.id=n.work_order_id
 LEFT JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN sales.orders o ON o.id=w.order_id LEFT JOIN sales.customers c ON c.id=o.customer_id
 LEFT JOIN quality.audit_findings af ON af.id=a.audit_finding_id LEFT JOIN quality.audits au ON au.id=af.audit_id
 LEFT JOIN quality.management_review_actions ra ON ra.id=a.management_review_action_id LEFT JOIN quality.management_reviews mr ON mr.id=ra.review_id
 LEFT JOIN quality.risk_actions rka ON rka.id=a.risk_action_id LEFT JOIN quality.risks rk ON rk.id=rka.risk_id
 LEFT JOIN quality.objective_misses om ON om.id=a.objective_miss_id LEFT JOIN quality.objectives ob ON ob.id=om.objective_id
 LEFT JOIN quality.customer_complaints ck ON ck.id=a.customer_complaint_id LEFT JOIN sales.customers ckc ON ckc.id=ck.customer_id`;
const present=row=>({id:row.id,number:row.number,source_type:row.source_type,method:row.method,title:row.title,status:row.status,due_date:row.due_date??null,overdue:row.overdue===true,
 version:row.version,effectiveness:row.effectiveness_result?{result:row.effectiveness_result,at:iso(row.effectiveness_at),by:row.effectiveness_by_name??null}:null,
 owner:{id:row.owner_id,name:row.owner_name},created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
 closed:row.closed_at?{at:iso(row.closed_at),by:row.closed_by_name??null,note:row.close_note??null}:null,
 cancelled:row.cancelled_at?{at:iso(row.cancelled_at),by:row.cancelled_by_name??null,reason:row.cancel_reason}:null,
 nonconformance:row.nc_id?{id:row.nc_id,number:row.nc_number,status:row.nc_status,quantity:row.nc_quantity,description:row.nc_description,disposition:row.nc_disposition??null,
  detected_at:iso(row.nc_detected_at),work_order_number:row.work_order_number,part_no:row.part_no,part_name:row.part_name??null,drawing_revision:row.drawing_revision??null,
  lot_no:row.lot_no??null,customer_code:row.customer_code}:null,
 audit_finding:row.af_id?{id:row.af_id,sequence:row.af_sequence,kind:row.af_kind,clause:row.af_clause??null,description:row.af_description,status:row.af_status,
  audit:{id:row.au_id,number:row.au_number,audit_type:row.au_type,organization:row.au_organization??null}}:null,
 management_review_action:row.ra_id?{id:row.ra_id,sequence:row.ra_sequence,kind:row.ra_kind,description:row.ra_description,status:row.ra_status,
  review:{id:row.mr_id,number:row.mr_number}}:null,
 risk_action:row.rka_id?{id:row.rka_id,sequence:row.rka_sequence,description:row.rka_description,status:row.rka_status,
  risk:{id:row.rk_id,number:row.rk_number,title:row.rk_title}}:null,
 objective_miss:row.om_id?{id:row.om_id,objective:{id:row.ob_id,number:row.ob_number,title:row.ob_title}}:null,
 customer_complaint:row.ck_id?{id:row.ck_id,number:row.ck_number,description:row.ck_description,customer_code:row.ck_customer_code}:null,
 ...(row.steps_done!==undefined?{progress:{done:row.steps_done,total:row.steps_total}}:{})});

export function createCorrectiveActions(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.corrective_actions',actorId:context.actor.id,requestId:context.requestId,...entry});
 const head=async(t,id)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE a.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const steps=(t,id)=>query(`SELECT s.code,s.title,s.sort_order,s.content,s.completed_at,u.full_name AS completed_by_name,s.updated_at,uu.full_name AS updated_by_name
  FROM quality.corrective_action_steps s LEFT JOIN system.users u ON u.id=s.completed_by LEFT JOIN system.users uu ON uu.id=s.updated_by
  WHERE s.action_id=CAST(:id AS bigint) ORDER BY s.sort_order`,{id},t);
 async function detail(t,id) {
  const row=await head(t,id);
  if(!row) return null;
  const method=CAPA_METHODS[row.method];
  // Aynı transaction bağlantısında sırayla.
  const stepRows=await steps(t,id);
  const evidence=await query(`SELECT e.id::text AS id,e.step_code,e.kind,e.note,e.reference,e.created_at,u.full_name AS created_by_name FROM quality.capa_evidence e JOIN system.users u ON u.id=e.created_by
    WHERE e.action_id=CAST(:id AS bigint) ORDER BY e.id`,{id},t);
  const reviews=await query(`SELECT r.id::text AS id,r.result,r.note,r.returned_to_code,r.created_at,u.full_name AS created_by_name FROM quality.corrective_action_reviews r JOIN system.users u ON u.id=r.created_by
    WHERE r.action_id=CAST(:id AS bigint) ORDER BY r.id`,{id},t);
  const hints=new Map((method?.steps??[]).map(s=>[s.code,s]));
  return {...present(row),method_name:method?.name??row.method,
   steps:stepRows.map(s=>({code:s.code,title:s.title,hint:hints.get(s.code)?.hint??null,before_review:hints.get(s.code)?.beforeReview??true,content:s.content??null,
    completed:s.completed_at!==null,completed_at:iso(s.completed_at),completed_by:s.completed_by_name??null,updated_at:iso(s.updated_at),updated_by:s.updated_by_name??null})),
   evidence:evidence.map(e=>({id:e.id,step_code:e.step_code??null,kind:e.kind,note:e.note,reference:e.reference??null,created_at:iso(e.created_at),created_by:e.created_by_name})),
   reviews:reviews.map(r=>({id:r.id,result:r.result,note:r.note,returned_to:r.returned_to_code??null,created_at:iso(r.created_at),created_by:r.created_by_name}))};
 }
 // Kilitli başlık: yoksa 404, kapalı/iptal ise 409, sürüm farklıysa 409.
 async function locked(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,number,status,version,method,effectiveness_result,title,owner_user_id::text AS owner_id,due_date::text AS due_date,
   audit_finding_id::text AS audit_finding_id,management_review_action_id::text AS review_action_id,risk_action_id::text AS risk_action_id FROM quality.corrective_actions WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.status!=='open') throw new HttpError(409,'CAPA_NOT_OPEN');
  if(version!==undefined && row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  return row;
 }
 const bump=(t,id,actorId,set='',values={})=>write(`UPDATE quality.corrective_actions SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
  {id,actorId,...values},t);
 // Sorumlu: etkin kullanıcı hesabı.
 async function activeUser(t,id) {
  const [user]=await query(`SELECT id::text AS id,full_name FROM system.users WHERE id=CAST(:id AS bigint) AND active`,{id},t);
  if(!user) throw new HttpError(422,'OWNER_NOT_ACTIVE');
  return user;
 }
 const result=async(t,id,status=200)=>({status,body:{item:await detail(t,id)}});
 return Object.freeze({
  async list(rawQuery,actor) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status!=='all'){where.push('a.status=:status');values.status=filter.status;}
   if(filter.mine){where.push('a.owner_user_id=CAST(:me AS bigint)');values.me=actor.id;}
   if(filter.q){where.push(`(a.number ILIKE :q ESCAPE '\\' OR a.title ILIKE :q ESCAPE '\\' OR n.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\'
    OR l.part_no ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR ow.full_name ILIKE :q ESCAPE '\\' OR au.number ILIKE :q ESCAPE '\\' OR mr.number ILIKE :q ESCAPE '\\' OR rk.number ILIKE :q ESCAPE '\\' OR ck.number ILIKE :q ESCAPE '\\' OR ckc.code ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS},(SELECT count(*)::int FROM quality.corrective_action_steps s WHERE s.action_id=a.id AND s.completed_at IS NOT NULL) AS steps_done,
     (SELECT count(*)::int FROM quality.corrective_action_steps s WHERE s.action_id=a.id) AS steps_total
     FROM ${FROM} ${sql} ORDER BY (a.status='open') DESC,a.due_date NULLS LAST,a.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:found(await transaction(t=>detail(t,value)))};
  },
  // Sorumlu seçimi için etkin kullanıcılar (yalnız ad).
  async owners(raw={}) {
   onlyQuery(raw,['limit','offset']);
   const {limit,offset}=paging(raw);
   const items=await transaction(t=>query(`SELECT id::text AS id,full_name FROM system.users
    WHERE active ORDER BY full_name,id LIMIT :limit OFFSET :offset`,{limit:limit+1,offset},t));
   return {items:items.slice(0,limit),has_more:items.length>limit,offset,limit};
  },
  // UYG raporundan, denetim bulgusundan, YGG kararından, risk önleminden, tutmayan kalite hedefinden ya da haklı müşteri şikâyetinden DÖF açar: adımlar yöntemden kopyalanır, D2 kaynağın tanımıyla başlar (tamamlanmamış).
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.create',parts:{body:input},
    conflicts:{corrective_actions_nonconformance_unique:'CAPA_EXISTS',corrective_actions_audit_finding_unique:'CAPA_EXISTS',corrective_actions_review_action_unique:'CAPA_EXISTS',corrective_actions_risk_action_unique:'CAPA_EXISTS',corrective_actions_objective_miss_unique:'CAPA_EXISTS',corrective_actions_customer_complaint_unique:'CAPA_EXISTS'}},async t=>{
    let source;
    if(input.nonconformanceId) {
     const [nc]=await write(`SELECT n.id::text AS id,n.number,n.description FROM quality.nonconformances n WHERE n.id=CAST(:id AS bigint) FOR SHARE`,{id:input.nonconformanceId},t);
     if(!nc) throw new HttpError(422,'NONCONFORMANCE_NOT_FOUND');
     source={type:'nonconformance',ncId:nc.id,findingId:null,actionId:null,riskActionId:null,description:nc.description,column:'nonconformance_id',id:nc.id,audit:{nonconformance_number:nc.number}};
    } else if(input.auditFindingId) {
     const f=await findingForCapa(t,input.auditFindingId);
     source={type:'audit_finding',ncId:null,findingId:f.id,actionId:null,riskActionId:null,description:f.description,column:'audit_finding_id',id:f.id,
      audit:{audit_number:f.audit_number,audit_finding_id:f.id,finding_sequence:f.sequence}};
    } else if(input.reviewActionId) {
     const r=await actionForCapa(t,input.reviewActionId);
     source={type:'management_review',ncId:null,findingId:null,actionId:r.id,riskActionId:null,description:r.description,column:'management_review_action_id',id:r.id,
      audit:{review_number:r.review_number,management_review_action_id:r.id,action_sequence:r.sequence}};
    } else if(input.objectiveMissId) {
     const m=await objectiveMissForCapa(t,input.objectiveMissId);
     source={type:'objective',ncId:null,findingId:null,actionId:null,riskActionId:null,missId:m.id,description:m.description,column:'objective_miss_id',id:m.id,
      audit:{objective_number:m.number,objective_miss_id:m.id}};
    } else if(input.complaintId) {
     const k=await complaintForCapa(t,input.complaintId);
     source={type:'customer_complaint',ncId:null,findingId:null,actionId:null,riskActionId:null,complaintId:k.id,description:k.description,column:'customer_complaint_id',id:k.id,
      audit:{complaint_number:k.number,customer_complaint_id:k.id}};
    } else {
     const k=await riskActionForCapa(t,input.riskActionId);
     source={type:'risk',ncId:null,findingId:null,actionId:null,riskActionId:k.id,description:k.description,column:'risk_action_id',id:k.id,
      audit:{risk_number:k.risk_number,risk_action_id:k.id,action_sequence:k.sequence}};
    }
    const [existing]=await query(`SELECT number FROM quality.corrective_actions WHERE ${source.column}=CAST(:id AS bigint) AND status<>'cancelled'`,{id:source.id},t);
    if(existing) throw new HttpError(409,'CAPA_EXISTS');
    const owner=await activeUser(t,input.ownerUserId);
    const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
    const number=formatCapaNumber(year,await nextNumber(t,{kind:'quality.corrective_action',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO quality.corrective_actions(created_by,updated_by,number,source_type,nonconformance_id,audit_finding_id,management_review_action_id,risk_action_id,objective_miss_id,customer_complaint_id,method,title,owner_user_id,due_date)
     VALUES(:actorId,:actorId,:number,:sourceType,CAST(:ncId AS bigint),CAST(:findingId AS bigint),CAST(:actionId AS bigint),CAST(:riskActionId AS bigint),CAST(:missId AS bigint),CAST(:complaintId AS bigint),:method,:title,CAST(:owner AS bigint),CAST(:dueDate AS date)) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,sourceType:source.type,ncId:source.ncId,findingId:source.findingId,actionId:source.actionId,riskActionId:source.riskActionId,missId:source.missId??null,complaintId:source.complaintId??null,method:input.method,title:input.title,owner:owner.id,dueDate:input.dueDate},t);
    const list=CAPA_METHODS[input.method].steps.map((s,i)=>({code:s.code,title:s.title,sort_order:i+1,content:s.code==='D2'?source.description.slice(0,4000):null}));
    await write(`INSERT INTO quality.corrective_action_steps(created_by,updated_by,action_id,code,title,sort_order,content)
     SELECT :actorId,:actorId,CAST(:id AS bigint),x.code,x.title,x.sort_order,x.content FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS x(code text,title text,sort_order int,content text) RETURNING id`,
     {actorId:context.actor.id,id,rows:JSON.stringify(list)},t);
    await audit(t,context,{action:'quality.corrective-action.opened',entityId:id,
     after:{number,source_type:source.type,...source.audit,method:input.method,title:input.title,owner_user_id:owner.id,due_date:input.dueDate}});
    return result(t,id,201);
   });
  },
  // Konu, sorumlu, termin.
  async assign(context,id,body) {
   const targetId=recordId(id), input=assignInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.assign',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const owner=input.ownerUserId===row.owner_id?{id:row.owner_id}:await activeUser(t,input.ownerUserId);
    await bump(t,targetId,context.actor.id,'title=:title,owner_user_id=CAST(:owner AS bigint),due_date=CAST(:dueDate AS date),',{title:input.title,owner:owner.id,dueDate:input.dueDate});
    await audit(t,context,{action:'quality.corrective-action.assigned',entityId:targetId,before:{title:row.title,owner_user_id:row.owner_id,due_date:row.due_date},
     after:{number:row.number,title:input.title,owner_user_id:owner.id,due_date:input.dueDate}});
    return result(t,targetId);
   });
  },
  // Adım içeriği ve tamamlanma. Etkin kararı verilmişse etkinlik öncesi adımlar kilitlidir (yalnız kapanış adımları değişir).
  async saveStep(context,id,body) {
   const targetId=recordId(id), input=stepInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.save-step',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const [step]=await write(`SELECT code,content,completed_at FROM quality.corrective_action_steps WHERE action_id=CAST(:id AS bigint) AND code=:code FOR UPDATE`,{id:targetId,code:input.code},t);
    if(!step) throw new HttpError(422,'INVALID_STEP');
    const definition=CAPA_METHODS[row.method]?.steps.find(s=>s.code===input.code);
    if(row.effectiveness_result==='effective' && (definition?.beforeReview??true)) throw new HttpError(409,'STEP_LOCKED');
    const wasDone=step.completed_at!==null;
    await write(`UPDATE quality.corrective_action_steps SET content=:content,
     completed_at=CASE WHEN :completed THEN COALESCE(completed_at,now()) ELSE NULL END,completed_by=CASE WHEN :completed THEN COALESCE(completed_by,:actorId) ELSE NULL END,
     updated_at=now(),updated_by=:actorId WHERE action_id=CAST(:id AS bigint) AND code=:code RETURNING id`,{id:targetId,code:input.code,content:input.content,completed:input.completed,actorId:context.actor.id},t);
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.corrective-action.step-saved',entityId:targetId,before:{code:input.code,content:step.content??null,completed:wasDone},
     after:{number:row.number,code:input.code,content:input.content,completed:input.completed}});
    return result(t,targetId);
   });
  },
  // Kanıt notu (yalnız eklenir). Sürüm istemez; DÖF açık olmalı.
  async addEvidence(context,id,body) {
   const targetId=recordId(id), input=evidenceInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.add-evidence',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId);
    if(input.stepCode) {
     const [step]=await query(`SELECT 1 FROM quality.corrective_action_steps WHERE action_id=CAST(:id AS bigint) AND code=:code`,{id:targetId,code:input.stepCode},t);
     if(!step) throw new HttpError(422,'INVALID_STEP');
    }
    const [{id:evidenceId}]=await write(`INSERT INTO quality.capa_evidence(created_by,action_id,step_code,note,reference) VALUES(:actorId,CAST(:id AS bigint),:stepCode,:note,:reference) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:targetId,stepCode:input.stepCode,note:input.note,reference:input.reference},t);
    await audit(t,context,{action:'quality.corrective-action.evidence-added',entityId:targetId,after:{number:row.number,evidence_id:evidenceId,step_code:input.stepCode,note:input.note,reference:input.reference}});
    return result(t,targetId,201);
   });
  },
  // Etkinlik kararı: etkinlik öncesi adımlar tamamlanmış olmalı. "Etkin değil" → yöntemin dönüş adımından itibaren adımlar yeniden açılır (içerik kalır).
  async verifyEffectiveness(context,id,body) {
   const targetId=recordId(id), input=reviewInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.verify-effectiveness',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(row.effectiveness_result==='effective') throw new HttpError(409,'ALREADY_EFFECTIVE');
    const method=CAPA_METHODS[row.method], list=await steps(t,targetId), required=new Set(method.steps.filter(s=>s.beforeReview).map(s=>s.code));
    const missing=list.filter(s=>required.has(s.code)&&s.completed_at===null).map(s=>s.code);
    if(missing.length) throw new HttpError(422,'STEPS_INCOMPLETE');
    const returnedTo=input.result==='not_effective'?method.reopenFrom:null;
    await write(`INSERT INTO quality.corrective_action_reviews(created_by,action_id,result,note,returned_to_code) VALUES(:actorId,CAST(:id AS bigint),:result,:note,:returnedTo) RETURNING id`,
     {actorId:context.actor.id,id:targetId,result:input.result,note:input.note,returnedTo},t);
    if(returnedTo) {
     const from=list.find(s=>s.code===returnedTo)?.sort_order??1;
     await write(`UPDATE quality.corrective_action_steps SET completed_at=NULL,completed_by=NULL,updated_at=now(),updated_by=:actorId
      WHERE action_id=CAST(:id AS bigint) AND sort_order>=:from RETURNING id`,{id:targetId,from,actorId:context.actor.id},t);
    }
    await bump(t,targetId,context.actor.id,`effectiveness_result=:result,effectiveness_at=now(),effectiveness_by=:actorId,`,{result:input.result});
    await audit(t,context,{action:'quality.corrective-action.effectiveness-verified',entityId:targetId,before:{effectiveness_result:row.effectiveness_result??null},
     after:{number:row.number,effectiveness_result:input.result,note:input.note,returned_to:returnedTo}});
    return result(t,targetId);
   });
  },
  // Kapanış: etkin kararı ve bütün adımlar tamam. Kapatma izni olan herkes kapatır (açan dahil).
  async close(context,id,body) {
   const targetId=recordId(id), input=closeInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.close',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(row.effectiveness_result!=='effective') throw new HttpError(422,'EFFECTIVENESS_REQUIRED');
    if((await steps(t,targetId)).some(s=>s.completed_at===null)) throw new HttpError(422,'STEPS_INCOMPLETE');
    await bump(t,targetId,context.actor.id,`status='closed',closed_at=now(),closed_by=:actorId,close_note=:note,`,{note:input.note});
    await audit(t,context,{action:'quality.corrective-action.closed',entityId:targetId,before:{status:'open'},after:{number:row.number,status:'closed',close_note:input.note}});
    // Denetim bulgusu kaynaklıysa bulgu da kapanır (K-118).
    if(row.audit_finding_id) {
     const closed=await closeFindingByCapa(t,{findingId:row.audit_finding_id,capaNumber:row.number,actorId:context.actor.id});
     if(closed) await appendAudit(t,{entityType:'quality.audits',entityId:closed.auditId,actorId:context.actor.id,requestId:context.requestId,action:'quality.audit.finding-closed',
      before:{finding_id:closed.findingId,status:'open'},after:{number:closed.auditNumber,finding_id:closed.findingId,sequence:closed.sequence,status:'closed',close_note:closed.note,capa_number:row.number}});
    }
    // YGG kararı kaynaklıysa karar da tamamlanır (K-123).
    if(row.review_action_id) {
     const done=await closeActionByCapa(t,{actionId:row.review_action_id,capaNumber:row.number,actorId:context.actor.id});
     if(done) await appendAudit(t,{entityType:'quality.management_reviews',entityId:done.reviewId,actorId:context.actor.id,requestId:context.requestId,action:'quality.management-review.action-completed',
      before:{action_id:done.actionId,status:'open'},after:{number:done.reviewNumber,action_id:done.actionId,sequence:done.sequence,status:'done',done_note:done.note,capa_number:row.number}});
    }
    // Risk önlemi kaynaklıysa önlem de tamamlanır (K-124).
    if(row.risk_action_id) {
     const done=await closeRiskActionByCapa(t,{actionId:row.risk_action_id,capaNumber:row.number,actorId:context.actor.id});
     if(done) await appendAudit(t,{entityType:'quality.risks',entityId:done.riskId,actorId:context.actor.id,requestId:context.requestId,action:'quality.risk.action-completed',
      before:{action_id:done.actionId,status:'open'},after:{number:done.riskNumber,action_id:done.actionId,sequence:done.sequence,status:'done',done_note:done.note,capa_number:row.number}});
    }
    return result(t,targetId);
   });
  },
  // İptal (yanlış açılmış DÖF): gerekçe zorunlu; rapora yeniden DÖF açılabilir.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'quality.corrective-actions.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    await bump(t,targetId,context.actor.id,`status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,`,{reason:input.reason});
    await audit(t,context,{action:'quality.corrective-action.cancelled',entityId:targetId,before:{status:'open'},after:{number:row.number,status:'cancelled',cancel_reason:input.reason}});
    return result(t,targetId);
   });
  },
  // UYG raporlarının DÖF'leri (iptal edilmemiş), rapor ekranı için.
  forNonconformances:(ids,t)=>ids.length?query(`SELECT a.nonconformance_id::text AS nonconformance_id,a.id::text AS id,a.number,a.status FROM quality.corrective_actions a
   WHERE a.nonconformance_id IN (:ids) AND a.status<>'cancelled'`,{ids},t):Promise.resolve([]),
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / DÖF (CAPA) doğrulama + veri erişimi + komutlar (K-094). DÖF UYG raporundan, denetim bulgusundan (K-118) ya da YGG kararından (K-123) ya da risk önleminden (K-124) açılır
 * (kaynakta iptal edilmemiş tek DÖF; bulgu kaynaklı DÖF kapanınca bulgu da kapanır;
 * eşzamanlı açılışta kısmi tekil indeks kazananı seçer, kaybeden 409 CAPA_EXISTS). Adımlar yöntemden (8D: D1–D8) kopyalanır; yöntem, kaynak türü ve
 * adım listesi bu dosyadadır, sonradan genişletilir. Adım kaydı içerik + tamamlanma; etkinlik kararı etkinlik öncesi adımlar (D1–D7) tamamken verilir,
 * "etkin değil" D4'ten itibaren adımları yeniden açar (içerik kalır, geçmiş quality.corrective_action_reviews'da), "etkin" o adımları kilitler.
 * Kapanış etkin kararı ve bütün adımlar (D8 dahil) tamamken, kapatma izni olan herkesçe yapılır. Kanıt yalnız metin notu ve belge yeridir (dosya yok,
 * 28 Kasım kararı); kanıt ve etkinlik geçmişi DB tetikleyicisiyle değiştirilemez. Her komut Idempotency-Key + sürüm kilidi + audit ile tek transaction'dadır.
 */
