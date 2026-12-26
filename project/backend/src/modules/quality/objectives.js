// Kalite hedefleri (K-133; AS9100 6.2). Dört ölçüyü program hesaplar (zamanında teslim, hatalı parça oranı, müşteri iadesi, tedarikçi puanı); diğer hedeflerin sonucu
// elle girilir. Her sevkiyatta (kısmi sevk dahil) o yılın etkin hedefleri yıl başından itibaren yeniden hesaplanır (createObjectiveChecks; sales modülü çağırır).
// Tutmayan hedef açıklama ister; hedef yeniden tutana kadar yeni açıklama istenmez. Açıklanan kayıttan DÖF açılabilir (corrective-actions.js).
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { inPeriod,localInPeriod } from '../../core/report.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { dayValue } from './audits.js';

// Programın hesapladığı ölçüler: yön ve birim sabittir. min: sonuç hedefin altına düşmemeli; max: üstüne çıkmamalı.
export const OBJECTIVE_METRICS=Object.freeze({on_time_delivery:{direction:'min',unit:'%'},defect_rate:{direction:'max',unit:'%'},
 return_rate:{direction:'max',unit:'%'},supplier_score:{direction:'min',unit:'puan'},manual:null});
export const OBJECTIVE_STATUSES=Object.freeze(['active','closed','cancelled']);
export const MAX_CHECKS=100;
// HDF-YYYY-NNNN.
export const formatObjectiveNumber=(year,value)=>`HDF-${year}-${String(value).padStart(4,'0')}`;
const longText=(value,max,code)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,code,{multiline:true});
// Hedef değer / sonuç: metin olarak, en çok 2 ondalık.
export function amount(value,code) {
 if(typeof value!=='string' || !/^(0|[1-9]\d{0,8})(\.\d{1,2})?$/.test(value)) throw bad(code);
 return trimDecimal(value);
}
// Yüzde ve 100'lük puan hedefi 100'ü geçemez.
export function targetFor(metric,value) {
 const target=amount(value,'INVALID_TARGET');
 if(metric!=='manual' && Number(target)>100) throw bad('INVALID_TARGET');
 return target;
}
export function createInput(body) {
 plainBody(body,['period_year','metric','title','direction','target','unit','owner_staff_id','notes']);
 if(!Object.hasOwn(OBJECTIVE_METRICS,body.metric)) throw bad('INVALID_METRIC');
 if(!Number.isInteger(body.period_year) || body.period_year<2020 || body.period_year>2100) throw bad('INVALID_OBJECTIVE_YEAR');
 const fixed=OBJECTIVE_METRICS[body.metric];
 if(!fixed && !['min','max'].includes(body.direction)) throw bad('INVALID_DIRECTION');
 return {year:body.period_year,metric:body.metric,title:requiredText(body.title,200,'INVALID_OBJECTIVE_TITLE'),direction:fixed?.direction??body.direction,
  target:targetFor(body.metric,body.target),unit:fixed?.unit??requiredText(body.unit,30,'INVALID_UNIT'),ownerStaffId:bodyId(body.owner_staff_id,'INVALID_OBJECTIVE_OWNER'),
  notes:longText(body.notes,2000,'INVALID_NOTES')};
}
export function updateInput(body) {
 plainBody(body,['version','title','target','owner_staff_id','notes']);
 return {version:versionValue(body.version),title:requiredText(body.title,200,'INVALID_OBJECTIVE_TITLE'),target:amount(body.target,'INVALID_TARGET'),
  ownerStaffId:bodyId(body.owner_staff_id,'INVALID_OBJECTIVE_OWNER'),notes:longText(body.notes,2000,'INVALID_NOTES')};
}
export function resultInput(body) {
 plainBody(body,['version','value','measured_on','note']);
 return {version:versionValue(body.version),value:amount(body.value,'INVALID_RESULT'),measuredOn:dayValue(body.measured_on,'INVALID_MEASURED_ON'),note:optionalText(body.note,1000,'INVALID_NOTES')};
}
export function explainInput(body) {
 plainBody(body,['version','miss_id','cause','plan']);
 return {version:versionValue(body.version),missId:bodyId(body.miss_id,'MISS_NOT_FOUND'),cause:requiredText(body.cause,2000,'INVALID_CAUSE',{multiline:true}),
  plan:requiredText(body.plan,2000,'INVALID_PLAN',{multiline:true})};
}
export function endInput(body) {plainBody(body,['version','note']);return {version:versionValue(body.version),note:requiredText(body.note,1000,'INVALID_END_NOTE',{multiline:true})};}
export function listQuery(query={}) {
 onlyQuery(query,['q','status','year','attention','limit','offset']);
 if(query.status!==undefined && ![...OBJECTIVE_STATUSES,'all'].includes(query.status)) throw bad('INVALID_FILTER');
 if(query.attention && !['explanation','missed'].includes(query.attention)) throw bad('INVALID_FILTER');
 if(query.year && !/^20\d\d$/.test(query.year)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'active',year:query.year?Number(query.year):null,attention:query.attention||null,...paging(query)};
}

