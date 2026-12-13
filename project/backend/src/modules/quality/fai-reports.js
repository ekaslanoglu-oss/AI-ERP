// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Zaman biçimi.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// --- Kurallar (K-107, AS9102) ---
export const FAI_TYPES=Object.freeze(['full','partial']);
export const FAI_REASONS=Object.freeze(['new_part','revision_change','process_change','production_gap','supplier_change','customer_request','other']);
export const FAI_STATUSES=Object.freeze(['draft','submitted','approved','cancelled']);
export const formatFaiNumber=(year,value)=>`FAI-${year}-${String(value).padStart(4,'0')}`;
// Form 1'de elle düzeltilebilen alanlar (sistem alanları da düzeltilebilir; yeniden doldurmada sistem alanları tazelenir).
export const FORM1_FIELDS=Object.freeze(['part_number','part_name','serial_number','drawing_number','drawing_revision','part_revision','additional_changes',
 'process_reference','organization_name','supplier_code','purchase_order','detail_or_assembly']);
const FORM1_SYSTEM=['part_number','part_name','drawing_revision','part_revision','organization_name','purchase_order'];
const MAX_ROWS=100, MAX_CHARACTERISTICS=500;
// --- Girdi doğrulayıcıları ---
const DECIMAL=/^-?[0-9]{1,10}(\.[0-9]{1,4})?$/;
const cell=(value,max,code)=>optionalText(value,max,code);
const resultValue=(value,code)=>{
 if(value===undefined || value===null) return null;
 if(!['pass','fail'].includes(value)) throw bad(code);
 return value;
};
const sourceValue=value=>value==='system'?'system':'manual';
function decimalCell(value,code) {
 if(value===undefined || value===null || value==='') return null;
 if(typeof value!=='string' || !DECIMAL.test(value)) throw bad(code);
 return value;
}
function rows(value,code,max,row) {
 if(value===undefined || value===null) return [];
 if(!Array.isArray(value) || value.length>max) throw bad(code);
 return value.map(item=>{
  if(!item || typeof item!=='object' || Array.isArray(item)) throw bad(code);
  return row(item);
 });
}
export function form1Input(value) {
 if(!value || typeof value!=='object' || Array.isArray(value)) throw bad('INVALID_FORM1');
 if(Object.keys(value).some(key=>!FORM1_FIELDS.includes(key))) throw bad('INVALID_FORM1');
 const form=Object.fromEntries(FORM1_FIELDS.filter(key=>key!=='detail_or_assembly').map(key=>[key,cell(value[key],200,'INVALID_FORM1')]));
 const kind=value.detail_or_assembly??'detail';
 if(!['detail','assembly'].includes(kind)) throw bad('INVALID_FORM1');
 return {...form,detail_or_assembly:kind};
}
export function form2Input(value) {
 if(!value || typeof value!=='object' || Array.isArray(value)) throw bad('INVALID_FORM2');
 if(Object.keys(value).some(key=>!['materials','processes','tests'].includes(key))) throw bad('INVALID_FORM2');
 const keys=(item,allowed)=>{if(Object.keys(item).some(key=>!allowed.includes(key))) throw bad('INVALID_FORM2');};
 return {
  materials:rows(value.materials,'INVALID_FORM2',MAX_ROWS,item=>{keys(item,['name','specification','lot_no','certificate_no','supplier','source']);
   return {name:requiredText(item.name,200,'INVALID_FORM2'),specification:cell(item.specification,200,'INVALID_FORM2'),lot_no:cell(item.lot_no,100,'INVALID_FORM2'),
    certificate_no:cell(item.certificate_no,100,'INVALID_FORM2'),supplier:cell(item.supplier,200,'INVALID_FORM2'),source:sourceValue(item.source)};}),
  processes:rows(value.processes,'INVALID_FORM2',MAX_ROWS,item=>{keys(item,['process','specification','supplier','certificate_no','source']);
   return {process:requiredText(item.process,200,'INVALID_FORM2'),specification:cell(item.specification,200,'INVALID_FORM2'),supplier:cell(item.supplier,200,'INVALID_FORM2'),
    certificate_no:cell(item.certificate_no,200,'INVALID_FORM2'),source:sourceValue(item.source)};}),
  tests:rows(value.tests,'INVALID_FORM2',MAX_ROWS,item=>{keys(item,['name','procedure','result','certificate_no']);
   return {name:requiredText(item.name,200,'INVALID_FORM2'),procedure:cell(item.procedure,200,'INVALID_FORM2'),result:resultValue(item.result,'INVALID_FORM2'),
    certificate_no:cell(item.certificate_no,100,'INVALID_FORM2')};}),
 };
}
export function form3Input(value) {
 const allowed=['balloon_no','requirement','kind','nominal','lower_limit','upper_limit','unit','actual','result','instrument','nonconformance_no','source'];
 const list=rows(value,'INVALID_FORM3',MAX_CHARACTERISTICS,item=>{
  if(Object.keys(item).some(key=>!allowed.includes(key))) throw bad('INVALID_FORM3');
  const kind=item.kind??'variable';
  if(!['variable','attribute'].includes(kind)) throw bad('INVALID_FORM3');
  return {balloon_no:requiredText(item.balloon_no,20,'INVALID_BALLOON_NO'),requirement:cell(item.requirement,200,'INVALID_FORM3'),kind,
   nominal:decimalCell(item.nominal,'INVALID_FORM3'),lower_limit:decimalCell(item.lower_limit,'INVALID_FORM3'),upper_limit:decimalCell(item.upper_limit,'INVALID_FORM3'),
   unit:cell(item.unit,10,'INVALID_FORM3'),actual:cell(item.actual,50,'INVALID_FORM3'),result:resultValue(item.result,'INVALID_FORM3'),
   instrument:cell(item.instrument,50,'INVALID_FORM3'),nonconformance_no:cell(item.nonconformance_no,40,'INVALID_FORM3'),source:sourceValue(item.source)};
 });
 const seen=new Set();
 for(const row of list){const key=row.balloon_no.toLowerCase();if(seen.has(key)) throw bad('DUPLICATE_BALLOON_NO');seen.add(key);}
 return list;
}
// Neden + açıklama: "Diğer" ve kısmi FAI açıklama ister.
function reasonInput(body) {
 if(!FAI_TYPES.includes(body.fai_type)) throw bad('INVALID_FAI_TYPE');
 if(!FAI_REASONS.includes(body.reason)) throw bad('INVALID_FAI_REASON');
 const note=optionalText(body.reason_note,500,'INVALID_REASON_NOTE');
 if((body.reason==='other' || body.fai_type==='partial') && !note) throw bad('REASON_NOTE_REQUIRED');
 return {faiType:body.fai_type,reason:body.reason,reasonNote:note};
}
export function faiCreateInput(body) {
 plainBody(body,['work_order_id','fai_type','reason','reason_note']);
 return {workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),...reasonInput(body)};
}
export function faiUpdateInput(body) {
 plainBody(body,['version','fai_type','reason','reason_note','form1','form2','form3']);
 return {version:versionValue(body.version),...reasonInput(body),form1:form1Input(body.form1),form2:form2Input(body.form2),form3:form3Input(body.form3)};
}
// Gönderim (hazırlayan imzası) koşulları: en az bir karakteristik; her satırda sonuç; uygun olmayan satırda uygunsuzluk no; testlerde sonuç.
export function submitProblems({form2,form3}) {
 if(!form3.length) return 'FAI_NO_CHARACTERISTICS';
 if(form3.some(row=>!row.result)) return 'FAI_RESULT_MISSING';
 if(form3.some(row=>row.result==='fail' && !row.nonconformance_no)) return 'FAI_NONCONFORMANCE_REQUIRED';
 if(form2.tests.some(row=>!row.result)) return 'FAI_TEST_RESULT_MISSING';
 return null;
}
const versionOnly=body=>{plainBody(body,['version']);return {version:versionValue(body.version)};};
const reasonOnly=body=>{plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,500,'REASON_REQUIRED')};};
function listQuery(query={}) {
 onlyQuery(query,['status','q','work_order_id','limit','offset']);
 if(query.status!==undefined && !['open',...FAI_STATUSES].includes(query.status)) throw bad('INVALID_FILTER');
 return {status:query.status??null,q:searchText(query.q),workOrderId:query.work_order_id===undefined?null:bodyId(query.work_order_id,'INVALID_FILTER'),...paging(query)};
}
// --- Sistem verisinden doldurma ---
// Form 3 satırı yeniden doldurulurken, sistemde ölçümü olmayan karakteristikte önceki elle girilen değer korunur; listede olmayan elle satırlar sona eklenir.
export function mergeForm3(fresh,previous=[]) {
 const old=new Map(previous.map(row=>[row.balloon_no.toLowerCase(),row]));
 const merged=fresh.map(row=>{
  const before=old.get(row.balloon_no.toLowerCase());
  if(row.result || !before || (!before.actual && !before.result)) return row;
  return {...row,actual:before.actual,result:before.result,nonconformance_no:before.nonconformance_no,instrument:before.instrument??row.instrument,source:'manual'};
 });
 const keys=new Set(fresh.map(row=>row.balloon_no.toLowerCase()));
 return [...merged,...previous.filter(row=>row.source==='manual' && !keys.has(row.balloon_no.toLowerCase()))];
}
const HEAD_SQL=`SELECT w.id::text AS id,w.number,w.status,w.first_article_required,w.quantity::text AS quantity,w.part_revision_id::text AS part_revision_id,
 l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,pr.revision AS part_revision,o.customer_po,c.code AS customer_code,cp.legal_name AS customer_name
 FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN production.part_revisions pr ON pr.id=w.part_revision_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties cp ON cp.id=c.party_id WHERE w.id=CAST(:id AS bigint)`;
