// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim yardımcıları.
import { iso,trimDecimal,units,unitsText } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,optionalText,recordId,bodyId,onlyQuery,paging } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Bugün (Türkiye saati).
import { todayIso } from './suppliers.js';
// Ağırlıklar (K-100): kalite 40, zamanında teslim 30, fiyat 15, iletişim/doküman 15. Toplam 100.
export const EVALUATION_WEIGHTS=Object.freeze({quality:40,delivery:30,price:15,communication:15});
export const EVALUATION_STATUSES=Object.freeze(['draft','completed']);
export const EVALUATION_GRADES=Object.freeze(['A','B','C']);
// '95.5' / '95.50' → 9550 (yüzde, yüzde birlik tam sayı). Kayan nokta kullanılmaz.
function hundredths(rate) {
 if(rate===null || rate===undefined) return null;
 const [whole,fraction='']=String(rate).split('.');
 return Number(whole)*100+Number((fraction+'00').slice(0,2));
}
const rateText=value=>`${Math.floor(value/100)}.${String(value%100).padStart(2,'0')}`;
// Puan (0–100, 2 ondalık) ve sınıf. Elle puan 1–5 yüzdeye çevrilir (1 → 0, 5 → 100).
// Ölçülemeyen otomatik ölçütün (o yıl teslim tarihi bilinen / kalite kararı verilmiş kabul yok) ağırlığı diğer ölçütlere oranla dağıtılır.
export function scoreEvaluation({qualityRate,deliveryRate,priceScore,communicationScore}) {
 const parts=[['quality',hundredths(qualityRate)],['delivery',hundredths(deliveryRate)],['price',(priceScore-1)*2500],['communication',(communicationScore-1)*2500]]
  .filter(([,value])=>value!==null);
 const weight=parts.reduce((sum,[key])=>sum+EVALUATION_WEIGHTS[key],0), total=parts.reduce((sum,[key,value])=>sum+EVALUATION_WEIGHTS[key]*value,0);
 const value=Math.round(total/weight);
 return {score:rateText(value),grade:value>=8000?'A':value>=6000?'B':'C',applied_weights:Object.fromEntries(parts.map(([key])=>[key,EVALUATION_WEIGHTS[key]]))};
}
// Yıl: 2000 ile bu yıl arası (gelecek yıl değerlendirilmez).
function yearValue(value,code='INVALID_YEAR') {
 const year=typeof value==='string'&&/^\d{4}$/.test(value)?Number(value):value;
 if(!Number.isInteger(year) || year<2000 || year>Number(todayIso().slice(0,4))) throw bad(code);
 return year;
}
function manualScore(value,code) {
 if(!Number.isInteger(value) || value<1 || value>5) throw bad(code);
 return value;
}
const notesValue=value=>optionalText(value,2000,'INVALID_NOTES');
export function evaluationCreateInput(body) {
 plainBody(body,['supplier_id','year','price_score','communication_score','notes']);
 return {supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER'),year:yearValue(body.year),priceScore:manualScore(body.price_score,'INVALID_PRICE_SCORE'),
  communicationScore:manualScore(body.communication_score,'INVALID_COMMUNICATION_SCORE'),notes:notesValue(body.notes)};
}
export function evaluationUpdateInput(body) {
 plainBody(body,['version','price_score','communication_score','notes']);
 return {version:versionValue(body.version),priceScore:manualScore(body.price_score,'INVALID_PRICE_SCORE'),
  communicationScore:manualScore(body.communication_score,'INVALID_COMMUNICATION_SCORE'),notes:notesValue(body.notes)};
}
function listQuery(query={}) {
 onlyQuery(query,['supplier_id','year','status','grade','limit','offset']);
 if(query.status!==undefined && !EVALUATION_STATUSES.includes(query.status)) throw bad('INVALID_FILTER');
 if(query.grade!==undefined && !EVALUATION_GRADES.includes(query.grade)) throw bad('INVALID_FILTER');
 return {supplierId:query.supplier_id===undefined?null:bodyId(query.supplier_id,'INVALID_FILTER'),year:query.year===undefined?null:yearValue(query.year,'INVALID_FILTER'),
  status:query.status??null,grade:query.grade??null,...paging(query)};
}
// Otomatik ölçütler: tedarikçinin o yıl içindeki kabulleri.
// - Malzeme: stock.lots (mal kabul tarihi yıl içinde). Beklenen tarih: sipariş kalemi → sipariş → satın alma talebi. Kalite: serbest (kabul) / ret; karantina sayılmaz.
// - Dış proses: external.receipts (dönüş tarihi yıl içinde). Beklenen tarih: gönderimdeki beklenen dönüş. Kalite: GKK kabul / ret adedi; bekleyen sayılmaz.
// Zamanında teslim = beklenen tarihi bilinen kabullerden tarihinde veya önce gelenlerin oranı (kabul sayısı üzerinden).
// Kalite = kabul edilen adet / karar verilen adet.
export const METRICS_SQL=`WITH material AS (
 SELECT l.received_on,l.status,l.received_quantity AS quantity,COALESCE(ol.expected_on,o.expected_on,r.expected_on) AS expected_on
 FROM stock.lots l LEFT JOIN purchasing.order_lines ol ON ol.id=l.purchase_order_line_id LEFT JOIN purchasing.orders o ON o.id=ol.order_id
  LEFT JOIN purchasing.requests r ON r.id=l.purchase_request_id
 WHERE l.supplier_id=CAST(:supplierId AS bigint) AND l.received_on>=CAST(:from AS date) AND l.received_on<CAST(:to AS date)
), outside AS (
 SELECT r.received_on,r.status,r.quantity,r.accepted_quantity,d.expected_return_on AS expected_on
 FROM external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id
 WHERE d.supplier_id=CAST(:supplierId AS bigint) AND r.received_on>=CAST(:from AS date) AND r.received_on<CAST(:to AS date)
), deliveries AS (
 SELECT received_on,expected_on FROM material UNION ALL SELECT received_on,expected_on FROM outside
), decided AS (
 SELECT quantity AS decided,CASE WHEN status='released' THEN quantity ELSE 0 END AS accepted FROM material WHERE status IN ('released','rejected')
 UNION ALL SELECT quantity,accepted_quantity FROM outside WHERE status='decided'
), totals AS (
 SELECT (SELECT count(*)::int FROM material) AS material_receipts,(SELECT count(*)::int FROM outside) AS external_receipts,
  (SELECT count(*)::int FROM material WHERE status='quarantine')+(SELECT count(*)::int FROM outside WHERE status='pending') AS pending_quality,
  (SELECT count(*)::int FROM deliveries WHERE expected_on IS NOT NULL) AS dated,
  (SELECT count(*)::int FROM deliveries WHERE expected_on IS NOT NULL AND received_on<=expected_on) AS on_time,
  (SELECT COALESCE(sum(decided),0) FROM decided) AS decided_quantity,(SELECT COALESCE(sum(accepted),0) FROM decided) AS accepted_quantity
)
SELECT material_receipts,external_receipts,pending_quality,dated,on_time,decided_quantity::text AS decided_quantity,accepted_quantity::text AS accepted_quantity,
 CASE WHEN dated>0 THEN round(on_time*100.0/dated,2)::text END AS delivery_rate,
 CASE WHEN decided_quantity>0 THEN round(accepted_quantity*100.0/decided_quantity,2)::text END AS quality_rate
FROM totals`;
// Yanıt ve criteria JSON'u için ölçüt biçimi.
const presentMetrics=row=>({
 delivery:{deliveries:row.dated,on_time:row.on_time,late:row.dated-row.on_time,rate:row.delivery_rate},
 quality:{decided_quantity:trimDecimal(row.decided_quantity),accepted_quantity:trimDecimal(row.accepted_quantity),
  rejected_quantity:unitsText(units(row.decided_quantity)-units(row.accepted_quantity)),rate:row.quality_rate},
 receipts:{material:row.material_receipts,external:row.external_receipts,pending_quality:row.pending_quality},
});
const COLUMNS=`e.id::text AS id,e.supplier_id::text AS supplier_id,s.code AS supplier_code,p.legal_name AS supplier_name,e.period_year,e.status,e.price_score,e.communication_score,
 e.criteria,e.score::text AS score,e.grade,e.notes,e.completed_at,cu.full_name AS completed_by_name,e.created_at,e.updated_at,uu.full_name AS updated_by_name,e.version`;