const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Dönemin pay / paydası (numerator, denominator). Tanımlar YGG rakamlarıyla (computeFigures) aynıdır.
const FIGURES=Object.freeze({
 // Termininde giden sevkiyat / termini olan sevkiyat.
 on_time_delivery:`SELECT count(*) FILTER (WHERE s.shipped_on<=COALESCE(l.due_date,o.due_date)) AS numerator,count(*) AS denominator
  FROM sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id
  WHERE s.status='shipped' AND COALESCE(l.due_date,o.due_date) IS NOT NULL AND ${inPeriod('s.shipped_on')}`,
 // Uygunsuzluk raporundaki adet (müşteri iadesi hariç, o ayrı ölçüdür) / işlenen parça. Parça her adımda yeniden sayılmasın diye iş emri başına en yüksek adımın adedi alınır;
 // atölye kaydı olmayan (tamamı dışarıda yapılan) iş emrinde sevk edilen adet geçerlidir. Reddedilen ilk parça adet kaydında olmadığından ayrıca eklenir.
 defect_rate:`WITH steps AS (SELECT op.work_order_id,sum(e.good_quantity+e.nonconforming_quantity) AS quantity FROM production.operation_entries e
   JOIN production.work_order_operations op ON op.id=e.operation_id WHERE e.check_status<>'cancelled' AND ${localInPeriod('e.recorded_at')} GROUP BY op.work_order_id,op.id
   UNION ALL SELECT s.work_order_id,sum(s.quantity) FROM sales.shipments s WHERE s.status='shipped' AND ${inPeriod('s.shipped_on')} GROUP BY s.work_order_id),
  made AS (SELECT max(quantity) AS quantity FROM steps GROUP BY work_order_id),
  defects AS (SELECT COALESCE(sum(quantity),0) AS quantity,COALESCE(sum(quantity) FILTER (WHERE source='first_piece'),0) AS first_piece
   FROM quality.nonconformances WHERE source<>'customer_return' AND ${localInPeriod('detected_at')})
  SELECT d.quantity AS numerator,(SELECT COALESCE(sum(quantity),0) FROM made)+d.first_piece AS denominator FROM defects d`,
 // İade edilen adet / sevk edilen adet.
 return_rate:`SELECT (SELECT COALESCE(sum(quantity),0) FROM sales.returns WHERE status<>'cancelled' AND ${localInPeriod('created_at')}) AS numerator,
  (SELECT COALESCE(sum(quantity),0) FROM sales.shipments WHERE status='shipped' AND ${inPeriod('shipped_on')}) AS denominator`,
 // Yılın tamamlanan tedarikçi değerlendirmelerinin puan ortalaması.
 supplier_score:`SELECT COALESCE(sum(score),0) AS numerator,count(*) AS denominator FROM purchasing.supplier_evaluations WHERE status='completed'
  AND period_year BETWEEN extract(year FROM CAST(:from AS date)) AND extract(year FROM CAST(:to AS date))`,
});
const run=(t,sql,replacements={})=>{requireTransaction(t);return t.sequelize.query(sql,{replacements,transaction:t,type:QueryTypes.SELECT});};
// Ölçünün o yılki sonucu; payda sıfırsa sonuç yok (null).
const measure=(t,objective)=>periodFigure(t,objective.metric,{from:`${objective.period_year}-01-01`,to:`${objective.period_year}-12-31`});
// Ölçünün verilen dönemdeki sonucu (iki gün de dahil); kalite raporu da bunu kullanır (K-137).
export async function periodFigure(t,metric,{from,to}) {
 const factor=OBJECTIVE_METRICS[metric].unit==='%'?100:1;
 const [row]=await run(t,`SELECT f.numerator::text AS numerator,f.denominator::text AS denominator,round(f.numerator*${factor}/NULLIF(f.denominator,0),2)::text AS value
  FROM (${FIGURES[metric]}) f`,{from,to});
 return row;
}
// Sonucu yazar ve "tutmadı" kaydını yürütür: ilk tutmayan sonuçta açılır, yeniden tutunca biter, veri yoksa değişmez. Hedef satırı çağıranda kilitlidir.
async function recordCheck(t,objective,{source,shipmentId=null,measuredOn=null,note=null,actorId,numerator=null,denominator=null,value}) {
 const [check]=await run(t,`INSERT INTO quality.objective_checks(created_by,objective_id,source,shipment_id,measured_on,numerator,denominator,value,direction,target,met,note)
  SELECT :actorId,CAST(:id AS bigint),:source,CAST(:shipmentId AS bigint),COALESCE(CAST(:measuredOn AS date),${TODAY}),CAST(:numerator AS numeric),CAST(:denominator AS numeric),v.value,
   v.direction,v.target,CASE WHEN v.direction='min' THEN v.value>=v.target ELSE v.value<=v.target END,:note
  FROM (SELECT CAST(:value AS numeric(12,2)) AS value,CAST(:target AS numeric(12,2)) AS target,CAST(:direction AS text) AS direction) v
  RETURNING id::text AS id,value::text AS value,met`,
  {actorId,id:objective.id,source,shipmentId,measuredOn,numerator,denominator,value,target:objective.target,direction:objective.direction,note});
 if(check.met===false) await run(t,`INSERT INTO quality.objective_misses(objective_id,first_check_id) VALUES(CAST(:id AS bigint),CAST(:check AS bigint))
  ON CONFLICT (objective_id) WHERE recovered_check_id IS NULL DO NOTHING RETURNING id`,{id:objective.id,check:check.id});
 if(check.met===true) await run(t,`UPDATE quality.objective_misses SET recovered_check_id=CAST(:check AS bigint),updated_at=now()
  WHERE objective_id=CAST(:id AS bigint) AND recovered_check_id IS NULL RETURNING id`,{id:objective.id,check:check.id});
 return check;
}
const calculate=async(t,objective,options)=>recordCheck(t,objective,{...options,...await measure(t,objective)});

