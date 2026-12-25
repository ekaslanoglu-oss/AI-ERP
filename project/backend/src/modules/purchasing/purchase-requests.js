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
// Satın alma siparişine bağlı talep (K-099): hızlı sipariş ve iptal yapılmaz, sipariş üzerinden yürür.
import { activeOrderForRequest } from './purchase-orders.js';
// ST-YYYY-NNNN (satın alma talebi; K-087).
export const formatPurchaseRequestNumber=(year,value)=>`ST-${year}-${String(value).padStart(4,'0')}`;
export const PURCHASE_REQUEST_STATUSES=Object.freeze(['open','ordered','received','cancelled']);
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const dateValue=(value,code)=>{
 if(typeof value!=='string' || !DATE.test(value)) throw bad(code);
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad(code);
 return value;
};
export function orderInput(body) {
 plainBody(body,['version','supplier_id','order_no','ordered_on','expected_on','notes']);
 const input={version:versionValue(body.version),supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER'),orderNo:optionalText(body.order_no,50,'INVALID_ORDER_NO'),
  orderedOn:dateValue(body.ordered_on,'INVALID_DATE'),expectedOn:body.expected_on===undefined||body.expected_on===null||body.expected_on===''?null:dateValue(body.expected_on,'INVALID_DATE'),
  notes:optionalText(body.notes,1000,'INVALID_NOTES')};
 if(input.expectedOn && input.expectedOn<input.orderedOn) throw bad('INVALID_DATE');
 return input;
}
const cancelInput=body=>{plainBody(body,['version','reason']);
 if(body.reason===undefined||body.reason===null||(typeof body.reason==='string'&&!body.reason.trim())) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};};
const COLUMNS=`r.id::text AS id,r.number,r.status,r.source,r.quantity::text AS quantity,to_char(r.needed_by,'YYYY-MM-DD') AS needed_by,r.notes,r.version,r.created_at,cu.full_name AS created_by_name,
 r.order_no,to_char(r.ordered_on,'YYYY-MM-DD') AS ordered_on,to_char(r.expected_on,'YYYY-MM-DD') AS expected_on,ou.full_name AS ordered_by_name,r.received_at,r.cancelled_at,r.cancel_reason,
 r.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,r.stock_request_id::text AS stock_request_id,
 r.work_order_id::text AS work_order_id,w.number AS work_order_number,i.id::text AS item_id,i.code AS item_code,i.name AS item_name,i.kind AS item_kind,i.material_grade,i.dimensions,
 COALESCE((SELECT sum(l.received_quantity) FROM stock.lots l WHERE l.purchase_request_id=r.id),0)::text AS received_quantity,
 (SELECT jsonb_build_object('id',o.id::text,'number',o.number,'status',o.status) FROM purchasing.order_lines pl JOIN purchasing.orders o ON o.id=pl.order_id
  WHERE pl.request_id=r.id AND pl.request_link_active LIMIT 1) AS purchase_order`;
const FROM=`purchasing.requests r JOIN stock.items i ON i.id=r.item_id LEFT JOIN production.work_orders w ON w.id=r.work_order_id
 LEFT JOIN purchasing.suppliers s ON s.id=r.supplier_id LEFT JOIN accounting.parties sp ON sp.id=s.party_id
 LEFT JOIN system.users cu ON cu.id=r.created_by LEFT JOIN system.users ou ON ou.id=r.ordered_by`;
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
export const presentPurchaseRequest=row=>({id:row.id,number:row.number,status:row.status,source:row.source,quantity:trimDecimal(row.quantity),received_quantity:trimDecimal(row.received_quantity),
 needed_by:row.needed_by??null,notes:row.notes??null,version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
 overdue:['open','ordered'].includes(row.status)&&Boolean(row.needed_by)&&row.needed_by<today(),
 order:row.ordered_on?{supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},order_no:row.order_no??null,ordered_on:row.ordered_on,expected_on:row.expected_on??null,
  ordered_by:row.ordered_by_name??null,late:row.status==='ordered'&&Boolean(row.expected_on)&&row.expected_on<today()}:null,
 received_at:iso(row.received_at),cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
 item:{id:row.item_id,code:row.item_code,name:row.item_name,kind:row.item_kind,material_grade:row.material_grade??null,dimensions:row.dimensions??null},
 work_order:row.work_order_id?{id:row.work_order_id,number:row.work_order_number}:null,stock_request_id:row.stock_request_id??null,purchase_order:row.purchase_order??null});