// Tanınan karakteristik: balon listesi (parça revizyonu) önce; yoksa iş emri planındaki ölçüler. Sonuç: o balonun iş emrindeki son ölçümü.
const CHARACTERISTICS_SQL=`WITH plan AS (
 SELECT ch.sort_order,ch.balloon_no,ch.description,ch.kind,ch.nominal,ch.lower_limit,ch.upper_limit,ch.unit,ch.instrument
 FROM quality.control_plans cp JOIN quality.characteristics ch ON ch.plan_id=cp.id WHERE cp.part_revision_id=CAST(:revisionId AS bigint)
), steps AS (
 SELECT DISTINCT ON (lower(wc.balloon_no)) op.step_no*1000+wc.sort_order AS sort_order,wc.balloon_no,wc.description,wc.kind,wc.nominal,wc.lower_limit,wc.upper_limit,wc.unit,wc.instrument
 FROM production.work_order_characteristics wc JOIN production.work_order_operations op ON op.id=wc.operation_id
 WHERE op.work_order_id=CAST(:workOrderId AS bigint) ORDER BY lower(wc.balloon_no),op.step_no,wc.sort_order
), source AS (
 SELECT * FROM plan UNION ALL SELECT * FROM steps WHERE NOT EXISTS (SELECT 1 FROM plan)
)
SELECT s.balloon_no,s.description,s.kind,trim_scale(s.nominal)::text AS nominal,trim_scale(s.lower_limit)::text AS lower_limit,trim_scale(s.upper_limit)::text AS upper_limit,
 s.unit,s.instrument,m.value,m.attribute_ok,m.result,m.instrument AS measured_instrument
FROM source s LEFT JOIN LATERAL (
 SELECT trim_scale(q.value)::text AS value,q.attribute_ok,q.result,q.instrument FROM quality.measurements q
 JOIN production.work_order_characteristics wc ON wc.id=q.characteristic_id JOIN production.work_order_operations op ON op.id=wc.operation_id
 WHERE op.work_order_id=CAST(:workOrderId AS bigint) AND lower(wc.balloon_no)=lower(s.balloon_no) ORDER BY q.measured_at DESC,q.id DESC LIMIT 1
) m ON true ORDER BY s.sort_order`;
const MATERIALS_SQL=`SELECT DISTINCT ON (l.id) it.name,it.code,l.lot_no,l.heat_no,l.certificate_no,sp.legal_name AS supplier
 FROM stock.issues i JOIN stock.lots l ON l.id=i.lot_id JOIN stock.items it ON it.id=l.item_id
 LEFT JOIN purchasing.suppliers s ON s.id=l.supplier_id LEFT JOIN accounting.parties sp ON sp.id=s.party_id
 WHERE i.work_order_id=CAST(:workOrderId AS bigint) ORDER BY l.id`;