// sales modülü için: sevkiyat çıkınca (aynı transaction) sevk yılının etkin otomatik hedefleri yeniden hesaplanır. Satırlar id sırasıyla kilitlenir; eşzamanlı sevkler sıraya girer.
export const createObjectiveChecks=()=>Object.freeze({
 async shipmentShipped(t,context,shipmentId) {
  const objectives=await run(t,`SELECT o.id::text AS id,o.metric,o.period_year,o.direction,o.target::text AS target FROM quality.objectives o
   WHERE o.status='active' AND o.metric<>'manual' AND o.period_year=(SELECT extract(year FROM s.shipped_on) FROM sales.shipments s WHERE s.id=CAST(:shipmentId AS bigint)) ORDER BY o.id FOR UPDATE`,{shipmentId});
  for(const objective of objectives) await calculate(t,objective,{source:'shipment',shipmentId,actorId:context.actor.id});
 },
});

const COLUMNS=`o.id::text AS id,o.number,o.period_year,o.metric,o.title,o.direction,o.target::text AS target,o.unit,o.notes,o.status,o.version,o.ended_at,o.end_note,o.created_at,o.updated_at,
 o.owner_staff_id::text AS owner_staff_id,st.full_name AS owner_name,cu.full_name AS created_by_name,eu.full_name AS ended_by_name,
 lc.value::text AS last_value,lc.met AS last_met,lc.measured_on::text AS last_on,(lc.id IS NOT NULL) AS checked,
 EXISTS (SELECT 1 FROM quality.objective_misses m WHERE m.objective_id=o.id AND m.explained_at IS NULL) AS explanation_waiting`;
