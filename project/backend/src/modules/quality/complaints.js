// Müşteri şikâyetleri (K-142; AS9100 9.1.2, 8.2.1): kayıt → haklı / haklı değil kararı → yapılan → müşteriye cevap → kapanış.
// Kaydı ve sorumluyu "manage" izni olan kişi yazar; karar, yapılan, cevap ve kapanış şikâyetin sorumlusuna da açıktır. E-posta gönderilmez, verilen cevap yazılır.
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { nextNumber } from '../../core/numbering/index.js';
import { readSetting } from '../../core/app-settings.js';
import { QUALITY_PERMISSIONS } from './policies.js';
export const COMPLAINT_CHANNELS=Object.freeze(['phone','email','visit','other']);
export const COMPLAINT_TOPICS=Object.freeze(['dimension','surface','missing','delay','packaging','document','communication','other']);
export const COMPLAINT_VERDICTS=Object.freeze(['justified','unjustified']);
const LIST_STATUSES=['open','unanswered','late','closed','cancelled','all'];
// SKY-YYYY-NNNN.
export const formatComplaintNumber=(year,value)=>`SKY-${year}-${String(value).padStart(4,'0')}`;
const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const text=(value,max,code)=>{if(typeof value!=='string'||!value.trim()) throw bad(code);return requiredText(value,max,code,{multiline:true});};
function dayValue(value,code) {
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw bad(code);
 const date=new Date(value+'T00:00:00Z');
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value) throw bad(code);
 return value;
}
const optionalId=(value,code)=>value===undefined||value===null||value===''?null:bodyId(value,code);
export function complaintInput(body,{update=false}={}) {
 plainBody(body,['customer_id','shipment_id','part_id','received_on','channel','topic','description','owner_user_id','due_date',...(update?['version']:[])]);
 if(!COMPLAINT_CHANNELS.includes(body.channel)) throw bad('INVALID_COMPLAINT_CHANNEL');
 if(!COMPLAINT_TOPICS.includes(body.topic)) throw bad('INVALID_COMPLAINT_TOPIC');
 const receivedOn=dayValue(body.received_on,'INVALID_DATE'), dueDate=dayValue(body.due_date,'INVALID_DUE_DATE');
 if(dueDate<receivedOn) throw bad('COMPLAINT_DUE_BEFORE_RECEIVED');
 return {customerId:bodyId(body.customer_id,'INVALID_CUSTOMER'),shipmentId:optionalId(body.shipment_id,'INVALID_SHIPMENT'),partId:optionalId(body.part_id,'INVALID_PART'),receivedOn,channel:body.channel,topic:body.topic,
  description:text(body.description,4000,'INVALID_COMPLAINT_TEXT'),ownerId:bodyId(body.owner_user_id,'INVALID_OWNER'),dueDate,...(update?{version:versionValue(body.version)}:{})};
}
export function decideInput(body) {
 plainBody(body,['version','verdict','reason']);
 if(!COMPLAINT_VERDICTS.includes(body.verdict)) throw bad('INVALID_COMPLAINT_VERDICT');
 return {version:versionValue(body.version),verdict:body.verdict,reason:text(body.reason,2000,'COMPLAINT_REASON_REQUIRED')};
}
export function actionInput(body) {
 plainBody(body,['version','action_taken']);
 return {version:versionValue(body.version),actionTaken:text(body.action_taken,4000,'INVALID_COMPLAINT_ACTION')};
}
export function answerInput(body) {
 plainBody(body,['version','answered_on','answer']);
 return {version:versionValue(body.version),answeredOn:dayValue(body.answered_on,'INVALID_DATE'),answer:text(body.answer,4000,'INVALID_COMPLAINT_ANSWER')};
}
const closeInput=body=>{plainBody(body,['version']);return {version:versionValue(body.version)};};
const cancelInput=body=>{plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:text(body.reason,1000,'REASON_REQUIRED')};};
// Aynı müşteriden aynı konuda daha önce gelmiş (iptal edilmemiş) şikâyet. "Diğer" konusu eşleştirilmez.
const REPEAT=`e.customer_id=k.customer_id AND e.topic=k.topic AND k.topic<>'other' AND e.id<k.id AND e.status<>'cancelled'`;
const COLUMNS=`k.id::text AS id,k.number,k.status,k.version,k.received_on::text AS received_on,k.channel,k.topic,k.description,k.due_date::text AS due_date,
 k.verdict,k.verdict_reason,k.verdict_at,vu.full_name AS verdict_by_name,k.action_taken,k.answered_on::text AS answered_on,k.answer,au.full_name AS answered_by_name,
 k.ended_at,eu.full_name AS ended_by_name,k.cancel_reason,k.created_at,cu.full_name AS created_by_name,k.owner_user_id::text AS owner_id,ow.full_name AS owner_name,
 c.id::text AS customer_id,c.code AS customer_code,p.legal_name AS customer_name,
 s.id::text AS shipment_id,s.number AS shipment_number,s.shipped_on::text AS shipped_on,s.quantity::text AS shipment_quantity,w.number AS work_order_number,
 pt.id::text AS part_id,pt.part_no,pt.name AS part_name,a.id::text AS capa_id,a.number AS capa_number,a.status AS capa_status,
 (k.status='open' AND k.answered_on IS NULL AND k.due_date<${TODAY}) AS late,
 EXISTS (SELECT 1 FROM quality.customer_complaints e WHERE ${REPEAT}) AS repeated`;