// Satın alma talebi servisi (HTTP) ve stok modülünün çağıranın transaction'ında kullandığı işlemler.
export function createPurchaseRequests(db,{suppliers}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'purchasing.requests',actorId:context.actor.id,requestId:context.requestId});
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM purchasing.requests WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  return (await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 }
 const locked=async(t,id,version,statuses)=>{const row=found(await get(id,t,{lock:true}));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'PURCHASE_REQUEST_STATUS_INVALID');
  return row;};
 return Object.freeze({
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','item_id','limit','offset']);
   if(rawQuery.status!==undefined && ![...PURCHASE_REQUEST_STATUSES,'active','all'].includes(rawQuery.status)) throw bad('INVALID_FILTER');
   const page=paging(rawQuery), status=rawQuery.status??'active', where=[], values={limit:page.limit+1,offset:page.offset};
   if(status==='active') where.push(`r.status IN ('open','ordered')`); else if(status!=='all'){where.push('r.status=:status');values.status=status;}
   if(rawQuery.item_id){where.push('r.item_id=CAST(:itemId AS bigint)');values.itemId=bodyId(rawQuery.item_id,'INVALID_FILTER');}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY (r.status='open') DESC,r.needed_by NULLS LAST,r.id LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(presentPurchaseRequest),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>({item:presentPurchaseRequest(found(await get(value,t)))}));
  },
  // Siparişe çevir: onaylı tedarikçi (K-075), sipariş tarihi, isteğe bağlı sipariş no ve beklenen teslim.
  async order(context,id,body) {
   const targetId=recordId(id), input=orderInput(body);
   return runCommand(transaction,context,{name:'purchasing.requests.order',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['open']);
    if(await activeOrderForRequest(query,t,targetId)) throw new HttpError(409,'PURCHASE_REQUEST_ON_ORDER');
    const supplier=await suppliers.getForWork(t,input.supplierId);
    if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
    if(!canReceiveWork(supplier)) throw new HttpError(422,supplier.active?'SUPPLIER_NOT_APPROVED':'SUPPLIER_INACTIVE');
    await write(`UPDATE purchasing.requests SET status='ordered',supplier_id=CAST(:supplierId AS bigint),order_no=:orderNo,ordered_on=CAST(:orderedOn AS date),expected_on=CAST(:expectedOn AS date),
     ordered_by=:actorId,notes=COALESCE(:notes,notes),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {...input,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.request.ordered',entityId:targetId,before:{status:'open'},after:{status:'ordered',number:row.number,supplier:supplier.code,
     order_no:input.orderNo,ordered_on:input.orderedOn,expected_on:input.expectedOn}});
    return {status:200,body:{item:presentPurchaseRequest(await get(targetId,t))}};
   });
  },
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'purchasing.requests.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['open','ordered']);
    if(units(row.received_quantity)>0n) throw new HttpError(409,'PURCHASE_REQUEST_HAS_RECEIPTS');
    if(await activeOrderForRequest(query,t,targetId)) throw new HttpError(409,'PURCHASE_REQUEST_ON_ORDER');
    await write(`UPDATE purchasing.requests SET status='cancelled',cancelled_at=now(),cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{reason:input.reason,id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'purchasing.request.cancelled',entityId:targetId,reason:input.reason,before:{status:row.status},after:{status:'cancelled',number:row.number}});
    return {status:200,body:{item:presentPurchaseRequest(await get(targetId,t))}};
   });
  },
 });
}
// stock modülü için (çağıranın transaction'ında): eksik malzeme talebi açar, mal kabulü talebe bağlar.
export function createPurchaseRequestOperations(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const audit=(t,meta,entry)=>appendAudit(t,{...entry,entityType:'purchasing.requests',actorId:meta.actorId,requestId:meta.requestId});
 return Object.freeze({
  // Çıkış isteğinin etkin (iptal edilmemiş) talebi.
  forStockRequests:(ids,t)=>ids.length?query(`SELECT r.stock_request_id::text AS stock_request_id,r.id::text AS id,r.number,r.status,r.quantity::text AS quantity
   FROM purchasing.requests r WHERE r.stock_request_id IN (:ids) AND r.status<>'cancelled'`,{ids},t):Promise.resolve([]),
  // Eksik adet için talep (K-087): aynı çıkış isteği için ikinci talep açılmaz (DB tekil indeksi de korur).
  async openForShortage(t,meta,{itemId,quantity,neededBy=null,stockRequestId=null,workOrderId=null,source,notes=null}) {
   if(stockRequestId) {
    const [existing]=await write(`SELECT id::text AS id,number FROM purchasing.requests WHERE stock_request_id=CAST(:id AS bigint) AND status<>'cancelled' FOR UPDATE`,{id:stockRequestId},t);
    if(existing) throw new HttpError(409,'PURCHASE_REQUEST_EXISTS');
   }
   const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
   const number=formatPurchaseRequestNumber(year,await nextNumber(t,{kind:'purchasing.request',year,actorId:meta.actorId}));
   const [row]=await write(`INSERT INTO purchasing.requests(created_by,updated_by,number,item_id,quantity,needed_by,stock_request_id,work_order_id,source,notes)
    VALUES(:actorId,:actorId,:number,CAST(:itemId AS bigint),CAST(:quantity AS numeric),CAST(:neededBy AS date),CAST(:stockRequestId AS bigint),CAST(:workOrderId AS bigint),:source,:notes)
    RETURNING id::text AS id`,{actorId:meta.actorId,number,itemId,quantity,neededBy,stockRequestId,workOrderId,source,notes},t);
   await audit(t,meta,{action:'purchasing.request.created',entityId:row.id,after:{number,item_id:itemId,quantity,needed_by:neededBy,stock_request_id:stockRequestId,source}});
   return {id:row.id,number};
  },
  // Mal kabul talebe bağlanabilir mi (açık / sipariş verildi, aynı malzeme).
  async checkForReceipt(t,id,itemId) {
   const [row]=await write(`SELECT item_id::text AS item_id,status FROM purchasing.requests WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
   if(!row) throw new HttpError(422,'INVALID_PURCHASE_REQUEST');
   if(!['open','ordered'].includes(row.status)) throw new HttpError(409,'PURCHASE_REQUEST_STATUS_INVALID');
   if(row.item_id!==itemId) throw new HttpError(422,'PURCHASE_REQUEST_MISMATCH');
  },
  // Kabul sonrası: gelen toplam talep adedini karşılıyorsa talep teslim alındı olur.
  async receiptRecorded(t,meta,id) {
   const rows=await write(`UPDATE purchasing.requests r SET status='received',received_at=now(),version=version+1,updated_at=now(),updated_by=:actorId
    WHERE r.id=CAST(:id AS bigint) AND r.status IN ('open','ordered') AND (SELECT COALESCE(sum(l.received_quantity),0) FROM stock.lots l WHERE l.purchase_request_id=r.id)>=r.quantity
    RETURNING r.number`,{id,actorId:meta.actorId},t);
   if(rows.length) await audit(t,meta,{action:'purchasing.request.received',entityId:id,after:{status:'received',number:rows[0].number}});
   return rows.length>0;
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / satın alma talebi (K-087; firma mimari belgesi Bölüm 08–09). Tablo purchasing.requests.
 * Eksik malzeme talebi depo çıkış isteğinden kendiliğinden (stok yetmiyorsa) veya "Satın almaya aktar" ile açılır; satın alma onaylı tedarikçiyle
 * siparişe çevirir (sipariş no, beklenen teslim); mal kabul talebe bağlanır ve gelen toplam talebi karşılayınca talep teslim alındı olur.
 * Talep satın alma siparişine (purchase-orders.js, K-099) kalem olarak da bağlanabilir; bağlıyken hızlı sipariş ve iptal sipariş üzerinden yürür. Tedarikçi teklifi supplier-quotes.js dosyasındadır (K-112). Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