const FROM=`quality.objectives o JOIN system.staff st ON st.id=o.owner_staff_id LEFT JOIN system.users cu ON cu.id=o.created_by LEFT JOIN system.users eu ON eu.id=o.ended_by
 LEFT JOIN LATERAL (SELECT c.id,c.value,c.met,c.measured_on FROM quality.objective_checks c WHERE c.objective_id=o.id ORDER BY c.id DESC LIMIT 1) lc ON true`;
const decimal=value=>value===null||value===undefined?null:trimDecimal(value);
const outcome=(value,met)=>value===null||value===undefined?'no_data':met?'met':'missed';
const present=row=>({id:row.id,number:row.number,year:row.period_year,metric:row.metric,title:row.title,direction:row.direction,target:decimal(row.target),unit:row.unit,notes:row.notes??null,
 status:row.status,version:row.version,owner:{staff_id:row.owner_staff_id,name:row.owner_name},
 result:{outcome:outcome(row.last_value,row.last_met),value:decimal(row.last_value),on:row.checked?row.last_on:null},explanation_waiting:row.explanation_waiting===true&&row.status==='active',
 ended:row.ended_at?{at:iso(row.ended_at),by:row.ended_by_name??null,note:row.end_note}:null,created_by:row.created_by_name??null,created_at:iso(row.created_at),updated_at:iso(row.updated_at)});

// YGG rakamları (K-123): dönemin yıllarındaki iptal edilmemiş hedefler ve son sonuçları (çağıranın transaction'ında).
export async function objectiveSummary(t,{periodFrom,periodTo}) {
 const rows=await run(t,`SELECT ${COLUMNS} FROM ${FROM} WHERE o.status<>'cancelled'
  AND o.period_year BETWEEN extract(year FROM CAST(:from AS date)) AND extract(year FROM CAST(:to AS date)) ORDER BY o.period_year,o.id LIMIT 200`,{from:periodFrom,to:periodTo});
 const items=rows.map(present), count=key=>items.filter(x=>x.result.outcome===key).length;
 return {total:items.length,met:count('met'),missed:count('missed'),no_data:count('no_data'),explanation_waiting:items.filter(x=>x.explanation_waiting).length,
  items:items.map(x=>({number:x.number,year:x.year,title:x.title,direction:x.direction,target:x.target,unit:x.unit,value:x.result.value,outcome:x.result.outcome}))};
}

