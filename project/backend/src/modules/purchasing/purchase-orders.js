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
// SAS-YYYY-NNNN (satın alma siparişi; K-099).
export const formatPurchaseOrderNumber=(year,value)=>`SAS-${year}-${String(value).padStart(4,'0')}`;
export const PURCHASE_ORDER_STATUSES=Object.freeze(['draft','approved','sent','received','cancelled']);
export const PURCHASE_ORDER_CURRENCIES=Object.freeze(['TRY','USD','EUR']);
export const MAX_ORDER_LINES=100;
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
const HEADER_KEYS=['supplier_id','currency','supplier_reference','expected_on','payment_terms','delivery_terms','notes','lines'];
const LINE_KEYS=['item_id','request_id','quantity','unit_price','expected_on','notes'];
export function lineInput(body) {
 plainBody(body,LINE_KEYS);
 return {itemId:bodyId(body.item_id,'INVALID_ITEM'),
  requestId:body.request_id===undefined||body.request_id===null||body.request_id===''?null:bodyId(body.request_id,'INVALID_PURCHASE_REQUEST'),
  quantity:decimalValue(body.quantity,'INVALID_QUANTITY'),unitPrice:decimalValue(body.unit_price,'INVALID_PRICE',{positive:false}),
  expectedOn:optionalDate(body.expected_on),notes:optionalText(body.notes,500,'INVALID_NOTES')};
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
  notes:optionalText(body.notes,1000,'INVALID_NOTES'),lines};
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
const RECEIVED=`COALESCE((SELECT sum(x.received_quantity) FROM stock.lots x WHERE x.purchase_order_line_id=l.id),0)`;
const ORDER_COLUMNS=`o.id::text AS id,o.number,o.status,o.currency,o.supplier_reference,to_char(o.expected_on,'YYYY-MM-DD') AS expected_on,o.payment_terms,o.delivery_terms,o.notes,o.version,
 o.created_at,cu.full_name AS created_by_name,o.approved_at,au.full_name AS approved_by_name,to_char(o.ordered_on,'YYYY-MM-DD') AS ordered_on,o.sent_at,su.full_name AS sent_by_name,
 o.received_at,o.cancelled_at,o.cancel_reason,o.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,
 (SELECT count(*) FROM purchasing.order_lines l WHERE l.order_id=o.id)::int AS line_count,
 (SELECT COALESCE(sum(round(l.quantity*l.unit_price,2)),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS total,
 (SELECT COALESCE(sum(l.quantity),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS ordered_quantity,
 (SELECT COALESCE(sum(LEAST(${RECEIVED},l.quantity)),0) FROM purchasing.order_lines l WHERE l.order_id=o.id)::text AS received_quantity`;
const ORDER_FROM=`purchasing.orders o JOIN purchasing.suppliers s ON s.id=o.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 LEFT JOIN system.users cu ON cu.id=o.created_by LEFT JOIN system.users au ON au.id=o.approved_by LEFT JOIN system.users su ON su.id=o.sent_by`;
const LINE_COLUMNS=`l.id::text AS id,l.order_id::text AS order_id,l.line_no,l.quantity::text AS quantity,l.unit_price::text AS unit_price,round(l.quantity*l.unit_price,2)::text AS line_total,
 to_char(l.expected_on,'YYYY-MM-DD') AS expected_on,l.notes,${RECEIVED}::text AS received_quantity,
 i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.kind AS item_kind,i.material_grade,i.dimensions,
 r.id::text AS request_id,r.number AS request_number,r.status AS request_status,
 CASE WHEN w.id IS NULL THEN NULL ELSE w.id::text END AS work_order_id,w.number AS work_order_number`;
const LINE_FROM=`purchasing.order_lines l JOIN stock.items i ON i.id=l.item_id LEFT JOIN purchasing.requests r ON r.id=l.request_id
 LEFT JOIN production.work_orders w ON w.id=r.work_order_id`;
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const money=value=>{const text=trimDecimal(value)??'0';const [whole,fraction='']=text.split('.');return whole+'.'+(fraction+'00').slice(0,2);};
// Mal kabul ilerlemesi: hiç / kısmi / tamam (gelen adet sipariş adedini kalem başına en çok karşılar).
const receiptState=row=>{const received=units(row.received_quantity), ordered=units(row.ordered_quantity);
 return received<=0n?'none':received>=ordered?'complete':'partial';};
export const presentOrderLine=(row,{prices=true}={})=>{const remaining=units(row.quantity)-units(row.received_quantity);
 return {id:row.id,line_no:row.line_no,quantity:trimDecimal(row.quantity),received_quantity:trimDecimal(row.received_quantity),remaining:unitsText(remaining<0n?0n:remaining),
  ...(prices?{unit_price:trimDecimal(row.unit_price),line_total:money(row.line_total)}:{}),expected_on:row.expected_on??null,notes:row.notes??null,
  item:{id:row.item_id,code:row.item_code,name:row.item_name,kind:row.item_kind,material_grade:row.material_grade??null,dimensions:row.dimensions??null},
  request:row.request_id?{id:row.request_id,number:row.request_number,status:row.request_status}:null,
  work_order:row.work_order_id?{id:row.work_order_id,number:row.work_order_number}:null};};