const FROM=`purchasing.supplier_evaluations e JOIN purchasing.suppliers s ON s.id=e.supplier_id JOIN accounting.parties p ON p.id=s.party_id
 LEFT JOIN system.users cu ON cu.id=e.completed_by LEFT JOIN system.users uu ON uu.id=e.updated_by`;
const present=row=>({id:row.id,supplier:{id:row.supplier_id,code:row.supplier_code,legal_name:row.supplier_name},year:row.period_year,status:row.status,
 price_score:row.price_score,communication_score:row.communication_score,score:trimDecimal(row.score),grade:row.grade,criteria:row.criteria,notes:row.notes??null,
 completed_at:iso(row.completed_at),completed_by:row.completed_by_name??null,updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,
 created_at:iso(row.created_at),version:row.version});
const brief=row=>({id:row.id,status:row.status,version:row.version,score:trimDecimal(row.score),grade:row.grade});
// Tedarikçi değerlendirme servisi.
export function createSupplierEvaluations(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'purchasing.supplier_evaluations',actorId:context.actor.id,requestId:context.requestId});
 async function metricsFor(t,supplierId,year) {
  const [row]=await query(METRICS_SQL,{supplierId,from:`${year}-01-01`,to:`${year+1}-01-01`},t);
  return presentMetrics(row);
 }
 // Ölçütler + elle puanlar → criteria JSON, puan ve sınıf.
 async function evaluate(t,supplierId,year,input) {
  const metrics=await metricsFor(t,supplierId,year);
  const result=scoreEvaluation({qualityRate:metrics.quality.rate,deliveryRate:metrics.delivery.rate,priceScore:input.priceScore,communicationScore:input.communicationScore});
  return {criteria:{...metrics,weights:EVALUATION_WEIGHTS,applied_weights:result.applied_weights},score:result.score,grade:result.grade};
 }
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.supplier_evaluations WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE e.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // Taslak güncelleme ve tamamlama ortak adımı: kilit, sürüm, durum, yeniden hesap.
 async function rewrite(t,context,id,input,{complete}) {
  const current=found(await get(id,t,{lock:true})); sameVersion(current,input.version);
  if(current.status!=='draft') throw new HttpError(409,'EVALUATION_COMPLETED');
  const scores={priceScore:input.priceScore??current.price_score,communicationScore:input.communicationScore??current.communication_score};
  const notes=input.notes!==undefined?input.notes:current.notes??null;
  const next=await evaluate(t,current.supplier_id,current.period_year,scores);
  const [row]=await write(`UPDATE purchasing.supplier_evaluations SET price_score=:price,communication_score=:communication,notes=:notes,criteria=CAST(:criteria AS jsonb),
   score=CAST(:score AS numeric),grade=:grade,${complete?"status='completed',completed_at=now(),completed_by=:actorId,":''}version=version+1,updated_at=now(),updated_by=:actorId
   WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,status,version,score::text AS score,grade`,
   {price:scores.priceScore,communication:scores.communicationScore,notes,criteria:JSON.stringify(next.criteria),score:next.score,grade:next.grade,
    actorId:context.actor.id,id,version:input.version},t);
  updated(row);
  await audit(t,context,{action:complete?'purchasing.supplier-evaluation.completed':'purchasing.supplier-evaluation.updated',entityId:id,
   before:{supplier_code:current.supplier_code,year:current.period_year,status:current.status,price_score:current.price_score,communication_score:current.communication_score,
    score:trimDecimal(current.score),grade:current.grade},
   after:{supplier_code:current.supplier_code,year:current.period_year,status:row.status,price_score:scores.priceScore,communication_score:scores.communicationScore,
    score:trimDecimal(next.score),grade:next.grade,delivery_rate:next.criteria.delivery.rate,quality_rate:next.criteria.quality.rate}});
  return {status:200,body:brief(row)};
 }
 return Object.freeze({
  // Liste: tedarikçi, yıl, durum, sınıf süzgeci; yeni yıl ve yüksek puan önce.
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.supplierId){where.push('e.supplier_id=CAST(:supplierId AS bigint)');values.supplierId=filter.supplierId;}
   if(filter.year){where.push('e.period_year=:year');values.year=filter.year;}
   if(filter.status){where.push('e.status=:status');values.status=filter.status;}
   if(filter.grade){where.push('e.grade=:grade');values.grade=filter.grade;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY e.period_year DESC,e.score DESC,s.code LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    return {items:rows.map(present),total,limit:filter.limit,offset:filter.offset,weights:EVALUATION_WEIGHTS};
   });
  },
  // Form önizlemesi: tedarikçinin o yılki otomatik ölçütleri ve mevcut değerlendirmesi (varsa).
  async metrics(rawQuery) {
   onlyQuery(rawQuery,['supplier_id','year']);
   const supplierId=bodyId(rawQuery.supplier_id,'INVALID_SUPPLIER'), year=yearValue(rawQuery.year);
   return transaction(async t=>{
    const [supplier]=await query(`SELECT s.id::text AS id,s.code,p.legal_name FROM purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id WHERE s.id=CAST(:id AS bigint)`,{id:supplierId},t);
    if(!supplier) throw new HttpError(404,'NOT_FOUND');
    const [existing]=await query(`SELECT id::text AS id FROM purchasing.supplier_evaluations WHERE supplier_id=CAST(:id AS bigint) AND period_year=:year`,{id:supplierId,year},t);
    return {supplier,year,...await metricsFor(t,supplierId,year),weights:EVALUATION_WEIGHTS,evaluation_id:existing?.id??null};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:await transaction(async t=>present(found(await get(value,t))))};
  },
  // Yeni değerlendirme (taslak): tedarikçi + yıl tekil; ölçütler hesaplanır.
  async create(context,body) {
   const input=evaluationCreateInput(body);
   return runCommand(transaction,context,{name:'purchasing.evaluations.create',parts:{body:input},conflicts:{supplier_evaluations_period_unique:'EVALUATION_EXISTS'}},async t=>{
    const [supplier]=await write(`SELECT id::text AS id,code FROM purchasing.suppliers WHERE id=CAST(:id AS bigint) FOR SHARE`,{id:input.supplierId},t);
    if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
    const next=await evaluate(t,input.supplierId,input.year,input);
    const [row]=await write(`INSERT INTO purchasing.supplier_evaluations(created_by,updated_by,supplier_id,period_year,price_score,communication_score,criteria,score,grade,notes)
     VALUES(:actorId,:actorId,CAST(:supplierId AS bigint),:year,:price,:communication,CAST(:criteria AS jsonb),CAST(:score AS numeric),:grade,:notes)
     RETURNING id::text AS id,status,version,score::text AS score,grade`,
     {actorId:context.actor.id,supplierId:input.supplierId,year:input.year,price:input.priceScore,communication:input.communicationScore,
      criteria:JSON.stringify(next.criteria),score:next.score,grade:next.grade,notes:input.notes},t);
    await audit(t,context,{action:'purchasing.supplier-evaluation.created',entityId:row.id,
     after:{supplier_code:supplier.code,year:input.year,status:'draft',price_score:input.priceScore,communication_score:input.communicationScore,
      score:trimDecimal(next.score),grade:next.grade,delivery_rate:next.criteria.delivery.rate,quality_rate:next.criteria.quality.rate}});
    return {status:201,body:brief(row)};
   });
  },
  // Taslak güncelleme: elle puanlar ve not; otomatik ölçütler yeniden hesaplanır.
  async update(context,id,body) {
   const targetId=recordId(id), input=evaluationUpdateInput(body);
   return runCommand(transaction,context,{name:'purchasing.evaluations.update',parts:{id:targetId,body:input}},t=>rewrite(t,context,targetId,input,{complete:false}));
  },
  // Tamamlama: ölçütler son kez hesaplanır ve değerlendirme değişmez olur.
  async complete(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['version']);
   const input={version:versionValue(body.version)};
   return runCommand(transaction,context,{name:'purchasing.evaluations.complete',parts:{id:targetId,body:input}},t=>rewrite(t,context,targetId,input,{complete:true}));
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / tedarikçi değerlendirme (Adım 22, K-100; admasol-erp-mes aktarımı). Tablo purchasing.supplier_evaluations.
 * Yıllık değerlendirme: otomatik ölçütler (zamanında teslim, kalite kabul oranı; stock.lots ve external.receipts'ten) + elle fiyat ve iletişim/doküman puanı.
 * Puan ve A/B/C sınıfı yalnız kayıttır; onay durumu (K-075) ayrı yetkiyle değişir. Taslak her güncellemede yeniden hesaplanır; tamamlanan değişmez.
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir. İzinler: purchasing.evaluations.read / record.
 */
