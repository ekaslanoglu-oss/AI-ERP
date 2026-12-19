// Müşteri iadesi (K-115; PDF Bölüm 4, satış "iadeler"): sevk edilmiş sevkiyattan dönen parça.
// Akış: kayıt (registered) → giriş kalite teslim alır (received; iş emrinin iade adımına 'customer_return' kaynaklı UYG açılır, sipariş satırı yeniden açılır)
// → kalite kararı UYG akışıyla (hurda / yeniden işlem / olduğu gibi kullan; kurtarılan adet yeniden sevk edilebilir) → UYG kapanınca iade kapatılır (closed).
// Kayıt teslim alınmadan iptal edilebilir (cancelled).
import { QueryTypes } from 'sequelize';
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { decimalValue } from './quotes.schemas.js';
import { dateValue } from './orders.schemas.js';
export const RETURN_STATUSES=Object.freeze(['registered','received','closed','cancelled']);
// IAD-YYYY-NNNN.
export const formatReturnNumber=(year,value)=>`IAD-${year}-${String(value).padStart(4,'0')}`;
// Sevke ayrılmış + sevk edilmiş (sevkiyat modülüyle aynı tanım).
const HOLDING=`('draft','approved','accepted','shipped')`;
// --- Girdi şemaları ---
export function returnCreateInput(body) {
 plainBody(body,['shipment_id','quantity','reason','customer_reference']);
 const reason=typeof body.reason==='string'&&body.reason.trim()?requiredText(body.reason,1000,'INVALID_REASON'):null;
 if(!reason) throw bad('REASON_REQUIRED');
 return {shipmentId:bodyId(body.shipment_id,'INVALID_SHIPMENT'),quantity:decimalValue(body.quantity,{scale:4,positive:true},'INVALID_QUANTITY'),reason,
  customerReference:optionalText(body.customer_reference,100,'INVALID_CUSTOMER_REFERENCE')};
}
export function returnReceiveInput(body) {
 plainBody(body,['version','received_on','note']);
 return {version:versionValue(body.version),receivedOn:dateValue(body.received_on,'INVALID_DATE'),note:optionalText(body.note,1000,'INVALID_NOTES')};
}
export function returnCancelInput(body) {
 plainBody(body,['version','reason']);
 if(typeof body.reason!=='string'||!body.reason.trim()) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};
}
export function returnCloseInput(body) {
 plainBody(body,['version']);
 return {version:versionValue(body.version)};
}
function listQuery(query={}) {
 onlyQuery(query,['q','status','shipment_id','limit','offset']);
 if(query.status!==undefined && !['open','closed','cancelled','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',shipmentId:query.shipment_id===undefined?null:bodyId(query.shipment_id,'INVALID_FILTER'),...paging(query)};
}
const COLUMNS=`r.id::text AS id,r.number,r.status,r.quantity::text AS quantity,r.reason,r.customer_reference,r.version,r.created_at,cu.full_name AS created_by_name,
 to_char(r.received_on,'YYYY-MM-DD') AS received_on,r.received_at,r.receive_note,rs.full_name AS received_by_name,r.closed_at,clu.full_name AS closed_by_name,
 r.cancelled_at,r.cancel_reason,
 s.id::text AS shipment_id,s.number AS shipment_number,s.coc_number,s.quantity::text AS shipment_quantity,to_char(s.shipped_on,'YYYY-MM-DD') AS shipped_on,s.waybill_no,
 w.id::text AS work_order_id,w.number AS work_order_number,w.quantity::text AS work_order_quantity,w.status AS work_order_status,
 l.id::text AS order_line_id,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,l.status AS order_line_status,o.id::text AS order_id,o.customer_po,
 c.code AS customer_code,p.legal_name AS customer_name,
 n.id::text AS nonconformance_id,n.number AS nonconformance_number,n.status AS nonconformance_status,n.disposition,n.recovered_quantity::text AS recovered_quantity`;
const FROM=`sales.returns r JOIN sales.shipments s ON s.id=r.shipment_id JOIN production.work_orders w ON w.id=s.work_order_id JOIN sales.order_lines l ON l.id=s.order_line_id
 JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id
 LEFT JOIN quality.nonconformances n ON n.id=r.nonconformance_id LEFT JOIN system.users cu ON cu.id=r.created_by LEFT JOIN system.staff rs ON rs.id=r.received_by_staff_id
 LEFT JOIN system.users clu ON clu.id=r.closed_by`;
export const presentReturn=row=>({id:row.id,number:row.number,status:row.status,quantity:trimDecimal(row.quantity),reason:row.reason,customer_reference:row.customer_reference??null,
 version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
 received_on:row.received_on??null,received_at:iso(row.received_at),received_by:row.received_by_name??null,receive_note:row.receive_note??null,
 closed_at:iso(row.closed_at),closed_by:row.closed_by_name??null,cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
 shipment:{id:row.shipment_id,number:row.shipment_number,coc_number:row.coc_number??null,quantity:trimDecimal(row.shipment_quantity),shipped_on:row.shipped_on??null,waybill_no:row.waybill_no??null},
 work_order:{id:row.work_order_id,number:row.work_order_number,quantity:trimDecimal(row.work_order_quantity),status:row.work_order_status},
 line:{id:row.order_line_id,part_no:row.part_no,part_name:row.part_name??null,drawing_revision:row.drawing_revision??null,lot_no:row.lot_no??null,status:row.order_line_status},
 order:{id:row.order_id,customer_po:row.customer_po??null},customer:{code:row.customer_code,name:row.customer_name},
 nonconformance:row.nonconformance_id?{id:row.nonconformance_id,number:row.nonconformance_number,status:row.nonconformance_status,disposition:row.disposition??null,
  recovered_quantity:trimDecimal(row.recovered_quantity)}:null});
// production: iş emri kilidi, sevk edilebilir toplam ve iade adımı; nonconformances: UYG açma (quality); staffAccounts: kullanıcının personel kaydı (users).
export function createReturns(db,{production,nonconformances,staffAccounts}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const meta=context=>({actorId:context.actor.id,requestId:context.requestId});
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'sales.returns',actorId:context.actor.id,requestId:context.requestId});
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM sales.returns WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 const locked=async(t,id,version,statuses)=>{
  const row=found(await get(id,t,{lock:true}));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'RETURN_STATUS_INVALID');
  return row;
 };
 // Giriş kalite: kullanıcının bağlı personel kaydı kalite bölümünde olmalı.
 async function qualityStaff(t,context) {
  const staff=await staffAccounts.forUser(t,context.actor.id);
  if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
  if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
  return staff;
 }
 // İş emrinin kalan sevk edilebilir adedi (sevkiyat modülüyle aynı hesap).
 async function shippableLeft(t,workOrder) {
  const total=(await production.shippableTotals(t,[workOrder])).get(workOrder.id)??0n;
  const [held]=await query(`SELECT COALESCE(sum(quantity),0)::text AS held FROM sales.shipments WHERE work_order_id=CAST(:id AS bigint) AND status IN ${HOLDING}`,{id:workOrder.id},t);
  return total-units(held.held);
 }
 // Kısa komut yanıtı; ayrıntı GET ile.
 const reply=async(t,id)=>{const row=await get(id,t);return {status:200,body:{id,status:row.status,version:row.version}};};
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery);
   const where=[{open:`r.status IN ('registered','received')`,closed:`r.status='closed'`,cancelled:`r.status='cancelled'`,all:'true'}[filter.status]];
   const values={limit:filter.limit+1,offset:filter.offset};
   if(filter.shipmentId){where.push('r.shipment_id=CAST(:shipmentId AS bigint)');values.shipmentId=filter.shipmentId;}
   if(filter.q){where.push(`(r.number ILIKE :q ESCAPE '\\' OR s.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR r.customer_reference ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE ${where.join(' AND ')} ORDER BY r.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(presentReturn),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>({item:presentReturn(found(await get(value,t)))}));
  },
  // İade açılabilecek sevkiyatlar (sevk edilmiş, iade edilebilir adedi kalan; SVK / COC / iş emri / parça / müşteri / irsaliye ile arama, en çok 50).
  async shipments(rawQuery) {
   onlyQuery(rawQuery,['q']);
   const q=searchText(rawQuery.q), values={};
   const where=[`s.status='shipped'`];
   if(q){where.push(`(s.number ILIKE :q ESCAPE '\\' OR s.coc_number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR s.waybill_no ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   const rows=await transaction(t=>query(`SELECT s.id::text AS id,s.number,s.coc_number,s.quantity::text AS quantity,to_char(s.shipped_on,'YYYY-MM-DD') AS shipped_on,s.waybill_no,
    w.number AS work_order_number,l.part_no,l.description AS part_name,c.code AS customer_code,p.legal_name AS customer_name,
    (s.quantity-COALESCE((SELECT sum(x.quantity) FROM sales.returns x WHERE x.shipment_id=s.id AND x.status<>'cancelled'),0))::text AS returnable
    FROM sales.shipments s JOIN production.work_orders w ON w.id=s.work_order_id JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id
    JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id WHERE ${where.join(' AND ')} ORDER BY s.shipped_on DESC,s.id DESC LIMIT 200`,values,t));
   return {items:rows.filter(r=>units(r.returnable)>0n).slice(0,50).map(r=>({...r,quantity:trimDecimal(r.quantity),returnable:trimDecimal(r.returnable),
    coc_number:r.coc_number??null,waybill_no:r.waybill_no??null,part_name:r.part_name??null}))};
  },
  // Kayıt: yalnız sevk edilmiş sevkiyattan; sevkiyatın iptal edilmemiş iadeleri toplamı sevk adedini aşamaz.
  async create(context,body) {
   const input=returnCreateInput(body);
   return runCommand(transaction,context,{name:'sales.returns.create',parts:{body:input}},async t=>{
    const [shipment]=await write(`SELECT id::text AS id,number,status,quantity::text AS quantity,work_order_id::text AS work_order_id FROM sales.shipments WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:input.shipmentId},t);
    if(!shipment) throw new HttpError(422,'INVALID_SHIPMENT');
    if(shipment.status!=='shipped') throw new HttpError(409,'SHIPMENT_NOT_SHIPPED');
    const [{returned}]=await query(`SELECT COALESCE(sum(quantity),0)::text AS returned FROM sales.returns WHERE shipment_id=CAST(:id AS bigint) AND status<>'cancelled'`,{id:shipment.id},t);
    if(units(returned)+units(input.quantity)>units(shipment.quantity)) throw new HttpError(409,'RETURN_QUANTITY_EXCEEDS');
    const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
    const number=formatReturnNumber(year,await nextNumber(t,{kind:'sales.return',year,actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO sales.returns(created_by,updated_by,number,shipment_id,quantity,reason,customer_reference)
     VALUES(:actorId,:actorId,:number,CAST(:shipmentId AS bigint),CAST(:quantity AS numeric),:reason,:customerReference) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,shipmentId:shipment.id,quantity:input.quantity,reason:input.reason,customerReference:input.customerReference},t);
    await audit(t,context,{action:'sales.return.registered',entityId:row.id,after:{number,shipment:shipment.number,quantity:input.quantity,customer_reference:input.customerReference}});
    return {status:201,body:{id:row.id,number,status:'registered',version:0}};
   });
  },
  // Teslim alma (giriş kalite): iade adımına UYG açılır; adet karar verilene kadar bloke. Sipariş satırı (ve sipariş) tamamlandıysa yeniden açılır.
  async receive(context,id,body) {
   const targetId=recordId(id), input=returnReceiveInput(body);
   return runCommand(transaction,context,{name:'sales.returns.receive',parts:{id:targetId,body:input}},async t=>{
    const staff=await qualityStaff(t,context);
    const current=found(await get(targetId,t));
    const workOrder=await production.lockForShipment(t,current.work_order_id);
    const row=await locked(t,targetId,input.version,['registered']);
    if(input.receivedOn<row.shipped_on) throw new HttpError(422,'INVALID_DATE');
    const step=await production.returnStep(t,workOrder);
    if(!step) throw new HttpError(409,'RETURN_STEP_MISSING');
    const report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:step.id,source:'customer_return',quantity:row.quantity,
     description:`Müşteri iadesi ${row.number} (${row.customer_code}, ${row.shipment_number}${row.customer_reference?', '+row.customer_reference:''}): ${row.reason}`.slice(0,2000),staffId:staff.id},meta(context));
    await write(`UPDATE sales.returns SET status='received',received_on=CAST(:receivedOn AS date),received_at=now(),received_by_staff_id=CAST(:staffId AS bigint),receive_note=:note,
     nonconformance_id=CAST(:reportId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,receivedOn:input.receivedOn,staffId:staff.id,note:input.note,reportId:report.id,actorId:context.actor.id},t);
    const lineReopened=(await write(`UPDATE sales.order_lines SET status='open',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='completed' RETURNING id`,
     {id:row.order_line_id,actorId:context.actor.id},t)).length>0;
    const orderReopened=lineReopened&&(await write(`UPDATE sales.orders SET status='confirmed',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='completed' RETURNING id`,
     {id:row.order_id,actorId:context.actor.id},t)).length>0;
    await audit(t,context,{action:'sales.return.received',entityId:targetId,before:{status:'registered'},after:{status:'received',number:row.number,received_on:input.receivedOn,
     nonconformance:report.number,step_no:step.step_no,received_by_staff_id:staff.id,received_by_staff_name:staff.full_name,order_line_reopened:lineReopened,order_reopened:orderReopened}});
    return reply(t,targetId);
   });
  },
  // Kapatma: UYG kapandıktan sonra. Sevk edilecek adet kalmadıysa ve açık sevkiyat yoksa sipariş satırı (ve bütün satırları bitmişse sipariş) yeniden tamamlanır.
  async close(context,id,body) {
   const targetId=recordId(id), input=returnCloseInput(body);
   return runCommand(transaction,context,{name:'sales.returns.close',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(targetId,t));
    const workOrder=await production.lockForShipment(t,current.work_order_id);
    const row=await locked(t,targetId,input.version,['received']);
    if(row.nonconformance_status!=='closed') throw new HttpError(409,'NONCONFORMANCE_NOT_CLOSED');
    await write(`UPDATE sales.returns SET status='closed',closed_at=now(),closed_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,actorId:context.actor.id},t);
    const [pending]=await query(`SELECT (SELECT count(*)::int FROM sales.shipments WHERE work_order_id=CAST(:wo AS bigint) AND status IN ('draft','approved','accepted'))
     +(SELECT count(*)::int FROM sales.returns x JOIN sales.shipments y ON y.id=x.shipment_id WHERE y.work_order_id=CAST(:wo AS bigint) AND x.status IN ('registered','received')) AS n`,{wo:workOrder.id},t);
    let lineCompleted=false, orderCompleted=false;
    if(!pending.n && workOrder.status==='completed' && await shippableLeft(t,workOrder)<=0n) {
     lineCompleted=(await write(`UPDATE sales.order_lines SET status='completed',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='open' RETURNING id`,
      {id:row.order_line_id,actorId:context.actor.id},t)).length>0;
     if(lineCompleted) orderCompleted=(await write(`UPDATE sales.orders SET status='completed',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='confirmed'
      AND NOT EXISTS (SELECT 1 FROM sales.order_lines l WHERE l.order_id=sales.orders.id AND l.status='open') RETURNING id`,{id:row.order_id,actorId:context.actor.id},t)).length>0;
    }
    await audit(t,context,{action:'sales.return.closed',entityId:targetId,before:{status:'received'},after:{status:'closed',number:row.number,nonconformance:row.nonconformance_number,
     disposition:row.disposition,recovered_quantity:row.recovered_quantity,order_line_completed:lineCompleted,order_completed:orderCompleted}});
    return reply(t,targetId);
   });
  },
  // İptal: yalnız teslim alınmadan (gerekçeli).
  async cancel(context,id,body) {
   const targetId=recordId(id), input=returnCancelInput(body);
   return runCommand(transaction,context,{name:'sales.returns.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['registered']);
    await write(`UPDATE sales.returns SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'sales.return.cancelled',entityId:targetId,reason:input.reason,before:{status:'registered'},after:{status:'cancelled',number:row.number}});
    return reply(t,targetId);
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / müşteri iadesi (K-115). Tablo sales.returns; iade başına tek sevkiyat (sevkiyat kalemsizdir; sales.return_lines taslağı kullanılmaz).
 * Kalite kararı quality.nonconformances ('customer_return') üzerinden atölye / kalite uçlarıyla verilir; kurtarılan adet iade adımının sağlamına eklenir
 * ve sevkiyat hesabında (production shippableTotals) yeniden sevk edilebilir olur.
 */
