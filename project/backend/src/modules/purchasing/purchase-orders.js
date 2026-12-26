// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim ve kesin ondalık yardımcıları.
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Tedarikçi onay kuralı (K-075).
import { canReceiveWork } from './suppliers.js';
// Kalite şartları (K-144).
import { createOrderRequirements,requirementIds,certificateExpectedSql } from './quality-requirements.js';
// SAS-YYYY-NNNN (satın alma siparişi; K-099).
export const formatPurchaseOrderNumber=(year,value)=>`SAS-${year}-${String(value).padStart(4,'0')}`;
export const PURCHASE_ORDER_STATUSES=Object.freeze(['draft','approved','sent','received','cancelled']);
export const PURCHASE_ORDER_CURRENCIES=Object.freeze(['TRY','USD','EUR']);
export const MAX_ORDER_LINES=100;
// Kalem türü (K-111): malzeme (stok kartı, depoda mal kabul), fason ve dış proses (iş emri adımı; Dış proses ekranında gönderim / dönüş / GKK),
// hazır parça (iş emrinin "Parça siparişi" adımı; gelen parça Dış proses ekranında kaydedilir, GKK → yarı mamul depo → üretime ver),
// hizmet (serbest açıklama; "tamamlandı" ile kapanır).
export const PURCHASE_ORDER_LINE_KINDS=Object.freeze(['material','part','subcontract','external_process','service']);
export const MATERIAL_SOURCES=Object.freeze(['ours','supplier']);
const STEP_KINDS=['part','subcontract','external_process'];
// --- Girdi doğrulayıcıları ---
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export function dateValue(value,code='INVALID_DATE') {
 if(typeof value!=='string' || !DATE.test(value)) throw bad(code);
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad(code);
 return value;
}
const optionalDate=value=>value===undefined||value===null||value===''?null:dateValue(value);
// NUMERIC(18,4) metni: '12', '12.5', '0.0001'. positive: sıfır kabul edilmez.
export function decimalValue(value,code,{positive=true}={}) {
 if(typeof value!=='string') throw bad(code);
 const text=value.trim();
 if(!/^[0-9]{1,14}(\.[0-9]{1,4})?$/.test(text)) throw bad(code);
 const [whole,fraction='']=text.split('.'), normalized=String(BigInt(whole))+(fraction?'.'+fraction:'');
 if(positive && !/[1-9]/.test(normalized)) throw bad(code);
 return normalized;
}
// Siparişte fiyat yok (K-110): sipariş tedarikçiye fiyatsız gider; boş = bilinmiyor (NULL), 0 = bedelsiz. Gerçekleşen fiyat teslim alınmış siparişe "set-prices" ile yazılır.
const priceValue=value=>value===undefined||value===null||value===''?null:decimalValue(value,'INVALID_PRICE',{positive:false});
const HEADER_KEYS=['supplier_id','currency','supplier_reference','expected_on','payment_terms','delivery_terms','notes','lines','requirement_ids'];
const LINE_KEYS=['kind','item_id','request_id','operation_id','material_from','description','quantity','unit_price','expected_on','notes'];
const absent=value=>value===undefined||value===null||value==='';
export function lineInput(body) {
 if(body===null||typeof body!=='object'||Array.isArray(body)) throw bad('INVALID_LINE');
 plainBody(body,LINE_KEYS);
 const kind=body.kind??'material';
 if(!PURCHASE_ORDER_LINE_KINDS.includes(kind)) throw bad('INVALID_LINE_KIND');
 const base={kind,itemId:null,requestId:null,operationId:null,materialFrom:null,description:null,
  quantity:decimalValue(body.quantity,'INVALID_QUANTITY'),unitPrice:priceValue(body.unit_price),expectedOn:optionalDate(body.expected_on),notes:optionalText(body.notes,500,'INVALID_NOTES')};
 // Türün kullanmadığı alan gönderilmez (yanlış türde kayıt sessizce kabul edilmez).
 const only=keys=>{for(const key of ['item_id','request_id','operation_id','material_from','description']) if(!keys.includes(key)&&!absent(body[key])) throw bad('LINE_FIELD_NOT_ALLOWED');};
 if(kind==='material') {only(['item_id','request_id']);
  return {...base,itemId:bodyId(body.item_id,'INVALID_ITEM'),requestId:absent(body.request_id)?null:bodyId(body.request_id,'INVALID_PURCHASE_REQUEST')};}
 if(kind==='service') {only(['description']);
  if(absent(body.description)) throw bad('DESCRIPTION_REQUIRED');
  return {...base,description:requiredText(body.description,300,'INVALID_DESCRIPTION')};}
 only(kind==='subcontract'?['operation_id','material_from']:kind==='part'?['operation_id','description']:['operation_id']);
 if(kind==='subcontract' && !MATERIAL_SOURCES.includes(body.material_from)) throw bad('INVALID_MATERIAL_SOURCE');
 // Hazır parça açıklaması boşsa iş emrinin parça no / adı yazılır.
 return {...base,operationId:bodyId(body.operation_id,'INVALID_OPERATION'),materialFrom:kind==='subcontract'?body.material_from:null,
  description:kind==='part'&&!absent(body.description)?requiredText(body.description,300,'INVALID_DESCRIPTION'):null};
}
// Taslak sipariş (oluşturma ve güncelleme ortak): üst bilgi + 1..100 kalem; aynı talep iki kaleme bağlanamaz.
export function orderInput(body,{update=false}={}) {
 plainBody(body,update?['version',...HEADER_KEYS]:HEADER_KEYS);
 if(!PURCHASE_ORDER_CURRENCIES.includes(body.currency)) throw bad('INVALID_CURRENCY');
 if(!Array.isArray(body.lines) || !body.lines.length) throw bad('LINES_REQUIRED');
 if(body.lines.length>MAX_ORDER_LINES) throw bad('TOO_MANY_LINES');
 const lines=body.lines.map(lineInput), requests=lines.map(l=>l.requestId).filter(Boolean);
 if(new Set(requests).size!==requests.length) throw bad('DUPLICATE_PURCHASE_REQUEST');
 return {...(update?{version:versionValue(body.version)}:{}),supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER'),currency:body.currency,
  supplierReference:optionalText(body.supplier_reference,80,'INVALID_SUPPLIER_REFERENCE'),expectedOn:optionalDate(body.expected_on),
  paymentTerms:optionalText(body.payment_terms,200,'INVALID_PAYMENT_TERMS'),deliveryTerms:optionalText(body.delivery_terms,200,'INVALID_DELIVERY_TERMS'),
  notes:optionalText(body.notes,1000,'INVALID_NOTES'),lines,requirementIds:requirementIds(body.requirement_ids)};
}
// Gerçekleşen fiyat (K-110): teslim alınmış siparişte kalem birim fiyatları ve para birimi; her kalem en çok bir kez, boş = fiyatı kaldır.
export function pricesInput(body) {
 plainBody(body,['version','currency','lines']);
 if(!PURCHASE_ORDER_CURRENCIES.includes(body.currency)) throw bad('INVALID_CURRENCY');
 if(!Array.isArray(body.lines) || !body.lines.length || body.lines.length>MAX_ORDER_LINES) throw bad('LINES_REQUIRED');
 const lines=body.lines.map(line=>{if(line===null||typeof line!=='object') throw bad('INVALID_LINE');plainBody(line,['id','unit_price']);return {id:bodyId(line.id,'INVALID_LINE'),unitPrice:priceValue(line.unit_price)};});
 if(new Set(lines.map(l=>l.id)).size!==lines.length) throw bad('DUPLICATE_LINE');
 return {version:versionValue(body.version),currency:body.currency,lines};
}
const versionInput=body=>{plainBody(body,['version']);return {version:versionValue(body.version)};};
export function sendInput(body) {
 plainBody(body,['version','ordered_on']);
 return {version:versionValue(body.version),orderedOn:dateValue(body.ordered_on)};
}
const cancelInput=body=>{plainBody(body,['version','reason']);
 if(body.reason===undefined||body.reason===null||(typeof body.reason==='string'&&!body.reason.trim())) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};};