export function createObjectives(db) {
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.objectives',actorId:context.actor.id,requestId:context.requestId,...entry});
 async function detail(t,id) {
  const [row]=await run(t,`SELECT ${COLUMNS} FROM ${FROM} WHERE o.id=CAST(:id AS bigint)`,{id});
  if(!row) return null;
  const checks=await run(t,`SELECT c.id::text AS id,c.source,c.measured_on::text AS measured_on,c.numerator::text AS numerator,c.denominator::text AS denominator,c.value::text AS value,
    c.target::text AS target,c.met,c.note,c.created_at,u.full_name AS created_by_name,s.id::text AS shipment_id,s.number AS shipment_number
   FROM quality.objective_checks c LEFT JOIN system.users u ON u.id=c.created_by LEFT JOIN sales.shipments s ON s.id=c.shipment_id
   WHERE c.objective_id=CAST(:id AS bigint) ORDER BY c.id DESC LIMIT ${MAX_CHECKS}`,{id});
  const misses=await run(t,`SELECT m.id::text AS id,m.cause,m.plan,m.explained_at,u.full_name AS explained_by_name,f.measured_on::text AS first_on,f.value::text AS first_value,f.target::text AS first_target,
    r.measured_on::text AS recovered_on,a.id::text AS capa_id,a.number AS capa_number,a.status AS capa_status
   FROM quality.objective_misses m JOIN quality.objective_checks f ON f.id=m.first_check_id LEFT JOIN quality.objective_checks r ON r.id=m.recovered_check_id
   LEFT JOIN system.users u ON u.id=m.explained_by LEFT JOIN quality.corrective_actions a ON a.objective_miss_id=m.id AND a.status<>'cancelled'
   WHERE m.objective_id=CAST(:id AS bigint) ORDER BY m.id DESC LIMIT ${MAX_CHECKS}`,{id});
  return {...present(row),
   checks:checks.map(c=>({id:c.id,source:c.source,measured_on:c.measured_on,numerator:decimal(c.numerator),denominator:decimal(c.denominator),value:decimal(c.value),target:decimal(c.target),
    outcome:outcome(c.value,c.met),note:c.note??null,created_at:iso(c.created_at),created_by:c.created_by_name??null,shipment:c.shipment_id?{id:c.shipment_id,number:c.shipment_number}:null})),
   misses:misses.map(m=>({id:m.id,first:{on:m.first_on,value:decimal(m.first_value),target:decimal(m.first_target)},recovered_on:m.recovered_on??null,
    explanation:m.explained_at?{cause:m.cause,plan:m.plan,at:iso(m.explained_at),by:m.explained_by_name??null}:null,
    capa:m.capa_id?{id:m.capa_id,number:m.capa_number,status:m.capa_status}:null}))};
 }
 // Komut yanıtı kısa (idempotency kaydı 64 KB): ekran ayrıntıyı GET ile okur.
 const result=async(t,id,status=200)=>{
  const [row]=await run(t,`SELECT id::text AS id,number,status,version FROM quality.objectives WHERE id=CAST(:id AS bigint)`,{id});
  return {status,body:{item:row}};
 };
 async function locked(t,id,version) {
  const [row]=await run(t,`SELECT id::text AS id,number,period_year,metric,title,direction,target::text AS target,unit,owner_staff_id::text AS owner_staff_id,notes,status,version
   FROM quality.objectives WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id});
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(row.status!=='active') throw new HttpError(409,'OBJECTIVE_ENDED');
  return {...row,target:decimal(row.target)};
 }
 const bump=(t,id,actorId,set='',values={})=>run(t,`UPDATE quality.objectives SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id,actorId,...values});
 async function activeStaff(t,id) {
  const [row]=await run(t,`SELECT id FROM system.staff WHERE id=CAST(:id AS bigint) AND active`,{id});
  if(!row) throw new HttpError(422,'OBJECTIVE_OWNER_NOT_ACTIVE');
 }
 const lastCheck=async(t,id)=>(await run(t,`SELECT value::text AS value,measured_on::text AS measured_on FROM quality.objective_checks WHERE objective_id=CAST(:id AS bigint) ORDER BY id DESC LIMIT 1`,{id}))[0]??null;
 // Kapatma / iptal. Kapatmada bekleyen açıklama olmamalı; iptal (yanlış açılan hedef) beklemez ve YGG'de sayılmaz.
 const end=(name,status)=>async(context,id,body)=>{
  const targetId=recordId(id), input=endInput(body);
  return runCommand(transaction,context,{name:'quality.objectives.'+name,parts:{id:targetId,body:input}},async t=>{
   const row=await locked(t,targetId,input.version);
   if(status==='closed' && (await run(t,`SELECT id FROM quality.objective_misses WHERE objective_id=CAST(:id AS bigint) AND explained_at IS NULL LIMIT 1`,{id:targetId})).length) throw new HttpError(422,'EXPLANATION_REQUIRED');
   await bump(t,targetId,context.actor.id,`status=:status,ended_at=now(),ended_by=:actorId,end_note=:note,`,{status,note:input.note});
   await audit(t,context,{action:'quality.objective.'+status,entityId:targetId,before:{status:'active'},after:{number:row.number,status,note:input.note}});
   return result(t,targetId);
  });
 };
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status!=='all'){where.push('o.status=:status');values.status=filter.status;}
   if(filter.year){where.push('o.period_year=:year');values.year=filter.year;}
   if(filter.attention==='missed') where.push('lc.met=false');
   if(filter.attention==='explanation') where.push(`o.status='active' AND EXISTS (SELECT 1 FROM quality.objective_misses m WHERE m.objective_id=o.id AND m.explained_at IS NULL)`);
   if(filter.q){where.push(`(o.number ILIKE :q ESCAPE '\\' OR o.title ILIKE :q ESCAPE '\\' OR st.full_name ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await run(t,`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY o.period_year DESC,o.id LIMIT :limit OFFSET :offset`,values);
    const [{total}]=await run(t,`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async detail(id) {const value=recordId(id);return {item:found(await transaction(t=>detail(t,value)))};},
  async staff() {
   return {items:await transaction(t=>run(t,`SELECT s.id::text AS id,s.full_name,jt.name AS job_title FROM system.staff s LEFT JOIN system.job_titles jt ON jt.id=s.job_title_id
    WHERE s.active ORDER BY s.full_name,s.id LIMIT 500`))};
  },
  // Yeni hedef. Programın hesapladığı ölçüde bugünkü sonuç hemen yazılır.
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.objectives.create',parts:{body:input},conflicts:{objectives_metric_unique:'OBJECTIVE_EXISTS'}},async t=>{
    await activeStaff(t,input.ownerStaffId);
    const number=formatObjectiveNumber(input.year,await nextNumber(t,{kind:'quality.objective',year:input.year,actorId:context.actor.id}));
    const [{id}]=await run(t,`INSERT INTO quality.objectives(created_by,updated_by,number,period_year,metric,title,direction,target,unit,owner_staff_id,notes)
     VALUES(:actorId,:actorId,:number,:year,:metric,:title,:direction,CAST(:target AS numeric),:unit,CAST(:owner AS bigint),:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,year:input.year,metric:input.metric,title:input.title,direction:input.direction,target:input.target,unit:input.unit,owner:input.ownerStaffId,notes:input.notes});
    if(input.metric!=='manual') await calculate(t,{id,metric:input.metric,period_year:input.year,direction:input.direction,target:input.target},{source:'target',actorId:context.actor.id});
    await audit(t,context,{action:'quality.objective.created',entityId:id,after:{number,period_year:input.year,metric:input.metric,title:input.title,direction:input.direction,target:input.target,unit:input.unit,owner_staff_id:input.ownerStaffId,notes:input.notes}});
    return result(t,id,201);
   });
  },
  // Düzeltme: yıl, ölçü ve birim değişmez (iptal edilip yenisi açılır). Hedef değer değişirse son durum yeni hedefe göre yeniden yazılır.
  async update(context,id,body) {
   const targetId=recordId(id), input=updateInput(body);
   return runCommand(transaction,context,{name:'quality.objectives.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const target=targetFor(row.metric,input.target);
    if(input.ownerStaffId!==row.owner_staff_id) await activeStaff(t,input.ownerStaffId);
    await bump(t,targetId,context.actor.id,`title=:title,target=CAST(:target AS numeric),owner_staff_id=CAST(:owner AS bigint),notes=:notes,`,{title:input.title,target,owner:input.ownerStaffId,notes:input.notes});
    if(target!==row.target) {
     const next={...row,target}, options={source:'target',actorId:context.actor.id};
     if(row.metric!=='manual') await calculate(t,next,options);
     else {const last=await lastCheck(t,targetId);if(last) await recordCheck(t,next,{...options,value:last.value,measuredOn:last.measured_on});}
    }
    await audit(t,context,{action:'quality.objective.updated',entityId:targetId,before:{title:row.title,target:row.target,owner_staff_id:row.owner_staff_id,notes:row.notes},
     after:{number:row.number,title:input.title,target,owner_staff_id:input.ownerStaffId,notes:input.notes}});
    return result(t,targetId);
   });
  },
  // Elle sonuç (yalnız 'manual' hedefte): gün ileri olamaz ve son girilen sonuçtan eski olamaz.
  async recordResult(context,id,body) {
   const targetId=recordId(id), input=resultInput(body);
   return runCommand(transaction,context,{name:'quality.objectives.record-result',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    if(row.metric!=='manual') throw new HttpError(422,'RESULT_IS_CALCULATED');
    const [{future}]=await run(t,`SELECT CAST(:on AS date)>${TODAY} AS future`,{on:input.measuredOn});
    if(future) throw new HttpError(422,'MEASURED_IN_FUTURE');
    const last=await lastCheck(t,targetId);
    if(last && input.measuredOn<last.measured_on) throw new HttpError(422,'MEASURED_BEFORE_LAST');
    const check=await recordCheck(t,row,{source:'entry',value:input.value,measuredOn:input.measuredOn,note:input.note,actorId:context.actor.id});
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.objective.result-recorded',entityId:targetId,after:{number:row.number,value:input.value,target:row.target,met:check.met,measured_on:input.measuredOn,note:input.note}});
    return result(t,targetId);
   });
  },
  // Şimdi hesapla: sevkiyat beklemeden (ör. yıl sonu tedarikçi değerlendirmesi tamamlanınca).
  async recalculate(context,id,body) {
   const targetId=recordId(id);plainBody(body,['version']);
   const version=versionValue(body.version);
   return runCommand(transaction,context,{name:'quality.objectives.recalculate',parts:{id:targetId,body:{version}}},async t=>{
    const row=await locked(t,targetId,version);
    if(row.metric==='manual') throw new HttpError(422,'RESULT_IS_MANUAL');
    const check=await calculate(t,row,{source:'request',actorId:context.actor.id});
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.objective.recalculated',entityId:targetId,after:{number:row.number,value:decimal(check.value),target:row.target,met:check.met}});
    return result(t,targetId);
   });
  },
  // Tutmayan hedefin nedeni ve yapılacaklar; hedef etkinken düzeltilebilir (önceki hâli audit'te).
  async explain(context,id,body) {
   const targetId=recordId(id), input=explainInput(body);
   return runCommand(transaction,context,{name:'quality.objectives.explain',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version);
    const [miss]=await run(t,`SELECT id::text AS id,cause,plan FROM quality.objective_misses WHERE id=CAST(:missId AS bigint) AND objective_id=CAST(:id AS bigint) FOR UPDATE`,{missId:input.missId,id:targetId});
    if(!miss) throw new HttpError(422,'MISS_NOT_FOUND');
    await run(t,`UPDATE quality.objective_misses SET cause=:cause,plan=:plan,explained_at=now(),explained_by=:actorId,updated_at=now() WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:miss.id,cause:input.cause,plan:input.plan,actorId:context.actor.id});
    await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.objective.explained',entityId:targetId,before:{miss_id:miss.id,cause:miss.cause,plan:miss.plan},after:{number:row.number,miss_id:miss.id,cause:input.cause,plan:input.plan}});
    return result(t,targetId);
   });
  },
  close:end('close','closed'),
  cancel:end('cancel','cancelled'),
 });
}