const PROCESSES_SQL=`SELECT d.number,COALESCE(pt.name,ot.name,'Dış proses') AS process,sp.legal_name AS supplier,
 (SELECT string_agg(DISTINCT r.certificate_no,', ') FROM external.receipts r WHERE r.dispatch_id=d.id AND r.certificate_no IS NOT NULL) AS certificate_no
 FROM external.dispatches d JOIN production.work_order_operations op ON op.id=d.operation_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
 LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id JOIN purchasing.suppliers s ON s.id=d.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 WHERE d.work_order_id=CAST(:workOrderId AS bigint) AND d.status<>'cancelled' ORDER BY op.step_no,d.id`;
// --- Sunum ---
const COLUMNS=`f.id::text AS id,f.number,f.work_order_id::text AS work_order_id,w.number AS work_order_number,w.status AS work_order_status,l.part_no,
 f.part_revision_id::text AS part_revision_id,f.fai_type,f.reason,f.reason_note,f.status,f.form1,f.form2,f.form3,f.created_at,cu.full_name AS created_by_name,
 f.submitted_at,su.full_name AS submitted_by_name,f.approved_at,au.full_name AS approved_by_name,f.cancelled_at,xu.full_name AS cancelled_by_name,f.cancel_reason,
 f.updated_at,uu.full_name AS updated_by_name,f.version`;