const FROM=`quality.customer_complaints k JOIN sales.customers c ON c.id=k.customer_id JOIN accounting.parties p ON p.id=c.party_id JOIN system.users ow ON ow.id=k.owner_user_id
 LEFT JOIN sales.shipments s ON s.id=k.shipment_id LEFT JOIN production.work_orders w ON w.id=s.work_order_id LEFT JOIN production.parts pt ON pt.id=k.part_id
 LEFT JOIN quality.corrective_actions a ON a.customer_complaint_id=k.id AND a.status<>'cancelled'
 LEFT JOIN system.users cu ON cu.id=k.created_by LEFT JOIN system.users vu ON vu.id=k.verdict_by LEFT JOIN system.users au ON au.id=k.answered_by LEFT JOIN system.users eu ON eu.id=k.ended_by`;
const present=row=>({id:row.id,number:row.number,status:row.status,version:row.version,received_on:row.received_on,channel:row.channel,topic:row.topic,description:row.description,due_date:row.due_date,late:row.late===true,
 customer:{id:row.customer_id,code:row.customer_code,name:row.customer_name},owner:{id:row.owner_id,name:row.owner_name},
 shipment:row.shipment_id?{id:row.shipment_id,number:row.shipment_number,shipped_on:row.shipped_on??null,quantity:trimDecimal(row.shipment_quantity),work_order_number:row.work_order_number}:null,
 part:row.part_id?{id:row.part_id,part_no:row.part_no,name:row.part_name??null}:null,
 verdict:row.verdict?{value:row.verdict,reason:row.verdict_reason,by:row.verdict_by_name,at:iso(row.verdict_at)}:null,action_taken:row.action_taken??null,
 answer:row.answered_on?{on:row.answered_on,text:row.answer,by:row.answered_by_name}:null,
 capa:row.capa_id?{id:row.capa_id,number:row.capa_number,status:row.capa_status}:null,repeated:row.repeated===true,
 // İkinci kez gelen şikâyette DÖF önerilir (zorunlu değil).
 capa_suggested:row.repeated===true&&!row.capa_id&&row.verdict!=='unjustified'&&row.status!=='cancelled',
 ended:row.ended_at?{at:iso(row.ended_at),by:row.ended_by_name,reason:row.cancel_reason??null}:null,created_at:iso(row.created_at),created_by:row.created_by_name??null});
// Sorumlu olabilecek hesaplar: etkin ve şikâyetleri görebilen.
const OWNERS=`SELECT u.id::text AS id,u.full_name FROM system.users u WHERE u.active AND EXISTS (SELECT 1 FROM system.user_roles ur JOIN system.roles r ON r.id=ur.role_id
 JOIN system.role_permissions rp ON rp.role_id=r.id JOIN system.permissions pe ON pe.id=rp.permission_id WHERE ur.user_id=u.id AND r.active AND pe.code='${QUALITY_PERMISSIONS.complaintsRead}')`;
const SHIPMENTS=`SELECT s.id::text AS id,s.number,s.shipped_on::text AS shipped_on,s.quantity::text AS quantity,l.part_id::text AS part_id,l.part_no,o.customer_id::text AS customer_id
 FROM sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id WHERE s.status='shipped'`;

