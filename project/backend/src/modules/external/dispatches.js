// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Ortak biçim ve kesin ondalık yardımcıları (NUMERIC(18,4) metin ↔ 1/10000 birim BigInt).
import { iso,units,unitsText,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Sipariş kaleminde sertifika bekleniyor mu (K-144).
import { certificateExpectedSql } from '../purchasing/index.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// DP-YYYY-NNNN (gönderim) ve GKK-YYYY-NNNN (dönüş / girdi kontrol kaydı; depo mal kabulüyle ortak sayaç 'quality.gkk').
export const formatDispatchNumber=(year,value)=>`DP-${year}-${String(value).padStart(4,'0')}`;
export const formatReceiptNumber=(year,value)=>`GKK-${year}-${String(value).padStart(4,'0')}`;
export const DISPATCH_STATUSES=Object.freeze(['open','closed','cancelled']);
// Bugün (Türkiye saati, YYYY-MM-DD).
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
// --- Girdi doğrulayıcıları ---
// Adet: en çok 4 ondalık, metin (NUMERIC kesinliği korunur).
export function quantityValue(value,code,{positive=true}={}) {
 if(typeof value!=='string' || !/^[0-9]{1,14}(\.[0-9]{1,4})?$/.test(value.trim())) throw bad(code);
 const [whole,fraction='']=value.trim().split('.'), normalized=String(BigInt(whole))+(fraction?'.'+fraction:'');
 if(positive && !/[1-9]/.test(normalized)) throw bad(code);
 return normalized;
}
export function dateValue(value,code) {
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad(code);
 const [year,month,day]=value.split('-').map(Number), date=new Date(Date.UTC(year,month-1,day));
 if(year<2000 || year>2999 || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw bad(code);
 return value;
}
const reasonValue=value=>{if(value===undefined||value===null||(typeof value==='string'&&!value.trim())) throw bad('REASON_REQUIRED');return requiredText(value,1000,'INVALID_REASON');};
export function dispatchListQuery(query={}) {
 onlyQuery(query,['q','status','overdue','work_order_id','limit','offset']);
 if(query.status!==undefined && ![...DISPATCH_STATUSES,'all'].includes(query.status)) throw bad('INVALID_FILTER');
 if(query.overdue!==undefined && !['true','false'].includes(query.overdue)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',overdue:query.overdue==='true',
  workOrderId:query.work_order_id===undefined?null:bodyId(query.work_order_id,'INVALID_FILTER'),...paging(query)};
}
export function receiptListQuery(query={}) {
 onlyQuery(query,['q','status','limit','offset']);
 if(query.status!==undefined && !['pending','decided','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'pending',...paging(query)};
}
// Gönderim (K-076): adım, tedarikçi, adet (parça parça olabilir), gidiş tarihi, firmanın verdiği beklenen dönüş tarihi (elle, isteğe bağlı), irsaliye no.
// Satın alma siparişi kalemi (K-111, isteğe bağlı): bağlanırsa tedarikçi ve adım kalemle aynı olmalı, malzeme kaynağı kalemden gelir. Siparişsiz gönderimde
// fason adımı için malzeme kaynağı seçilebilir ('supplier': malzeme tedarikçide, fiziksel gönderim yok; yalnız gelen parça beklenir).
export function dispatchCreateInput(body) {
 plainBody(body,['operation_id','supplier_id','quantity','sent_on','expected_return_on','waybill_no','notes','purchase_order_line_id','material_from']);
 const lineId=body.purchase_order_line_id===undefined||body.purchase_order_line_id===null||body.purchase_order_line_id===''?null:bodyId(body.purchase_order_line_id,'INVALID_PURCHASE_ORDER_LINE');
 const materialFrom=body.material_from===undefined||body.material_from===null||body.material_from===''?null:body.material_from;
 if(materialFrom!==null && !['ours','supplier'].includes(materialFrom)) throw bad('INVALID_MATERIAL_SOURCE');
 if(materialFrom!==null && lineId) throw bad('MATERIAL_SOURCE_FROM_ORDER');
 const input={operationId:bodyId(body.operation_id,'INVALID_OPERATION'),supplierId:bodyId(body.supplier_id,'INVALID_SUPPLIER'),
  quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),sentOn:dateValue(body.sent_on,'INVALID_DATE'),expectedReturnOn:body.expected_return_on===undefined||body.expected_return_on===null||body.expected_return_on===''?null:dateValue(body.expected_return_on,'INVALID_RETURN_DATE'),
  waybillNo:optionalText(body.waybill_no,50,'INVALID_WAYBILL'),notes:optionalText(body.notes,1000,'INVALID_NOTES'),purchaseOrderLineId:lineId,materialFrom};
 if(input.expectedReturnOn!==null && input.expectedReturnOn<input.sentOn) throw bad('INVALID_RETURN_DATE');
 return input;
}
export function lossInput(body) {
 plainBody(body,['version','quantity','reason']);
 return {version:versionValue(body.version),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),reason:reasonValue(body.reason)};
}
// Kayıp yalnız kilitli gönderimin o andaki tam bakiyesi olabilir.
export function lossBalance(row,input) {
 if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
 if(row.status!=='open') throw new HttpError(409,'DISPATCH_STATUS_INVALID');
 const balance=units(row.quantity)-units(row.received_quantity);
 if(balance<=0n||balance!==units(input.quantity)) throw new HttpError(409,'LOSS_BALANCE_CHANGED');
 return unitsText(balance);
}
export function cancelInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:reasonValue(body.reason)};
}
// Dönüş: gelen adet (kalan dönmemiş adedi aşamaz), dönüş tarihi, dönüş irsaliyesi, tedarikçi sertifika no.
export function receiveInput(body) {
 plainBody(body,['version','quantity','received_on','waybill_no','certificate_no','notes']);
 return {version:versionValue(body.version),quantity:quantityValue(body.quantity,'INVALID_QUANTITY'),receivedOn:dateValue(body.received_on,'INVALID_DATE'),
  waybillNo:optionalText(body.waybill_no,50,'INVALID_WAYBILL'),certificateNo:optionalText(body.certificate_no,100,'INVALID_CERTIFICATE'),notes:optionalText(body.notes,1000,'INVALID_NOTES')};
}
// GKK kararı (K-077): kabul + ret = gelen adet; ret gerekçesiz kaydedilmez (UYG açıklaması olur).
export function decideInput(body) {
 plainBody(body,['version','accepted_quantity','rejected_quantity','note']);
 const input={version:versionValue(body.version),accepted:quantityValue(body.accepted_quantity,'INVALID_QUANTITY',{positive:false}),
  rejected:quantityValue(body.rejected_quantity,'INVALID_QUANTITY',{positive:false}),note:optionalText(body.note,1000,'INVALID_NOTES')};
 if(units(input.rejected)>0n && !input.note) throw bad('REASON_REQUIRED');
 return input;
}
// --- Sorgu parçaları ---
const RECEIVED=`(SELECT COALESCE(sum(r.quantity),0) FROM external.receipts r WHERE r.dispatch_id=d.id)`;
const COLUMNS=`d.id::text AS id,d.number,d.status,d.quantity::text AS quantity,${RECEIVED}::text AS received_quantity,to_char(d.sent_on,'YYYY-MM-DD') AS sent_on,
 to_char(d.expected_return_on,'YYYY-MM-DD') AS expected_return_on,d.waybill_no,d.notes,d.version,d.created_at,cu.full_name AS created_by_name,d.closed_at,d.lost_quantity::text AS lost_quantity,d.loss_reason,lu.full_name AS loss_by_name,d.cancelled_at,d.cancel_reason,
 d.supplier_id::text AS supplier_id,s.code AS supplier_code,sp.legal_name AS supplier_name,d.material_from,
 d.purchase_order_line_id::text AS purchase_order_line_id,pl.line_no AS purchase_order_line_no,po.id::text AS purchase_order_id,po.number AS purchase_order_number,
 COALESCE(${certificateExpectedSql('pl')},false) AS certificate_expected,
 d.work_order_id::text AS work_order_id,w.number AS work_order_number,w.quantity::text AS work_order_quantity,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,l.material_grade,
 (SELECT p.notes FROM sales.order_line_processes p WHERE p.order_line_id=w.order_line_id AND p.process_type_id=op.process_type_id ORDER BY p.sort_order LIMIT 1) AS process_notes,
 c.code AS customer_code,d.operation_id::text AS operation_id,op.step_no,op.execution,op.process_standard,COALESCE(ot.name,pt.name) AS operation_name,op.description AS operation_description,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id::text,'number',r.number,'status',r.status,'quantity',r.quantity::text,'received_on',to_char(r.received_on,'YYYY-MM-DD'),
  'accepted_quantity',r.accepted_quantity::text,'rejected_quantity',r.rejected_quantity::text,'certificate_no',r.certificate_no,'waybill_no',r.waybill_no) ORDER BY r.id)
  FROM external.receipts r WHERE r.dispatch_id=d.id),'[]'::jsonb) AS receipts`;