// corrective-actions.js için (çağıranın transaction'ında): açıklaması yazılmış tutmayan hedef; paylaşımlı kilit.
export async function objectiveMissForCapa(t,missId) {
 const [row]=await run(t,`SELECT m.id::text AS id,m.cause,m.plan,m.explained_at,o.number,o.title,o.status FROM quality.objective_misses m JOIN quality.objectives o ON o.id=m.objective_id
  WHERE m.id=CAST(:id AS bigint) FOR SHARE OF m,o`,{id:missId});
 if(!row) throw new HttpError(422,'MISS_NOT_FOUND');
 if(row.status==='cancelled') throw new HttpError(409,'OBJECTIVE_ENDED');
 if(!row.explained_at) throw new HttpError(422,'EXPLANATION_REQUIRED');
 return {id:row.id,number:row.number,description:`Tutmayan kalite hedefi: ${row.title}\nNeden: ${row.cause}\nYapılacak: ${row.plan}`};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / kalite hedefleri doğrulama + veri erişimi + komutlar (K-133). Tablolar: quality.objectives, quality.objective_checks (değiştirilemez sonuçlar),
 * quality.objective_misses. Sevkiyat hesabı sales/shipments.js ship komutunun transaction'ında çalışır ve hedefin sürümünü artırmaz (açık formlar çakışmaz).
 * Bağlantılar: DÖF (objective_miss_id), YGG rakamları (objectiveSummary), Kalite ana ekranı (attention=explanation). İzinler: quality.objectives.read / manage / explain.
 */
