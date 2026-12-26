// Eğitim kayıtları (K-140; AS9100 7.2, 7.3; belge K-141): konu listesi, eğitim (planlandı → yapıldı → değerlendirildi), kişi durumu.
// Atölyeyi durdurmaz: eksik eğitim tablette uyarı olarak görünür (forStaff). Kayıt silinmez.
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,booleanValue,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { nextNumber } from '../../core/numbering/index.js';
import { settingSql } from '../../core/app-settings.js';
import { STAFF_PERMISSIONS } from './policies.js';
export const TRAINING_CATEGORIES=Object.freeze(['technical','quality','safety','awareness','other']);
export const TRAINING_STATES=Object.freeze(['missing','expired','not_effective','expiring','valid']);
export const TRAINING_DELIVERIES=Object.freeze(['internal','external']);
export const MAX_TRAINEES=200;
const LIST_STATUSES=['open','planned','evaluation','documents','completed','cancelled','all'];
export const formatTrainingNumber=(year,value)=>`EGT-${year}-${String(value).padStart(4,'0')}`;
const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
function dayValue(value) {
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw bad('INVALID_DATE');
 const date=new Date(value+'T00:00:00Z');
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value) throw bad('INVALID_DATE');
 return value;
}
// Kişi listesi: tekrarsız, en az 1, en çok 200. read(item) → satır.
function people(list,read) {
 if(!Array.isArray(list)||!list.length||list.length>MAX_TRAINEES) throw bad('INVALID_TRAINEES');
 const rows=list.map(read);
 if(new Set(rows.map(row=>row.staff_id)).size!==rows.length) throw bad('INVALID_TRAINEES');
 return rows;
}
export function topicInput(body,{update=false}={}) {
 plainBody(body,['name','category','repeat_months','required_for_all',...(update?['version','active']:[])]);
 if(!TRAINING_CATEGORIES.includes(body.category)) throw bad('INVALID_TRAINING_CATEGORY');
 const months=body.repeat_months??null;
 if(months!==null&&(!Number.isInteger(months)||months<1||months>120)) throw bad('INVALID_REPEAT_MONTHS');
 return {name:requiredText(body.name,160,'INVALID_TOPIC_NAME'),category:body.category,repeat_months:months,required_for_all:booleanValue(body.required_for_all,'INVALID_REQUIRED_FOR_ALL'),
  ...(update?{version:versionValue(body.version),active:booleanValue(body.active,'INVALID_ACTIVE')}:{})};
}
export function trainingInput(body,{update=false}={}) {
 plainBody(body,['topic_id','delivery','planned_on','trainer','responsible_staff_id','notes','staff_ids',...(update?['version']:[])]);
 if(!TRAINING_DELIVERIES.includes(body.delivery)) throw bad('INVALID_TRAINING_DELIVERY');
 return {topicId:bodyId(body.topic_id,'INVALID_TRAINING_TOPIC'),delivery:body.delivery,plannedOn:dayValue(body.planned_on),trainer:requiredText(body.trainer,160,'INVALID_TRAINER'),
  responsibleId:bodyId(body.responsible_staff_id,'INVALID_TRAINING_RESPONSIBLE'),notes:longText(body.notes,2000,'INVALID_NOTES'),
  staffIds:people(body.staff_ids,id=>({staff_id:bodyId(id,'INVALID_TRAINEES')})).map(row=>row.staff_id),...(update?{version:versionValue(body.version)}:{})};
}
export function completeInput(body) {
 plainBody(body,['version','held_on','participants']);
 const participants=people(body.participants,item=>{plainBody(item,['staff_id','attended']);return {staff_id:bodyId(item.staff_id,'INVALID_TRAINEES'),attended:booleanValue(item.attended,'INVALID_TRAINEES')};});
 if(!participants.some(row=>row.attended)) throw bad('NOBODY_ATTENDED');
 return {version:versionValue(body.version),heldOn:dayValue(body.held_on),participants};
}
export function evaluateInput(body) {
 plainBody(body,['version','results','replan_on']);
 const results=people(body.results,item=>{
  plainBody(item,['staff_id','result','note']);
  if(!['effective','not_effective'].includes(item.result)) throw bad('INVALID_TRAINING_RESULT');
  const note=longText(item.note,1000,'INVALID_NOTES');
  if(item.result==='not_effective'&&!note) throw bad('RESULT_NOTE_REQUIRED');
  return {staff_id:bodyId(item.staff_id,'INVALID_TRAINEES'),result:item.result,note};
 });
 // Etkili değilse eğitim yeniden planlanır: gün zorunludur.
 const failed=results.some(row=>row.result==='not_effective');
 if(failed!==(body.replan_on!==undefined&&body.replan_on!==null)) throw bad('REPLAN_DATE_REQUIRED');
 return {version:versionValue(body.version),results,replanOn:failed?dayValue(body.replan_on):null};
}
// Belge: iç eğitimde imzalı katılım formunun yeri, dış eğitimde katılan kişilerin sertifikası (no ve yeri birlikte; geçerlilik isteğe bağlı). Boş bırakılan "belge eksik" kalır.
export function documentsInput(body) {
 plainBody(body,['version','document_place','certificates']);
 const internal=body.certificates===undefined;
 if(internal===(body.document_place===undefined)) throw bad('INVALID_TRAINING_DOCUMENTS');
 return {version:versionValue(body.version),place:internal?longText(body.document_place,200,'INVALID_DOCUMENT_PLACE'):null,certificates:internal?null:people(body.certificates,item=>{
  plainBody(item,['staff_id','number','place','valid_until']);
  const no=longText(item.number,100,'INVALID_CERTIFICATE_NO'), place=longText(item.place,200,'INVALID_DOCUMENT_PLACE'), until=item.valid_until??null;
  if((no===null)!==(place===null)||(until!==null&&no===null)) throw bad('INCOMPLETE_CERTIFICATE');
  return {staff_id:bodyId(item.staff_id,'INVALID_TRAINEES'),number:no,place,valid_until:until===null?null:dayValue(until)};
 })};
}
function reasonInput(body) {plainBody(body,['version','reason']);if(typeof body.reason!=='string'||!body.reason.trim()) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON',{multiline:true})};}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Değerlendirme günü: eğitim günü + sistem ayarı (varsayılan 30 gün).
const EVALUATION_DUE=`(tr.held_on+${settingSql('training_evaluation_days')})`;
// Yapılmış eğitimin belgesi eksik mi? İç: imzalı formun yeri; dış: katılan herkesin sertifikası.
const DOCUMENTS_MISSING=`(tr.status='completed' AND CASE tr.delivery WHEN 'internal' THEN tr.document_place IS NULL
 ELSE EXISTS (SELECT 1 FROM system.training_participants p WHERE p.training_id=tr.id AND p.attended AND p.certificate_no IS NULL) END)`;
const day=(column,name)=>`to_char(${column},'YYYY-MM-DD') AS ${name}`;
const COLUMNS=`tr.id::text AS id,tr.number,tr.delivery,tr.document_place,${DOCUMENTS_MISSING} AS documents_missing,tr.status,tr.version,tr.trainer,tr.notes,${day('tr.planned_on','planned_on')},${day('tr.held_on','held_on')},${day(EVALUATION_DUE,'evaluation_due_on')},
 (tr.status='completed' AND tr.evaluated_at IS NULL AND ${EVALUATION_DUE}<=${TODAY}) AS evaluation_waiting,(tr.status='planned' AND tr.planned_on<${TODAY}) AS late,
 tp.id::text AS topic_id,tp.name AS topic_name,tp.category,tp.repeat_months,rs.id::text AS responsible_id,rs.full_name AS responsible_name,rs.user_id::text AS responsible_user_id,
 tr.completed_at,cu.full_name AS completed_by_name,tr.evaluated_at,eu.full_name AS evaluated_by_name,tr.cancelled_at,xu.full_name AS cancelled_by_name,tr.cancel_reason,
 src.id::text AS source_id,src.number AS source_number,tr.created_at,nu.full_name AS created_by_name,
 (SELECT count(*)::int FROM system.training_participants p WHERE p.training_id=tr.id) AS invited,
 (SELECT count(*)::int FROM system.training_participants p WHERE p.training_id=tr.id AND p.attended) AS attended,
 (SELECT count(*)::int FROM system.training_participants p WHERE p.training_id=tr.id AND p.result='not_effective') AS not_effective`;
const FROM=`system.trainings tr JOIN system.training_topics tp ON tp.id=tr.topic_id JOIN system.staff rs ON rs.id=tr.responsible_staff_id LEFT JOIN system.trainings src ON src.id=tr.repeat_of_id
 LEFT JOIN system.users nu ON nu.id=tr.created_by LEFT JOIN system.users cu ON cu.id=tr.completed_by LEFT JOIN system.users eu ON eu.id=tr.evaluated_by LEFT JOIN system.users xu ON xu.id=tr.cancelled_by`;
const event=(at,by,extra={})=>at?{at:iso(at),by:by??null,...extra}:null;
const present=row=>({id:row.id,number:row.number,status:row.status,version:row.version,topic:{id:row.topic_id,name:row.topic_name,category:row.category,repeat_months:row.repeat_months},trainer:row.trainer,notes:row.notes??null,delivery:row.delivery,document_place:row.document_place??null,documents_missing:row.documents_missing===true,
 planned_on:row.planned_on,late:row.late===true,held_on:row.held_on??null,evaluation_due_on:row.evaluation_due_on??null,evaluation_waiting:row.evaluation_waiting===true,
 responsible:{staff_id:row.responsible_id,name:row.responsible_name},counts:{invited:row.invited,attended:row.attended,not_effective:row.not_effective},
 completed:event(row.completed_at,row.completed_by_name),evaluated:event(row.evaluated_at,row.evaluated_by_name),cancelled:event(row.cancelled_at,row.cancelled_by_name,{reason:row.cancel_reason}),
 repeat_of:row.source_id?{id:row.source_id,number:row.source_number}:null,created_at:iso(row.created_at),created_by:row.created_by_name??null});
// Kişi × konu durumu: kişinin o konudaki son eğitimi. Kapsam: etkin personel, etkin konu; kişi eğitimi almışsa ya da konu herkes için zorunluysa.
// Geçerlilik: konunun tekrar süresi ile sertifikanın bitişinden erken olanı.
// Öncelik: etkili değil → süresi geçti → yaklaşıyor → geçerli; hiç almadıysa "almadı".
export const PERSON_STATUS=`SELECT s.id AS staff_id,s.full_name,s.employee_no,j.name AS job_title_name,tp.id AS topic_id,tp.name AS topic_name,tp.category,tp.required_for_all,l.training_id,l.number,l.held_on,v.valid_until,
  (SELECT min(n.planned_on) FROM system.trainings n JOIN system.training_participants np ON np.training_id=n.id WHERE n.status='planned' AND n.topic_id=tp.id AND np.staff_id=s.id) AS next_on,
  CASE WHEN l.training_id IS NULL THEN 'missing' WHEN l.result='not_effective' THEN 'not_effective' WHEN v.valid_until<${TODAY} THEN 'expired'
   WHEN v.valid_until<=${TODAY}+${settingSql('training_due_days')} THEN 'expiring' ELSE 'valid' END AS state
 FROM system.staff s JOIN system.job_titles j ON j.id=s.job_title_id CROSS JOIN system.training_topics tp
 LEFT JOIN (SELECT DISTINCT ON (p.staff_id,x.topic_id) p.staff_id,x.topic_id,x.id AS training_id,x.number,x.held_on,p.result,p.certificate_valid_until FROM system.training_participants p JOIN system.trainings x ON x.id=p.training_id
  WHERE x.status='completed' AND p.attended ORDER BY p.staff_id,x.topic_id,x.held_on DESC,x.id DESC) l ON l.staff_id=s.id AND l.topic_id=tp.id
 CROSS JOIN LATERAL (SELECT LEAST((l.held_on+make_interval(months=>tp.repeat_months))::date,l.certificate_valid_until) AS valid_until) v
 WHERE s.active AND tp.active AND (l.training_id IS NOT NULL OR tp.required_for_all)`;

const certificate=p=>({number:p.certificate_no,place:p.certificate_place,valid_until:p.certificate_valid_until});
export function createTrainings(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'system.trainings',...entry,actorId:context.actor.id,requestId:context.requestId});
 const get=async(id,t)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE tr.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 // Komut yanıtı kısa; ekran ayrıntıyı GET ile okur.
 const reply=async(t,id,status=200,extra={})=>({status,body:{item:(await query(`SELECT id::text AS id,number,status,version FROM system.trainings WHERE id=CAST(:id AS bigint)`,{id},t))[0],...extra}});
 // Eğitimi kilitler; sürüm ve durum denetlenir.
 async function locked(t,id,version,status) {
  await write('SELECT id FROM system.trainings WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const row=found(await get(id,t));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!==status) throw new HttpError(409,'TRAINING_STATUS_INVALID');
  return row;
 }
 const participants=async(t,id)=>query(`SELECT p.staff_id::text AS staff_id,s.full_name,s.employee_no,s.active,j.name AS job_title_name,p.attended,p.result,p.result_note,p.certificate_no,p.certificate_place,${day('p.certificate_valid_until','certificate_valid_until')}
  FROM system.training_participants p JOIN system.staff s ON s.id=p.staff_id JOIN system.job_titles j ON j.id=s.job_title_id WHERE p.training_id=CAST(:id AS bigint) ORDER BY lower(s.full_name),s.id`,{id},t);
 // Yeni seçilen kişi etkin olmalı; önceden seçili kişi sonradan pasifleşse de kalabilir.
 async function activeStaff(t,ids,kept,code) {
  const added=ids.filter(id=>!kept.includes(id));
  if(!added.length) return;
  const rows=await query('SELECT id FROM system.staff WHERE active AND id IN (:ids) FOR SHARE',{ids:added},t);
  if(rows.length!==added.length) throw new HttpError(422,code);
 }
 async function activeTopic(t,id) {
  const [row]=await query('SELECT id FROM system.training_topics WHERE active AND id=CAST(:id AS bigint) FOR SHARE',{id},t);
  if(!row) throw new HttpError(422,'INVALID_TRAINING_TOPIC');
 }
 // Kayıt listesi eğitimin kişileriyle aynı olmalı (ekran eskiyse kişi atlanmasın).
 const samePeople=(rows,ids)=>{if(rows.length!==ids.length||!rows.every(row=>ids.includes(row.staff_id))) throw new HttpError(422,'TRAINEES_MISMATCH');};
 async function insert(t,context,input,repeatOfId=null) {
  const year=Number(input.plannedOn.slice(0,4)), number=formatTrainingNumber(year,await nextNumber(t,{kind:'system.training',year,actorId:context.actor.id}));
  const [{id}]=await write(`INSERT INTO system.trainings(created_by,updated_by,number,topic_id,repeat_of_id,responsible_staff_id,trainer,planned_on,notes,delivery)
   VALUES(:actorId,:actorId,:number,CAST(:topicId AS bigint),CAST(:repeatOfId AS bigint),CAST(:responsibleId AS bigint),:trainer,CAST(:plannedOn AS date),:notes,:delivery) RETURNING id::text AS id`,
   {actorId:context.actor.id,number,topicId:input.topicId,repeatOfId,responsibleId:input.responsibleId,trainer:input.trainer,plannedOn:input.plannedOn,notes:input.notes,delivery:input.delivery},t);
  await addPeople(t,id,input.staffIds);
  await audit(t,context,{action:'users.training.created',entityId:id,after:{number,...view(input),repeat_of_id:repeatOfId}});
  return {id,number};
 }
 const addPeople=(t,id,ids)=>write(`INSERT INTO system.training_participants(training_id,staff_id) SELECT CAST(:id AS bigint),x::bigint FROM jsonb_array_elements_text(CAST(:ids AS jsonb)) x RETURNING id`,{id,ids:JSON.stringify(ids)},t);
 const view=input=>({topic_id:input.topicId,delivery:input.delivery,planned_on:input.plannedOn,trainer:input.trainer,responsible_staff_id:input.responsibleId,notes:input.notes,staff_ids:input.staffIds});
 const change=(t,id,actorId,set,values={})=>write(`UPDATE system.trainings SET ${set},version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id,actorId,...values},t);
 const mayEvaluate=(actor,row)=>actor.permissions.includes(STAFF_PERMISSIONS.trainingsManage)||(row.responsible_user_id!==null&&row.responsible_user_id===String(actor.id));
 async function notFuture(t,date) {
  const [{future}]=await query(`SELECT CAST(:date AS date)>${TODAY} AS future`,{date},t);
  if(future) throw new HttpError(422,'TRAINING_IN_FUTURE');
 }
 return Object.freeze({
  async list(raw) {
   onlyQuery(raw,['q','status','topic_id','limit','offset']);
   const status=raw.status??'open', page=paging(raw), q=searchText(raw.q), where=[], args={limit:page.limit,offset:page.offset};
   if(!LIST_STATUSES.includes(status)) throw bad('INVALID_FILTER');
   if(status==='open') where.push(`(tr.status='planned' OR (tr.status='completed' AND tr.evaluated_at IS NULL))`);
   else if(status==='evaluation') where.push(`tr.status='completed' AND tr.evaluated_at IS NULL AND ${EVALUATION_DUE}<=${TODAY}`);
   else if(status==='documents') where.push(DOCUMENTS_MISSING);
   else if(status!=='all'){where.push('tr.status=:status');args.status=status;}
   if(raw.topic_id!==undefined){where.push('tr.topic_id=CAST(:topicId AS bigint)');args.topicId=bodyId(raw.topic_id,'INVALID_FILTER');}
   if(q){where.push(`(tr.number ILIKE :q ESCAPE '\\' OR tp.name ILIKE :q ESCAPE '\\' OR tr.trainer ILIKE :q ESCAPE '\\' OR rs.full_name ILIKE :q ESCAPE '\\' OR EXISTS (SELECT 1 FROM system.training_participants p
    JOIN system.staff s ON s.id=p.staff_id WHERE p.training_id=tr.id AND s.full_name ILIKE :q ESCAPE '\\'))`);args.q=likePattern(q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY ${status==='open'?'COALESCE(tr.held_on,tr.planned_on),tr.id':'COALESCE(tr.held_on,tr.planned_on) DESC,tr.id DESC'} LIMIT :limit OFFSET :offset`,args,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,args,t);
    return {items:rows.map(present),total,limit:page.limit,offset:page.offset};
   });
  },
  async detail(actor,id) {
   const value=recordId(id);
   return transaction(async t=>{
    const row=found(await get(value,t)), repeats=await query(`SELECT id::text AS id,number FROM system.trainings WHERE repeat_of_id=CAST(:id AS bigint) ORDER BY id`,{id:value},t);
    return {item:{...present(row),participants:await participants(t,value),repeated_by:repeats,can_evaluate:row.evaluation_waiting===true&&mayEvaluate(actor,row)}};
   });
  },
  // Kişi durumu: problem = eksik / süresi geçen / etkili olmayan / yaklaşan.
  async people(raw) {
   onlyQuery(raw,['q','state','topic_id','limit','offset']);
   const state=raw.state??'problem', page=paging(raw), q=searchText(raw.q), where=[], args={limit:page.limit,offset:page.offset};
   if(!['problem','all',...TRAINING_STATES].includes(state)) throw bad('INVALID_FILTER');
   if(state==='problem') where.push(`x.state<>'valid'`);
   else if(state!=='all'){where.push('x.state=:state');args.state=state;}
   if(raw.topic_id!==undefined){where.push('x.topic_id=CAST(:topicId AS bigint)');args.topicId=bodyId(raw.topic_id,'INVALID_FILTER');}
   if(q){where.push(`(x.full_name ILIKE :q ESCAPE '\\' OR x.employee_no ILIKE :q ESCAPE '\\' OR x.topic_name ILIKE :q ESCAPE '\\')`);args.q=likePattern(q);}
   const sql=`FROM (${PERSON_STATUS}) x ${where.length?'WHERE '+where.join(' AND '):''}`;
   return transaction(async t=>{
    const rows=await query(`SELECT x.staff_id::text AS staff_id,x.full_name,x.employee_no,x.job_title_name,x.topic_id::text AS topic_id,x.topic_name,x.category,x.required_for_all,x.training_id::text AS training_id,x.number,
     ${day('x.held_on','held_on')},${day('x.valid_until','valid_until')},${day('x.next_on','next_on')},x.state ${sql} ORDER BY lower(x.full_name),x.staff_id,lower(x.topic_name) LIMIT :limit OFFSET :offset`,args,t);
    const [{total}]=await query(`SELECT count(*)::int AS total ${sql}`,args,t);
    return {items:rows,total,limit:page.limit,offset:page.offset};
   });
  },
  // Konular (hepsi) ve seçilebilecek etkin personel.
  async options() {
   return transaction(async t=>({
    topics:await query(`SELECT id::text AS id,name,category,repeat_months,required_for_all,active,version FROM system.training_topics ORDER BY active DESC,lower(name)`,{},t),
    staff:await query(`SELECT s.id::text AS id,s.full_name,s.employee_no,j.name AS job_title_name,j.department FROM system.staff s JOIN system.job_titles j ON j.id=s.job_title_id WHERE s.active ORDER BY lower(s.full_name),s.id`,{},t)}));
  },
  async createTopic(context,body) {
   const input=topicInput(body);
   return runCommand(transaction,context,{name:'users.training-topics.create',parts:{body:input},conflicts:{training_topics_name_unique:'DUPLICATE_TOPIC'}},async t=>{
    const [row]=await write(`INSERT INTO system.training_topics(created_by,updated_by,name,category,repeat_months,required_for_all) VALUES(:actorId,:actorId,:name,:category,:repeat_months,:required_for_all)
     RETURNING id::text AS id,version`,{...input,actorId:context.actor.id},t);
    await audit(t,context,{action:'users.training-topic.created',entityType:'system.training_topics',entityId:row.id,after:input});
    return {status:201,body:{item:row}};
   });
  },
  async updateTopic(context,id,body) {
   const targetId=recordId(id), {version,...input}=topicInput(body,{update:true});
   return runCommand(transaction,context,{name:'users.training-topics.update',parts:{id:targetId,body:{version,...input}},conflicts:{training_topics_name_unique:'DUPLICATE_TOPIC'}},async t=>{
    const row=found((await write(`SELECT name,category,repeat_months,required_for_all,active,version FROM system.training_topics WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t))[0]);
    if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
    const changed=Object.keys(input).filter(key=>row[key]!==input[key]);
    if(!changed.length) return {status:200,body:{item:{id:targetId,version}}};
    await write(`UPDATE system.training_topics SET name=:name,category=:category,repeat_months=:repeat_months,required_for_all=:required_for_all,active=:active,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{...input,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'users.training-topic.updated',entityType:'system.training_topics',entityId:targetId,before:Object.fromEntries(changed.map(key=>[key,row[key]])),after:Object.fromEntries(changed.map(key=>[key,input[key]]))});
    return {status:200,body:{item:{id:targetId,version:version+1}}};
   });
  },
  async create(context,body) {
   const input=trainingInput(body);
   return runCommand(transaction,context,{name:'users.trainings.create',parts:{body:input}},async t=>{
    await activeTopic(t,input.topicId);await activeStaff(t,[input.responsibleId],[],'INVALID_TRAINING_RESPONSIBLE');await activeStaff(t,input.staffIds,[],'INVALID_TRAINEES');
    return reply(t,(await insert(t,context,input)).id,201);
   });
  },
  // Yalnız planlanan eğitim düzeltilir.
  async update(context,id,body) {
   const targetId=recordId(id), input=trainingInput(body,{update:true});
   return runCommand(transaction,context,{name:'users.trainings.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'planned'), current=(await participants(t,targetId)).map(p=>p.staff_id);
    if(input.topicId!==row.topic_id) await activeTopic(t,input.topicId);
    await activeStaff(t,[input.responsibleId],[row.responsible_id],'INVALID_TRAINING_RESPONSIBLE');await activeStaff(t,input.staffIds,current,'INVALID_TRAINEES');
    await write(`DELETE FROM system.training_participants WHERE training_id=CAST(:id AS bigint) AND staff_id NOT IN (:ids) RETURNING id`,{id:targetId,ids:input.staffIds},t);
    await addPeople(t,targetId,input.staffIds.filter(x=>!current.includes(x)));
    await change(t,targetId,context.actor.id,'topic_id=CAST(:topicId AS bigint),planned_on=CAST(:plannedOn AS date),trainer=:trainer,responsible_staff_id=CAST(:responsibleId AS bigint),notes=:notes,delivery=:delivery',
     {topicId:input.topicId,plannedOn:input.plannedOn,trainer:input.trainer,responsibleId:input.responsibleId,notes:input.notes,delivery:input.delivery});
    await audit(t,context,{action:'users.training.updated',entityId:targetId,before:{topic_id:row.topic_id,delivery:row.delivery,planned_on:row.planned_on,trainer:row.trainer,responsible_staff_id:row.responsible_id,notes:row.notes,staff_ids:current},after:{number:row.number,...view(input)}});
    return reply(t,targetId);
   });
  },
  // Yapıldı: gün ve kimlerin katıldığı.
  async complete(context,id,body) {
   const targetId=recordId(id), input=completeInput(body);
   return runCommand(transaction,context,{name:'users.trainings.complete',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'planned');
    await notFuture(t,input.heldOn);samePeople(await participants(t,targetId),input.participants.map(p=>p.staff_id));
    await write(`UPDATE system.training_participants p SET attended=x.attended FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS x(staff_id bigint,attended boolean)
     WHERE p.training_id=CAST(:id AS bigint) AND p.staff_id=x.staff_id RETURNING p.id`,{id:targetId,rows:JSON.stringify(input.participants)},t);
    await change(t,targetId,context.actor.id,`status='completed',held_on=CAST(:heldOn AS date),completed_at=now(),completed_by=:actorId`,{heldOn:input.heldOn});
    await audit(t,context,{action:'users.training.completed',entityId:targetId,before:{status:'planned'},after:{number:row.number,status:'completed',held_on:input.heldOn,participants:input.participants}});
    return reply(t,targetId);
   });
  },
  // Yanlış girilen katılım: değerlendirilmemişse planlandı durumuna döner.
  async reopen(context,id,body) {
   const targetId=recordId(id), input=reasonInput(body);
   return runCommand(transaction,context,{name:'users.trainings.reopen',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'completed');
    if(row.evaluated_at) throw new HttpError(409,'TRAINING_EVALUATED');
    await audit(t,context,{action:'users.training.reopened',entityId:targetId,reason:input.reason,after:{number:row.number,status:'planned'},
     before:{status:'completed',held_on:row.held_on,document_place:row.document_place,participants:(await participants(t,targetId)).map(p=>({staff_id:p.staff_id,attended:p.attended,...certificate(p)}))}});
    await write('UPDATE system.training_participants SET attended=NULL,certificate_no=NULL,certificate_place=NULL,certificate_valid_until=NULL WHERE training_id=CAST(:id AS bigint) RETURNING id',{id:targetId},t);
    await change(t,targetId,context.actor.id,`status='planned',held_on=NULL,completed_at=NULL,completed_by=NULL,document_place=NULL`);
    return reply(t,targetId);
   });
  },
  // Belge bilgisi: değerlendirmeden önce de sonra da yazılır, düzeltilir (denetim kaydı eskisini tutar).
  async documents(context,id,body) {
   const targetId=recordId(id), input=documentsInput(body);
   return runCommand(transaction,context,{name:'users.trainings.documents',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'completed'), internal=input.certificates===null;
    if(internal!==(row.delivery==='internal')) throw new HttpError(422,'INVALID_TRAINING_DOCUMENTS');
    const before=internal?{document_place:row.document_place}:{certificates:(await participants(t,targetId)).filter(p=>p.attended).map(p=>({staff_id:p.staff_id,...certificate(p)}))};
    if(internal) await change(t,targetId,context.actor.id,'document_place=:place',{place:input.place});
    else {
     samePeople(before.certificates,input.certificates.map(c=>c.staff_id));
     if(input.certificates.some(c=>c.valid_until&&c.valid_until<row.held_on)) throw new HttpError(422,'CERTIFICATE_EXPIRES_BEFORE_TRAINING');
     await write(`UPDATE system.training_participants p SET certificate_no=x.number,certificate_place=x.place,certificate_valid_until=x.valid_until FROM jsonb_to_recordset(CAST(:rows AS jsonb))
      AS x(staff_id bigint,number text,place text,valid_until date) WHERE p.training_id=CAST(:id AS bigint) AND p.staff_id=x.staff_id RETURNING p.id`,{id:targetId,rows:JSON.stringify(input.certificates)},t);
     await change(t,targetId,context.actor.id,'delivery=delivery');
    }
    await audit(t,context,{action:'users.training.documents-updated',entityId:targetId,before,after:{number:row.number,...(internal?{document_place:input.place}:{certificates:input.certificates})}});
    return reply(t,targetId);
   });
  },
  async cancel(context,id,body) {
   const targetId=recordId(id), input=reasonInput(body);
   return runCommand(transaction,context,{name:'users.trainings.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'planned');
    await change(t,targetId,context.actor.id,`status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason`,{reason:input.reason});
    await audit(t,context,{action:'users.training.cancelled',entityId:targetId,reason:input.reason,before:{status:'planned'},after:{number:row.number,status:'cancelled'}});
    return reply(t,targetId);
   });
  },
  // Etkinlik değerlendirmesi: süre dolunca, eğitimin sorumlusu (giriş hesabı bağlıysa) ya da eğitim yöneten kişi. Etkili olmayanlar için yeni eğitim planlanır.
  async evaluate(context,id,body) {
   const targetId=recordId(id), input=evaluateInput(body);
   return runCommand(transaction,context,{name:'users.trainings.evaluate',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,'completed');
    if(!mayEvaluate(context.actor,row)) throw new HttpError(403,'NOT_TRAINING_RESPONSIBLE');
    if(row.evaluated_at) throw new HttpError(409,'TRAINING_EVALUATED');
    if(!row.evaluation_waiting) throw new HttpError(422,'EVALUATION_TOO_EARLY');
    const attended=(await participants(t,targetId)).filter(p=>p.attended);
    samePeople(attended,input.results.map(r=>r.staff_id));
    await write(`UPDATE system.training_participants p SET result=x.result,result_note=x.note FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS x(staff_id bigint,result text,note text)
     WHERE p.training_id=CAST(:id AS bigint) AND p.staff_id=x.staff_id RETURNING p.id`,{id:targetId,rows:JSON.stringify(input.results)},t);
    await change(t,targetId,context.actor.id,'evaluated_at=now(),evaluated_by=:actorId');
    await audit(t,context,{action:'users.training.evaluated',entityId:targetId,after:{number:row.number,results:input.results,replan_on:input.replanOn}});
    let repeat=null;
    if(input.replanOn) {
     const [{past}]=await query(`SELECT CAST(:date AS date)<${TODAY} AS past`,{date:input.replanOn},t);
     if(past) throw new HttpError(422,'REPLAN_IN_PAST');
     // İşten ayrılan (pasif) kişi yeniden eğitime yazılmaz.
     const failed=new Set(input.results.filter(r=>r.result==='not_effective').map(r=>r.staff_id)), staffIds=attended.filter(p=>p.active&&failed.has(p.staff_id)).map(p=>p.staff_id);
     if(staffIds.length) repeat=await insert(t,context,{topicId:row.topic_id,delivery:row.delivery,plannedOn:input.replanOn,trainer:row.trainer,responsibleId:row.responsible_id,notes:null,staffIds},targetId);
    }
    return reply(t,targetId,200,{repeat});
   });
  },
  // Atölye (tablet uyarısı): kişinin eksik, süresi geçen veya etkili olmayan eğitimleri. Çağıranın transaction'ında.
  forStaff:(t,staffIds)=>staffIds.length?query(`SELECT x.staff_id::text AS staff_id,x.topic_name AS topic,x.state FROM (${PERSON_STATUS}) x WHERE x.state IN ('missing','expired','not_effective') AND x.staff_id IN (:staffIds)
   ORDER BY lower(x.topic_name)`,{staffIds},t):Promise.resolve([]),
 });
}
