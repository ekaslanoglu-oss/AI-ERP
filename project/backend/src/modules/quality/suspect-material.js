// Şüpheli malzeme (K-128; AS9100 8.1.4): depodaki malzeme partisi ya da dışarıdan hazır gelen parça için sahte / belgesi doğru olmayan malzeme incelemesi.
// Açılınca hedef kalite blokajıyla kilitlenir ve malzemenin gittiği iş emirlerinin sevkiyatı durur. Karar: gerçek (kilit kalkar) / sahte (kalan hurdaya ayrılır;
// iş emirlerinin sevk engeli kalite tek tek kaldırana kadar sürer). Müşteri / tedarikçi bildirimi elle yazılır.
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal,units } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,recordId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { nextNumber } from '../../core/numbering/index.js';
import { appendAudit } from '../../core/audit/append.js';
import { dayValue } from './audits.js';
import { formatHoldNumber } from './holds.js';
import { scrapLot } from './scrap.js';

export const SUSPECT_TARGETS=Object.freeze(['stock_lot','wip_lot']);
export const SUSPECT_STATUSES=Object.freeze(['open','genuine','counterfeit']);
export const NOTIFIED_PARTIES=Object.freeze(['customer','supplier','other']);
export const formatSuspectNumber=(year,value)=>`SML-${year}-${String(value).padStart(4,'0')}`;

// --- Girdi doğrulayıcıları (DB gerektirmez; birim testli) ---
export function createInput(body) {
 plainBody(body,['target_type','target_id','description']);
 if(!SUSPECT_TARGETS.includes(body.target_type)) throw bad('INVALID_TARGET_TYPE');
 return {targetType:body.target_type,targetId:bodyId(body.target_id,'INVALID_TARGET'),description:requiredText(body.description,2000,'INVALID_SUSPICION',{multiline:true})};
}
export function decideInput(body) {
 plainBody(body,['version','decision','note']);
 if(!['genuine','counterfeit'].includes(body.decision)) throw bad('INVALID_DECISION');
 return {version:versionValue(body.version),decision:body.decision,note:requiredText(body.note,2000,'INVALID_DECISION_NOTE',{multiline:true})};
}
export function clearInput(body) {
 plainBody(body,['version','work_order_id','note']);
 return {version:versionValue(body.version),workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),note:requiredText(body.note,2000,'INVALID_CLEARANCE_NOTE',{multiline:true})};
}
export function notifyInput(body) {
 plainBody(body,['version','party_kind','party_name','notified_on','note']);
 if(!NOTIFIED_PARTIES.includes(body.party_kind)) throw bad('INVALID_PARTY_KIND');
 return {version:versionValue(body.version),partyKind:body.party_kind,partyName:requiredText(body.party_name,200,'INVALID_PARTY_NAME'),
  notifiedOn:dayValue(body.notified_on,'INVALID_NOTIFIED_ON'),note:optionalText(body.note,1000,'INVALID_NOTES')};
}
export function listQuery(raw={}) {
 onlyQuery(raw,['status','q','limit','offset']);
 const status=raw.status??'open';
 if(![...SUSPECT_STATUSES,'all'].includes(status)) throw bad('INVALID_FILTER');
 return {status,q:searchText(raw.q),...paging(raw)};
}

// Malzemenin gittiği iş emirleri (c = suspect_material_cases): parti → çıkışı iadesinden fazla olan iş emirleri; hazır parça → üretime verilmişse kendi iş emri.
// Her sorguda yeniden hesaplanır: malzeme depoya bütünüyle iade edilirse iş emri listeden düşer.
// Bitmiş ürün deposu (K-132): bu iş emirlerinden depoya girip başka iş emrine çekilen parça da izlenir (zincirleme).
const AFFECTED=`(WITH RECURSIVE direct AS (SELECT m.work_order_id FROM stock.movements m WHERE m.lot_id=c.lot_id AND m.kind IN ('issue','return') GROUP BY m.work_order_id HAVING sum(m.quantity)<0
 UNION SELECT y.work_order_id FROM stock.wip_lots y WHERE y.id=c.wip_lot_id AND y.issued_quantity>0),
 reached AS (SELECT work_order_id FROM direct UNION SELECT q.work_order_id FROM reached a JOIN stock.finished_lots f ON f.work_order_id=a.work_order_id
  JOIN stock.finished_requests q ON q.lot_id=f.id AND q.status='approved') SELECT work_order_id FROM reached)`;