const FROM=`external.dispatches d JOIN purchasing.suppliers s ON s.id=d.supplier_id JOIN accounting.parties sp ON sp.id=s.party_id
 JOIN production.work_orders w ON w.id=d.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
 JOIN production.work_order_operations op ON op.id=d.operation_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN system.users cu ON cu.id=d.created_by LEFT JOIN system.users lu ON lu.id=d.loss_by
 LEFT JOIN purchasing.order_lines pl ON pl.id=d.purchase_order_line_id LEFT JOIN purchasing.orders po ON po.id=pl.order_id`;
const stepName=row=>[row.operation_name,row.operation_description].filter(Boolean).join(' / ');
export const presentDispatch=(row,today=todayIso())=>{
 const lost=units(row.lost_quantity??'0');
 const outstanding=units(row.quantity)-units(row.received_quantity)-lost;
 return {id:row.id,number:row.number,status:row.status,quantity:trimDecimal(row.quantity),received_quantity:trimDecimal(row.received_quantity),outstanding_quantity:unitsText(outstanding),
  sent_on:row.sent_on,expected_return_on:row.expected_return_on,overdue:row.status==='open'&&outstanding>0n&&row.expected_return_on!==null&&row.expected_return_on<today,
  waybill_no:row.waybill_no??null,notes:row.notes??null,version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
  closed_at:iso(row.closed_at),lost_quantity:unitsText(lost),loss_reason:row.loss_reason??null,loss_by_name:row.loss_by_name??null,cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
  supplier:{id:row.supplier_id,code:row.supplier_code,name:row.supplier_name},material_from:row.material_from??'ours',
  purchase_order:row.purchase_order_line_id?{id:row.purchase_order_id,number:row.purchase_order_number,line_id:row.purchase_order_line_id,line_no:row.purchase_order_line_no}:null,certificate_expected:row.certificate_expected===true,
  work_order:{id:row.work_order_id,number:row.work_order_number,quantity:row.work_order_quantity,part_no:row.part_no,part_name:row.part_name??null,
   drawing_revision:row.drawing_revision??null,lot_no:row.lot_no??null,material_grade:row.material_grade??null,customer_code:row.customer_code},
  // FM-036 formu: malzeme ve siparişte bu dış proses için yazılan not (K-076).
  operation:{id:row.operation_id,step_no:row.step_no,name:stepName(row),execution:row.execution,process_standard:row.process_standard??null,process_notes:row.process_notes??null},
  receipts:(row.receipts??[]).map(item=>({...item,quantity:trimDecimal(item.quantity),accepted_quantity:trimDecimal(item.accepted_quantity),rejected_quantity:trimDecimal(item.rejected_quantity)}))};
};
const RECEIPT_COLUMNS=`r.id::text AS receipt_id,r.number AS receipt_number,r.status AS receipt_status,r.quantity::text AS receipt_quantity,to_char(r.received_on,'YYYY-MM-DD') AS received_on,r.waybill_no AS receipt_waybill_no,r.certificate_no,
 r.notes AS receipt_notes,r.accepted_quantity::text AS accepted_quantity,r.rejected_quantity::text AS rejected_quantity,r.decision_note,r.decided_at,du.full_name AS decided_by_name,
 ds.full_name AS decided_by_staff_name,r.nonconformance_id::text AS nonconformance_id,n.number AS nonconformance_number,r.version AS receipt_version,r.created_at AS receipt_created_at,
 ru.full_name AS received_by_name,${COLUMNS}`;
