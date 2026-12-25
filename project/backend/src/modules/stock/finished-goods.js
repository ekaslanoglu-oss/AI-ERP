// Bitmiş ürün deposu (K-132): iş emrinden artan sağlam parça → "Depoya al" (depocu) → aynı parça revizyonunun iş emrine çekme isteği → kalite onayı.
// Tablolar: stock.finished_lots, stock.finished_requests. Doğrudan iş emrinden iş emrine aktarma yoktur.
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal as n,units,unitsText } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { quantityValue,dateValue } from './stock.js';

export const FINISHED_REQUEST_STATUSES=Object.freeze(['pending','approved','rejected','cancelled']);
// BMU-YYYY-NNNN.
export const formatFinishedNumber=(year,value)=>`BMU-${year}-${String(value).padStart(4,'0')}`;
// --- Girdi doğrulayıcıları (DB gerektirmez; birim testli) ---
export function finishedStoreInput(body) {
 plainBody(body,['work_order_id','quantity','location_id','stored_on','notes']);
 return {workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),locationId:bodyId(body.location_id,'INVALID_LOCATION'),
  storedOn:dateValue(body.stored_on,'INVALID_DATE'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
export function finishedCancelInput(body) {plainBody(body,['version','reason']);return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};}
export function finishedRequestInput(body) {
 plainBody(body,['lot_id','work_order_id','quantity','notes']);
 return {lotId:bodyId(body.lot_id,'INVALID_FINISHED_LOT'),workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),
  notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
export function finishedDecisionInput(body) {
 plainBody(body,['version','decision','note','defective_quantity']);
 if(!['approved','rejected'].includes(body.decision)) throw bad('INVALID_DECISION');
 const rejected=body.decision==='rejected', given=body.defective_quantity!==undefined&&body.defective_quantity!==null&&body.defective_quantity!=='';
 if(given && !rejected) throw bad('INVALID_DECISION');
 return {version:versionValue(body.version),decision:body.decision,note:rejected?requiredText(body.note,1000,'REASON_REQUIRED'):optionalText(body.note,1000,'INVALID_NOTES'),
  defective:given?quantityValue(body.defective_quantity,'INVALID_REJECTED_QUANTITY'):null};
}
export function finishedWithdrawInput(body) {plainBody(body,['version']);return {version:versionValue(body.version)};}

// --- Sorgu parçaları ---
const PENDING=`(SELECT COALESCE(sum(q.quantity),0) FROM stock.finished_requests q WHERE q.lot_id=f.id AND q.status='pending')`;
const LEFT='(f.quantity-f.issued_quantity-f.rejected_quantity)';
const LOT_COLUMNS=`f.id::text AS id,f.number,f.version,f.quantity::text AS quantity,f.issued_quantity::text AS issued_quantity,f.rejected_quantity::text AS rejected_quantity,${PENDING}::text AS pending_quantity,
 to_char(f.stored_on,'YYYY-MM-DD') AS stored_on,f.notes,f.created_at,fu.full_name AS stored_by,lc.id::text AS location_id,lc.code AS location_code,f.cancelled_at,f.cancel_reason,
 f.part_revision_id::text AS part_revision_id,w.id::text AS work_order_id,w.number AS work_order_number,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,c.code AS customer_code`;
const LOT_FROM=`stock.finished_lots f JOIN production.work_orders w ON w.id=f.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN stock.locations lc ON lc.id=f.location_id LEFT JOIN system.users fu ON fu.id=f.created_by`;
// Malzeme izi: parçanın üretildiği iş emrine çıkışı iadesinden fazla olan lotlar.
const MATERIALS=`COALESCE((SELECT jsonb_agg(jsonb_build_object('gkk_number',x.gkk_number,'item',x.code,'lot_no',x.lot_no,'heat_no',x.heat_no,'certificate_no',x.certificate_no) ORDER BY x.gkk_number)
 FROM (SELECT ml.gkk_number,mi.code,ml.lot_no,ml.heat_no,ml.certificate_no FROM stock.movements m JOIN stock.lots ml ON ml.id=m.lot_id JOIN stock.items mi ON mi.id=ml.item_id
  WHERE m.work_order_id=f.work_order_id AND m.kind IN ('issue','return') GROUP BY ml.id,mi.code HAVING sum(m.quantity)<0) x),'[]'::jsonb) AS materials`;
const REQUEST_COLUMNS=`r.id::text AS request_id,r.version AS request_version,r.status,r.quantity::text AS request_quantity,r.notes AS request_notes,r.created_at AS requested_at,ru.full_name AS requested_by,
 r.decided_at,du.full_name AS decided_by,r.decision_note,r.defective_quantity::text AS defective_quantity,nc.id::text AS nc_id,nc.number AS nc_number,
 tw.id::text AS target_id,tw.number AS target_number,tl.lot_no AS target_lot_no,tc.code AS target_customer_code`;
const REQUEST_FROM=`stock.finished_requests r JOIN (${LOT_FROM}) ON f.id=r.lot_id JOIN production.work_orders tw ON tw.id=r.work_order_id JOIN sales.order_lines tl ON tl.id=tw.order_line_id
 JOIN sales.orders tor ON tor.id=tw.order_id JOIN sales.customers tc ON tc.id=tor.customer_id LEFT JOIN system.users ru ON ru.id=r.created_by LEFT JOIN system.users du ON du.id=r.decided_by
 LEFT JOIN quality.nonconformances nc ON nc.id=r.nonconformance_id`;
const origin=row=>({id:row.work_order_id,number:row.work_order_number,part_no:row.part_no,part_name:row.part_name??null,drawing_revision:row.drawing_revision??null,lot_no:row.lot_no??null,customer_code:row.customer_code});
export const presentFinishedLot=row=>{
 const left=units(row.quantity)-units(row.issued_quantity)-units(row.rejected_quantity), pending=units(row.pending_quantity);
 return {id:row.id,number:row.number,version:row.version,status:row.cancelled_at?'cancelled':left>0n?'stored':'finished',quantity:n(row.quantity),issued_quantity:n(row.issued_quantity),
  rejected_quantity:n(row.rejected_quantity),remaining:unitsText(left),pending_quantity:n(row.pending_quantity),available:unitsText(left-pending),location:{id:row.location_id,code:row.location_code},
  stored_on:row.stored_on,stored_by:row.stored_by??null,notes:row.notes??null,cancel_reason:row.cancel_reason??null,part_revision_id:row.part_revision_id,work_order:origin(row)};
};
const presentRequest=row=>({id:row.request_id,version:row.request_version,status:row.status,quantity:n(row.request_quantity),notes:row.request_notes??null,requested_at:iso(row.requested_at),requested_by:row.requested_by??null,
 decision:row.decided_at?{at:iso(row.decided_at),by:row.decided_by??null,note:row.decision_note??null,defective_quantity:n(row.defective_quantity),
  nonconformance:row.nc_id?{id:row.nc_id,number:row.nc_number}:null}:null,
 lot:{id:row.id,number:row.number,location_code:row.location_code,stored_on:row.stored_on,work_order:origin(row)},materials:row.materials??[],
 work_order:{id:row.target_id,number:row.target_number,lot_no:row.target_lot_no??null,customer_code:row.target_customer_code}});
// Sevke ayrılmış / sevk edilmiş adet ve müşteriden dönen adet (iş emri başına).
const TOTALS=`SELECT w.id::text AS id,w.quantity::text AS quantity,w.part_revision_id::text AS part_revision_id,
 COALESCE((SELECT sum(s.quantity) FROM sales.shipments s WHERE s.work_order_id=w.id AND s.status IN ('draft','approved','accepted','shipped')),0)::text AS held,
 COALESCE((SELECT sum(x.quantity) FROM sales.returns x JOIN sales.shipments s ON s.id=x.shipment_id WHERE s.work_order_id=w.id AND x.status IN ('received','closed')),0)::text AS returned
 FROM production.work_orders w WHERE w.id IN (:ids)`;

// production: iş emri kilidi, sevk edilebilir adet, çekilebilecek en çok adet, adımların yeniden değerlendirilmesi. gates: kaynak iş emrinin FAI ve şüpheli malzeme kapıları.
export function createFinishedGoods(db,{production,gates,nonconformances,staffAccounts}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const meta=context=>({actorId:context.actor.id,requestId:context.requestId});
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'stock.finished_lots',...meta(context),...entry});
 const lotById=async(t,id)=>(await query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} WHERE f.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const requestById=async(t,id)=>(await query(`SELECT ${LOT_COLUMNS},${REQUEST_COLUMNS} FROM ${REQUEST_FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const lockLot=async(t,id)=>{await write('SELECT id FROM stock.finished_lots WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);return lotById(t,id);};
 // Kilit sırası: iş emirleri (küçük kimlikten büyüğe), sonra bitmiş ürün kaydı.
 async function lockWorkOrders(t,ids) {
  const map=new Map();
  for(const id of [...new Set(ids)].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1)) {
   const workOrder=await production.lockWorkOrder(t,id);
   if(!workOrder) throw new HttpError(422,'INVALID_WORK_ORDER');
   map.set(id,workOrder);
  }
  return map;
 }
 // Artan adet: üretimden çıkan sağlam − siparişin istediği (sipariş adedi + müşteriden dönen). Siparişe gerekli parça depoya alınamaz.
 async function surplus(t,workOrders) {
  if(!workOrders.length) return new Map();
  const totals=await production.shippableTotals(t,workOrders), rows=await query(TOTALS,{ids:workOrders.map(w=>w.id)},t);
  return new Map(rows.map(row=>{
   const total=totals.get(row.id)??0n, need=units(row.quantity)+units(row.returned), left=total-units(row.held), extra=total-need;
   return [row.id,{partRevisionId:row.part_revision_id,quantity:extra<left?(extra>0n?extra:0n):(left>0n?left:0n)}];
  }));
 }
 const pendingInto=async(t,workOrderId,except=null)=>units((await query(`SELECT COALESCE(sum(quantity),0)::text AS q FROM stock.finished_requests WHERE work_order_id=CAST(:workOrderId AS bigint) AND status='pending'
  AND id<>COALESCE(CAST(:except AS bigint),0)`,{workOrderId,except},t))[0].q);
 // Hedef iş emrinin daha ihtiyacı olan adet (bekleyen istekler düşülür).
 const need=async(t,workOrder,except=null)=>{const left=await production.pullLimit(t,workOrder)-await pendingInto(t,workOrder.id,except);return left>0n?left:0n;};
 function requireTarget(workOrder) {if(!['released','completed'].includes(workOrder.status)) throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');}
 // Kaynak iş emrinin onaysız FAI'si veya şüpheli malzemesi varsa parça başka iş emrine geçmez.
 const checkSource=async(t,workOrderId)=>{for(const gate of gates) await gate.assertShippable(t,workOrderId);};
 return Object.freeze({
  // Depodaki bitmiş ürünler. work_order_id: o iş emrinden girenler; for_work_order: o iş emrinin çekebileceği (aynı parça revizyonu) kayıtlar.
  async list(raw) {
   onlyQuery(raw,['status','q','work_order_id','for_work_order','limit','offset']);
   const status=raw.status??'open', page=paging(raw), q=searchText(raw.q), where=[], values={limit:page.limit+1,offset:page.offset};
   if(!['open','all'].includes(status)) throw bad('INVALID_FILTER');
   if(status==='open') where.push(`f.cancelled_at IS NULL AND ${LEFT}>0`);
   if(raw.work_order_id){where.push('f.work_order_id=CAST(:workOrderId AS bigint)');values.workOrderId=bodyId(raw.work_order_id,'INVALID_FILTER');}
   if(raw.for_work_order){where.push('f.part_revision_id=(SELECT x.part_revision_id FROM production.work_orders x WHERE x.id=CAST(:target AS bigint))');values.target=bodyId(raw.for_work_order,'INVALID_FILTER');}
   if(q){where.push(`(f.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR l.lot_no ILIKE :q ESCAPE '\\' OR lc.code ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   return transaction(async t=>{
    const rows=await query(`SELECT ${LOT_COLUMNS} FROM ${LOT_FROM} ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY f.stored_on,f.id LIMIT :limit OFFSET :offset`,values,t);
    // Çekecek iş emrinin daha ihtiyacı olan adet (ekranda önerilir; istekte yeniden denetlenir).
    const [target]=values.target?await query('SELECT id::text AS id,status,quantity::text AS quantity FROM production.work_orders WHERE id=CAST(:id AS bigint)',{id:values.target},t):[];
    const needed=target&&['released','completed'].includes(target.status)?unitsText(await need(t,target)):target?'0':null;
    return {items:rows.slice(0,page.limit).map(presentFinishedLot),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset,...(target?{needed_quantity:needed}:{})};
   });
  },
  // Depoya alınabilecek artan parçalar: fazla üretim, depodan çekme veya müşteri iadesi olan iş emirleri taranır.
  async surplus(raw={}) {
   onlyQuery(raw,['offset']);
   const {offset}=paging(raw);
   return transaction(async t=>{
    const rows=await query(`SELECT w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,c.code AS customer_code
     FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
     WHERE w.status IN ('released','completed') AND (EXISTS (SELECT 1 FROM production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id
       WHERE op.work_order_id=w.id AND e.extra_quantity>0 AND e.check_status<>'cancelled')
      OR EXISTS (SELECT 1 FROM stock.finished_requests q WHERE q.work_order_id=w.id AND q.status='approved')
      OR EXISTS (SELECT 1 FROM sales.returns x JOIN sales.shipments s ON s.id=x.shipment_id WHERE s.work_order_id=w.id AND x.status IN ('received','closed')))
     ORDER BY w.id DESC LIMIT 301 OFFSET :offset`,{offset},t);
    const next_offset=rows.length>300?offset+300:null;
    if(next_offset!==null) rows.pop();
    const extra=await surplus(t,rows);
    return {next_offset,items:rows.filter(row=>(extra.get(row.id)?.quantity??0n)>0n).map(row=>({work_order:origin({...row,work_order_id:row.id,work_order_number:row.number}),
     order_quantity:n(row.quantity),surplus:unitsText(extra.get(row.id).quantity)}))};
   });
  },
  // Depoya al: yalnız artan adede kadar.
  async store(context,body) {
   const input=finishedStoreInput(body);
   return runCommand(transaction,context,{name:'stock.finished-goods.store',parts:{body:input}},async t=>{
    const workOrder=(await lockWorkOrders(t,[input.workOrderId])).get(input.workOrderId);
    requireTarget(workOrder);
    const extra=(await surplus(t,[workOrder])).get(workOrder.id);
    if(units(input.quantity)>extra.quantity) throw new HttpError(409,'QUANTITY_EXCEEDS_SURPLUS');
    const [location]=await query('SELECT code FROM stock.locations WHERE id=CAST(:id AS bigint) AND active',{id:input.locationId},t);
    if(!location) throw new HttpError(422,'INVALID_LOCATION');
    const [{year,future}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year,CAST(:on AS date)>(now() AT TIME ZONE 'Europe/Istanbul')::date AS future`,{on:input.storedOn},t);
    if(future) throw new HttpError(422,'INVALID_DATE');
    const number=formatFinishedNumber(year,await nextNumber(t,{kind:'stock.finished',year,actorId:context.actor.id}));
    const [{id}]=await write(`INSERT INTO stock.finished_lots(created_by,number,work_order_id,part_revision_id,quantity,location_id,stored_on,notes)
     VALUES(:actorId,:number,CAST(:workOrderId AS bigint),CAST(:partRevisionId AS bigint),CAST(:quantity AS numeric),CAST(:locationId AS bigint),CAST(:storedOn AS date),:notes) RETURNING id::text AS id`,
     {...input,number,partRevisionId:extra.partRevisionId,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.finished-goods.stored',entityId:id,after:{number,work_order:workOrder.number,quantity:input.quantity,location:location.code,stored_on:input.storedOn}});
    await production.externalChanged(t,meta(context),workOrder.id);
    return {status:201,body:{item:presentFinishedLot(await lotById(t,id))}};
   });
  },
  // Yanlış girişi geri al: hiç çekilmemiş kayıt; parça kendi iş emrine döner.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=finishedCancelInput(body);
   return runCommand(transaction,context,{name:'stock.finished-goods.cancel',parts:{id:targetId,body:input}},async t=>{
    const head=await lotById(t,targetId);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    await lockWorkOrders(t,[head.work_order_id]);
    const row=await lockLot(t,targetId);
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.cancelled_at || units(row.issued_quantity)+units(row.rejected_quantity)+units(row.pending_quantity)>0n) throw new HttpError(409,'FINISHED_LOT_USED');
    await write(`UPDATE stock.finished_lots SET cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.finished-goods.cancelled',entityId:targetId,reason:input.reason,before:{status:'stored'},after:{number:row.number,status:'cancelled',work_order:row.work_order_number,quantity:n(row.quantity)}});
    return {status:200,body:{item:presentFinishedLot(await lotById(t,targetId))}};
   });
  },
  // Çekme istekleri. status: pending (varsayılan) | tek durum | all; work_order_id: çeken iş emri.
  async requests(raw) {
   onlyQuery(raw,['status','work_order_id','limit','offset']);
   const status=raw.status??'pending', page=paging(raw), where=[], values={limit:page.limit+1,offset:page.offset};
   if(![...FINISHED_REQUEST_STATUSES,'all'].includes(status)) throw bad('INVALID_FILTER');
   if(status!=='all'){where.push('r.status=:status');values.status=status;}
   if(raw.work_order_id){where.push('r.work_order_id=CAST(:workOrderId AS bigint)');values.workOrderId=bodyId(raw.work_order_id,'INVALID_FILTER');}
   const rows=await transaction(t=>query(`SELECT ${LOT_COLUMNS},${REQUEST_COLUMNS},${MATERIALS} FROM ${REQUEST_FROM} ${where.length?'WHERE '+where.join(' AND '):''}
    ORDER BY (r.status='pending') DESC,r.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(presentRequest),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  // Çekme isteği: aynı parça ve aynı resim revizyonu; iş emrinin ihtiyacını ve depodaki boş adedi aşamaz.
  async request(context,body) {
   const input=finishedRequestInput(body);
   return runCommand(transaction,context,{name:'stock.finished-goods.request',parts:{body:input}},async t=>{
    const head=await lotById(t,input.lotId);
    if(!head) throw new HttpError(422,'INVALID_FINISHED_LOT');
    const target=(await lockWorkOrders(t,[head.work_order_id,input.workOrderId])).get(input.workOrderId);
    const lot=await lockLot(t,input.lotId);
    requireTarget(target);
    const [{part_revision_id:revision}]=await query('SELECT part_revision_id::text AS part_revision_id FROM production.work_orders WHERE id=CAST(:id AS bigint)',{id:target.id},t);
    if(revision!==lot.part_revision_id) throw new HttpError(409,'FINISHED_PART_MISMATCH');
    if(lot.cancelled_at || units(input.quantity)>units(presentFinishedLot(lot).available)) throw new HttpError(409,'QUANTITY_EXCEEDS_STOCK');
    await checkSource(t,lot.work_order_id);
    if(units(input.quantity)>await need(t,target)) throw new HttpError(409,'QUANTITY_EXCEEDS_NEED');
    const [{id}]=await write(`INSERT INTO stock.finished_requests(created_by,lot_id,work_order_id,quantity,notes) VALUES(:actorId,CAST(:lotId AS bigint),CAST(:workOrderId AS bigint),CAST(:quantity AS numeric),:notes)
     RETURNING id::text AS id`,{...input,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.finished-goods.requested',entityId:lot.id,after:{number:lot.number,request_id:id,from_work_order:lot.work_order_number,work_order:target.number,quantity:input.quantity}});
    return {status:201,body:{id,status:'pending',version:0}};
   });
  },
  async withdraw(context,id,body) {
   const targetId=recordId(id), input=finishedWithdrawInput(body);
   return runCommand(transaction,context,{name:'stock.finished-goods.withdraw',parts:{id:targetId,body:input}},async t=>{
    const head=await requestById(t,targetId);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    await lockLot(t,head.id);
    const row=await requestById(t,targetId);
    if(row.request_version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='pending') throw new HttpError(409,'FINISHED_REQUEST_DECIDED');
    await write(`UPDATE stock.finished_requests SET status='cancelled',decided_at=now(),decided_by=:actorId,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'stock.finished-goods.request-cancelled',entityId:row.id,after:{number:row.number,request_id:targetId,work_order:row.target_number,quantity:n(row.request_quantity)}});
    return {status:200,body:{id:targetId,status:'cancelled',version:input.version+1}};
   });
  },
  // Kalite kararı. Onay: adet iş emrine geçer (üretilecek adet azalır, parça sevk edilebilir olur). Ret: parça rafta kalır; hatalı bulunan adet raftan düşer ve
  // kaynak iş emrine UYG açılır (hurda / yeniden işlem kararı orada verilir).
  async decide(context,id,body) {
   const targetId=recordId(id), input=finishedDecisionInput(body);
   return runCommand(transaction,context,{name:'stock.finished-goods.decide',parts:{id:targetId,body:input}},async t=>{
    const head=await requestById(t,targetId);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    const orders=await lockWorkOrders(t,[head.work_order_id,head.target_id]), source=orders.get(head.work_order_id), target=orders.get(head.target_id);
    await lockLot(t,head.id);
    const row=await requestById(t,targetId), approved=input.decision==='approved';
    if(row.request_version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='pending') throw new HttpError(409,'FINISHED_REQUEST_DECIDED');
    let report=null;
    if(approved) {
     requireTarget(target);
     await checkSource(t,source.id);
     // İstekten sonra üretim ilerlemiş olabilir: ihtiyaç yeniden denetlenir.
     if(units(row.request_quantity)>await need(t,target,targetId)) throw new HttpError(409,'QUANTITY_EXCEEDS_NEED');
     await write(`UPDATE stock.finished_lots SET issued_quantity=issued_quantity+CAST(:quantity AS numeric),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {id:row.id,quantity:row.request_quantity,actorId:context.actor.id},t);
    } else if(input.defective) {
     if(units(input.defective)>units(row.request_quantity)) throw new HttpError(422,'INVALID_REJECTED_QUANTITY');
     const staff=await staffAccounts.forUser(t,context.actor.id);
     if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
     if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
     const step=await production.returnStep(t,source);
     if(!step) throw new HttpError(409,'RETURN_STEP_MISSING');
     report=await nonconformances.open(t,{workOrderId:source.id,operationId:step.id,source:'quality_hold',quantity:input.defective,description:`Bitmiş ürün deposu ${row.number}: ${input.note}`.slice(0,2000),staffId:staff.id},meta(context));
     await write(`UPDATE stock.finished_lots SET rejected_quantity=rejected_quantity+CAST(:quantity AS numeric),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {id:row.id,quantity:input.defective,actorId:context.actor.id},t);
    }
    await write(`UPDATE stock.finished_requests SET status=:decision,decided_at=now(),decided_by=:actorId,decision_note=:note,defective_quantity=CAST(:defective AS numeric),nonconformance_id=CAST(:reportId AS bigint),
     version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,decision:input.decision,note:input.note,defective:input.defective,reportId:report?.id??null,actorId:context.actor.id},t);
    await audit(t,context,{action:approved?'stock.finished-goods.approved':'stock.finished-goods.rejected',entityId:row.id,reason:input.note,before:{status:'pending'},after:{number:row.number,request_id:targetId,
     from_work_order:source.number,work_order:target.number,quantity:n(row.request_quantity),defective_quantity:input.defective,nonconformance:report?.number??null}});
    if(approved) await production.finishedReceived(t,meta(context),target.id);
    return {status:200,body:{id:targetId,status:input.decision,version:input.version+1,nonconformance:report?.number??null}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / bitmiş ürün deposu (K-132). Adet hesabı production computeFlow'dadır: depoya giren adet kaynak iş emrinin sevk edilebilirinden düşer,
 * çekilen adet hedef iş emrinin üretilecek adedini azaltır ve sevk edilebilirine eklenir. Şüpheli malzeme izi çekilen iş emrine de uzanır (quality/suspect-material.js).
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir.
 */