const NOT_CLEARED=order=>`NOT EXISTS (SELECT 1 FROM quality.suspect_material_clearances k WHERE k.case_id=c.id AND k.work_order_id=${order})`;
const COLUMNS=`c.id::text AS id,c.number,c.target_type,c.description,c.status,c.version,c.created_at,cu.full_name AS created_by_name,c.decided_at,du.full_name AS decided_by_name,c.decision_note,
 c.lot_id::text AS lot_id,l.gkk_number,l.lot_no,l.heat_no,l.certificate_no,l.status AS lot_status,i.code AS item_code,i.name AS item_name,i.unit,
 c.wip_lot_id::text AS wip_lot_id,yr.number AS wip_gkk_number,yr.certificate_no AS wip_certificate_no,yw.id::text AS wip_work_order_id,yw.number AS wip_work_order_number,yl.part_no,yl.description AS part_name,
 COALESCE(lp.legal_name,yp.legal_name) AS supplier_name,
 CASE WHEN c.lot_id IS NOT NULL THEN (SELECT COALESCE(sum(m.quantity),0) FROM stock.movements m WHERE m.lot_id=c.lot_id) ELSE y.quantity-y.issued_quantity-y.rejected_quantity END::text AS remaining,
 h.id::text AS hold_id,h.number AS hold_number,h.status AS hold_status,s.id::text AS scrap_id,s.number AS scrap_number,s.status AS scrap_status,s.quantity::text AS scrap_quantity,
 n.id::text AS nc_id,n.number AS nc_number,
 (SELECT count(*)::int FROM ${AFFECTED} a(work_order_id) WHERE c.status<>'genuine' AND ${NOT_CLEARED('a.work_order_id')}) AS blocked_count`;
const FROM=`quality.suspect_material_cases c JOIN system.users cu ON cu.id=c.created_by LEFT JOIN system.users du ON du.id=c.decided_by
 LEFT JOIN stock.lots l ON l.id=c.lot_id LEFT JOIN stock.items i ON i.id=l.item_id LEFT JOIN purchasing.suppliers ls ON ls.id=l.supplier_id LEFT JOIN accounting.parties lp ON lp.id=ls.party_id
 LEFT JOIN stock.wip_lots y ON y.id=c.wip_lot_id LEFT JOIN external.receipts yr ON yr.id=y.receipt_id LEFT JOIN external.dispatches yd ON yd.id=yr.dispatch_id
 LEFT JOIN purchasing.suppliers ys ON ys.id=yd.supplier_id LEFT JOIN accounting.parties yp ON yp.id=ys.party_id
 LEFT JOIN production.work_orders yw ON yw.id=y.work_order_id LEFT JOIN sales.order_lines yl ON yl.id=yw.order_line_id
 LEFT JOIN quality.quality_holds h ON h.id=c.hold_id LEFT JOIN quality.nonconformances n ON n.id=c.nonconformance_id
 LEFT JOIN quality.scrap_records s ON s.id=c.scrap_record_id`;
export const presentCase=row=>({id:row.id,number:row.number,target_type:row.target_type,description:row.description,status:row.status,version:row.version,
 created_at:iso(row.created_at),created_by:row.created_by_name,decided_at:iso(row.decided_at),decided_by:row.decided_by_name??null,decision_note:row.decision_note??null,
 lot:row.lot_id?{id:row.lot_id,gkk_number:row.gkk_number,lot_no:row.lot_no,heat_no:row.heat_no??null,certificate_no:row.certificate_no??null,status:row.lot_status,
  item_code:row.item_code,item_name:row.item_name,unit:row.unit??null}:null,
 part:row.wip_lot_id?{id:row.wip_lot_id,gkk_number:row.wip_gkk_number,certificate_no:row.wip_certificate_no??null,part_no:row.part_no,part_name:row.part_name??null,
  work_order:{id:row.wip_work_order_id,number:row.wip_work_order_number}}:null,
 supplier_name:row.supplier_name??null,remaining:trimDecimal(row.remaining),blocked_count:row.blocked_count,
 hold:row.hold_id?{id:row.hold_id,number:row.hold_number,status:row.hold_status}:null,
 scrap:row.scrap_id?{id:row.scrap_id,number:row.scrap_number,status:row.scrap_status,quantity:trimDecimal(row.scrap_quantity)}:null,
 nonconformance:row.nc_id?{id:row.nc_id,number:row.nc_number}:null});