const RECEIPT_FROM=`external.receipts r JOIN ${FROM} ON d.id=r.dispatch_id LEFT JOIN system.users du ON du.id=r.decided_by LEFT JOIN system.staff ds ON ds.id=r.decided_by_staff_id
 LEFT JOIN quality.nonconformances n ON n.id=r.nonconformance_id LEFT JOIN system.users ru ON ru.id=r.created_by`;
export const presentReceipt=row=>({id:row.receipt_id,number:row.receipt_number,status:row.receipt_status,quantity:trimDecimal(row.receipt_quantity),received_on:row.received_on,waybill_no:row.receipt_waybill_no??null,
 certificate_no:row.certificate_no??null,notes:row.receipt_notes??null,received_by:row.received_by_name??null,created_at:iso(row.receipt_created_at),version:row.receipt_version,
 decision:row.receipt_status==='decided'?{accepted_quantity:trimDecimal(row.accepted_quantity),rejected_quantity:trimDecimal(row.rejected_quantity),note:row.decision_note??null,decided_at:iso(row.decided_at),
  decided_by:row.decided_by_staff_name??row.decided_by_name??null,nonconformance:row.nonconformance_id?{id:row.nonconformance_id,number:row.nonconformance_number}:null}:null,
 dispatch:(({receipts:_r,...rest})=>rest)(presentDispatch(row))});