const FROM=`quality.fai_reports f JOIN production.work_orders w ON w.id=f.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
 LEFT JOIN system.users cu ON cu.id=f.created_by LEFT JOIN system.users su ON su.id=f.submitted_by LEFT JOIN system.users au ON au.id=f.approved_by
 LEFT JOIN system.users xu ON xu.id=f.cancelled_by LEFT JOIN system.users uu ON uu.id=f.updated_by`;
const summary=form3=>({characteristics:form3.length,pass:form3.filter(r=>r.result==='pass').length,fail:form3.filter(r=>r.result==='fail').length,
 missing:form3.filter(r=>!r.result).length});
const presentBrief=row=>({id:row.id,number:row.number,status:row.status,fai_type:row.fai_type,reason:row.reason,
 work_order:{id:row.work_order_id,number:row.work_order_number,status:row.work_order_status},part_no:row.part_no,summary:summary(row.form3),
 submitted_by:row.submitted_by_name??null,approved_at:iso(row.approved_at),approved_by:row.approved_by_name??null,updated_at:iso(row.updated_at),version:row.version});
const present=row=>({...presentBrief(row),reason_note:row.reason_note??null,form1:row.form1,form2:row.form2,form3:row.form3,
 created_at:iso(row.created_at),created_by:row.created_by_name??null,submitted_at:iso(row.submitted_at),cancelled_at:iso(row.cancelled_at),
 cancelled_by:row.cancelled_by_name??null,cancel_reason:row.cancel_reason??null,updated_by:row.updated_by_name??null,submit_problem:row.status==='draft'?submitProblems(row):null});