// production: iş emri kilidi ve adımların yeniden değerlendirilmesi; nonconformances: hazır parçada UYG; staffAccounts: kullanıcının personeli.
export function createSuspectMaterial(db,{production,nonconformances,staffAccounts}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'quality.suspect_material_cases',actorId:context.actor.id,requestId:context.requestId,...entry});
 const meta=context=>({actorId:context.actor.id,requestId:context.requestId});
 const get=async(t,id)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE c.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const conflicts={suspect_material_cases_lot_active:'SUSPECT_CASE_EXISTS',suspect_material_cases_wip_active:'SUSPECT_CASE_EXISTS'};
 async function yearNumber(t,kind,format,actorId) {
  const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
  return format(year,await nextNumber(t,{kind,year,actorId}));
 }
 // Kararı veren kalite personeli (kullanıcıya bağlı personel, kalite bölümü; hazır parçada UYG'yi o açar).
 async function qualityStaff(t,context) {
  const staff=await staffAccounts.forUser(t,context.actor.id);
  if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
  if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
  return staff;
 }
 const lockWip=async(t,id)=>(await write(`SELECT y.id::text AS id,y.operation_id::text AS operation_id,(y.quantity-y.issued_quantity-y.rejected_quantity)::text AS remaining,r.number AS gkk_number,op.execution
  FROM stock.wip_lots y JOIN external.receipts r ON r.id=y.receipt_id JOIN production.work_order_operations op ON op.id=y.operation_id WHERE y.id=CAST(:id AS bigint) FOR UPDATE OF y`,{id},t))[0]??null;
 async function lockCase(t,id,version) {
  const [row]=await write(`SELECT id::text AS id,number,target_type,lot_id::text AS lot_id,wip_lot_id::text AS wip_lot_id,hold_id::text AS hold_id,owns_hold,lot_status_before,status,version,description
   FROM quality.suspect_material_cases WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  if(!row) throw new HttpError(404,'NOT_FOUND');
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  return row;
 }
 // Hedefte etkin blokaj varsa o kullanılır (owns=false; "gerçek" kararında o blokaj sürer), yoksa yenisi konur.
 async function holdTarget(t,context,{number,description,targetType,lotId=null,wipLotId=null,workOrderId=null,quantity=null}) {
  const [active]=await query(`SELECT id::text AS id,number FROM quality.quality_holds WHERE status='active' AND ${lotId?'lot_id':'wip_lot_id'}=CAST(:id AS bigint)`,{id:lotId??wipLotId},t);
  if(active) return {id:active.id,number:active.number,owns:false};
  const holdNumber=await yearNumber(t,'quality.hold',formatHoldNumber,context.actor.id), reason=`Şüpheli malzeme ${number}: ${description}`.slice(0,2000);
  const [row]=await write(`INSERT INTO quality.quality_holds(created_by,updated_by,number,target_type,lot_id,wip_lot_id,work_order_id,quantity,reason)
   VALUES(:actorId,:actorId,:number,:targetType,CAST(:lotId AS bigint),CAST(:wipLotId AS bigint),CAST(:workOrderId AS bigint),CAST(:quantity AS numeric),:reason) RETURNING id::text AS id`,
   {actorId:context.actor.id,number:holdNumber,targetType,lotId,wipLotId,workOrderId,quantity,reason},t);
  await appendAudit(t,{entityType:'quality.quality_holds',entityId:row.id,...meta(context),action:'quality.hold.placed',after:{number:holdNumber,target_type:targetType,reason,suspect_case:number}});
  return {id:row.id,number:holdNumber,owns:true};
 }
 async function closeHold(t,context,row,{rejected,note,quantity=null,reportId=null}) {
  await write(`UPDATE quality.quality_holds SET status=:status,decided_at=now(),decided_by=:actorId,decision_note=:note,rejected_quantity=CAST(:quantity AS numeric),nonconformance_id=CAST(:reportId AS bigint),
   version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
   {id:row.hold_id,status:rejected?'rejected':'released',actorId:context.actor.id,note:`Şüpheli malzeme ${row.number}: ${note}`.slice(0,2000),quantity,reportId},t);
  await appendAudit(t,{entityType:'quality.quality_holds',entityId:row.hold_id,...meta(context),action:rejected?'quality.hold.rejected':'quality.hold.released',before:{status:'active'},
   after:{status:rejected?'rejected':'released',suspect_case:row.number,rejected_quantity:quantity}});
 }
 const affectedIds=async(t,id)=>(await query(`SELECT a.work_order_id::text AS id FROM quality.suspect_material_cases c CROSS JOIN LATERAL ${AFFECTED} a(work_order_id) WHERE c.id=CAST(:id AS bigint) ORDER BY a.work_order_id`,
  {id},t)).map(row=>row.id);
 const bump=(t,id,actorId,set='',values={})=>write(`UPDATE quality.suspect_material_cases SET ${set}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING version`,
  {id,actorId,...values},t);
 return Object.freeze({
  async list(raw) {
   const filter=listQuery(raw), where=[], values={limit:filter.limit+1,offset:filter.offset};
   if(filter.status!=='all'){where.push('c.status=:status');values.status=filter.status;}
   if(filter.q){where.push(`(c.number ILIKE :q ESCAPE '\\' OR l.gkk_number ILIKE :q ESCAPE '\\' OR l.lot_no ILIKE :q ESCAPE '\\' OR i.code ILIKE :q ESCAPE '\\' OR yr.number ILIKE :q ESCAPE '\\'
    OR yw.number ILIKE :q ESCAPE '\\' OR yl.part_no ILIKE :q ESCAPE '\\' OR COALESCE(lp.legal_name,yp.legal_name) ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY (c.status='open') DESC,c.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(presentCase),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  // Ayrıntı: malzemenin gittiği iş emirleri ve sevkiyatları (sevk edilmişler dahil), sevk engeli kararları, bildirimler.
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const item=presentCase(found(await get(t,value)));
    const orders=await query(`SELECT w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,ol.part_no,ol.description AS part_name,o.customer_po,cs.code AS customer_code,p.legal_name AS customer_name,
      COALESCE(CASE WHEN c.lot_id IS NOT NULL THEN (SELECT -sum(m.quantity) FROM stock.movements m WHERE m.lot_id=c.lot_id AND m.work_order_id=w.id AND m.kind IN ('issue','return'))
       ELSE (SELECT y.issued_quantity FROM stock.wip_lots y WHERE y.id=c.wip_lot_id AND y.work_order_id=w.id) END,
       (SELECT sum(q.quantity) FROM stock.finished_requests q WHERE q.work_order_id=w.id AND q.status='approved'))::text AS used_quantity,
      k.note AS clearance_note,k.created_at AS cleared_at,ku.full_name AS cleared_by,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id::text,'number',s.number,'status',s.status,'quantity',s.quantity::text,'coc_number',s.coc_number,'shipped_on',to_char(s.shipped_on,'YYYY-MM-DD')) ORDER BY s.id)
       FROM sales.shipments s WHERE s.work_order_id=w.id AND s.status NOT IN ('cancelled','rejected')),'[]'::jsonb) AS shipments
     FROM quality.suspect_material_cases c CROSS JOIN LATERAL ${AFFECTED} a(work_order_id) JOIN production.work_orders w ON w.id=a.work_order_id
      JOIN sales.order_lines ol ON ol.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers cs ON cs.id=o.customer_id JOIN accounting.parties p ON p.id=cs.party_id
      LEFT JOIN quality.suspect_material_clearances k ON k.case_id=c.id AND k.work_order_id=w.id LEFT JOIN system.users ku ON ku.id=k.created_by
     WHERE c.id=CAST(:id AS bigint) ORDER BY w.id`,{id:value},t);
    const notifications=await query(`SELECT x.id::text AS id,x.party_kind,x.party_name,x.notified_on::text AS notified_on,x.note,x.created_at,u.full_name AS created_by
     FROM quality.suspect_material_notifications x JOIN system.users u ON u.id=x.created_by WHERE x.case_id=CAST(:id AS bigint) ORDER BY x.notified_on,x.id`,{id:value},t);
    return {item:{...item,
     work_orders:orders.map(w=>({id:w.id,number:w.number,status:w.status,quantity:trimDecimal(w.quantity),part_no:w.part_no,part_name:w.part_name??null,customer_po:w.customer_po??null,
      customer:{code:w.customer_code,name:w.customer_name},used_quantity:trimDecimal(w.used_quantity),shipping_blocked:item.status!=='genuine'&&!w.cleared_at,
      clearance:w.cleared_at?{note:w.clearance_note,at:iso(w.cleared_at),by:w.cleared_by}:null,shipments:w.shipments.map(s=>({...s,quantity:trimDecimal(s.quantity)}))})),
     notifications:notifications.map(x=>({...x,created_at:iso(x.created_at)}))}};
   });
  },
  // Kayıt açılabilecek adaylar: her durumdaki parti (tamamı kullanılmış olsa da) ve "Parça siparişi" adımından gelen hazır parçalar; geçerli kaydı olanlar hariç.
  async options(raw={}) {
   onlyQuery(raw,['target_type','q']);
   if(!SUSPECT_TARGETS.includes(raw.target_type)) throw bad('INVALID_TARGET_TYPE');
   const q=searchText(raw.q), values={q:q?likePattern(q):null};
   const rows=await transaction(t=>raw.target_type==='stock_lot'
    ?query(`SELECT l.id::text AS id,concat_ws(' · ',l.gkk_number,'lot '||l.lot_no,i.code||' '||i.name) AS label,i.unit,
      (SELECT COALESCE(sum(m.quantity),0) FROM stock.movements m WHERE m.lot_id=l.id)::text AS remaining
      FROM stock.lots l JOIN stock.items i ON i.id=l.item_id WHERE NOT EXISTS (SELECT 1 FROM quality.suspect_material_cases c WHERE c.lot_id=l.id AND c.status<>'genuine')
       AND (CAST(:q AS text) IS NULL OR l.gkk_number ILIKE :q ESCAPE '\\' OR l.lot_no ILIKE :q ESCAPE '\\' OR l.heat_no ILIKE :q ESCAPE '\\' OR l.certificate_no ILIKE :q ESCAPE '\\'
        OR i.code ILIKE :q ESCAPE '\\' OR i.name ILIKE :q ESCAPE '\\') ORDER BY l.id DESC LIMIT 30`,values,t)
    :query(`SELECT y.id::text AS id,concat_ws(' · ',r.number,w.number,ol.part_no) AS label,NULL AS unit,(y.quantity-y.issued_quantity-y.rejected_quantity)::text AS remaining
      FROM stock.wip_lots y JOIN external.receipts r ON r.id=y.receipt_id JOIN production.work_order_operations op ON op.id=y.operation_id AND op.execution='purchase'
       JOIN production.work_orders w ON w.id=y.work_order_id JOIN sales.order_lines ol ON ol.id=w.order_line_id
      WHERE NOT EXISTS (SELECT 1 FROM quality.suspect_material_cases c WHERE c.wip_lot_id=y.id AND c.status<>'genuine')
       AND (CAST(:q AS text) IS NULL OR r.number ILIKE :q ESCAPE '\\' OR r.certificate_no ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR ol.part_no ILIKE :q ESCAPE '\\')
      ORDER BY y.id DESC LIMIT 30`,values,t));
   return {items:rows.map(r=>({id:r.id,label:r.label,remaining:trimDecimal(r.remaining),unit:r.unit??null}))};
  },
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'quality.suspect-material.create',parts:{body:input},conflicts},async t=>{
    const isLot=input.targetType==='stock_lot';
    // Kilit sırası sevk ve çıkışla aynı: önce iş emirleri (küçük kimlikten), sonra parti. Süren sevk biter ya da engeli görür.
    const orders=isLot?(await query(`SELECT m.work_order_id::text AS id FROM stock.movements m WHERE m.lot_id=CAST(:id AS bigint) AND m.kind IN ('issue','return') GROUP BY m.work_order_id
      HAVING sum(m.quantity)<0 ORDER BY m.work_order_id`,{id:input.targetId},t)).map(r=>r.id)
     :(await query('SELECT work_order_id::text AS id FROM stock.wip_lots WHERE id=CAST(:id AS bigint)',{id:input.targetId},t)).map(r=>r.id);
    for(const id of orders) await production.lockForShipment(t,id);
    let target, before=null;
    if(isLot) {
     [target]=await write(`SELECT id::text AS id,status,gkk_number FROM stock.lots WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:input.targetId},t);
     if(!target) throw new HttpError(422,'TARGET_NOT_FOUND');
     // Blokajlı parti blokajdan önce serbestti (K-121).
     before=target.status==='held'?'released':target.status;
    } else {
     target=await lockWip(t,input.targetId);
     if(!target) throw new HttpError(422,'TARGET_NOT_FOUND');
     if(target.execution!=='purchase') throw new HttpError(422,'NOT_PURCHASED_PART');
    }
    const [active]=await query(`SELECT id FROM quality.suspect_material_cases WHERE status<>'genuine' AND ${isLot?'lot_id':'wip_lot_id'}=CAST(:id AS bigint)`,{id:target.id},t);
    if(active) throw new HttpError(409,'SUSPECT_CASE_EXISTS');
    const number=await yearNumber(t,'quality.suspect-material',formatSuspectNumber,context.actor.id);
    // Reddedilmiş parti zaten kullanılamaz; rafta kalanı olmayan hazır parçada kilitlenecek adet yok.
    let hold=null;
    if(isLot && target.status!=='rejected') {
     hold=await holdTarget(t,context,{number,description:input.description,targetType:'stock_lot',lotId:target.id});
     if(target.status!=='held') await write(`UPDATE stock.lots SET status='held',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:target.id,actorId:context.actor.id},t);
    } else if(!isLot && units(target.remaining)>0n)
     hold=await holdTarget(t,context,{number,description:input.description,targetType:'wip_lot',wipLotId:target.id,workOrderId:orders[0],quantity:target.remaining});
    const [row]=await write(`INSERT INTO quality.suspect_material_cases(created_by,updated_by,number,target_type,lot_id,wip_lot_id,description,lot_status_before,hold_id,owns_hold)
     VALUES(:actorId,:actorId,:number,:targetType,CAST(:lotId AS bigint),CAST(:wipLotId AS bigint),:description,:before,CAST(:holdId AS bigint),:owns) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,targetType:input.targetType,lotId:isLot?target.id:null,wipLotId:isLot?null:target.id,description:input.description,before,holdId:hold?.id??null,owns:hold?.owns??false},t);
    const affected=await affectedIds(t,row.id);
    await audit(t,context,{action:'quality.suspect-material.opened',entityId:row.id,after:{number,target_type:input.targetType,gkk_number:target.gkk_number,description:input.description,
     hold_number:hold?.number??null,blocked_work_order_ids:affected}});
    return {status:201,body:{id:row.id,number,status:'open',version:0,blocked_count:affected.length}};
   });
  },
  // Karar. Gerçek: bu kaydın koyduğu blokaj kalkar, parti önceki durumuna döner. Sahte: parti reddedilir ve kalan hurdaya ayrılır (hazır parçada UYG + hurda kararı);
  // malzemenin gittiği iş emirleri clearWorkOrder ile kaldırılana kadar sevk edilemez. Tedarikçiye iade seçeneği yoktur.
  async decide(context,id,body) {
   const targetId=recordId(id), input=decideInput(body);
   return runCommand(transaction,context,{name:'quality.suspect-material.decide',parts:{id:targetId,body:input}},async t=>{
    const head=found(await get(t,targetId)), fake=input.decision==='counterfeit';
    // Kilit sırası: iş emri (hazır parça) → kayıt → blokaj → parti.
    const workOrder=head.wip_lot_id?await production.lockForShipment(t,head.wip_work_order_id):null;
    const row=await lockCase(t,targetId,input.version);
    if(row.status!=='open') throw new HttpError(409,'SUSPECT_CASE_DECIDED');
    if(row.hold_id) await write('SELECT id FROM quality.quality_holds WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:row.hold_id},t);
    const staff=fake?await qualityStaff(t,context):null;
    let scrapId=null, scrapNumber=null, report=null;
    if(row.lot_id) {
     const [lot]=await write(`SELECT id::text AS id,item_id::text AS item_id,status,gkk_number,lot_no FROM stock.lots WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:row.lot_id},t);
     if(!fake) {
      if(row.owns_hold) {
       await write(`UPDATE stock.lots SET status=:status,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:lot.id,status:row.lot_status_before,actorId:context.actor.id},t);
       await closeHold(t,context,row,{rejected:false,note:input.note});
      }
     } else {
      const [stock]=await query(`SELECT COALESCE((SELECT sum(m.quantity) FROM stock.movements m WHERE m.lot_id=CAST(:id AS bigint)),0)::text AS balance,
       (SELECT count(*) FROM stock.reservations r WHERE r.lot_id=CAST(:id AS bigint) AND r.status='active')::int AS reserved,
       (SELECT count(*) FROM stock.tool_loan_lines z JOIN stock.tool_loans g ON g.id=z.loan_id WHERE z.lot_id=CAST(:id AS bigint) AND g.status='issued')::int AS loaned`,{id:lot.id},t);
      if(stock.reserved) throw new HttpError(409,'LOT_RESERVED');
      if(stock.loaned) throw new HttpError(409,'LOT_ON_LOAN');
      // GKK kararı verilmemişse ret kararı bu kayıtla verilmiş olur (stock.lots_decided).
      await write(`UPDATE stock.lots SET status='rejected',decision_note=left(concat_ws(' · ',decision_note,:note),1000),decided_at=COALESCE(decided_at,now()),decided_by=COALESCE(decided_by,:actorId),
       decided_by_staff_id=COALESCE(decided_by_staff_id,CAST(:staffId AS bigint)),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
       {id:lot.id,note:`Sahte malzeme ${row.number}: ${input.note}`.slice(0,500),actorId:context.actor.id,staffId:staff.id},t);
      if(row.hold_id) await closeHold(t,context,row,{rejected:true,note:input.note});
      if(units(stock.balance)>0n) ({id:scrapId,number:scrapNumber}=await scrapLot(t,context,{lot,balance:stock.balance,quantity:trimDecimal(stock.balance),description:`Sahte malzeme ${row.number}: ${input.note}`.slice(0,2000)}));
     }
    } else {
     const wip=await lockWip(t,row.wip_lot_id), left=units(wip.remaining)>0n?wip.remaining:null;
     if(!fake) {if(row.owns_hold) await closeHold(t,context,row,{rejected:false,note:input.note});}
     else if(left!==null) {
      // Raftaki kalan: UYG açılır ve aynı işlemde hurda kararı verilir (başka karar seçilemez).
      const description=`Sahte malzeme ${row.number}: ${row.description} — Karar: ${input.note}`.slice(0,2000);
      report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:wip.operation_id,source:'quality_hold',quantity:left,description,staffId:staff.id},meta(context));
      await nonconformances.decide(t,report.id,{disposition:'scrap',note:`Sahte malzeme ${row.number}: ${input.note}`.slice(0,1000),deviationNo:null,staffId:staff.id},meta(context));
      await write(`UPDATE stock.wip_lots SET rejected_quantity=rejected_quantity+CAST(:quantity AS numeric),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
       {id:wip.id,quantity:left,actorId:context.actor.id},t);
      if(row.hold_id) await closeHold(t,context,row,{rejected:true,note:input.note,quantity:left,reportId:report.id});
      const [scrap]=await query('SELECT id::text AS id,number FROM quality.scrap_records WHERE nonconformance_id=CAST(:id AS bigint)',{id:report.id},t);
      scrapId=scrap.id;scrapNumber=scrap.number;
     }
    }
    const [{version}]=await bump(t,targetId,context.actor.id,`status=:status,decision_note=:note,decided_at=now(),decided_by=:actorId,scrap_record_id=CAST(:scrapId AS bigint),nonconformance_id=CAST(:reportId AS bigint),`,
     {status:input.decision,note:input.note,scrapId,reportId:report?.id??null});
    // Raftan düşen hazır parça beklemekten çıkar: adım yeniden değerlendirilir.
    if(report) await production.externalChanged(t,meta(context),workOrder.id);
    const blocked=fake?(await affectedIds(t,targetId)).length:0;
    await audit(t,context,{action:fake?'quality.suspect-material.counterfeit':'quality.suspect-material.genuine',entityId:targetId,before:{status:'open'},
     after:{number:row.number,status:input.decision,note:input.note,scrap_number:scrapNumber,nonconformance:report?.number??null,blocked_work_orders:blocked,decided_by_staff_id:staff?.id??null}});
    return {status:200,body:{id:targetId,number:row.number,status:input.decision,version,scrap_number:scrapNumber,nonconformance_number:report?.number??null,blocked_count:blocked}};
   });
  },
  // Sahte çıkan malzemenin gittiği iş emrinin sevk engeli: kalite gerekçeyle kaldırır (ör. sahte malzemeden yapılan parçalar ayrıldı). Geri alınmaz.
  async clearWorkOrder(context,id,body) {
   const targetId=recordId(id), input=clearInput(body);
   return runCommand(transaction,context,{name:'quality.suspect-material.clear-work-order',parts:{id:targetId,body:input},conflicts:{suspect_material_clearances_once:'ALREADY_CLEARED'}},async t=>{
    const row=await lockCase(t,targetId,input.version);
    if(row.status!=='counterfeit') throw new HttpError(409,'SUSPECT_CASE_NOT_COUNTERFEIT');
    if(!(await affectedIds(t,targetId)).includes(input.workOrderId)) throw new HttpError(422,'WORK_ORDER_NOT_AFFECTED');
    await write(`INSERT INTO quality.suspect_material_clearances(created_by,updated_by,case_id,work_order_id,note) VALUES(:actorId,:actorId,CAST(:id AS bigint),CAST(:workOrderId AS bigint),:note) RETURNING id`,
     {actorId:context.actor.id,id:targetId,workOrderId:input.workOrderId,note:input.note},t);
    const [{version}]=await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.suspect-material.work-order-cleared',entityId:targetId,reason:input.note,after:{number:row.number,work_order_id:input.workOrderId}});
    return {status:200,body:{id:targetId,status:row.status,version}};
   });
  },
  // Bildirim: kime, hangi gün haber verildi (elle; karardan önce ya da sonra). Silinmez.
  async notify(context,id,body) {
   const targetId=recordId(id), input=notifyInput(body);
   return runCommand(transaction,context,{name:'quality.suspect-material.notify',parts:{id:targetId,body:input}},async t=>{
    const row=await lockCase(t,targetId,input.version);
    const [{future}]=await query(`SELECT CAST(:on AS date)>(now() AT TIME ZONE 'Europe/Istanbul')::date AS future`,{on:input.notifiedOn},t);
    if(future) throw new HttpError(422,'NOTIFIED_IN_FUTURE');
    await write(`INSERT INTO quality.suspect_material_notifications(created_by,updated_by,case_id,party_kind,party_name,notified_on,note)
     VALUES(:actorId,:actorId,CAST(:id AS bigint),:partyKind,:partyName,CAST(:notifiedOn AS date),:note) RETURNING id`,
     {actorId:context.actor.id,id:targetId,partyKind:input.partyKind,partyName:input.partyName,notifiedOn:input.notifiedOn,note:input.note},t);
    const [{version}]=await bump(t,targetId,context.actor.id);
    await audit(t,context,{action:'quality.suspect-material.notified',entityId:targetId,after:{number:row.number,party_kind:input.partyKind,party_name:input.partyName,notified_on:input.notifiedOn}});
    return {status:201,body:{id:targetId,status:row.status,version}};
   });
  },
 });
}

