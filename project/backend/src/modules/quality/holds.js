// Kalite blokajı (K-121): kalite "karar verene kadar kullanılmasın" diye kilitler. Hedef: depodaki malzeme lotu, yarı mamul depo lotu, iş emrinin sevk edilecek parçaları.
// Etkin → serbest (kilit kalkar) / red (lot reddedilir; yarı mamul ve sevkte hatalı adet için UYG açılır, o adet düşer, kalan serbest).
import { QueryTypes } from 'sequelize';
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';

export const HOLD_TARGETS=Object.freeze(['stock_lot','wip_lot','shipping']);
export const HOLD_STATUSES=Object.freeze(['active','released','rejected']);
export const formatHoldNumber=(year,value)=>`BLK-${year}-${String(value).padStart(4,'0')}`;
// Sevk edilmeyi bekleyen ya da sevk edilmiş adet (sales/shipments.js HOLDING ile aynı).
const SHIPMENT_HOLDING=`('draft','approved','accepted','shipped')`;

// --- Girdi doğrulayıcıları (DB gerektirmez; birim testli) ---
// Parça adedi: pozitif tam sayı.
function pieces(value,code) {
 if(typeof value!=='string' || !/^[1-9][0-9]{0,8}$/.test(value.trim())) throw bad(code);
 return value.trim();
}
export function createInput(body) {
 plainBody(body,['target_type','target_id','quantity','reason']);
 if(!HOLD_TARGETS.includes(body.target_type)) throw bad('INVALID_TARGET_TYPE');
 // Adet yalnız sevk edilecek parçalarda yazılır; lotun tamamı, yarı mamulün raftaki kalanı kilitlenir.
 if(body.target_type!=='shipping' && body.quantity!==undefined && body.quantity!==null) throw bad('QUANTITY_NOT_ALLOWED');
 return {targetType:body.target_type,targetId:bodyId(body.target_id,'INVALID_TARGET'),quantity:body.target_type==='shipping'?pieces(body.quantity,'INVALID_QUANTITY'):null,
  reason:requiredText(body.reason,2000,'INVALID_HOLD_REASON',{multiline:true})};
}
export function decideInput(body) {
 plainBody(body,['version','decision','note','rejected_quantity']);
 if(!['released','rejected'].includes(body.decision)) throw bad('INVALID_DECISION');
 const rejected=body.rejected_quantity===undefined||body.rejected_quantity===null||body.rejected_quantity===''?null:pieces(body.rejected_quantity,'INVALID_REJECTED_QUANTITY');
 if(body.decision==='released' && rejected!==null) throw bad('INVALID_REJECTED_QUANTITY');
 return {version:versionValue(body.version),decision:body.decision,note:requiredText(body.note,2000,'INVALID_DECISION_NOTE',{multiline:true}),rejectedQuantity:rejected};
}
export function listQuery(raw) {
 onlyQuery(raw,['status','target_type','q','limit','offset']);
 const status=raw.status??'active';
 if(![...HOLD_STATUSES,'all'].includes(status)) throw bad('INVALID_FILTER');
 if(raw.target_type!==undefined && !HOLD_TARGETS.includes(raw.target_type)) throw bad('INVALID_FILTER');
 return {status,targetType:raw.target_type??null,q:searchText(raw.q),...paging(raw)};
}

const n=value=>value===null||value===undefined?null:trimDecimal(value);
const COLUMNS=`h.id::text AS id,h.number,h.target_type,h.quantity::text AS quantity,h.reason,h.status,h.version,h.created_at,cu.full_name AS created_by_name,
 h.decided_at,du.full_name AS decided_by_name,h.decision_note,h.rejected_quantity::text AS rejected_quantity,
 nc.id::text AS nonconformance_id,nc.number AS nonconformance_number,nc.status AS nonconformance_status,
 l.id::text AS lot_id,l.gkk_number,l.lot_no AS stock_lot_no,i.code AS item_code,i.name AS item_name,
 y.id::text AS wip_lot_id,yr.number AS wip_gkk_number,
 w.id::text AS work_order_id,w.number AS work_order_number,ol.part_no,ol.description AS part_name`;
const FROM=`quality.quality_holds h JOIN system.users cu ON cu.id=h.created_by LEFT JOIN system.users du ON du.id=h.decided_by
 LEFT JOIN quality.nonconformances nc ON nc.id=h.nonconformance_id
 LEFT JOIN stock.lots l ON l.id=h.lot_id LEFT JOIN stock.items i ON i.id=l.item_id
 LEFT JOIN stock.wip_lots y ON y.id=h.wip_lot_id LEFT JOIN external.receipts yr ON yr.id=y.receipt_id
 LEFT JOIN production.work_orders w ON w.id=h.work_order_id LEFT JOIN sales.order_lines ol ON ol.id=w.order_line_id`;