// --- Sorgular ---
// Gelen adet kalem türüne göre: malzeme depodaki mal kabullerden, fason / dış proses bağlı gönderimlerin dönüşlerinden (GKK kaydı), hizmet "tamamlandı" ile tamamı.
const RECEIVED=`(CASE l.kind WHEN 'material' THEN COALESCE((SELECT sum(x.received_quantity) FROM stock.lots x WHERE x.purchase_order_line_id=l.id),0)
 WHEN 'service' THEN CASE WHEN l.completed_at IS NULL THEN 0 ELSE l.quantity END
 ELSE COALESCE((SELECT sum(er.quantity) FROM external.receipts er JOIN external.dispatches ed ON ed.id=er.dispatch_id WHERE ed.purchase_order_line_id=l.id),0) END)`;
// Fason / dış proses kalemine bağlı (iptal edilmemiş) gönderim adedi.
const DISPATCHED=`COALESCE((SELECT sum(ed.quantity) FROM external.dispatches ed WHERE ed.purchase_order_line_id=l.id AND ed.status<>'cancelled'),0)`;
const ORDER_COLUMNS=`o.id::text AS id,o.number,o.status,o.requirements_set,o.currency,o.supplier_reference,to_char(o.expected_on,'YYYY-MM-DD') AS expected_on,o.payment_terms,o.delivery_terms,o.notes,o.version,
 o.created_at,cu.full_name AS created_by_name,o.approved_at,au.full_name AS approved_by_name,to_char(o.ordered_on,'YYYY-MM-DD') AS ordered_on,o.sent_at,su.full_name AS sent_by_name,
 o.received_at,o.cancelled_at,o.cancel_reason,o.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,
 (SELECT count(*) FROM purchasing.order_lines l WHERE l.order_id=o.id)::int AS line_count,
 (SELECT count(*) FROM purchasing.order_lines l WHERE l.order_id=o.id AND l.unit_price IS NULL)::int AS unpriced_count,
 (SELECT COALESCE(sum(round(l.quantity*l.unit_price,2)),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS total,
 (SELECT COALESCE(sum(l.quantity),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS ordered_quantity,
 (SELECT COALESCE(sum(LEAST(${RECEIVED},l.quantity)),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS received_quantity,
 (SELECT jsonb_build_object('id',q.id::text,'number',q.number) FROM purchasing.supplier_quotes q WHERE q.order_id=o.id) AS supplier_quote`;
const ORDER_FROM=`purchasing.orders o JOIN purchasing.suppliers s ON s.id=o.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 LEFT JOIN system.users cu ON cu.id=o.created_by LEFT JOIN system.users au ON au.id=o.approved_by LEFT JOIN system.users su ON su.id=o.sent_by`;
const LINE_COLUMNS=`l.id::text AS id,l.order_id::text AS order_id,l.line_no,l.quantity::text AS quantity,l.unit_price::text AS unit_price,round(l.quantity*l.unit_price,2)::text AS line_total,
 to_char(l.expected_on,'YYYY-MM-DD') AS expected_on,l.notes,${RECEIVED}::text AS received_quantity,${DISPATCHED}::text AS dispatched_quantity,
 l.kind,l.description,l.material_from,l.completed_at,${certificateExpectedSql('l')} AS certificate_expected,
 l.operation_id::text AS operation_id,op.step_no,op.execution,COALESCE(ot.name,pt.name) AS operation_name,op.status AS operation_status,sl.part_no,sl.description AS part_name,
 i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.kind AS item_kind,i.material_grade,i.dimensions,
 r.id::text AS request_id,r.number AS request_number,r.status AS request_status,
 CASE WHEN w.id IS NULL THEN NULL ELSE w.id::text END AS work_order_id,w.number AS work_order_number`;
const LINE_FROM=`purchasing.order_lines l LEFT JOIN stock.items i ON i.id=l.item_id LEFT JOIN purchasing.requests r ON r.id=l.request_id
 LEFT JOIN production.work_orders w ON w.id=COALESCE(l.work_order_id,r.work_order_id) LEFT JOIN sales.order_lines sl ON sl.id=w.order_line_id
 LEFT JOIN production.work_order_operations op ON op.id=l.operation_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id`;
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const money=value=>{const text=trimDecimal(value)??'0';const [whole,fraction='']=text.split('.');return whole+'.'+(fraction+'00').slice(0,2);};
// Mal kabul ilerlemesi: hiç / kısmi / tamam (gelen adet sipariş adedini kalem başına en çok karşılar).
const receiptState=row=>{const received=units(row.received_quantity), ordered=units(row.ordered_quantity);
 return received<=0n?'none':received>=ordered?'complete':'partial';};
export const presentOrderLine=(row,{prices=true}={})=>{const remaining=units(row.quantity)-units(row.received_quantity);
 return {id:row.id,line_no:row.line_no,quantity:trimDecimal(row.quantity),received_quantity:trimDecimal(row.received_quantity),remaining:unitsText(remaining<0n?0n:remaining),
  ...(prices?{unit_price:trimDecimal(row.unit_price),line_total:row.line_total===null||row.line_total===undefined?null:money(row.line_total)}:{}),expected_on:row.expected_on??null,notes:row.notes??null,
  kind:row.kind??'material',description:row.description??null,material_from:row.material_from??null,completed_at:iso(row.completed_at),certificate_expected:row.certificate_expected===true,
  dispatched_quantity:STEP_KINDS.includes(row.kind)?trimDecimal(row.dispatched_quantity):null,
  item:row.item_id?{id:row.item_id,code:row.item_code,name:row.item_name,kind:row.item_kind,material_grade:row.material_grade??null,dimensions:row.dimensions??null}:null,
  operation:row.operation_id?{id:row.operation_id,step_no:row.step_no,name:row.operation_name??null,execution:row.execution,status:row.operation_status}:null,
  request:row.request_id?{id:row.request_id,number:row.request_number,status:row.request_status}:null,
  work_order:row.work_order_id?{id:row.work_order_id,number:row.work_order_number,part_no:row.part_no??null,part_name:row.part_name??null}:null};};