// sales modülü için sevkiyat kapısı (kalite onayı ve sevk; çağıranın transaction'ında, iş emri kilidi altında): iş emrine şüpheli ya da sahte çıkmış
// (engeli kaldırılmamış) malzeme gittiyse 409 SUSPECT_MATERIAL.
export function createSuspectMaterialGate(db) {
 return Object.freeze({
  async assertShippable(transaction,workOrderId) {
   requireTransaction(transaction);
   const rows=await db.query(`SELECT c.number FROM quality.suspect_material_cases c WHERE c.status<>'genuine' AND CAST(:id AS bigint) IN ${AFFECTED} AND ${NOT_CLEARED('CAST(:id AS bigint)')} LIMIT 1`,
    {replacements:{id:workOrderId},transaction,type:QueryTypes.SELECT});
   if(rows.length) throw new HttpError(409,'SUSPECT_MATERIAL');
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / şüpheli malzeme (K-128). Kilit quality_holds ve stock.lots.status='held' ile (K-121; blokaj ekranından karar verilemez: HOLD_IN_SUSPECT_CASE).
 * Hurda quality/scrap.js scrapLot ve UYG hurda kararıyla (K-125); hurda alanı ve imha Hurda ekranında sürer. Sevkiyat kapısı sales/shipments.js'te.
 */