export function createComplaints(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.customer_complaints',...entry,actorId:context.actor.id,requestId:context.requestId});
 const get=async(id,t)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE k.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 // Komut yanıtı kısa; ekran ayrıntıyı GET ile okur.
 const reply=async(t,id,status=200)=>({status,body:{item:(await query('SELECT id::text AS id,number,status,version FROM quality.customer_complaints WHERE id=CAST(:id AS bigint)',{id},t))[0]}});
 const manages=actor=>actor.permissions.includes(QUALITY_PERMISSIONS.complaintsManage);
 const mayHandle=(actor,row)=>manages(actor)||row.owner_id===String(actor.id);
 async function locked(t,context,id,version) {
  await write('SELECT id FROM quality.customer_complaints WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const row=found(await get(id,t));
  if(!mayHandle(context.actor,row)) throw new HttpError(403,'NOT_COMPLAINT_OWNER');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!=='open') throw new HttpError(409,'COMPLAINT_ENDED');
  return row;
 }
 const change=(t,id,actorId,set,values={})=>write(`UPDATE quality.customer_complaints SET ${set},version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id,actorId,...values},t);
 async function notFuture(t,date) {
  const [{future}]=await query(`SELECT CAST(:date AS date)>${TODAY} AS future`,{date},t);
  if(future) throw new HttpError(422,'COMPLAINT_DATE_IN_FUTURE');
 }
 // Müşteri, sevkiyat, parça ve sorumlu birbirine uymalı. Sevkiyat seçilip parça seçilmediyse parça sevkiyattan alınır.
 async function links(t,input,row=null) {
  await notFuture(t,input.receivedOn);
  if(row?.customer_id!==input.customerId) {
   const [customer]=await query(`SELECT c.id FROM sales.customers c WHERE c.id=CAST(:id AS bigint) FOR SHARE`,{id:input.customerId},t);
   if(!customer) throw new HttpError(422,'COMPLAINT_CUSTOMER_INVALID');
  }
  let partId=input.partId;
  if(input.shipmentId) {
   const [shipment]=await query(`${SHIPMENTS} AND s.id=CAST(:id AS bigint)`,{id:input.shipmentId},t);
   if(shipment?.customer_id!==input.customerId) throw new HttpError(422,'COMPLAINT_SHIPMENT_INVALID');
   if(partId&&shipment.part_id!==partId) throw new HttpError(422,'COMPLAINT_PART_MISMATCH');
   partId=shipment.part_id??null;
  } else if(partId) {
   const [part]=await query('SELECT customer_id::text AS customer_id FROM production.parts WHERE id=CAST(:id AS bigint)',{id:partId},t);
   if(part?.customer_id!==input.customerId) throw new HttpError(422,'COMPLAINT_PART_INVALID');
  }
  if(row?.owner_id!==input.ownerId) {
   const [owner]=await query(`${OWNERS} AND u.id=CAST(:id AS bigint)`,{id:input.ownerId},t);
   if(!owner) throw new HttpError(422,'COMPLAINT_OWNER_INVALID');
  }
  return {...input,partId};
 }
 const view=input=>({customer_id:input.customerId,shipment_id:input.shipmentId,part_id:input.partId,received_on:input.receivedOn,channel:input.channel,topic:input.topic,description:input.description,
  owner_user_id:input.ownerId,due_date:input.dueDate});
 const FIELDS=['customer_id','shipment_id','part_id','received_on','channel','topic','description','owner_user_id','due_date'];
 const CAST={customer_id:'bigint',shipment_id:'bigint',part_id:'bigint',owner_user_id:'bigint',received_on:'date',due_date:'date'};
 const slot=name=>CAST[name]?`CAST(:${name} AS ${CAST[name]})`:`:${name}`;
 return Object.freeze({
  async list(raw) {
   onlyQuery(raw,['q','status','customer_id','topic','limit','offset']);
   const status=raw.status??'open', page=paging(raw), q=searchText(raw.q), where=[], args={limit:page.limit,offset:page.offset};
   if(!LIST_STATUSES.includes(status)||(raw.topic!==undefined&&!COMPLAINT_TOPICS.includes(raw.topic))) throw bad('INVALID_FILTER');
   if(status==='unanswered') where.push(`k.status='open' AND k.answered_on IS NULL`);
   else if(status==='late') where.push(`k.status='open' AND k.answered_on IS NULL AND k.due_date<${TODAY}`);
   else if(status!=='all'){where.push('k.status=:status');args.status=status;}
   if(raw.topic!==undefined){where.push('k.topic=:topic');args.topic=raw.topic;}
   if(raw.customer_id!==undefined){where.push('k.customer_id=CAST(:customerId AS bigint)');args.customerId=bodyId(raw.customer_id,'INVALID_FILTER');}
   if(q){where.push(`(${['k.number','k.description','c.code','p.legal_name','s.number','pt.part_no','ow.full_name'].map(x=>`${x} ILIKE :q ESCAPE '\\'`).join(' OR ')})`);args.q=likePattern(q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (k.status='open') DESC,(k.answered_on IS NULL) DESC,CASE WHEN k.status='open' THEN k.due_date END,k.id DESC LIMIT :limit OFFSET :offset`,args,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,args,t);
    return {items:rows.map(present),total,limit:page.limit,offset:page.offset};
   });
  },
  async detail(actor,id) {
   const value=recordId(id);
   return transaction(async t=>{
    const row=found(await get(value,t));
    const previous=await query(`SELECT e.id::text AS id,e.number,e.received_on::text AS received_on,e.verdict,e.status FROM quality.customer_complaints k JOIN quality.customer_complaints e ON ${REPEAT}
     WHERE k.id=CAST(:id AS bigint) ORDER BY e.id DESC LIMIT 20`,{id:value},t);
    return {item:{...present(row),previous,can_handle:row.status==='open'&&mayHandle(actor,row)}};
   });
  },
  // Form seçenekleri: müşteriler, sorumlu olabilecek kişiler ve önerilen cevap süresi.
  async options() {
   return transaction(async t=>({response_days:await readSetting(db,'complaint_response_days',t),owners:await query(`${OWNERS} ORDER BY lower(u.full_name),u.id`,{},t),
    customers:await query('SELECT c.id::text AS id,c.code,p.legal_name AS name FROM sales.customers c JOIN accounting.parties p ON p.id=c.party_id ORDER BY c.code',{},t)}));
  },
  // Seçilen müşterinin parçaları ve son 200 sevkiyatı.
  async links(raw) {
   onlyQuery(raw,['customer_id']);
   const id=bodyId(raw.customer_id,'INVALID_CUSTOMER');
   return transaction(async t=>({parts:await query('SELECT id::text AS id,part_no,name FROM production.parts WHERE customer_id=CAST(:id AS bigint) ORDER BY part_no LIMIT 2000',{id},t),
    shipments:(await query(`${SHIPMENTS} AND o.customer_id=CAST(:id AS bigint) ORDER BY s.shipped_on DESC,s.id DESC LIMIT 200`,{id},t))
     .map(({customer_id:_customer,...row})=>({...row,quantity:trimDecimal(row.quantity)}))}));
  },
  async create(context,body) {
   const input=complaintInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.create',parts:{body:input}},async t=>{
    const values=view(await links(t,input)), year=Number(input.receivedOn.slice(0,4));
    const number=formatComplaintNumber(year,await nextNumber(t,{kind:'quality.customer_complaint',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO quality.customer_complaints(created_by,updated_by,number,${FIELDS}) VALUES(:actorId,:actorId,:number,${FIELDS.map(slot)}) RETURNING id::text AS id`,{actorId:context.actor.id,number,...values},t);
    await audit(t,context,{action:'quality.complaint.created',entityId:id,after:{number,...values}});
    return reply(t,id,201);
   });
  },
  async update(context,id,body) {
   const targetId=recordId(id), input=complaintInput(body,{update:true});
   return runCommand(transaction,context,{name:'quality.complaints.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version), values=view(await links(t,input,row));
    if(row.answered_on&&row.answered_on<input.receivedOn) throw new HttpError(422,'COMPLAINT_ANSWER_BEFORE_RECEIVED');
    await change(t,targetId,context.actor.id,FIELDS.map(name=>`${name}=${slot(name)}`).join(','),values);
    await audit(t,context,{action:'quality.complaint.updated',entityId:targetId,before:Object.fromEntries(FIELDS.map(name=>[name,row[name==='owner_user_id'?'owner_id':name]])),after:{number:row.number,...values}});
    return reply(t,targetId);
   });
  },
  // Haklı mı? Kapanana kadar değiştirilebilir; DÖF'ü olan şikâyet "haklı değil" yapılamaz.
  async decide(context,id,body) {
   const targetId=recordId(id), input=decideInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.decide',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version);
    if(input.verdict==='unjustified'&&row.capa_id) throw new HttpError(409,'COMPLAINT_HAS_CAPA');
    await change(t,targetId,context.actor.id,'verdict=:verdict,verdict_reason=:reason,verdict_at=now(),verdict_by=:actorId',{verdict:input.verdict,reason:input.reason});
    await audit(t,context,{action:'quality.complaint.decided',entityId:targetId,before:{verdict:row.verdict,verdict_reason:row.verdict_reason},after:{number:row.number,verdict:input.verdict,verdict_reason:input.reason}});
    return reply(t,targetId);
   });
  },
  async recordAction(context,id,body) {
   const targetId=recordId(id), input=actionInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.record-action',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version);
    await change(t,targetId,context.actor.id,'action_taken=:actionTaken',{actionTaken:input.actionTaken});
    await audit(t,context,{action:'quality.complaint.action-recorded',entityId:targetId,before:{action_taken:row.action_taken},after:{number:row.number,action_taken:input.actionTaken}});
    return reply(t,targetId);
   });
  },
  async recordAnswer(context,id,body) {
   const targetId=recordId(id), input=answerInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.record-answer',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version);
    await notFuture(t,input.answeredOn);
    if(input.answeredOn<row.received_on) throw new HttpError(422,'COMPLAINT_ANSWER_BEFORE_RECEIVED');
    await change(t,targetId,context.actor.id,'answered_on=CAST(:answeredOn AS date),answer=:answer,answered_by=:actorId',{answeredOn:input.answeredOn,answer:input.answer});
    await audit(t,context,{action:'quality.complaint.answered',entityId:targetId,before:{answered_on:row.answered_on,answer:row.answer},after:{number:row.number,answered_on:input.answeredOn,answer:input.answer}});
    return reply(t,targetId);
   });
  },
  // Karar ve müşteriye cevap yazılmadan, haklıysa ne yapıldığı da yazılmadan kapanmaz.
  async close(context,id,body) {
   const targetId=recordId(id), input=closeInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.close',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version);
    if(!row.verdict) throw new HttpError(422,'COMPLAINT_VERDICT_REQUIRED');
    if(row.verdict==='justified'&&!row.action_taken) throw new HttpError(422,'COMPLAINT_ACTION_REQUIRED');
    if(!row.answered_on) throw new HttpError(422,'COMPLAINT_ANSWER_REQUIRED');
    await change(t,targetId,context.actor.id,`status='closed',ended_at=now(),ended_by=:actorId`);
    await audit(t,context,{action:'quality.complaint.closed',entityId:targetId,before:{status:'open'},after:{number:row.number,status:'closed'}});
    return reply(t,targetId);
   });
  },
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'quality.complaints.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,context,targetId,input.version);
    if(row.capa_id) throw new HttpError(409,'COMPLAINT_HAS_CAPA');
    await change(t,targetId,context.actor.id,`status='cancelled',ended_at=now(),ended_by=:actorId,cancel_reason=:reason`,{reason:input.reason});
    await audit(t,context,{action:'quality.complaint.cancelled',entityId:targetId,reason:input.reason,before:{status:'open'},after:{number:row.number,status:'cancelled'}});
    return reply(t,targetId);
   });
  },
 });
}
// DÖF modülü için: haklı bulunmuş, iptal edilmemiş şikâyet (çağıranın transaction'ında; karar aynı anda değişemez).
export async function complaintForCapa(t,id) {
 requireTransaction(t);
 const [row]=await t.sequelize.query(`SELECT k.id::text AS id,k.number,k.status,k.verdict,k.description,c.code FROM quality.customer_complaints k JOIN sales.customers c ON c.id=k.customer_id
  WHERE k.id=CAST(:id AS bigint) FOR SHARE OF k`,{replacements:{id},transaction:t,type:QueryTypes.SELECT});
 if(!row) throw new HttpError(422,'COMPLAINT_NOT_FOUND');
 if(row.status==='cancelled') throw new HttpError(409,'COMPLAINT_ENDED');
 if(row.verdict!=='justified') throw new HttpError(422,'COMPLAINT_NOT_JUSTIFIED');
 return {id:row.id,number:row.number,description:`Müşteri şikâyeti ${row.number} (${row.code}): ${row.description}`};
}
// Yönetim gözden geçirmesi rakamları: dönemde gelen şikâyetler ve şu an açık olanlar.
export async function complaintSummary(t,{periodFrom,periodTo}) {
 const run=(sql,replacements={})=>t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});
 const [row]=await run(`SELECT count(*)::int AS total,count(*) FILTER (WHERE verdict='justified')::int AS justified,count(*) FILTER (WHERE verdict='unjustified')::int AS unjustified,
  count(*) FILTER (WHERE answered_on>due_date)::int AS answered_late FROM quality.customer_complaints WHERE status<>'cancelled' AND received_on BETWEEN CAST(:periodFrom AS date) AND CAST(:periodTo AS date)`,{periodFrom,periodTo});
 const [now]=await run(`SELECT count(*)::int AS open,count(*) FILTER (WHERE answered_on IS NULL AND due_date<${TODAY})::int AS late FROM quality.customer_complaints WHERE status='open'`);
 return {...row,open_now:now.open,late_now:now.late};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / müşteri şikâyetleri doğrulama + veri erişimi + komutlar (K-142). Tablo: quality.customer_complaints.
 * Bağlantılar: DÖF (customer_complaint_id), YGG rakamları (complaintSummary), zil (alerts.js), genel arama, Kalite ana ekranı. İzinler: quality.complaints.read / manage.
 */