const reply=row=>({id:row.id,number:row.number,status:row.status,version:row.version});
// FAI raporu servisi.
export function createFaiReports(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'quality.fai_reports',actorId:context.actor.id,requestId:context.requestId});
 // Sistem verisi: Form 1 sistem alanları, Form 2 malzeme ve özel proses satırları, Form 3 karakteristikler.
 async function gather(t,head) {
  const [profile]=await query(`SELECT legal_name FROM core.company_profile ORDER BY id LIMIT 1`,{},t);
  const characteristics=await query(CHARACTERISTICS_SQL,{revisionId:head.part_revision_id,workOrderId:head.id},t);
  const materials=await query(MATERIALS_SQL,{workOrderId:head.id},t), processes=await query(PROCESSES_SQL,{workOrderId:head.id},t);
  const actual=row=>row.result?(row.value??(row.attribute_ok?'Uygun':'Uygun değil')):null;
  return {
   form1:{part_number:head.part_no,part_name:head.part_name??null,drawing_revision:head.drawing_revision??null,part_revision:head.part_revision??null,
    organization_name:profile?.legal_name??null,purchase_order:head.customer_po??null},
   materials:materials.map(m=>({name:m.name,specification:m.code,lot_no:[m.lot_no,m.heat_no?'Döküm '+m.heat_no:null].filter(Boolean).join(' / '),
    certificate_no:m.certificate_no??null,supplier:m.supplier??null,source:'system'})),
   processes:processes.map(p=>({process:p.process,specification:null,supplier:p.supplier,certificate_no:p.certificate_no??null,source:'system'})),
   form3:characteristics.map(c=>({balloon_no:c.balloon_no,requirement:c.description??null,kind:c.kind,nominal:c.nominal??null,lower_limit:c.lower_limit??null,
    upper_limit:c.upper_limit??null,unit:c.unit??null,actual:actual(c),result:c.result??null,instrument:c.measured_instrument??c.instrument??null,nonconformance_no:null,source:'system'})),
  };
 }
 async function head(t,workOrderId) {
  const [row]=await query(HEAD_SQL,{id:workOrderId},t);
  return row??null;
 }
 async function get(t,id,{lock=false}={}) {
  if(lock) await write('SELECT id FROM quality.fai_reports WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE f.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // Kilitli okuma + sürüm + izinli durum.
 async function locked(t,id,version,statuses) {
  const row=found(await get(t,id,{lock:true})); sameVersion(row,version);
  if(!statuses.includes(row.status)) throw new HttpError(409,'FAI_STATUS_INVALID');
  return row;
 }
 const auditState=row=>({number:row.number,work_order:row.work_order_number,status:row.status,fai_type:row.fai_type,reason:row.reason,...summary(row.form3)});
 // Formlar ve durum yazımı.
 async function save(t,context,row,{set,values={},status=row.status}) {
  const [saved]=await write(`UPDATE quality.fai_reports SET ${set}status=:status,version=version+1,updated_at=now(),updated_by=:actorId
   WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,number,status,version`,{...values,status,actorId:context.actor.id,id:row.id,version:row.version},t);
  return updated(saved);
 }
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.status==='open') where.push(`f.status IN ('draft','submitted')`);
   else if(filter.status){where.push('f.status=:status');values.status=filter.status;}
   if(filter.workOrderId){where.push('f.work_order_id=CAST(:workOrderId AS bigint)');values.workOrderId=filter.workOrderId;}
   if(filter.q){where.push(`(f.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const items=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (f.status IN ('draft','submitted')) DESC,f.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:items.map(presentBrief),total,limit:filter.limit,offset:filter.offset};
   });
  },
  // FAI bekleyen iş emirleri: ilk ürün işaretli, iptal edilmemiş, geçerli raporu olmayan.
  async candidates() {
   return transaction(async t=>({items:await query(`SELECT w.id::text AS id,w.number,w.status,l.part_no,l.description AS part_name,l.drawing_revision
    FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id
    WHERE w.first_article_required AND w.status<>'cancelled' AND NOT EXISTS (SELECT 1 FROM quality.fai_reports f WHERE f.work_order_id=w.id AND f.status<>'cancelled')
    ORDER BY w.id DESC LIMIT 200`,{},t)}));
  },
  async detail(id) {
   const value=recordId(id);
   return {item:await transaction(async t=>present(found(await get(t,value))))};
  },
  // Açılış: ilk ürün işaretli iş emrinden; formlar sistem verisiyle doldurulur.
  async create(context,body) {
   const input=faiCreateInput(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.create',parts:{body:input},conflicts:{fai_reports_work_order_unique:'FAI_EXISTS'}},async t=>{
    await write('SELECT id FROM production.work_orders WHERE id=CAST(:id AS bigint) FOR SHARE',{id:input.workOrderId},t);
    const order=await head(t,input.workOrderId);
    if(!order) throw new HttpError(422,'INVALID_WORK_ORDER');
    if(order.status==='cancelled') throw new HttpError(409,'WORK_ORDER_CANCELLED');
    if(!order.first_article_required) throw new HttpError(409,'FAI_NOT_REQUIRED');
    const data=await gather(t,order);
    const form1={...Object.fromEntries(FORM1_FIELDS.map(key=>[key,null])),...data.form1,detail_or_assembly:'detail'};
    const form2={materials:data.materials,processes:data.processes,tests:[]};
    const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
    const number=formatFaiNumber(year,await nextNumber(t,{kind:'quality.fai-report',year,actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO quality.fai_reports(created_by,updated_by,number,work_order_id,part_revision_id,fai_type,reason,reason_note,form1,form2,form3)
     VALUES(:actorId,:actorId,:number,CAST(:workOrderId AS bigint),CAST(:revisionId AS bigint),:type,:reason,:note,CAST(:form1 AS jsonb),CAST(:form2 AS jsonb),CAST(:form3 AS jsonb))
     RETURNING id::text AS id,number,status,version`,
     {actorId:context.actor.id,number,workOrderId:order.id,revisionId:order.part_revision_id,type:input.faiType,reason:input.reason,note:input.reasonNote,
      form1:JSON.stringify(form1),form2:JSON.stringify(form2),form3:JSON.stringify(data.form3)},t);
    await audit(t,context,{action:'quality.fai-report.created',entityId:row.id,after:{number,work_order:order.number,status:'draft',fai_type:input.faiType,reason:input.reason,...summary(data.form3)}});
    return {status:201,body:reply(row)};
   });
  },
  // Taslak düzenleme: neden, tür ve üç form bütün olarak.
  async update(context,id,body) {
   const targetId=recordId(id), input=faiUpdateInput(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.update',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    const saved=await save(t,context,row,{set:'fai_type=:type,reason=:reason,reason_note=:note,form1=CAST(:form1 AS jsonb),form2=CAST(:form2 AS jsonb),form3=CAST(:form3 AS jsonb),',
     values:{type:input.faiType,reason:input.reason,note:input.reasonNote,form1:JSON.stringify(input.form1),form2:JSON.stringify(input.form2),form3:JSON.stringify(input.form3)}});
    await audit(t,context,{action:'quality.fai-report.updated',entityId:targetId,before:auditState(row),after:auditState({...row,fai_type:input.faiType,reason:input.reason,form3:input.form3})});
    return {status:200,body:reply(saved)};
   });
  },
  // Yeniden doldurma: sistem satırları tazelenir; elle satırlar ve ölçümü olmayan karakteristikte elle girilen sonuç korunur.
  async refill(context,id,body) {
   const targetId=recordId(id), input=versionOnly(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.refill',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    const data=await gather(t,await head(t,row.work_order_id));
    const form1={...row.form1,...data.form1};
    const form2={materials:[...data.materials,...row.form2.materials.filter(m=>m.source==='manual')],
     processes:[...data.processes,...row.form2.processes.filter(p=>p.source==='manual')],tests:row.form2.tests};
    const form3=mergeForm3(data.form3,row.form3);
    const saved=await save(t,context,row,{set:'form1=CAST(:form1 AS jsonb),form2=CAST(:form2 AS jsonb),form3=CAST(:form3 AS jsonb),',
     values:{form1:JSON.stringify(form1),form2:JSON.stringify(form2),form3:JSON.stringify(form3)}});
    await audit(t,context,{action:'quality.fai-report.refilled',entityId:targetId,before:auditState(row),after:auditState({...row,form3})});
    return {status:200,body:reply(saved)};
   });
  },
  // Gönder (hazırlayan imzası): bütün karakteristiklerin sonucu girilmiş, uygun olmayanların uygunsuzluk numarası yazılmış olmalı.
  async submit(context,id,body) {
   const targetId=recordId(id), input=versionOnly(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.submit',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    const problem=submitProblems(row);
    if(problem) throw new HttpError(422,problem);
    const saved=await save(t,context,row,{set:'submitted_at=now(),submitted_by=:actorId,',status:'submitted'});
    await audit(t,context,{action:'quality.fai-report.submitted',entityId:targetId,before:auditState(row),after:auditState({...row,status:'submitted'})});
    return {status:200,body:reply(saved)};
   });
  },
  // Onay (onaylayan imzası). Hazırlayanla aynı kişi olabilir (K-107). Onaylanan rapor değişmez; iş emrinin sevkiyatı açılır.
  async approve(context,id,body) {
   const targetId=recordId(id), input=versionOnly(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.approve',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['submitted']);
    const saved=await save(t,context,row,{set:'approved_at=now(),approved_by=:actorId,',status:'approved'});
    await audit(t,context,{action:'quality.fai-report.approved',entityId:targetId,before:auditState(row),after:auditState({...row,status:'approved'})});
    return {status:200,body:reply(saved)};
   });
  },
  // Taslağa döndür: gönderilmiş rapor gerekçeyle düzeltmeye döner (hazırlayan imzası silinir, audit'te kalır).
  async reject(context,id,body) {
   const targetId=recordId(id), input=reasonOnly(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.reject',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['submitted']);
    const saved=await save(t,context,row,{set:'submitted_at=NULL,submitted_by=NULL,',status:'draft'});
    await audit(t,context,{action:'quality.fai-report.returned',entityId:targetId,reason:input.reason,before:auditState(row),after:auditState({...row,status:'draft'})});
    return {status:200,body:reply(saved)};
   });
  },
  // İptal: taslak veya gönderilmiş rapor; iş emri için yeni rapor açılabilir.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=reasonOnly(body);
   return runCommand(transaction,context,{name:'quality.fai-reports.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft','submitted']);
    const saved=await save(t,context,row,{set:'cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,',values:{reason:input.reason},status:'cancelled'});
    await audit(t,context,{action:'quality.fai-report.cancelled',entityId:targetId,reason:input.reason,before:auditState(row),after:auditState({...row,status:'cancelled'})});
    return {status:200,body:reply(saved)};
   });
  },
 });
}
// sales modülü için sevkiyat kapısı (çağıranın transaction'ında): "İlk ürün" işaretli iş emrinde onaylı FAI yoksa 409 FAI_NOT_APPROVED.
// Onaylanan rapor geri alınamaz; kapı yalnız onay varlığına bakar (yarışta yanlışlıkla açılma olmaz).
export function createFaiGate(db) {
 return Object.freeze({
  async assertShippable(transaction,workOrderId) {
   requireTransaction(transaction);
   const [row]=await db.query(`SELECT w.first_article_required AS required,
     EXISTS (SELECT 1 FROM quality.fai_reports f WHERE f.work_order_id=w.id AND f.status='approved') AS approved
    FROM production.work_orders w WHERE w.id=CAST(:id AS bigint)`,{replacements:{id:workOrderId},transaction,type:QueryTypes.SELECT});
   if(row?.required && !row.approved) throw new HttpError(409,'FAI_NOT_APPROVED');
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / İlk Ürün Muayene Raporu — FAI (Adım 24, K-107, Q05; AS9102). Tablo quality.fai_reports.
 * "İlk ürün" işaretli iş emri başına tek geçerli rapor. Açılışta Form 1 (parça, revizyon, firma, müşteri PO), Form 2 (iş emrine verilen malzeme lotları ve
 * sertifikaları, dış proses gönderimleri ve GKK sertifikaları) ve Form 3 (balon listesi; yoksa plan ölçüleri; sonuç iş emrindeki son ölçüm) sistemden doldurulur.
 * Taslak elle düzeltilir ve yeniden doldurulabilir; gönder (hazırlayan) → onayla (onaylayan; aynı kişi olabilir) veya gerekçeyle taslağa döndür; iptal.
 * Sevkiyat kapısı: createFaiGate (sales modülü kalite onayı ve sevk komutlarında). Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
