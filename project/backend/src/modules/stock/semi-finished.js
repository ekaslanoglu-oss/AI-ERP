// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim ve kesin ondalık yardımcıları (NUMERIC(18,4) metin ↔ 1/10000 birim BigInt).
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Adet ve tarih doğrulayıcıları (depo çekirdeğiyle aynı).
import { quantityValue,dateValue } from './stock.js';
// Teslim alan personel + PIN (K-103).
import { receiverInput,verifyReceiver } from './receiver.js';
// Yarı mamul durumları: depo girişi bekliyor (GKK kabul etti, rafa alınmadı), rafta (kalanı var), verildi (tamamı üretime verildi).
export const SEMI_FINISHED_STATUSES=Object.freeze(['awaiting','stored','issued']);
// --- Girdi doğrulayıcıları ---
export function storeInput(body) {
 plainBody(body,['location_id','stored_on','notes']);
 return {locationId:bodyId(body.location_id,'INVALID_LOCATION'),storedOn:dateValue(body.stored_on,'INVALID_DATE'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
// Üretime verme: teslim alan personel listeden seçilir ve kendi PIN'iyle onaylar (K-103).
export function semiIssueInput(body) {
 plainBody(body,['version','quantity','issued_on','received_by_staff_id','pin','notes']);
 return {version:versionValue(body.version),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),issuedOn:dateValue(body.issued_on,'INVALID_DATE'),
  ...receiverInput(body),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
// --- Sorgu parçaları ---
// Kaynak GKK kaydıdır (kabul adedi > 0); yarı mamul lotu depo girişiyle açılır. Sonraki adım: dış proses adımından sonraki ilk miktarlı ana adım (gösterim için).
// Kalite blokajı reddi (K-121): reddedilen adet (rejected_quantity) raftan düşer; verilen + reddedilen = adet ise lot biter.
const STATUS=`CASE WHEN y.id IS NULL THEN 'awaiting' WHEN y.issued_quantity+y.rejected_quantity<y.quantity THEN 'stored' ELSE 'issued' END`;
const COLUMNS=`r.id::text AS receipt_id,r.number AS gkk_number,r.accepted_quantity::text AS accepted_quantity,to_char(r.received_on,'YYYY-MM-DD') AS received_on,r.decided_at,
 r.certificate_no,d.number AS dispatch_number,s.code AS supplier_code,sp.legal_name AS supplier_name,
 w.id::text AS work_order_id,w.number AS work_order_number,w.status AS work_order_status,w.is_urgent,l.part_no,l.description AS part_name,l.lot_no,
 op.id::text AS operation_id,op.step_no,op.execution,COALESCE(ot.name,pt.name) AS operation_name,op.process_standard,
 (SELECT jsonb_build_object('step_no',n.step_no,'name',COALESCE(nt.name,npt.name),'status',n.status) FROM production.work_order_operations n
  LEFT JOIN production.operation_types nt ON nt.id=n.operation_type_id LEFT JOIN external.process_types npt ON npt.id=n.process_type_id
  WHERE n.work_order_id=op.work_order_id AND n.step_no>op.step_no AND NOT n.skipped
   AND COALESCE(nt.code,'') NOT IN ('raw_material_order','part_order','subcontract_order','first_article_production','first_article_inspection')
  ORDER BY n.step_no LIMIT 1) AS next_step,
 ${STATUS} AS status,y.id::text AS id,y.version,y.quantity::text AS quantity,y.issued_quantity::text AS issued_quantity,y.rejected_quantity::text AS rejected_quantity,y.location_id::text AS location_id,
 (SELECT jsonb_build_object('id',h.id::text,'number',h.number,'reason',h.reason) FROM quality.quality_holds h WHERE h.wip_lot_id=y.id AND h.status='active') AS hold,lc.code AS location_code,
 to_char(y.stored_on,'YYYY-MM-DD') AS stored_on,y.notes,y.legacy,su.full_name AS stored_by_name,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id::text,'quantity',x.quantity::text,'issued_on',to_char(x.issued_on,'YYYY-MM-DD'),'received_by',x.received_by,
  'notes',x.notes,'created_by',xu.full_name) ORDER BY x.id) FROM stock.wip_issues x LEFT JOIN system.users xu ON xu.id=x.created_by WHERE x.wip_lot_id=y.id),'[]'::jsonb) AS issues`;
const FROM=`external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id JOIN purchasing.suppliers s ON s.id=d.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 JOIN production.work_orders w ON w.id=d.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id JOIN production.work_order_operations op ON op.id=d.operation_id
 LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
 LEFT JOIN stock.wip_lots y ON y.receipt_id=r.id LEFT JOIN stock.locations lc ON lc.id=y.location_id LEFT JOIN system.users su ON su.id=y.created_by`;
const BASE=`r.status='decided' AND r.accepted_quantity>0`;
const n=value=>trimDecimal(value);
export const presentSemiFinished=row=>{
 const quantity=row.id?units(row.quantity):units(row.accepted_quantity), issued=row.id?units(row.issued_quantity):0n, rejected=row.id?units(row.rejected_quantity):0n;
 return {id:row.id??null,status:row.status,version:row.version??null,legacy:row.legacy===true,
  receipt:{id:row.receipt_id,gkk_number:row.gkk_number,accepted_quantity:n(row.accepted_quantity),received_on:row.received_on,decided_at:iso(row.decided_at),certificate_no:row.certificate_no??null},
  dispatch:{number:row.dispatch_number},supplier:{code:row.supplier_code,name:row.supplier_name},
  work_order:{id:row.work_order_id,number:row.work_order_number,status:row.work_order_status,is_urgent:row.is_urgent===true,part_no:row.part_no,part_name:row.part_name??null,lot_no:row.lot_no??null},
  operation:{id:row.operation_id,step_no:row.step_no,name:row.operation_name??null,execution:row.execution,process_standard:row.process_standard??null},
  next_step:row.next_step??null,
  quantity:unitsText(quantity),issued_quantity:unitsText(issued),rejected_quantity:unitsText(rejected),remaining:unitsText(quantity-issued-rejected),
  // Etkin kalite blokajı (K-121): varken üretime verilemez.
  hold:row.hold??null,
  location:row.location_id?{id:row.location_id,code:row.location_code}:null,stored_on:row.stored_on??null,stored_by:row.stored_by_name??null,notes:row.notes??null,
  issues:(row.issues??[]).map(x=>({...x,quantity:n(x.quantity),received_by:x.received_by??null,notes:x.notes??null,created_by:x.created_by??null}))};
};
// Yarı mamul depo (K-078, K-088). production: iş emri kilidi, dış proses adımının sonraki adımı ve adımların yeniden değerlendirilmesi.
export function createSemiFinished(db,{production,pins}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'stock.wip_lots',...entry,actorId:context.actor.id,requestId:context.requestId});
 const byReceipt=async(t,receiptId)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE r.id=CAST(:id AS bigint) AND ${BASE}`,{id:receiptId},t))[0]??null;
 // Kilit sırası atölye, sevkiyat ve dış prosesle aynı: önce iş emri, sonra yarı mamul lotu.
 const lockWorkOrder=async(t,id)=>{const workOrder=await production.lockWorkOrder(t,id);if(!workOrder) throw new HttpError(404,'NOT_FOUND');return workOrder;};
 return Object.freeze({
  // Liste: açık (depo girişi bekleyen + rafta; varsayılan), tek durum veya hepsi. Eski (köprü öncesi) kayıtlar yalnız "hepsi"nde görünür.
  async list(rawQuery) {
   onlyQuery(rawQuery,['status','q','work_order_id','limit','offset']);
   const status=rawQuery.status??'open';
   if(![...SEMI_FINISHED_STATUSES,'open','all'].includes(status)) throw bad('INVALID_FILTER');
   const q=searchText(rawQuery.q), page=paging(rawQuery), where=[BASE], values={limit:page.limit+1,offset:page.offset};
   if(status==='open') where.push(`${STATUS} IN ('awaiting','stored')`);
   else if(status!=='all'){where.push(`${STATUS}=:status`);values.status=status;}
   if(rawQuery.work_order_id){where.push('w.id=CAST(:workOrderId AS bigint)');values.workOrderId=bodyId(rawQuery.work_order_id,'INVALID_FILTER');}
   if(q){where.push(`(r.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR d.number ILIKE :q ESCAPE '\\' OR s.code ILIKE :q ESCAPE '\\' OR lc.code ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE ${where.join(' AND ')}
    ORDER BY (${STATUS}='awaiting') DESC,w.is_urgent DESC,r.decided_at ${status==='open'?'ASC':'DESC'},r.id LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(presentSemiFinished),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  // Depo girişi: GKK'nın kabul ettiği adedin tamamı rafa alınır (raf ve tarih zorunlu). Sonraki adıma henüz geçmez.
  async store(context,receiptId,body) {
   const targetId=recordId(receiptId), input=storeInput(body);
   return runCommand(transaction,context,{name:'stock.semi-finished.store',parts:{id:targetId,body:input},conflicts:{wip_lots_receipt_unique:'ALREADY_STORED'}},async t=>{
    const head=await byReceipt(t,targetId);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await lockWorkOrder(t,head.work_order_id);
    if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    const row=await byReceipt(t,targetId);
    if(row.id) throw new HttpError(409,'ALREADY_STORED');
    if(input.storedOn<row.received_on) throw new HttpError(422,'INVALID_DATE');
    const [location]=await query('SELECT code FROM stock.locations WHERE id=CAST(:id AS bigint) AND active',{id:input.locationId},t);
    if(!location) throw new HttpError(422,'INVALID_LOCATION');
    const [lot]=await write(`INSERT INTO stock.wip_lots(created_by,updated_by,receipt_id,work_order_id,operation_id,quantity,location_id,stored_on,notes)
     VALUES(:actorId,:actorId,CAST(:receiptId AS bigint),CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),CAST(:quantity AS numeric),CAST(:locationId AS bigint),
     CAST(:storedOn AS date),:notes) RETURNING id::text AS id`,{actorId:context.actor.id,receiptId:targetId,workOrderId:row.work_order_id,operationId:row.operation_id,
     quantity:row.accepted_quantity,...input},t);
    await audit(t,context,{action:'stock.semi-finished.stored',entityId:lot.id,after:{gkk_number:row.gkk_number,work_order:workOrder.number,step_no:row.step_no,
     quantity:n(row.accepted_quantity),location:location.code,stored_on:input.storedOn}});
    return {status:201,body:{item:presentSemiFinished(await byReceipt(t,targetId))}};
   });
  },
  // Üretime ver: raftaki kalandan parça parça. Verilen adet dış proses adımından sonraki adımın kullanılabilir adedi olur; sonraki adım yoksa
  // (iş emrinin son adımı) sevk edilebilir adede eklenir. Sonraki adım bitmişse verilemez. Adımlar ve iş emri aynı transaction'da yeniden değerlendirilir.
  async issue(context,id,body) {
   const targetId=recordId(id), {pin:_pin,...input}=semiIssueInput(body);
   const receiver=await verifyReceiver(pins,context,{receivedByStaffId:input.receivedByStaffId,pin:_pin});
   return runCommand(transaction,context,{name:'stock.semi-finished.issue',parts:{id:targetId,body:input}},async t=>{
    const [head]=await query('SELECT work_order_id::text AS work_order_id FROM stock.wip_lots WHERE id=CAST(:id AS bigint)',{id:targetId},t);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await lockWorkOrder(t,head.work_order_id);
    const [locked]=await write(`SELECT receipt_id::text AS receipt_id FROM stock.wip_lots WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:targetId},t);
    const row=found(await byReceipt(t,locked.receipt_id));
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.legacy) throw new HttpError(409,'SEMI_FINISHED_LEGACY');
    if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    if(row.hold) throw new HttpError(409,'QUALITY_HOLD');
    const remaining=units(row.quantity)-units(row.issued_quantity)-units(row.rejected_quantity);
    if(units(input.quantity)>remaining) throw new HttpError(409,'QUANTITY_EXCEEDS_STOCK');
    if(input.issuedOn<row.stored_on) throw new HttpError(422,'INVALID_DATE');
    const target=await production.semiFinishedTarget(t,workOrder,row.operation_id);
    if(!target) throw new HttpError(409,'INVALID_OPERATION');
    if(target.next?.status==='completed') throw new HttpError(409,'NEXT_STEP_COMPLETED');
    await write(`INSERT INTO stock.wip_issues(created_by,wip_lot_id,work_order_id,quantity,issued_on,received_by,received_by_staff_id,notes) VALUES(:actorId,CAST(:id AS bigint),CAST(:workOrderId AS bigint),
     CAST(:quantity AS numeric),CAST(:issuedOn AS date),:receivedBy,CAST(:receivedByStaffId AS bigint),:notes) RETURNING id`,
     {actorId:context.actor.id,id:targetId,workOrderId:workOrder.id,...input,receivedBy:receiver.full_name,receivedByStaffId:receiver.id},t);
    await write(`UPDATE stock.wip_lots SET issued_quantity=issued_quantity+CAST(:quantity AS numeric),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,quantity:input.quantity,actorId:context.actor.id},t);
    const after=remaining-units(input.quantity);
    await audit(t,context,{action:'stock.semi-finished.issued',entityId:targetId,before:{remaining:unitsText(remaining)},after:{gkk_number:row.gkk_number,work_order:workOrder.number,
     quantity:input.quantity,remaining:unitsText(after),issued_on:input.issuedOn,received_by:receiver.full_name,received_by_staff_id:receiver.id,next_step_no:target.next?.step_no??null}});
    await production.externalChanged(t,{actorId:context.actor.id,requestId:context.requestId},workOrder.id);
    return {status:200,body:{item:presentSemiFinished(await byReceipt(t,locked.receipt_id))}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / yarı mamul depo (K-078, K-088). Tablolar stock.wip_lots ve stock.wip_issues (salt ekleme).
 * Akış: dış proses / fason dönüşü → GKK kararı (external modülü) → depo girişi (raf, tarih; GKK'nın kabul ettiği adedin tamamı) → üretime ver
 * (parça parça) → sonraki adım yalnız verilen adedi kullanır. Depoda bekleyen parça varken sonraki adım kapanmaz ve iş emri tamamlanmaz (production).
 * Köprüden önce GKK kabulü verilmiş dönüşler migration'da tamamı verilmiş eski kayıt (legacy) olarak yazıldı.
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir; kilit sırası önce iş emri, sonra yarı mamul lotu.
 */