// Dış proses servisi. production: adım akışı, iş emri kilidi, adımın ilerletilmesi (production public index); suppliers: tedarikçi okuyucusu (purchasing);
// nonconformances: UYG açma (quality); staffAccounts: hesaba bağlı personel (users).
export function createDispatches(db,{production,suppliers,purchaseOrders,nonconformances,staffAccounts}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'external.dispatches',...entry,actorId:context.actor.id,requestId:context.requestId});
 const meta=context=>({actorId:context.actor.id,requestId:context.requestId});
 const year=async t=>(await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t))[0].year;
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM external.dispatches WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE d.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 async function getReceipt(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM external.receipts WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${RECEIPT_COLUMNS} FROM ${RECEIPT_FROM} WHERE r.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // Kilit sırası atölye ve sevkiyat komutlarıyla aynı: önce iş emri, sonra gönderim / dönüş.
 const workOrderOf=async(t,sql,id)=>{const [row]=await query(sql,{id},t);if(!row) throw new HttpError(404,'NOT_FOUND');return production.lockForExternal(t,row.work_order_id);};
 const reply=async(t,id,status=200)=>({status,body:{item:presentDispatch(found(await get(id,t)))}});
 return Object.freeze({
  // Gönderimler: açık (dönüşü beklenen), kapanmış (hepsi döndü), iptal veya hepsi; gecikenler (beklenen dönüş tarihi geçmiş, dönmemiş adet var).
  async list(rawQuery) {
   const filter=dispatchListQuery(rawQuery), today=todayIso(), where=[], values={limit:filter.limit+1,offset:filter.offset,today};
   if(filter.status!=='all'){where.push('d.status=:status');values.status=filter.status;}
   if(filter.overdue) where.push(`d.status='open' AND d.expected_return_on<CAST(:today AS date) AND d.quantity>${RECEIVED}`);
   if(filter.workOrderId){where.push('d.work_order_id=CAST(:workOrderId AS bigint)');values.workOrderId=filter.workOrderId;}
   if(filter.q){where.push(`(d.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR s.code ILIKE :q ESCAPE '\\' OR sp.legal_name ILIKE :q ESCAPE '\\' OR d.waybill_no ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY ${filter.status==='open'?'d.expected_return_on,d.id':'d.id DESC'} LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(row=>presentDispatch(row,today)),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  // Gönderilecekler: üretimdeki iş emirlerinin ofisten yürüyen dış proses / fason adımları (kalan gönderilebilir adet > 0 veya yoldaki parti var).
  async ready(filter={}) {
   onlyQuery(filter,['offset']);
   const {offset}=paging(filter);
   return transaction(async t=>{
    const rows=await query(`SELECT w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,w.is_urgent,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,
     to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,c.code AS customer_code
     FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
     WHERE w.status='released' AND EXISTS (SELECT 1 FROM production.work_order_operations x WHERE x.work_order_id=w.id AND x.status<>'completed'
      AND (x.execution IN ('external_process','subcontract') OR x.operation_type_id IN (SELECT id FROM production.operation_types WHERE code='part_order')) )
     ORDER BY w.is_urgent DESC,COALESCE(l.due_date,o.due_date) NULLS LAST,w.id LIMIT 201 OFFSET :offset`,{offset},t);
    // Uygunluk filtresinden önce taranan aday sayısına göre ilerle.
    const next_offset=rows.length>200?offset+200:null;
    if(next_offset!==null) rows.pop();
    const items=[];
    const stepsByOrder=await production.externalStepsForOrders(t,rows);
    for(const workOrder of rows) {
     const steps=(stepsByOrder.get(workOrder.id)??[]).filter(step=>step.status!=='completed'&&(step.remaining>0n||step.open>0n));
     for(const step of steps) {
      const orderLines=await purchaseOrders.openLinesForOperation(t,step.id);
      // Hazır parça adımı yalnız satın alma siparişi verilmişse veya gelen parça kaydı açılmışsa listelenir (K-111).
      if(step.execution==='part' && !orderLines.length && step.sent<=0n) continue;
      items.push({work_order:{id:workOrder.id,number:workOrder.number,quantity:workOrder.quantity,is_urgent:workOrder.is_urgent,part_no:workOrder.part_no,
      part_name:workOrder.part_name??null,drawing_revision:workOrder.drawing_revision??null,lot_no:workOrder.lot_no??null,due_date:workOrder.due_date??null,customer_code:workOrder.customer_code},
      operation:{id:step.id,step_no:step.step_no,name:step.name,execution:step.execution,status:step.status,process_type_id:step.process_type_id,process_standard:step.process_standard,
       blocked:step.blocked,available:unitsText(step.available),remaining:unitsText(step.remaining<0n?0n:step.remaining),sent:unitsText(step.sent),open:unitsText(step.open),
       accepted:unitsText(step.accepted),rejected:unitsText(step.rejected)},
      // Bu adıma bağlanabilecek gönderilmiş satın alma siparişi kalemleri (K-111).
      purchase_order_lines:orderLines});
     }
    }
    return {next_offset,items};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>({item:presentDispatch(found(await get(value,t)))}));
  },
  // Gönder (K-075, K-076): onaylı ve yapabilen tedarikçiye, adımın kalan gönderilebilir adedi kadar (parça parça). Adım ilk gönderimde başlar.
  async create(context,body) {
   const input=dispatchCreateInput(body);
   return runCommand(transaction,context,{name:'external.dispatches.create',parts:{body:input}},async t=>{
    const workOrder=await workOrderOf(t,`SELECT work_order_id::text AS work_order_id FROM production.work_order_operations WHERE id=CAST(:id AS bigint)`,input.operationId).catch(error=>{
     if(error.status===404) throw new HttpError(422,'INVALID_OPERATION');throw error;});
    if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    const step=(await production.externalSteps(t,workOrder)).find(item=>item.id===input.operationId);
    if(!step) throw new HttpError(422,'NOT_EXTERNAL_STEP');
    if(step.status==='completed') throw new HttpError(409,'OPERATION_COMPLETED');
    if(step.skip_pending) throw new HttpError(409,'SKIP_REQUEST_PENDING');
    if(step.blocked) throw new HttpError(409,'PREVIOUS_STEP_NOT_COMPLETED');
    if(units(input.quantity)>step.remaining) throw new HttpError(409,'DISPATCH_QUANTITY_EXCEEDS');
    const supplier=await suppliers.getForWork(t,input.supplierId);
    if(!supplier) throw new HttpError(422,'INVALID_SUPPLIER');
    if(!supplier.active) throw new HttpError(422,'SUPPLIER_INACTIVE');
    if(supplier.effective==='not_approved') throw new HttpError(422,'SUPPLIER_NOT_APPROVED');
    if(supplier.effective==='expired') throw new HttpError(422,'SUPPLIER_APPROVAL_EXPIRED');
    // Yapabildiği işler: dış proses adımında adımın türü kartta seçili olmalı; fason (talaşlı işleme) adımında fason işareti.
    const capable=step.execution==='part'?true:step.execution==='subcontract'?supplier.performs_subcontract===true
     :!step.process_type_id||(supplier.process_types??[]).some(item=>item.id===step.process_type_id);
    if(!capable) throw new HttpError(422,'SUPPLIER_CANNOT_PERFORM');
    // Malzeme kaynağı yalnız fason adımında 'supplier' olabilir; dış proseste malzeme (parça) her zaman bizden gider.
    // Hazır parça adımında (K-111) kayıt her zaman "malzeme tedarikçiden"dir: gönderim yok, gelen parça beklenir.
    let materialFrom=input.materialFrom??(step.execution==='part'?'supplier':'ours'), order=null;
    if(input.purchaseOrderLineId) {order=await purchaseOrders.lineForDispatch(t,input.purchaseOrderLineId,{operationId:input.operationId,supplierId:input.supplierId,quantity:input.quantity});materialFrom=order.materialFrom;}
    if(step.execution==='part' ? materialFrom!=='supplier' : materialFrom==='supplier' && step.execution!=='subcontract') throw new HttpError(422,'INVALID_MATERIAL_SOURCE');
    const number=formatDispatchNumber(await year(t),await nextNumber(t,{kind:'external.dispatch',year:await year(t),actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO external.dispatches(created_by,updated_by,number,work_order_id,operation_id,supplier_id,quantity,sent_on,expected_return_on,waybill_no,notes,
     purchase_order_line_id,material_from)
     VALUES(:actorId,:actorId,:number,CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),CAST(:supplierId AS bigint),CAST(:quantity AS numeric),CAST(:sentOn AS date),
     CAST(:expectedReturnOn AS date),:waybillNo,:notes,CAST(:purchaseOrderLineId AS bigint),:materialFrom) RETURNING id::text AS id`,{actorId:context.actor.id,number,workOrderId:workOrder.id,...input,materialFrom},t);
    await audit(t,context,{action:'external.dispatch.created',entityId:row.id,after:{number,work_order:workOrder.number,step_no:step.step_no,supplier:supplier.code,
     supplier_approval:supplier.effective,quantity:input.quantity,sent_on:input.sentOn,expected_return_on:input.expectedReturnOn,waybill_no:input.waybillNo,material_from:materialFrom,
     purchase_order:order?`${order.orderNumber}/${order.lineNo}`:null}});
    await production.externalChanged(t,meta(context),workOrder.id);
    return reply(t,row.id,201);
   });
  },
  // İptal: yalnız henüz hiç dönüşü kaydedilmemiş açık gönderim (yanlış kayıt); adet yeniden gönderilebilir olur. Numara kayıtta kalır.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'external.dispatches.cancel',parts:{id:targetId,body:input}},async t=>{
    const workOrder=await workOrderOf(t,`SELECT work_order_id::text AS work_order_id FROM external.dispatches WHERE id=CAST(:id AS bigint)`,targetId);
    const row=found(await get(targetId,t,{lock:true}));
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='open') throw new HttpError(409,'DISPATCH_STATUS_INVALID');
    if((row.receipts??[]).length) throw new HttpError(409,'DISPATCH_HAS_RECEIPTS');
    await write(`UPDATE external.dispatches SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'external.dispatch.cancelled',entityId:targetId,reason:input.reason,before:{status:'open'},after:{status:'cancelled',number:row.number,
     work_order:workOrder.number,quantity:row.quantity}});
    await production.externalChanged(t,meta(context),workOrder.id);
    return reply(t,targetId);
   });
  },
  // Kesin kayıp. Teslimat, GKK veya stok hareketi oluşturulmaz.
  async closeLoss(context,id,body) {
   const targetId=recordId(id),input=lossInput(body);
   return runCommand(transaction,context,{name:'external.dispatches.close-loss',parts:{id:targetId,body:input}},async t=>{
    const workOrder=found(await workOrderOf(t,`SELECT work_order_id::text AS work_order_id FROM external.dispatches WHERE id=CAST(:id AS bigint)`,targetId));
    const row=found(await get(targetId,t,{lock:true}));
    const lost=lossBalance(row,input);
    if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    await write(`UPDATE external.dispatches SET status='closed',closed_at=now(),loss_by=:actorId,loss_reason=:reason,
     lost_quantity=CAST(:lost AS numeric),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,actorId:context.actor.id,reason:input.reason,lost},t);
    await audit(t,context,{action:'external.dispatch.loss-closed',entityId:targetId,reason:input.reason,
     before:{status:'open',outstanding_quantity:lost},after:{status:'closed',number:row.number,work_order:workOrder.number,
      supplier:row.supplier_code,quantity:row.quantity,received_quantity:row.received_quantity,lost_quantity:lost}});
    await production.externalChanged(t,meta(context),workOrder.id);
    return reply(t,targetId);
   });
  },
  // Dönüş kaydı: gelen parça GKK kaydı (GKK-YYYY-NNNN) olarak karantinaya girer; karar verilene kadar sonraki adıma geçmez (B05).
  // Gönderilen adedin tamamı dönünce gönderim kapanır.
  async receive(context,id,body) {
   const targetId=recordId(id), input=receiveInput(body);
   return runCommand(transaction,context,{name:'external.dispatches.receive',parts:{id:targetId,body:input}},async t=>{
    const workOrder=await workOrderOf(t,`SELECT work_order_id::text AS work_order_id FROM external.dispatches WHERE id=CAST(:id AS bigint)`,targetId);
    const row=found(await get(targetId,t,{lock:true}));
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.status!=='open') throw new HttpError(409,'DISPATCH_STATUS_INVALID');
    if(input.receivedOn<row.sent_on) throw bad('INVALID_DATE');
    const outstanding=units(row.quantity)-units(row.received_quantity);
    if(units(input.quantity)>outstanding) throw new HttpError(409,'RECEIPT_QUANTITY_EXCEEDS');
    const value=await year(t), number=formatReceiptNumber(value,await nextNumber(t,{kind:'quality.gkk',year:value,actorId:context.actor.id}));
    const [receipt]=await write(`INSERT INTO external.receipts(created_by,updated_by,number,dispatch_id,quantity,received_on,waybill_no,certificate_no,notes)
     VALUES(:actorId,:actorId,:number,CAST(:id AS bigint),CAST(:quantity AS numeric),CAST(:receivedOn AS date),:waybillNo,:certificateNo,:notes) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,id:targetId,...input},t);
    const closed=units(input.quantity)===outstanding;
    await write(`UPDATE external.dispatches SET ${closed?`status='closed',closed_at=now(),`:''}version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,actorId:context.actor.id},t);
    await audit(t,context,{action:'external.receipt.received',entityType:'external.receipts',entityId:receipt.id,after:{number,dispatch:row.number,work_order:workOrder.number,
     supplier:row.supplier_code,quantity:input.quantity,received_on:input.receivedOn,waybill_no:input.waybillNo,certificate_no:input.certificateNo,status:'pending'}});
    if(closed) await audit(t,context,{action:'external.dispatch.closed',entityId:targetId,before:{status:'open'},after:{status:'closed',number:row.number,received_quantity:row.quantity}});
    // Siparişe bağlı gönderim (K-111): kalem karşılandıysa ve bütün kalemler geldiyse sipariş teslim alındı olur.
    if(row.purchase_order_line_id) await purchaseOrders.receiptRecorded(t,meta(context),row.purchase_order_line_id);
    return reply(t,targetId,201);
   });
  },
  // GKK kayıtları: karar bekleyen (varsayılan), karar verilmiş veya hepsi.
  async receipts(rawQuery) {
   const filter=receiptListQuery(rawQuery), where=[], values={limit:filter.limit+1,offset:filter.offset};
   if(filter.status!=='all'){where.push('r.status=:receiptStatus');values.receiptStatus=filter.status;}
   if(filter.q){where.push(`(r.number ILIKE :q ESCAPE '\\' OR d.number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR s.code ILIKE :q ESCAPE '\\' OR r.certificate_no ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const rows=await transaction(t=>query(`SELECT ${RECEIPT_COLUMNS} FROM ${RECEIPT_FROM} ${sql} ORDER BY ${filter.status==='pending'?'r.id':'r.id DESC'} LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(presentReceipt),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  async receiptDetail(id) {
   const value=recordId(id);
   return transaction(async t=>({item:presentReceipt(found(await getReceipt(value,t)))}));
  },
  // GKK kararı (K-077, B05): kalite personeline bağlı hesap verir. Kabul edilen adet adımın sağlamı olur; depoya alınıp üretime verilince sonraki adıma geçer (K-088);
  // reddedilen adet için UYG (kaynak 'incoming') açılır ve karara kadar bloke kalır. Bütün partiler dönüp karar verilince adım kendiliğinden biter.
  async decide(context,id,body) {
   const targetId=recordId(id), input=decideInput(body);
   return runCommand(transaction,context,{name:'external.receipts.decide-quality',parts:{id:targetId,body:input}},async t=>{
    const workOrder=await workOrderOf(t,`SELECT d.work_order_id::text AS work_order_id FROM external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id WHERE r.id=CAST(:id AS bigint)`,targetId);
    const staff=await staffAccounts.forUser(t,context.actor.id);
    if(!staff) throw new HttpError(422,'QUALITY_STAFF_ACCOUNT_REQUIRED');
    if(staff.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');
    const row=found(await getReceipt(targetId,t,{lock:true}));
    if(row.receipt_version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(row.receipt_status!=='pending') throw new HttpError(409,'RECEIPT_ALREADY_DECIDED');
    if(units(input.accepted)+units(input.rejected)!==units(row.receipt_quantity)) throw new HttpError(422,'DECISION_QUANTITY_MISMATCH');
    let report=null;
    if(units(input.rejected)>0n) report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:row.operation_id,source:'incoming',quantity:input.rejected,
     description:`Dış proses dönüşü ${row.receipt_number} (${row.supplier_code}, ${row.number}): ${input.note}`.slice(0,1000),staffId:staff.id},meta(context));
    await write(`UPDATE external.receipts SET status='decided',accepted_quantity=CAST(:accepted AS numeric),rejected_quantity=CAST(:rejected AS numeric),decision_note=:note,
     decided_at=now(),decided_by=:actorId,decided_by_staff_id=CAST(:staffId AS bigint),nonconformance_id=CAST(:reportId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,accepted:input.accepted,rejected:input.rejected,note:input.note,actorId:context.actor.id,staffId:staff.id,reportId:report?.id??null},t);
    await audit(t,context,{action:'external.receipt.quality-decided',entityType:'external.receipts',entityId:targetId,reason:units(input.rejected)>0n?input.note:null,
     before:{status:'pending'},after:{status:'decided',number:row.receipt_number,dispatch:row.number,work_order:workOrder.number,quantity:row.receipt_quantity,accepted_quantity:input.accepted,
      rejected_quantity:input.rejected,nonconformance:report?.number??null,decided_by_staff_id:staff.id,decided_by_staff_name:staff.full_name}});
    await production.externalChanged(t,meta(context),workOrder.id);
    return {status:200,body:{item:presentReceipt(found(await getReceipt(targetId,t)))}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / dış proses gönderimi ve dönüş / GKK (K-075…K-077; B05). Tablolar external.dispatches ve external.receipts.
 * Akış: Gönderilecekler (üretimdeki iş emirlerinin Dış proses / Fason adımları, kalan adet) → gönder (onaylı ve o işi yapabilen tedarikçi, parça parça,
 * beklenen dönüş tarihi elle; adım başlar) → dönüş kaydı (GKK no verilir, parça karantinada) → GKK kararı (kalite personeline bağlı hesap: kabul +
 * ret = gelen adet; ret UYG açar) → kabul edilen adet adımın sağlamı olur ve sonraki adım yalnız onu kullanır. Bütün partiler dönüp karar verilince,
 * önceki adımlar bitmiş ve açık UYG yoksa adım kendiliğinden biter. Gönderilen ama GKK kararı verilmemiş adet adımda tüketilmiş sayılır (yeniden gönderilemez).
 * GKK kabulü yarı mamul depoya girer; depodan üretime verilen adet sonraki adıma geçer (stock/semi-finished.js; K-078, K-088). Kayıp kapatma uygulanmıştır. Tedarikçiye giden e-posta K-114 ile yapılır; gelen e-posta eşleştirme yoktur (Q11).
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir; kilit sırası önce iş emri, sonra gönderim / dönüş.
 */