export const presentOrder=(row,lines=null)=>({id:row.id,number:row.number,status:row.status,currency:row.currency,
 supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},supplier_reference:row.supplier_reference??null,expected_on:row.expected_on??null,
 payment_terms:row.payment_terms??null,delivery_terms:row.delivery_terms??null,notes:row.notes??null,version:row.version,
 created_at:iso(row.created_at),created_by:row.created_by_name??null,approved_at:iso(row.approved_at),approved_by:row.approved_by_name??null,
 ordered_on:row.ordered_on??null,sent_at:iso(row.sent_at),sent_by:row.sent_by_name??null,received_at:iso(row.received_at),
 cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,line_count:row.line_count,total:money(row.total),unpriced_line_count:row.unpriced_count??0,
 receipt:receiptState(row),late:row.status==='sent'&&Boolean(row.expected_on)&&row.expected_on<today(),
 // Sipariş bir tedarikçi teklifinden açıldıysa (K-112).
 supplier_quote:row.supplier_quote??null,
 ...(lines?{lines}:{})});
// Kalem karşılandıktan sonra (mal kabul, dönüş, hizmet tamamlandı): bütün kalemler karşılandıysa sipariş teslim alındı olur.
async function markOrderReceived(write,t,meta,lineId) {
 const rows=await write(`UPDATE purchasing.orders o SET status='received',received_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
  WHERE o.id=(SELECT order_id FROM purchasing.order_lines WHERE id=CAST(:id AS bigint)) AND o.status='sent'
   AND NOT EXISTS (SELECT 1 FROM purchasing.order_lines l WHERE l.order_id=o.id AND ${RECEIVED}<l.quantity)
  RETURNING o.id::text AS id,o.number`,{id:lineId,actorId:meta.actorId},t);
 if(rows.length) await appendAudit(t,{action:'purchasing.order.received',entityType:'purchasing.orders',entityId:rows[0].id,actorId:meta.actorId,requestId:meta.requestId,
  before:{status:'sent'},after:{status:'received',number:rows[0].number}});
 return rows.length>0;
}
// Satın alma siparişi servisi (HTTP).
export function createPurchaseOrders(db,{suppliers,companyProfile}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const markReceived=(t,meta,lineId)=>markOrderReceived(write,t,meta,lineId);
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'purchasing.orders',...entry,actorId:context.actor.id,requestId:context.requestId});
 const year=async t=>(await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t))[0].year;
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 }
 const lines=(id,t)=>query(`SELECT ${LINE_COLUMNS} FROM ${LINE_FROM} WHERE l.order_id=CAST(:id AS bigint) ORDER BY l.line_no`,{id},t);
 const requirements=createOrderRequirements(query,write);
 // quality_requirements null: şart düzeninden önce açılmış sipariş (K-144).
 const detail=async(id,t)=>{const row=found(await get(id,t));
  return {...presentOrder(row,(await lines(id,t)).map(l=>presentOrderLine(l))),quality_requirements:row.requirements_set?await requirements.list(t,id):null};};
 const saveRequirements=(t,context,orderId,input,ids)=>requirements.save(t,{orderId,ids,kinds:[...new Set(input.lines.map(l=>l.kind))],actorId:context.actor.id});
 const locked=async(t,id,version,statuses)=>{const row=found(await get(id,t,{lock:true}));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'PURCHASE_ORDER_STATUS_INVALID');
  return row;};
 // Tedarikçi: taslakta etkin olmalı; onay ve gönderimde geçerli onay da gerekir (K-075).
 async function supplierFor(t,id,{approved}) {
  const supplier=await suppliers.getForWork(t,id);
  if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
  if(!supplier.active) throw new HttpError(422,'SUPPLIER_INACTIVE');
  if(approved && !canReceiveWork(supplier)) throw new HttpError(422,'SUPPLIER_NOT_APPROVED');
  return supplier;
 }
 // Kalemler: etkin malzeme kartı; talep açık, aynı malzeme ve başka etkin sipariş kalemine bağlı değil. Talep satırı kilitlenir (sipariş → talep sırası).
 async function checkLines(t,input,orderId=null) {
  const itemIds=[...new Set(input.lines.filter(l=>l.itemId).map(l=>l.itemId))];
  const items=itemIds.length?await query('SELECT id::text AS id,active FROM stock.items WHERE id IN (:ids)',{ids:itemIds},t):[];
  for(const id of itemIds) {const item=items.find(x=>x.id===id);if(!item) throw new HttpError(422,'INVALID_ITEM');if(!item.active) throw new HttpError(422,'ITEM_INACTIVE');}
  // Fason / dış proses kalemi: iş emrinin aynı yapılıştaki (Fason / Dış proses) bitmemiş adımı; hazır parça: "Parça siparişi" adımı. İş emri planlı veya
  // üretimde. İş emri kalemden yazılır.
  for(const line of input.lines.filter(l=>l.operationId)) {
   const [op]=await query(`SELECT op.work_order_id::text AS work_order_id,op.execution,op.status,w.status AS work_order_status,ot.code AS type_code,
    concat_ws(' ',sl.part_no,sl.description) AS part FROM production.work_order_operations op JOIN production.work_orders w ON w.id=op.work_order_id
    JOIN sales.order_lines sl ON sl.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id WHERE op.id=CAST(:id AS bigint)`,{id:line.operationId},t);
   if(!op || (line.kind==='part'?op.type_code!=='part_order':op.execution!==line.kind)) throw new HttpError(422,'INVALID_OPERATION');
   if(line.kind==='part' && !line.description) line.description=op.part.slice(0,300);
   if(!['planned','released'].includes(op.work_order_status)) throw new HttpError(409,'WORK_ORDER_STATUS_INVALID');
   if(op.status==='completed') throw new HttpError(409,'OPERATION_COMPLETED');
   line.workOrderId=op.work_order_id;
  }
  for(const line of input.lines.filter(l=>l.requestId)) {
   const [request]=await write(`SELECT id::text AS id,item_id::text AS item_id,status,number FROM purchasing.requests WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:line.requestId},t);
   if(!request) throw new HttpError(422,'INVALID_PURCHASE_REQUEST');
   if(request.status!=='open') throw new HttpError(409,'PURCHASE_REQUEST_STATUS_INVALID');
   if(request.item_id!==line.itemId) throw new HttpError(422,'PURCHASE_REQUEST_MISMATCH');
   const [other]=await query(`SELECT o.number FROM purchasing.order_lines l JOIN purchasing.orders o ON o.id=l.order_id
    WHERE l.request_id=CAST(:id AS bigint) AND l.request_link_active AND l.order_id IS DISTINCT FROM CAST(:orderId AS bigint)`,{id:line.requestId,orderId},t);
   if(other) throw new HttpError(409,'PURCHASE_REQUEST_ON_ORDER');
  }
 }
 async function insertLines(t,context,orderId,input) {
  let lineNo=0;
  for(const line of input.lines) await write(`INSERT INTO purchasing.order_lines(created_by,updated_by,order_id,line_no,kind,item_id,request_id,work_order_id,operation_id,material_from,description,
    quantity,unit_price,expected_on,notes)
   VALUES(:actorId,:actorId,CAST(:orderId AS bigint),:lineNo,:kind,CAST(:itemId AS bigint),CAST(:requestId AS bigint),CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),:materialFrom,:description,
    CAST(:quantity AS numeric),CAST(:unitPrice AS numeric),CAST(:expectedOn AS date),:notes)
   RETURNING id`,{actorId:context.actor.id,orderId,lineNo:++lineNo,workOrderId:null,...line},t);
 }
 const auditLines=input=>input.lines.map((l,i)=>({line_no:i+1,kind:l.kind,item_id:l.itemId,request_id:l.requestId,operation_id:l.operationId,material_from:l.materialFrom,description:l.description,
  quantity:l.quantity,unit_price:l.unitPrice,expected_on:l.expectedOn}));
 const auditHeader=input=>({supplier_id:input.supplierId,currency:input.currency,supplier_reference:input.supplierReference,expected_on:input.expectedOn,
  payment_terms:input.paymentTerms,delivery_terms:input.deliveryTerms});
 const COMMAND_CONFLICTS={purchase_order_lines_request_unique:'PURCHASE_REQUEST_ON_ORDER'};
 // Taslak sipariş açar (çağıranın transaction'ında): HTTP oluşturma ve tedarikçi teklifinin seçimi (K-112) ortak kullanır.
 // source: siparişin açıldığı teklif ({number}); audit'e yazılır.
 async function createDraft(t,context,input,{source=null}={}) {
  await supplierFor(t,input.supplierId,{approved:false});
  await checkLines(t,input);
  const value=await year(t), number=formatPurchaseOrderNumber(value,await nextNumber(t,{kind:'purchasing.order',year:value,actorId:context.actor.id}));
  const [row]=await write(`INSERT INTO purchasing.orders(created_by,updated_by,number,supplier_id,currency,supplier_reference,expected_on,payment_terms,delivery_terms,notes,requirements_set)
   VALUES(:actorId,:actorId,:number,CAST(:supplierId AS bigint),:currency,:supplierReference,CAST(:expectedOn AS date),:paymentTerms,:deliveryTerms,:notes,true) RETURNING id::text AS id`,
   {actorId:context.actor.id,number,...input},t);
  await insertLines(t,context,row.id,input);
  const quality=await saveRequirements(t,context,row.id,input,input.requirementIds??null);
  await audit(t,context,{action:'purchasing.order.created',entityId:row.id,after:{number,status:'draft',...auditHeader(input),lines:auditLines(input),quality_requirements:quality.after,...(source?{supplier_quote:source.number}:{})}});
  return {id:row.id,number};
 }
 return Object.freeze({
  // Tedarikçi teklifi seçimi için (K-112; HTTP ucu değil): çağıranın transaction'ında taslak sipariş açar.
  createDraftInTransaction:createDraft,
  // Teklif isteği kalemleri için aynı denetim (K-112): malzeme etkin, adım uygun, talep açık ve başka etkin sipariş kalemine bağlı değil.
  // Kalemlere work_order_id ve (hazır parça açıklaması boşsa) açıklama yazılır.
  checkLinesInTransaction:(t,input)=>checkLines(t,input),
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','supplier_id','limit','offset']);
   if(rawQuery.status!==undefined && ![...PURCHASE_ORDER_STATUSES,'active','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), status=rawQuery.status??'active', where=[], values={limit:page.limit+1,offset:page.offset};
   if(status==='active') where.push(`o.status IN ('draft','approved','sent')`); else if(status!=='all'){where.push('o.status=:status');values.status=status;}
   if(rawQuery.supplier_id){where.push('o.supplier_id=CAST(:supplierId AS bigint)');values.supplierId=bodyId(rawQuery.supplier_id,'INVALID_FILTER');}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} ${sql}
    ORDER BY array_position(ARRAY['draft','approved','sent','received','cancelled'],o.status),o.expected_on NULLS LAST,o.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(row=>presentOrder(row)),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await detail(value,t);
    // Kaleme bağlı mal kabulleri (lot, GKK no, durum).
    const receipts=await query(`SELECT x.id::text AS id,x.gkk_number,x.lot_no,x.heat_no,x.certificate_no,to_char(x.received_on,'YYYY-MM-DD') AS received_on,x.received_quantity::text AS quantity,
     x.status,x.waybill_no,l.line_no,(x.certificate_no IS NULL AND ${certificateExpectedSql('l')}) AS certificate_missing FROM stock.lots x JOIN purchasing.order_lines l ON l.id=x.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) ORDER BY x.received_on,x.id`,{id:value},t);
    return {item:{...item,receipts:receipts.map(r=>({...r,quantity:trimDecimal(r.quantity),heat_no:r.heat_no??null,certificate_no:r.certificate_no??null,waybill_no:r.waybill_no??null}))}};
   });
  },
  // Sipariş formu (yazdırma, FRM-05 Tedarikçi Teknik Talep ve Sipariş Formu): firma bilgileri, tedarikçi adresi, vergi bilgisi ve ilk ilgili kişisi.
  async document(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await detail(value,t), {profile}=await companyProfile.get(t);
    const [party]=await query(`SELECT p.legal_name,p.tax_id,p.kind,
     (SELECT concat_ws(', ',a.address,a.city) FROM accounting.party_addresses a WHERE a.party_id=p.id ORDER BY (a.kind='billing') DESC,a.id LIMIT 1) AS address,
     c.name AS contact_name,c.email AS contact_email,c.phone AS contact_phone
     FROM purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id
     LEFT JOIN LATERAL (SELECT name,email,phone FROM accounting.party_contacts x WHERE x.party_id=p.id ORDER BY x.id LIMIT 1) c ON true WHERE s.id=CAST(:id AS bigint)`,{id:item.supplier.id},t);
    return {item,supplier:{legal_name:party.legal_name,tax_id:party.kind==='company'?party.tax_id??null:null,address:party.address??null,
     contact:party.contact_name?{name:party.contact_name,email:party.contact_email??null,phone:party.contact_phone??null}:null},
     company:profile?{legal_name:profile.legal_name,short_name:profile.short_name,address:profile.address,tax_office:profile.tax_office??null,tax_id:profile.tax_id??null,
      phone:profile.phone??null,email:profile.email??null}:null};
   });
  },
  // Sipariş formu için (K-111): fason / dış proses kalemine bağlanabilecek adımlar. Planlı veya üretimdeki iş emirlerinin bitmemiş Fason / Dış proses adımları;
  // q: iş emri no veya parça no. Adımın siparişlerde (iptal edilmemiş) bağlı adedi de döner (aynı adım parça parça sipariş edilebilir).
  async stepOptions(rawQuery) {
   onlyQuery(rawQuery,['q']);
   const q=typeof rawQuery.q==='string'&&rawQuery.q.trim()?rawQuery.q.trim().slice(0,60):null;
   const rows=await transaction(t=>query(`SELECT op.id::text AS id,op.step_no,op.execution,op.status,ot.code AS type_code,COALESCE(ot.name,pt.name) AS name,op.description,
    w.id::text AS work_order_id,w.number AS work_order_number,w.quantity::text AS work_order_quantity,w.status AS work_order_status,sl.part_no,sl.description AS part_name,
    COALESCE((SELECT sum(x.quantity) FROM purchasing.order_lines x JOIN purchasing.orders xo ON xo.id=x.order_id WHERE x.operation_id=op.id AND xo.status<>'cancelled'),0)::text AS ordered_quantity
    FROM production.work_order_operations op JOIN production.work_orders w ON w.id=op.work_order_id JOIN sales.order_lines sl ON sl.id=w.order_line_id
    LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
    WHERE (op.execution IN ('subcontract','external_process') OR ot.code='part_order') AND op.status<>'completed' AND w.status IN ('planned','released')
     AND (CAST(:q AS text) IS NULL OR w.number ILIKE '%'||CAST(:q AS text)||'%' OR sl.part_no ILIKE '%'||CAST(:q AS text)||'%')
    ORDER BY w.is_urgent DESC,w.id DESC,op.step_no LIMIT 200`,{q},t));
   return {items:rows.map(r=>({id:r.id,step_no:r.step_no,execution:r.execution,kind:r.type_code==='part_order'?'part':r.execution,status:r.status,name:[r.name,r.description].filter(Boolean).join(' / ')||null,
    ordered_quantity:trimDecimal(r.ordered_quantity),work_order:{id:r.work_order_id,number:r.work_order_number,quantity:trimDecimal(r.work_order_quantity),status:r.work_order_status,
     part_no:r.part_no,part_name:r.part_name??null}}))};
  },
  // Mal kabul ekranı için: gönderilmiş siparişlerin bekleyen kalemleri (fiyatsız; depo izniyle de okunur).
  // Mal kabul bekleyen kalemler (gönderilmiş siparişte kalanı olan). item_id verilmezse bütün malzemeler (Depo → Lotlar / GKK → Mal kabul bekleyenler).
  async receivableLines(rawQuery) {
   onlyQuery(rawQuery,['item_id','offset']);
   const {offset}=paging(rawQuery);
   const itemId=rawQuery.item_id===undefined?null:bodyId(rawQuery.item_id,'INVALID_FILTER');
   const rows=await transaction(t=>query(`SELECT ${LINE_COLUMNS},o.number AS order_number,o.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,
    to_char(o.expected_on,'YYYY-MM-DD') AS order_expected_on,to_char(o.ordered_on,'YYYY-MM-DD') AS ordered_on
    FROM ${LINE_FROM} JOIN purchasing.orders o ON o.id=l.order_id JOIN purchasing.suppliers s ON s.id=o.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
    WHERE l.kind='material' AND (CAST(:itemId AS bigint) IS NULL OR l.item_id=CAST(:itemId AS bigint)) AND o.status='sent' AND ${RECEIVED}<l.quantity
    ORDER BY COALESCE(l.expected_on,o.expected_on) NULLS LAST,o.id,l.line_no,l.id LIMIT 201 OFFSET :offset`,{itemId,offset},t));
   const next_offset=rows.length>200?offset+200:null;
   if(next_offset!==null) rows.pop();
   const now=today();
   return {next_offset,items:rows.map(row=>{const due=row.expected_on??row.order_expected_on??null;
    return {...presentOrderLine(row,{prices:false}),due_on:due,late:Boolean(due)&&due<now,
     order:{id:row.order_id,number:row.order_number,ordered_on:row.ordered_on??null,expected_on:row.order_expected_on??null,supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name}}};})};
  },
  async create(context,body) {
   const input=orderInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.create',parts:{body:input},conflicts:COMMAND_CONFLICTS},async t=>{
    const {id:orderId,number}=await createDraft(t,context,input);
    return {status:201,body:{id:orderId,number,status:'draft',version:0}};
   });
  },
  // Taslak güncelleme: üst bilgi ve kalemlerin tamamı yeniden yazılır (taslakta mal kabul olamaz).
  async update(context,id,body) {
   const targetId=recordId(id), input=orderInput(body,{update:true});
   return runCommand(transaction,context,{name:'purchasing.orders.update',parts:{id:targetId,body:input},conflicts:COMMAND_CONFLICTS},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    await supplierFor(t,input.supplierId,{approved:false});
    const before=(await lines(targetId,t)).map(l=>({line_no:l.line_no,kind:l.kind,item_id:l.item_id??null,request_id:l.request_id,operation_id:l.operation_id??null,material_from:l.material_from??null,
     description:l.description??null,quantity:trimDecimal(l.quantity),unit_price:trimDecimal(l.unit_price),expected_on:l.expected_on}));
    await write('DELETE FROM purchasing.order_lines WHERE order_id=CAST(:id AS bigint) RETURNING id',{id:targetId},t);
    await checkLines(t,input,targetId);
    await write(`UPDATE purchasing.orders SET supplier_id=CAST(:supplierId AS bigint),currency=:currency,supplier_reference=:supplierReference,expected_on=CAST(:expectedOn AS date),
     payment_terms=:paymentTerms,delivery_terms=:deliveryTerms,notes=:notes,requirements_set=true,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {...input,id:targetId,actorId:context.actor.id},t);
    await insertLines(t,context,targetId,input);
    // Şart listesi gönderilmediyse siparişteki şartlar kalır (önceki düzendeki taslakta türe göre gelir).
    const quality=await saveRequirements(t,context,targetId,input,input.requirementIds??(row.requirements_set?(await requirements.list(t,targetId)).map(r=>r.id):null));
    await audit(t,context,{action:'purchasing.order.updated',entityId:targetId,
     before:{supplier_id:row.supplier_id,currency:row.currency,supplier_reference:row.supplier_reference??null,expected_on:row.expected_on??null,
      payment_terms:row.payment_terms??null,delivery_terms:row.delivery_terms??null,lines:before,quality_requirements:quality.before},
     after:{...auditHeader(input),lines:auditLines(input),quality_requirements:quality.after}});
    return {status:200,body:{id:targetId,number:row.number,status:'draft',version:row.version+1}};
   });
  },
  // Onay: tedarikçi geçerli onaylı olmalı (K-075). Kalemlerdeki talepler hâlâ açık olmalı.
  async approve(context,id,body) {
   const targetId=recordId(id), input=versionInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.approve',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    await supplierFor(t,row.supplier_id,{approved:true});
    const current=await lines(targetId,t);
    if(current.some(l=>l.request_id && l.request_status!=='open')) throw new HttpError(409,'PURCHASE_REQUEST_STATUS_INVALID');
    await write(`UPDATE purchasing.orders SET status='approved',approved_at=now(),approved_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.approved',entityId:targetId,before:{status:'draft'},after:{status:'approved',number:row.number,total:money(row.total),currency:row.currency,
     quality_requirement_count:(await requirements.list(t,targetId)).length}});
    return {status:200,body:{id:targetId,number:row.number,status:'approved',version:row.version+1}};
   });
  },
  // Onaylı siparişi düzeltmek için taslağa döndürür (onay bilgisi silinir, audit'te kalır).
  async returnToDraft(context,id,body) {
   const targetId=recordId(id), input=versionInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.return-to-draft',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['approved']);
    await write(`UPDATE purchasing.orders SET status='draft',approved_at=NULL,approved_by=NULL,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.returned-to-draft',entityId:targetId,before:{status:'approved',approved_by:row.approved_by_name??null},after:{status:'draft',number:row.number}});
    return {status:200,body:{id:targetId,number:row.number,status:'draft',version:row.version+1}};
   });
  },
  // Gönderim: sipariş tarihi verilir; bağlı talepler "sipariş verildi" olur (tedarikçi, sipariş no = SAS numarası, beklenen teslim).
  async send(context,id,body) {
   const targetId=recordId(id), input=sendInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.send',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['approved']);
    await supplierFor(t,row.supplier_id,{approved:true});
    const current=await lines(targetId,t);
    // Beklenen teslim sipariş tarihinden önce olamaz (talep kısıtıyla aynı kural).
    if((row.expected_on && row.expected_on<input.orderedOn) || current.some(l=>l.expected_on && l.expected_on<input.orderedOn)) throw new HttpError(422,'INVALID_DATE');
    for(const line of current.filter(l=>l.request_id)) {
     const [request]=await write(`SELECT status FROM purchasing.requests WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:line.request_id},t);
     if(request.status!=='open') throw new HttpError(409,'PURCHASE_REQUEST_STATUS_INVALID');
     const expectedOn=line.expected_on??row.expected_on??null;
     await write(`UPDATE purchasing.requests SET status='ordered',supplier_id=CAST(:supplierId AS bigint),order_no=:number,ordered_on=CAST(:orderedOn AS date),expected_on=CAST(:expectedOn AS date),
      ordered_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {supplierId:row.supplier_id,number:row.number,orderedOn:input.orderedOn,expectedOn,actorId:context.actor.id,id:line.request_id},t);
     await audit(t,context,{action:'purchasing.request.ordered',entityType:'purchasing.requests',entityId:line.request_id,before:{status:'open'},
      after:{status:'ordered',number:line.request_number,supplier:row.supplier_code,order_no:row.number,ordered_on:input.orderedOn,expected_on:expectedOn}});
    }
    await write(`UPDATE purchasing.orders SET status='sent',ordered_on=CAST(:orderedOn AS date),sent_at=now(),sent_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,orderedOn:input.orderedOn,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.sent',entityId:targetId,before:{status:'approved'},after:{status:'sent',number:row.number,ordered_on:input.orderedOn}});
    return {status:200,body:{id:targetId,number:row.number,status:'sent',version:row.version+1}};
   });
  },
  // Gerçekleşen fiyat (K-110): satın alma tamamlanınca (sipariş teslim alındı) "bu fiyata alındı" diye kalem birim fiyatları ve para birimi yazılır;
  // sonradan düzeltilebilir. Kalem, adet ve tedarikçi değişmez. Önceki / yeni fiyatlar audit'e yazılır. Sipariş formu (tedarikçiye giden belge) fiyatsız kalır.
  async setPrices(context,id,body) {
   const targetId=recordId(id), input=pricesInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.set-prices',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['received']);
    const current=await lines(targetId,t), byId=new Map(current.map(l=>[l.id,l]));
    if(input.lines.some(l=>!byId.has(l.id))) throw new HttpError(422,'INVALID_LINE');
    const before=[],after=[];
    for(const line of input.lines) {
     const old=byId.get(line.id), oldPrice=trimDecimal(old.unit_price), newPrice=line.unitPrice===null?null:trimDecimal(line.unitPrice);
     if(oldPrice===newPrice) continue;
     await write(`UPDATE purchasing.order_lines SET unit_price=CAST(:price AS numeric),updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {price:line.unitPrice,id:line.id,actorId:context.actor.id},t);
     before.push({line_no:old.line_no,unit_price:oldPrice});after.push({line_no:old.line_no,unit_price:newPrice});
    }
    if(!after.length && input.currency===row.currency) return {status:200,body:{id:targetId,number:row.number,status:row.status,version:row.version}};
    await write(`UPDATE purchasing.orders SET currency=:currency,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {currency:input.currency,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.prices-set',entityId:targetId,before:{currency:row.currency,lines:before},after:{number:row.number,currency:input.currency,lines:after}});
    return {status:200,body:{id:targetId,number:row.number,status:row.status,version:row.version+1}};
   });
  },
  // Hizmet kalemi tamamlandı (K-111): gönderilmiş siparişte; bütün kalemler karşılandıysa sipariş teslim alındı olur.
  async completeService(context,id,body) {
   const targetId=recordId(id);plainBody(body,['version','line_id']);
   const input={version:versionValue(body.version),lineId:bodyId(body.line_id,'INVALID_LINE')};
   return runCommand(transaction,context,{name:'purchasing.orders.complete-service',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['sent']);
    const line=(await lines(targetId,t)).find(l=>l.id===input.lineId);
    if(!line || line.kind!=='service') throw new HttpError(422,'INVALID_LINE');
    if(line.completed_at) throw new HttpError(409,'LINE_ALREADY_COMPLETED');
    await write(`UPDATE purchasing.order_lines SET completed_at=now(),completed_by=:actorId,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:line.id,actorId:context.actor.id},t);
    await write(`UPDATE purchasing.orders SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.service-completed',entityId:targetId,after:{number:row.number,line_no:line.line_no,description:line.description}});
    const received=await markReceived(t,{actorId:context.actor.id,requestId:context.requestId},line.id);
    return {status:200,body:{id:targetId,number:row.number,status:received?'received':'sent',version:row.version+(received?2:1)}};
   });
  },
  // İptal: mal kabulü yapılmışsa reddedilir. Gönderilmiş siparişin talepleri yeniden "açık" olur; kalem–talep bağı çözülür (geçmiş kalır).
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft','approved','sent']);
    if(units(row.received_quantity)>0n || (await query(`SELECT 1 FROM stock.lots x JOIN purchasing.order_lines l ON l.id=x.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) LIMIT 1`,{id:targetId},t)).length
     || (await query(`SELECT 1 FROM external.dispatches d JOIN purchasing.order_lines l ON l.id=d.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) AND d.status<>'cancelled' LIMIT 1`,{id:targetId},t)).length)
     throw new HttpError(409,'PURCHASE_ORDER_HAS_RECEIPTS');
    if(row.status==='sent') for(const line of (await lines(targetId,t)).filter(l=>l.request_id)) {
     const [request]=await write(`UPDATE purchasing.requests SET status='open',supplier_id=NULL,order_no=NULL,ordered_on=NULL,expected_on=NULL,ordered_by=NULL,version=version+1,updated_at=now(),updated_by=:actorId
      WHERE id=CAST(:id AS bigint) AND status='ordered' AND order_no=:number RETURNING number`,{id:line.request_id,number:row.number,actorId:context.actor.id},t);
     if(request) await audit(t,context,{action:'purchasing.request.order-cancelled',entityType:'purchasing.requests',entityId:line.request_id,reason:input.reason,
      before:{status:'ordered',order_no:row.number},after:{status:'open',number:request.number}});
    }
    await write(`UPDATE purchasing.order_lines SET request_link_active=false,updated_at=now(),updated_by=:actorId WHERE order_id=CAST(:id AS bigint) AND request_id IS NOT NULL RETURNING id`,
     {id:targetId,actorId:context.actor.id},t);
    await write(`UPDATE purchasing.orders SET status='cancelled',cancelled_at=now(),cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.order.cancelled',entityId:targetId,reason:input.reason,before:{status:row.status},after:{status:'cancelled',number:row.number}});
    return {status:200,body:{id:targetId,number:row.number,status:'cancelled',version:row.version+1}};
   });
  },
 });
}
// stock modülü için (çağıranın transaction'ında): mal kabulü sipariş kalemine bağlar.
export function createPurchaseOrderOperations(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return Object.freeze({
  // Kalem mal kabule uygun mu: sipariş gönderilmiş, aynı malzeme, aynı tedarikçi, aynı talep; gelen toplam kalem adedini aşmaz.
  // Sipariş satırı kilitlenir (sipariş → talep kilit sırası, gönderim ve iptal ile aynı). Döner: tedarikçi ve talep kimliği.
  async checkLineForReceipt(t,lineId,{itemId,supplierId=null,purchaseRequestId=null,quantity}) {
   const [link]=await query('SELECT order_id::text AS order_id FROM purchasing.order_lines WHERE id=CAST(:id AS bigint)',{id:lineId},t);
   if(!link) throw new HttpError(422,'INVALID_PURCHASE_ORDER_LINE');
   const [order]=await write('SELECT status,supplier_id::text AS supplier_id FROM purchasing.orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:link.order_id},t);
   if(order.status!=='sent') throw new HttpError(409,'PURCHASE_ORDER_STATUS_INVALID');
   const [line]=await query(`SELECT l.item_id::text AS item_id,l.request_id::text AS request_id,l.quantity::text AS quantity,
    COALESCE((SELECT sum(x.received_quantity) FROM stock.lots x WHERE x.purchase_order_line_id=l.id),0)::text AS received FROM purchasing.order_lines l WHERE l.id=CAST(:id AS bigint)`,{id:lineId},t);
   if(line.item_id!==itemId) throw new HttpError(422,'PURCHASE_ORDER_LINE_MISMATCH');
   if(supplierId && supplierId!==order.supplier_id) throw new HttpError(422,'PURCHASE_ORDER_SUPPLIER_MISMATCH');
   if(purchaseRequestId && purchaseRequestId!==line.request_id) throw new HttpError(422,'PURCHASE_ORDER_LINE_MISMATCH');
   if(units(line.received)+units(quantity)>units(line.quantity)) throw new HttpError(409,'PURCHASE_ORDER_OVER_RECEIPT');
   return {supplierId:order.supplier_id,requestId:line.request_id??null};
  },
  // Kabul sonrası: tüm kalemler karşılandıysa sipariş teslim alındı olur.
  receiptRecorded:(t,meta,lineId)=>markOrderReceived(write,t,meta,lineId),
  // external modülü için (K-111): gönderimi fason / dış proses kalemine bağlar. Sipariş satırı kilitlenir (iş emri → sipariş sırası).
  // Kalem gönderilmiş siparişte, aynı adım ve tedarikçi; bağlı gönderimlerin toplamı kalem adedini aşmaz. Döner: malzeme kaynağı ve sipariş no.
  async lineForDispatch(t,lineId,{operationId,supplierId,quantity}) {
   const [link]=await query('SELECT order_id::text AS order_id FROM purchasing.order_lines WHERE id=CAST(:id AS bigint)',{id:lineId},t);
   if(!link) throw new HttpError(422,'INVALID_PURCHASE_ORDER_LINE');
   const [order]=await write('SELECT status,number,supplier_id::text AS supplier_id FROM purchasing.orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:link.order_id},t);
   if(order.status!=='sent') throw new HttpError(409,'PURCHASE_ORDER_STATUS_INVALID');
   const [line]=await query(`SELECT l.kind,l.line_no,l.operation_id::text AS operation_id,l.material_from,l.quantity::text AS quantity,${DISPATCHED}::text AS dispatched
    FROM purchasing.order_lines l WHERE l.id=CAST(:id AS bigint)`,{id:lineId},t);
   if(!STEP_KINDS.includes(line.kind) || line.operation_id!==operationId) throw new HttpError(422,'PURCHASE_ORDER_LINE_MISMATCH');
   if(supplierId!==order.supplier_id) throw new HttpError(422,'PURCHASE_ORDER_SUPPLIER_MISMATCH');
   if(units(line.dispatched)+units(quantity)>units(line.quantity)) throw new HttpError(409,'PURCHASE_ORDER_LINE_EXCEEDED');
   return {materialFrom:line.kind==='part'?'supplier':line.material_from??'ours',orderNumber:order.number,lineNo:line.line_no};
  },
  // Gönderim ekranı için: bir adıma bağlanabilecek gönderilmiş sipariş kalemleri (kalan gönderilebilir adet > 0).
  async openLinesForOperation(t,operationId) {
   const rows=await query(`SELECT l.id::text AS id,l.line_no,l.kind,l.material_from,l.quantity::text AS quantity,${DISPATCHED}::text AS dispatched,o.id::text AS order_id,o.number,
    o.supplier_id::text AS supplier_id FROM purchasing.order_lines l JOIN purchasing.orders o ON o.id=l.order_id
    WHERE l.operation_id=CAST(:id AS bigint) AND o.status='sent' ORDER BY o.id,l.line_no`,{id:operationId},t);
   return rows.map(r=>({id:r.id,line_no:r.line_no,kind:r.kind,material_from:r.kind==='part'?'supplier':r.material_from??'ours',quantity:trimDecimal(r.quantity),
    remaining:unitsText(units(r.quantity)-units(r.dispatched)),order:{id:r.order_id,number:r.number,supplier_id:r.supplier_id}})).filter(r=>units(r.remaining)>0n);
  },
  // Talep etkin bir sipariş kalemine bağlı mı (bağlıysa mal kabul kalem seçilerek yapılır; yoksa talep kapanır ama sipariş açık kalır).
  // Çağıran talep satırını önceden kilitler (checkForReceipt); sipariş açılışı da talebi kilitlediğinden sonuç kesindir.
  activeOrderForRequest:(t,requestId)=>activeOrderForRequest(query,t,requestId),
 });
}
// purchase-requests.js için: talep etkin bir sipariş kalemine bağlı mı (bağlıysa hızlı sipariş / iptal yapılmaz).
// Dış proses ekranı için (PDF Bölüm 4 "dış proses siparişleri"; ayrı tablo yok): fason / dış proses / hazır parça kalemi olan SAS siparişleri, yalnız bu kalemlerle
// ve fiyatsız. Gönderilen / dönen / kalan adet, termin. Sipariş Satın alma'dan açılır ve yönetilir.
const EXTERNAL_KINDS=['subcontract','external_process','part'];
const stripPrices=({total,unpriced_line_count,currency,...order})=>order;
export function createExternalOrderReader(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const transaction=work=>db.transaction(work);
 const linesOf=(ids,t)=>ids.length?query(`SELECT ${LINE_COLUMNS} FROM ${LINE_FROM} WHERE l.order_id IN (:ids) AND l.kind IN (:kinds) ORDER BY l.order_id,l.line_no`,{ids,kinds:EXTERNAL_KINDS},t):[];
 return Object.freeze({
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','supplier_id','work_order_id','limit','offset']);
   if(rawQuery.status!==undefined && ![...PURCHASE_ORDER_STATUSES,'active','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), status=rawQuery.status??'active';
   const where=[`EXISTS (SELECT 1 FROM purchasing.order_lines x WHERE x.order_id=o.id AND x.kind IN (:kinds))`], values={kinds:EXTERNAL_KINDS,limit:page.limit+1,offset:page.offset};
   if(status==='active') where.push(`o.status IN ('draft','approved','sent')`); else if(status!=='all'){where.push('o.status=:status');values.status=status;}
   if(rawQuery.supplier_id!==undefined){where.push('o.supplier_id=CAST(:supplierId AS bigint)');values.supplierId=bodyId(rawQuery.supplier_id,'INVALID_FILTER');}
   if(rawQuery.work_order_id!==undefined){where.push(`EXISTS (SELECT 1 FROM purchasing.order_lines x WHERE x.order_id=o.id AND x.kind IN (:kinds) AND x.work_order_id=CAST(:workOrderId AS bigint))`);
    values.workOrderId=bodyId(rawQuery.work_order_id,'INVALID_FILTER');}
   return transaction(async t=>{
    const rows=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE ${where.join(' AND ')}
     ORDER BY array_position(ARRAY['sent','approved','draft','received','cancelled'],o.status),o.expected_on NULLS LAST,o.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const page_rows=rows.slice(0,page.limit), lines=await linesOf(page_rows.map(r=>r.id),t);
    return {items:page_rows.map(row=>stripPrices(presentOrder(row,lines.filter(l=>l.order_id===row.id).map(l=>presentOrderLine(l,{prices:false}))))),
     has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const [row]=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.id=CAST(:id AS bigint)`,{id:value},t);
    const lines=row?await linesOf([row.id],t):[];
    if(!row || !lines.length) throw new HttpError(404,'NOT_FOUND');
    // Bağlı gönderimler (numara, adet, durum).
    const dispatches=await query(`SELECT d.id::text AS id,d.number,d.quantity::text AS quantity,d.status,to_char(d.sent_on,'YYYY-MM-DD') AS sent_on,
     to_char(d.expected_return_on,'YYYY-MM-DD') AS expected_return_on,l.line_no
     FROM external.dispatches d JOIN purchasing.order_lines l ON l.id=d.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) ORDER BY d.id`,{id:value},t);
    return {item:{...stripPrices(presentOrder(row,lines.map(l=>presentOrderLine(l,{prices:false})))),dispatches:dispatches.map(d=>({...d,quantity:trimDecimal(d.quantity)}))}};
   });
  },
 });
}
export const activeOrderForRequest=async(query,t,requestId)=>(await query(`SELECT o.number FROM purchasing.order_lines l JOIN purchasing.orders o ON o.id=l.order_id
 WHERE l.request_id=CAST(:id AS bigint) AND l.request_link_active LIMIT 1`,{id:requestId},t))[0]?.number??null;

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / satın alma siparişi (K-099; admasol-erp-mes "purchasing" modülünden aktarım, Adım 21). Tablolar purchasing.orders ve
 * purchasing.order_lines; mal kabul bağı stock.lots.purchase_order_line_id.
 * Akış: taslak (kalemler, fiyat, para birimi) → onay (onaylı tedarikçi) → gönderim (sipariş tarihi; bağlı talepler "sipariş verildi") → mal kabul (Depo ekranı,
 * kalem seçilerek; kalem adedi aşılamaz) → tüm kalemler gelince teslim alındı. Onaylı sipariş taslağa döndürülerek düzeltilir. Mal kabulü olmayan sipariş iptal edilir;
 * gönderilmiş siparişin talepleri yeniden açılır. Fiyatlar yalnız purchasing.orders.read ile görünür; depo bekleyen kalemleri fiyatsız okur.
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