export const presentHold=row=>({id:row.id,number:row.number,target_type:row.target_type,quantity:n(row.quantity),reason:row.reason,status:row.status,version:row.version,
 created_at:iso(row.created_at),created_by:row.created_by_name,decided_at:iso(row.decided_at),decided_by:row.decided_by_name??null,decision_note:row.decision_note??null,
 rejected_quantity:n(row.rejected_quantity),
 nonconformance:row.nonconformance_id?{id:row.nonconformance_id,number:row.nonconformance_number,status:row.nonconformance_status}:null,
 lot:row.lot_id?{id:row.lot_id,gkk_number:row.gkk_number,lot_no:row.stock_lot_no??null,item_code:row.item_code,item_name:row.item_name}:null,
 wip_lot:row.wip_lot_id?{id:row.wip_lot_id,gkk_number:row.wip_gkk_number}:null,
 work_order:row.work_order_id?{id:row.work_order_id,number:row.work_order_number,part_no:row.part_no,part_name:row.part_name??null}:null});

// production: iş emri kilidi, sevk edilebilir adet, iade/blokaj adımı, adımların yeniden değerlendirilmesi; nonconformances: UYG açma; staffAccounts: kullanıcının personeli.
export function createHolds(db,{production,nonconformances,staffAccounts}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.quality_holds',actorId:context.actor.id,requestId:context.requestId,...entry});
 const meta=context=>({actorId:context.actor.id,requestId:context.requestId});
 const get=async(t,id)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE h.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const conflicts={quality_holds_lot_active:'HOLD_EXISTS',quality_holds_wip_active:'HOLD_EXISTS',quality_holds_shipping_active:'HOLD_EXISTS'};
 // UYG'yi açan kalite personeli (kullanıcıya bağlı personel, kalite bölümü).
 async function qualityStaff(t,context) {
  const staff=await staffAccounts.forUser(t,context.actor.id);
  if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
  if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
  return staff;
 }
 // İş emrinin henüz sevkiyata ayrılmamış sevk edilebilir adedi (etkin blokajlar production hesabında düşülür).
 async function shippableLeft(t,workOrder) {
  const total=(await production.shippableTotals(t,[workOrder])).get(workOrder.id)??0n;
  const [held]=await query(`SELECT COALESCE(sum(quantity),0)::text AS held FROM sales.shipments WHERE work_order_id=CAST(:id AS bigint) AND status IN ${SHIPMENT_HOLDING}`,{id:workOrder.id},t);
  return total-units(held.held);
 }
 const lockWorkOrder=async(t,id)=>{const workOrder=await production.lockForShipment(t,id);if(!workOrder) throw new HttpError(404,'NOT_FOUND');return workOrder;};
 const lockWip=async(t,id)=>(await write(`SELECT y.id::text AS id,y.work_order_id::text AS work_order_id,y.operation_id::text AS operation_id,y.legacy,
  (y.quantity-y.issued_quantity-y.rejected_quantity)::text AS remaining,r.number AS gkk_number FROM stock.wip_lots y JOIN external.receipts r ON r.id=y.receipt_id
  WHERE y.id=CAST(:id AS bigint) FOR UPDATE OF y`,{id},t))[0]??null;
 async function place(t,context,input) {
  const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
  const number=formatHoldNumber(year,await nextNumber(t,{kind:'quality.hold',year,actorId:context.actor.id}));
  const [row]=await write(`INSERT INTO quality.quality_holds(created_by,updated_by,number,target_type,lot_id,wip_lot_id,work_order_id,quantity,reason)
   VALUES(:actorId,:actorId,:number,:targetType,CAST(:lotId AS bigint),CAST(:wipLotId AS bigint),CAST(:workOrderId AS bigint),CAST(:quantity AS numeric),:reason) RETURNING id::text AS id`,
   {actorId:context.actor.id,number,lotId:null,wipLotId:null,workOrderId:null,...input},t);
  return {id:row.id,number};
 }
 return Object.freeze({
  async list(raw={}) {
   const filter=listQuery(raw), where=[], values={limit:filter.limit+1,offset:filter.offset};
   if(filter.status!=='all'){where.push('h.status=:status');values.status=filter.status;}
   if(filter.targetType){where.push('h.target_type=:targetType');values.targetType=filter.targetType;}
   if(filter.q){where.push(`(h.number ILIKE :q ESCAPE '\\' OR l.gkk_number ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\' OR yr.number ILIKE :q ESCAPE '\\'
    OR w.number ILIKE :q ESCAPE '\\' OR ol.part_no ILIKE :q ESCAPE '\\' OR h.reason ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${where.length?'WHERE '+where.join(' AND '):''}
    ORDER BY (h.status='active') DESC,h.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(presentHold),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  async detail(id) {
   const value=recordId(id);
   return {item:presentHold(found(await transaction(t=>get(t,value))))};
  },
  // Kilitlenebilecek adaylar (form): serbest ve stoğu olan lotlar, raftaki kalanı olan blokajsız yarı mamuller, sevk edilebilir adedi olan iş emirleri.
  async options(raw={}) {
   onlyQuery(raw,['target_type','q']);
   if(!HOLD_TARGETS.includes(raw.target_type)) throw bad('INVALID_TARGET_TYPE');
   const q=searchText(raw.q), values={q:q?likePattern(q):null};
   return transaction(async t=>{
    if(raw.target_type==='stock_lot') {
     const rows=await query(`SELECT l.id::text AS id,l.gkk_number,l.lot_no,i.code AS item_code,i.name AS item_name,i.unit,b.balance::text AS balance
      FROM stock.lots l JOIN stock.items i ON i.id=l.item_id JOIN LATERAL (SELECT COALESCE(sum(m.quantity),0) AS balance FROM stock.movements m WHERE m.lot_id=l.id) b ON true
      WHERE l.status='released' AND b.balance>0 AND (CAST(:q AS text) IS NULL OR l.gkk_number ILIKE :q ESCAPE '\\' OR l.lot_no ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\' OR i.name ILIKE :q ESCAPE '\\')
      ORDER BY l.id DESC LIMIT 30`,values,t);
     return {items:rows.map(r=>({id:r.id,label:`${r.gkk_number}${r.lot_no?' · lot '+r.lot_no:''} · ${r.item_code} ${r.item_name}`,quantity:n(r.balance),unit:r.unit??null}))};
    }
    if(raw.target_type==='wip_lot') {
     const rows=await query(`SELECT y.id::text AS id,r.number AS gkk_number,w.number AS work_order_number,ol.part_no,(y.quantity-y.issued_quantity-y.rejected_quantity)::text AS remaining
      FROM stock.wip_lots y JOIN external.receipts r ON r.id=y.receipt_id JOIN production.work_orders w ON w.id=y.work_order_id JOIN sales.order_lines ol ON ol.id=w.order_line_id
      WHERE NOT y.legacy AND y.issued_quantity+y.rejected_quantity<y.quantity AND NOT EXISTS(SELECT 1 FROM quality.quality_holds h WHERE h.wip_lot_id=y.id AND h.status='active')
       AND (CAST(:q AS text) IS NULL OR r.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR ol.part_no ILIKE :q ESCAPE '\\')
      ORDER BY y.id DESC LIMIT 30`,values,t);
     return {items:rows.map(r=>({id:r.id,label:`${r.gkk_number} · ${r.work_order_number} · ${r.part_no}`,quantity:n(r.remaining),unit:null}))};
    }
    const rows=await query(`SELECT w.id::text AS id,w.number,w.quantity::text AS quantity,ol.part_no FROM production.work_orders w JOIN sales.order_lines ol ON ol.id=w.order_line_id
     WHERE w.status IN ('released','completed') AND NOT EXISTS(SELECT 1 FROM quality.quality_holds h WHERE h.work_order_id=w.id AND h.target_type='shipping' AND h.status='active')
      AND (CAST(:q AS text) IS NULL OR w.number ILIKE :q ESCAPE '\\' OR ol.part_no ILIKE :q ESCAPE '\\')
     ORDER BY w.id DESC LIMIT 60`,values,t);
    const totals=await production.shippableTotals(t,rows);
    const shipped=new Map((rows.length?await query(`SELECT work_order_id::text AS id,sum(quantity)::text AS held FROM sales.shipments WHERE work_order_id IN (:ids) AND status IN ${SHIPMENT_HOLDING}
     GROUP BY work_order_id`,{ids:rows.map(r=>r.id)},t):[]).map(r=>[r.id,units(r.held)]));
    return {items:rows.map(r=>({row:r,left:(totals.get(r.id)??0n)-(shipped.get(r.id)??0n)})).filter(x=>x.left>0n).slice(0,30)
     .map(({row,left})=>({id:row.id,label:`${row.number} · ${row.part_no}`,quantity:unitsText(left),unit:null}))};
   });
  },
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.holds.create',parts:{body:input},conflicts},async t=>{
    let placed, after;
    if(input.targetType==='stock_lot') {
     const [lot]=await write(`SELECT l.id::text AS id,l.status,l.gkk_number,i.code AS item_code FROM stock.lots l JOIN stock.items i ON i.id=l.item_id WHERE l.id=CAST(:id AS bigint) FOR UPDATE OF l`,
      {id:input.targetId},t);
     if(!lot) throw new HttpError(422,'TARGET_NOT_FOUND');
     if(lot.status==='held') throw new HttpError(409,'HOLD_EXISTS');
     if(lot.status!=='released') throw new HttpError(409,'LOT_NOT_RELEASED');
     placed=await place(t,context,{targetType:'stock_lot',lotId:lot.id,quantity:null,reason:input.reason});
     await write(`UPDATE stock.lots SET status='held',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:lot.id,actorId:context.actor.id},t);
     after={lot:lot.gkk_number,item:lot.item_code};
    } else if(input.targetType==='wip_lot') {
     // Kilit sırası yarı mamul çıkışıyla aynı: önce iş emri, sonra yarı mamul lotu.
     const [head]=await query('SELECT work_order_id::text AS work_order_id FROM stock.wip_lots WHERE id=CAST(:id AS bigint)',{id:input.targetId},t);
     if(!head) throw new HttpError(422,'TARGET_NOT_FOUND');
     const workOrder=await lockWorkOrder(t,head.work_order_id), wip=await lockWip(t,input.targetId);
     if(wip.legacy || units(wip.remaining)<=0n) throw new HttpError(409,'NOTHING_TO_HOLD');
     placed=await place(t,context,{targetType:'wip_lot',wipLotId:wip.id,workOrderId:workOrder.id,quantity:wip.remaining,reason:input.reason});
     after={gkk_number:wip.gkk_number,work_order:workOrder.number,quantity:n(wip.remaining)};
    } else {
     const workOrder=await lockWorkOrder(t,input.targetId);
     if(!['released','completed'].includes(workOrder.status)) throw new HttpError(409,'NOTHING_TO_HOLD');
     const left=await shippableLeft(t,workOrder);
     if(units(input.quantity)>left) throw new HttpError(409,'QUANTITY_EXCEEDS_SHIPPABLE');
     placed=await place(t,context,{targetType:'shipping',workOrderId:workOrder.id,quantity:input.quantity,reason:input.reason});
     after={work_order:workOrder.number,quantity:input.quantity,shippable_before:unitsText(left)};
    }
    await audit(t,context,{action:'quality.hold.placed',entityId:placed.id,after:{number:placed.number,target_type:input.targetType,...after,reason:input.reason}});
    return {status:201,body:{id:placed.id,number:placed.number,status:'active',version:0}};
   });
  },
  // Karar: serbest → kilit kalkar; red → lot reddedilir (açık ayırma varsa önce kaldırılmalı) / hatalı adet için UYG açılır, adet düşer.
  async decide(context,id,body) {
   const targetId=recordId(id), input=decideInput(body);
   return runCommand(transaction,context,{name:'quality.holds.decide',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(t,targetId));
    // Kilit sırası: iş emri (yarı mamul / sevk) → blokaj → hedef.
    const workOrder=current.target_type==='stock_lot'?null:await lockWorkOrder(t,current.work_order_id);
    const [hold]=await write(`SELECT id::text AS id,number,target_type,lot_id::text AS lot_id,wip_lot_id::text AS wip_lot_id,quantity::text AS quantity,reason,status,version
     FROM quality.quality_holds WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t);
    if(hold.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(hold.status!=='active') throw new HttpError(409,'HOLD_NOT_ACTIVE');
    const reject=input.decision==='rejected';
    if(reject && hold.target_type!=='stock_lot' && input.rejectedQuantity===null) throw new HttpError(422,'REJECTED_QUANTITY_REQUIRED');
    if(hold.target_type==='stock_lot' && input.rejectedQuantity!==null) throw new HttpError(422,'INVALID_REJECTED_QUANTITY');
    if(reject && input.rejectedQuantity!==null && units(input.rejectedQuantity)>units(hold.quantity)) throw new HttpError(422,'REJECTED_QUANTITY_EXCEEDS_HOLD');
    // Açık şüpheli malzeme kaydının blokajı yalnız o kayıttaki kararla kalkar (K-128).
    const inSuspectCase=async()=>{if((await query(`SELECT 1 FROM quality.suspect_material_cases WHERE hold_id=CAST(:id AS bigint) AND status='open'`,{id:hold.id},t)).length) throw new HttpError(409,'HOLD_IN_SUSPECT_CASE');};
    if(hold.target_type!=='stock_lot') await inSuspectCase();
    let report=null, extra={};
    if(hold.target_type==='stock_lot') {
     const [lot]=await write(`SELECT id::text AS id,status,gkk_number FROM stock.lots WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:hold.lot_id},t);
     await inSuspectCase();
     if(reject) {
      const [{open}]=await query(`SELECT count(*)::int AS open FROM stock.reservations WHERE lot_id=CAST(:id AS bigint) AND status='active'`,{id:lot.id},t);
      if(open) throw new HttpError(409,'LOT_RESERVED');
     }
     // Red: reddedilen lotun karar notu zorunludur (stock.lots_decided); GKK notu korunur, blokaj kararı eklenir.
     await write(`UPDATE stock.lots SET status=:status,decision_note=CASE WHEN :reject THEN left(concat_ws(' · ',decision_note,:note),1000) ELSE decision_note END,
      version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {id:lot.id,status:reject?'rejected':'released',reject,note:`Kalite blokajı ${hold.number}: ${input.note}`,actorId:context.actor.id},t);
     extra={lot:lot.gkk_number,lot_status:reject?'rejected':'released'};
    } else if(reject) {
     const staff=await qualityStaff(t,context);
     const description=`Kalite blokajı ${hold.number}: ${hold.reason} — Karar: ${input.note}`.slice(0,2000);
     if(hold.target_type==='wip_lot') {
      const wip=await lockWip(t,hold.wip_lot_id);
      if(units(input.rejectedQuantity)>units(wip.remaining)) throw new HttpError(422,'REJECTED_QUANTITY_EXCEEDS_HOLD');
      report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:wip.operation_id,source:'quality_hold',quantity:input.rejectedQuantity,description,staffId:staff.id},meta(context));
      await write(`UPDATE stock.wip_lots SET rejected_quantity=rejected_quantity+CAST(:quantity AS numeric),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
       {id:wip.id,quantity:input.rejectedQuantity,actorId:context.actor.id},t);
      extra={gkk_number:wip.gkk_number};
     } else {
      const step=await production.returnStep(t,workOrder);
      if(!step) throw new HttpError(409,'RETURN_STEP_MISSING');
      report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:step.id,source:'quality_hold',quantity:input.rejectedQuantity,description,staffId:staff.id},meta(context));
      extra={step_no:step.step_no};
     }
     extra={...extra,work_order:workOrder.number,nonconformance:report.number,rejected_quantity:input.rejectedQuantity,detected_by_staff_id:staff.id};
    }
    await write(`UPDATE quality.quality_holds SET status=:status,decided_at=now(),decided_by=:actorId,decision_note=:note,rejected_quantity=CAST(:rejected AS numeric),
     nonconformance_id=CAST(:reportId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,status:input.decision,actorId:context.actor.id,note:input.note,rejected:reject?input.rejectedQuantity:null,reportId:report?.id??null},t);
    // Yarı mamulde reddedilen adet depoda beklemekten çıkar: dış proses adımı yeniden değerlendirilir.
    if(report && hold.target_type==='wip_lot') await production.externalChanged(t,meta(context),workOrder.id);
    await audit(t,context,{action:reject?'quality.hold.rejected':'quality.hold.released',entityId:targetId,before:{status:'active'},
     after:{status:input.decision,number:hold.number,target_type:hold.target_type,note:input.note,...extra}});
    return {status:200,body:{id:targetId,status:input.decision,version:hold.version+1,nonconformance_number:report?.number??null}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / kalite blokajı (K-121). Lot blokajı stock.lots.status='held' ile (serbest değil: çıkış, ayırma, belge yapılmaz).
 * Yarı mamul blokajı stock/semi-finished.js'te üretime vermeyi durdurur (QUALITY_HOLD); sevk blokajı production shippableTotals'ta adetten düşer.
 * Red: yarı mamulde wip_lots.rejected_quantity artar (depoda bekleyenden çıkar), sevkte UYG adımın sağlamından düşer (production computeFlow, kaynak quality_hold).
 */