export const presentOrder=(row,lines=null)=>({id:row.id,number:row.number,status:row.status,currency:row.currency,
 supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},supplier_reference:row.supplier_reference??null,expected_on:row.expected_on??null,
 payment_terms:row.payment_terms??null,delivery_terms:row.delivery_terms??null,notes:row.notes??null,version:row.version,
 created_at:iso(row.created_at),created_by:row.created_by_name??null,approved_at:iso(row.approved_at),approved_by:row.approved_by_name??null,
 ordered_on:row.ordered_on??null,sent_at:iso(row.sent_at),sent_by:row.sent_by_name??null,received_at:iso(row.received_at),
 cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,line_count:row.line_count,total:money(row.total),
 receipt:receiptState(row),late:row.status==='sent'&&Boolean(row.expected_on)&&row.expected_on<today(),
 ...(lines?{lines}:{})});
// Satın alma siparişi servisi (HTTP).
export function createPurchaseOrders(db,{suppliers,companyProfile}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'purchasing.orders',...entry,actorId:context.actor.id,requestId:context.requestId});
 const year=async t=>(await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t))[0].year;
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 }
 const lines=(id,t)=>query(`SELECT ${LINE_COLUMNS} FROM ${LINE_FROM} WHERE l.order_id=CAST(:id AS bigint) ORDER BY l.line_no`,{id},t);
 const detail=async(id,t)=>{const row=found(await get(id,t));return presentOrder(row,(await lines(id,t)).map(l=>presentOrderLine(l)));};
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
  const itemIds=[...new Set(input.lines.map(l=>l.itemId))];
  const items=await query('SELECT id::text AS id,active FROM stock.items WHERE id IN (:ids)',{ids:itemIds},t);
  for(const id of itemIds) {const item=items.find(x=>x.id===id);if(!item) throw new HttpError(422,'INVALID_ITEM');if(!item.active) throw new HttpError(422,'ITEM_INACTIVE');}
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
  for(const line of input.lines) await write(`INSERT INTO purchasing.order_lines(created_by,updated_by,order_id,line_no,item_id,request_id,quantity,unit_price,expected_on,notes)
   VALUES(:actorId,:actorId,CAST(:orderId AS bigint),:lineNo,CAST(:itemId AS bigint),CAST(:requestId AS bigint),CAST(:quantity AS numeric),CAST(:unitPrice AS numeric),CAST(:expectedOn AS date),:notes)
   RETURNING id`,{actorId:context.actor.id,orderId,lineNo:++lineNo,...line},t);
 }
 const auditLines=input=>input.lines.map((l,i)=>({line_no:i+1,item_id:l.itemId,request_id:l.requestId,quantity:l.quantity,unit_price:l.unitPrice,expected_on:l.expectedOn}));
 const auditHeader=input=>({supplier_id:input.supplierId,currency:input.currency,supplier_reference:input.supplierReference,expected_on:input.expectedOn,
  payment_terms:input.paymentTerms,delivery_terms:input.deliveryTerms});
 const COMMAND_CONFLICTS={purchase_order_lines_request_unique:'PURCHASE_REQUEST_ON_ORDER'};
 return Object.freeze({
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
     x.status,x.waybill_no,l.line_no FROM stock.lots x JOIN purchasing.order_lines l ON l.id=x.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) ORDER BY x.received_on,x.id`,{id:value},t);
    return {item:{...item,receipts:receipts.map(r=>({...r,quantity:trimDecimal(r.quantity),heat_no:r.heat_no??null,certificate_no:r.certificate_no??null,waybill_no:r.waybill_no??null}))}};
   });
  },
  // Sipariş formu (yazdırma): firma bilgileri, tedarikçi adresi ve vergi bilgisi.
  async document(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=await detail(value,t), {profile}=await companyProfile.get(t);
    const [party]=await query(`SELECT p.legal_name,p.tax_id,p.kind,
     (SELECT concat_ws(', ',a.address,a.city) FROM accounting.party_addresses a WHERE a.party_id=p.id ORDER BY (a.kind='billing') DESC,a.id LIMIT 1) AS address
     FROM purchasing.suppliers s JOIN accounting.parties p ON p.id=s.party_id WHERE s.id=CAST(:id AS bigint)`,{id:item.supplier.id},t);
    return {item,supplier:{legal_name:party.legal_name,tax_id:party.kind==='company'?party.tax_id??null:null,address:party.address??null},
     company:profile?{legal_name:profile.legal_name,short_name:profile.short_name,address:profile.address,tax_office:profile.tax_office??null,tax_id:profile.tax_id??null,
      phone:profile.phone??null,email:profile.email??null}:null};
   });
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
    WHERE (CAST(:itemId AS bigint) IS NULL OR l.item_id=CAST(:itemId AS bigint)) AND o.status='sent' AND ${RECEIVED}<l.quantity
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
    await supplierFor(t,input.supplierId,{approved:false});
    await checkLines(t,input);
    const value=await year(t), number=formatPurchaseOrderNumber(value,await nextNumber(t,{kind:'purchasing.order',year:value,actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO purchasing.orders(created_by,updated_by,number,supplier_id,currency,supplier_reference,expected_on,payment_terms,delivery_terms,notes)
     VALUES(:actorId,:actorId,:number,CAST(:supplierId AS bigint),:currency,:supplierReference,CAST(:expectedOn AS date),:paymentTerms,:deliveryTerms,:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,...input},t);
    await insertLines(t,context,row.id,input);
    await audit(t,context,{action:'purchasing.order.created',entityId:row.id,after:{number,status:'draft',...auditHeader(input),lines:auditLines(input)}});
    return {status:201,body:{id:row.id,number,status:'draft',version:0}};
   });
  },
  // Taslak güncelleme: üst bilgi ve kalemlerin tamamı yeniden yazılır (taslakta mal kabul olamaz).
  async update(context,id,body) {
   const targetId=recordId(id), input=orderInput(body,{update:true});
   return runCommand(transaction,context,{name:'purchasing.orders.update',parts:{id:targetId,body:input},conflicts:COMMAND_CONFLICTS},async t=>{
    const row=await locked(t,targetId,input.version,['draft']);
    await supplierFor(t,input.supplierId,{approved:false});
    const before=(await lines(targetId,t)).map(l=>({line_no:l.line_no,item_id:l.item_id,request_id:l.request_id,quantity:trimDecimal(l.quantity),unit_price:trimDecimal(l.unit_price),expected_on:l.expected_on}));
    await write('DELETE FROM purchasing.order_lines WHERE order_id=CAST(:id AS bigint) RETURNING id',{id:targetId},t);
    await checkLines(t,input,targetId);
    await write(`UPDATE purchasing.orders SET supplier_id=CAST(:supplierId AS bigint),currency=:currency,supplier_reference=:supplierReference,expected_on=CAST(:expectedOn AS date),
     payment_terms=:paymentTerms,delivery_terms=:deliveryTerms,notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {...input,id:targetId,actorId:context.actor.id},t);
    await insertLines(t,context,targetId,input);
    await audit(t,context,{action:'purchasing.order.updated',entityId:targetId,
     before:{supplier_id:row.supplier_id,currency:row.currency,supplier_reference:row.supplier_reference??null,expected_on:row.expected_on??null,
      payment_terms:row.payment_terms??null,delivery_terms:row.delivery_terms??null,lines:before},
     after:{...auditHeader(input),lines:auditLines(input)}});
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
    await audit(t,context,{action:'purchasing.order.approved',entityId:targetId,before:{status:'draft'},after:{status:'approved',number:row.number,total:money(row.total),currency:row.currency}});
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
  // İptal: mal kabulü yapılmışsa reddedilir. Gönderilmiş siparişin talepleri yeniden "açık" olur; kalem–talep bağı çözülür (geçmiş kalır).
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'purchasing.orders.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft','approved','sent']);
    if(units(row.received_quantity)>0n || (await query(`SELECT 1 FROM stock.lots x JOIN purchasing.order_lines l ON l.id=x.purchase_order_line_id WHERE l.order_id=CAST(:id AS bigint) LIMIT 1`,{id:targetId},t)).length)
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
  async receiptRecorded(t,meta,lineId) {
   const rows=await write(`UPDATE purchasing.orders o SET status='received',received_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
    WHERE o.id=(SELECT order_id FROM purchasing.order_lines WHERE id=CAST(:id AS bigint)) AND o.status='sent'
     AND NOT EXISTS (SELECT 1 FROM purchasing.order_lines l WHERE l.order_id=o.id
      AND COALESCE((SELECT sum(x.received_quantity) FROM stock.lots x WHERE x.purchase_order_line_id=l.id),0)<l.quantity)
    RETURNING o.id::text AS id,o.number`,{id:lineId,actorId:meta.actorId},t);
   if(rows.length) await appendAudit(t,{action:'purchasing.order.received',entityType:'purchasing.orders',entityId:rows[0].id,actorId:meta.actorId,requestId:meta.requestId,
    before:{status:'sent'},after:{status:'received',number:rows[0].number}});
   return rows.length>0;
  },
  // Talep etkin bir sipariş kalemine bağlı mı (bağlıysa mal kabul kalem seçilerek yapılır; yoksa talep kapanır ama sipariş açık kalır).
  // Çağıran talep satırını önceden kilitler (checkForReceipt); sipariş açılışı da talebi kilitlediğinden sonuç kesindir.
  activeOrderForRequest:(t,requestId)=>activeOrderForRequest(query,t,requestId),
 });
}
// purchase-requests.js için: talep etkin bir sipariş kalemine bağlı mı (bağlıysa hızlı sipariş / iptal yapılmaz).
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
