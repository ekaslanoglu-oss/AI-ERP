// Ortak biçim ve kesin ondalık yardımcıları (core/format.js; NUMERIC(18,4) metin ↔ 1/10000 birim BigInt, atölyeyle aynı).
import { iso,units,unitsText } from '../../core/format.js';
// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Ondalık ve tarih ayrıştırıcıları.
import { decimalValue } from './quotes.schemas.js';
import { dateValue } from './orders.schemas.js';
// Durumlar: hazırlanıyor → kalite onaylı (COC) → denetim kabul → sevk edildi; denetim reddi ve iptal adedi serbest bırakır.
// K-122: denetim yalnız sipariş kaleminde müşteri muayenesi şartı varsa zorunludur; yoksa kalite onaylı kayıt doğrudan sevk edilir.
export const SHIPMENT_STATUSES=Object.freeze(['draft','approved','accepted','shipped','rejected','cancelled']);
// Adedi tutan (sevke ayrılmış veya sevk edilmiş) durumlar.
const HOLDING=`('draft','approved','accepted','shipped')`;
// SVK-YYYY-NNNN ve COC-NNN (K-034).
export const formatShipmentNumber=(year,value)=>`SVK-${year}-${String(value).padStart(4,'0')}`;
export const formatCocNumber=value=>`COC-${String(value).padStart(3,'0')}`;
const COLUMNS=`s.id::text AS id,s.number,s.status,s.quantity::text AS quantity,s.notes,s.delivery_address,s.version,s.created_at,cu.full_name AS created_by_name,
 s.coc_number,s.quality_approved_at,qu.full_name AS quality_approved_by_name,s.quality_note,
 s.inspection_result,to_char(s.inspected_on,'YYYY-MM-DD') AS inspected_on,s.inspector_name,s.inspection_note,s.inspection_recorded_at,iu.full_name AS inspection_recorded_by_name,
 s.presented_quantity::text AS presented_quantity,s.rejected_quantity::text AS rejected_quantity,nc.id::text AS nonconformance_id,nc.number AS nonconformance_number,
 nc.status AS nonconformance_status,l.customer_inspection_required,
 to_char(s.shipped_on,'YYYY-MM-DD') AS shipped_on,s.waybill_no,s.carrier,s.shipped_at,su.full_name AS shipped_by_name,s.cancelled_at,s.cancel_reason,
 s.work_order_id::text AS work_order_id,w.number AS work_order_number,w.quantity::text AS work_order_quantity,w.status AS work_order_status,
 s.order_line_id::text AS order_line_id,l.part_no,COALESCE((SELECT pc.is_critical FROM production.parts pc WHERE pc.id=l.part_id),false) AS part_critical,l.description AS part_name,l.drawing_revision,l.lot_no,l.material_grade,l.quantity::text AS line_quantity,
 o.id::text AS order_id,o.customer_po,c.code AS customer_code,p.legal_name AS customer_name`;
const FROM=`sales.shipments s JOIN production.work_orders w ON w.id=s.work_order_id JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id
 JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id
 LEFT JOIN system.users cu ON cu.id=s.created_by LEFT JOIN system.users qu ON qu.id=s.quality_approved_by
 LEFT JOIN system.users iu ON iu.id=s.inspection_recorded_by LEFT JOIN system.users su ON su.id=s.shipped_by
 LEFT JOIN quality.nonconformances nc ON nc.id=s.nonconformance_id`;
// Yanıt biçimi (fiyat yok).
const present=row=>({id:row.id,number:row.number,status:row.status,quantity:row.quantity,notes:row.notes??null,delivery_address:row.delivery_address??null,version:row.version,created_at:iso(row.created_at),created_by:row.created_by_name??null,
 coc_number:row.coc_number??null,quality_approved_at:iso(row.quality_approved_at),quality_approved_by:row.quality_approved_by_name??null,quality_note:row.quality_note??null,
 inspection:row.inspection_result?{result:row.inspection_result,inspected_on:row.inspected_on,inspector_name:row.inspector_name??null,note:row.inspection_note??null,
  recorded_at:iso(row.inspection_recorded_at),recorded_by:row.inspection_recorded_by_name??null,presented_quantity:row.presented_quantity??null,
  rejected_quantity:row.rejected_quantity??null,
  nonconformance:row.nonconformance_id?{id:row.nonconformance_id,number:row.nonconformance_number,status:row.nonconformance_status}:null}:null,
 inspection_required:row.customer_inspection_required===true,
 shipped_on:row.shipped_on??null,waybill_no:row.waybill_no??null,carrier:row.carrier??null,shipped_at:iso(row.shipped_at),shipped_by:row.shipped_by_name??null,
 cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
 work_order:{id:row.work_order_id,number:row.work_order_number,quantity:row.work_order_quantity,status:row.work_order_status},
 line:{id:row.order_line_id,part_no:row.part_no,part_critical:row.part_critical===true,part_name:row.part_name??null,drawing_revision:row.drawing_revision??null,lot_no:row.lot_no??null,material_grade:row.material_grade??null,
  quantity:row.line_quantity},
 order:{id:row.order_id,customer_po:row.customer_po},customer:{code:row.customer_code,name:row.customer_name}});
// Girdi şemaları.
const note=(value,code)=>optionalText(value,1000,code);
function listQuery(query={}) {
 onlyQuery(query,['q','status','limit','offset']);
 if(query.status!==undefined && !['open','shipped','closed','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',...paging(query)};
}
// Teslimat adresi: isteğe bağlı, çok satırlı, en çok 1000 karakter; boş → null.
const deliveryAddress=value=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,1000,'INVALID_DELIVERY_ADDRESS',{multiline:true});
function createInput(body) {
 plainBody(body,['work_order_id','quantity','notes','delivery_address']);
 return {workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),quantity:decimalValue(body.quantity,{scale:4,positive:true},'INVALID_QUANTITY'),notes:note(body.notes,'INVALID_NOTES'),
  deliveryAddress:deliveryAddress(body.delivery_address)};
}
// Müşterinin önerilen teslimat adresi: Sevk adresi, yoksa Fatura adresi (ilk eklenen); "adres, şehir" (Türkiye dışıysa ülke kodu da).
const DEFAULT_DELIVERY=`(SELECT a.address||', '||a.city||CASE WHEN a.country_code<>'TR' THEN ', '||a.country_code ELSE '' END
 FROM accounting.party_addresses a WHERE a.party_id=c.party_id AND a.kind IN ('shipping','billing') ORDER BY (a.kind='shipping') DESC,a.id LIMIT 1)`;
function approveInput(body) {
 plainBody(body,['version','note']);
 return {version:versionValue(body.version),note:note(body.note,'INVALID_NOTES')};
}
// Denetim ölçüsü (K-122): balon (iş emri ölçüsü) + örnek parça no + değer (değişken) ya da uygun/değil (nitelik). En çok 2000 satır.
export const MAX_INSPECTION_MEASUREMENTS=2000;
const MEASURE_VALUE=/^-?[0-9]{1,10}(\.[0-9]{1,4})?$/;
function measurementValue(item) {
 if(!item || typeof item!=='object' || Array.isArray(item)) throw bad('INVALID_MEASUREMENT');
 plainBody(item,['characteristic_id','piece_no','value','attribute_ok']);
 const pieceNo=item.piece_no;
 if(!Number.isInteger(pieceNo) || pieceNo<1 || pieceNo>100000) throw bad('INVALID_MEASUREMENT');
 const hasValue=item.value!==undefined && item.value!==null, hasOk=item.attribute_ok!==undefined && item.attribute_ok!==null;
 if(hasValue===hasOk) throw bad('INVALID_MEASUREMENT');
 if(hasValue && (typeof item.value!=='string' || !MEASURE_VALUE.test(item.value.trim()))) throw bad('INVALID_MEASUREMENT');
 if(hasOk && typeof item.attribute_ok!=='boolean') throw bad('INVALID_MEASUREMENT');
 return {characteristic_id:bodyId(item.characteristic_id,'INVALID_MEASUREMENT'),piece_no:pieceNo,value:hasValue?item.value.trim():null,attribute_ok:hasOk?item.attribute_ok:null};
}
export function inspectInput(body) {
 plainBody(body,['version','result','inspected_on','inspector_name','note','rejected_quantity','measurements']);
 if(!['accepted','rejected'].includes(body.result)) throw bad('INVALID_RESULT');
 const rejected=body.rejected_quantity===undefined||body.rejected_quantity===null||body.rejected_quantity===''?null
  :decimalValue(body.rejected_quantity,{scale:4,positive:true},'INVALID_REJECTED_QUANTITY');
 if(body.measurements!==undefined && (!Array.isArray(body.measurements) || body.measurements.length>MAX_INSPECTION_MEASUREMENTS)) throw bad('INVALID_MEASUREMENT');
 const measurements=(body.measurements??[]).map(measurementValue);
 if(new Set(measurements.map(m=>`${m.characteristic_id}:${m.piece_no}`)).size!==measurements.length) throw bad('DUPLICATE_MEASUREMENT');
 const input={version:versionValue(body.version),result:body.result,inspectedOn:dateValue(body.inspected_on,'INVALID_DATE'),
  inspectorName:optionalText(body.inspector_name,120,'INVALID_NAME'),note:note(body.note,'INVALID_NOTES'),rejectedQuantity:rejected,measurements};
 // Ret ve reddedilen adet gerekçesiz kaydedilmez (UYG açıklaması olur).
 if((input.result==='rejected' || rejected!==null) && !input.note) throw bad('REASON_REQUIRED');
 return input;
}
function shipInput(body) {
 plainBody(body,['version','shipped_on','waybill_no','carrier']);
 return {version:versionValue(body.version),shippedOn:dateValue(body.shipped_on,'INVALID_DATE'),waybillNo:optionalText(body.waybill_no,50,'INVALID_WAYBILL'),
  carrier:optionalText(body.carrier,200,'INVALID_CARRIER')};
}
function cancelInput(body) {
 plainBody(body,['version','reason']);
 if(body.reason===undefined || body.reason===null || (typeof body.reason==='string' && !body.reason.trim())) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON')};
}
// Sevkiyat servisi. production: iş emri kilidi, sevk edilebilir adet ve sevkiyat adımının ilerletilmesi (production public index);
// companyProfile: COC çıktısındaki firma bilgileri (settings); nonconformances: denetimde reddedilen adet için UYG (quality); staffAccounts: kaydedenin personeli (users).
export function createShipments(db,{production,companyProfile,fai,suspectMaterial,nonconformances,staffAccounts,objectives}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'sales.shipments',actorId:context.actor.id,requestId:context.requestId});
 async function get(id,t,{lock=false}={}) {
  if(lock) await write('SELECT id FROM sales.shipments WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // İş emirlerinin sevke ayrılmış + sevk edilmiş toplamı.
 const heldByWorkOrder=async(ids,t)=>new Map((ids.length?await query(`SELECT work_order_id::text AS id,sum(quantity)::text AS held FROM sales.shipments
  WHERE work_order_id IN (:ids) AND status IN ${HOLDING} GROUP BY work_order_id`,{ids},t):[]).map(row=>[row.id,units(row.held)]));
 // Kalan sevk edilebilir adet (BigInt): üretimden gelen toplam − sevke ayrılan/sevk edilen.
 async function remaining(t,workOrders) {
  const totals=await production.shippableTotals(t,workOrders), held=await heldByWorkOrder(workOrders.map(w=>w.id),t);
  // Müşteriye sipariş adedinden (müşteriden dönen dahil) fazlası gönderilmez; artan parça bitmiş ürün deposuna alınır (K-132).
  const returned=new Map((workOrders.length?await query(`SELECT s.work_order_id::text AS id,sum(x.quantity)::text AS quantity FROM sales.returns x JOIN sales.shipments s ON s.id=x.shipment_id
   WHERE s.work_order_id IN (:ids) AND x.status IN ('received','closed') GROUP BY s.work_order_id`,{ids:workOrders.map(w=>w.id)},t):[]).map(row=>[row.id,units(row.quantity)]));
  return new Map(workOrders.map(w=>{const total=totals.get(w.id)??0n, wanted=units(w.quantity)+(returned.get(w.id)??0n);return [w.id,(total<wanted?total:wanted)-(held.get(w.id)??0n)];}));
 }
 // Komut: sürüm ve durum denetimiyle kilitli kayıt.
 const locked=async(t,id,version,statuses)=>{
  const row=found(await get(id,t,{lock:true}));
  if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(row.status)) throw new HttpError(409,'SHIPMENT_STATUS_INVALID');
  return row;
 };
 const reply=async(t,id,status=200)=>({status,body:{item:present(await get(id,t))}});
 // Denetim formu (K-122): iş emrinin balon ölçüleri; aynı balon birden çok adımda varsa son adımdaki (bitmiş parça ölçüsü).
 const characteristics=(t,workOrderId)=>query(`SELECT * FROM (SELECT DISTINCT ON (ch.balloon_no) ch.id::text AS id,ch.balloon_no,ch.description,ch.kind,
  ch.nominal::text AS nominal,ch.lower_limit::text AS lower_limit,ch.upper_limit::text AS upper_limit,ch.unit,op.step_no,ch.sort_order
  FROM production.work_order_characteristics ch JOIN production.work_order_operations op ON op.id=ch.operation_id
  WHERE op.work_order_id=CAST(:id AS bigint) ORDER BY ch.balloon_no,op.step_no DESC,ch.sort_order) x ORDER BY x.step_no,x.sort_order`,{id:workOrderId},t)
  .then(rows=>rows.map(({sort_order,...row})=>row));
 const measurements=(t,shipmentId)=>query(`SELECT m.characteristic_id::text AS characteristic_id,ch.balloon_no,m.piece_no,m.value::text AS value,m.attribute_ok,m.result
  FROM sales.shipment_measurements m JOIN production.work_order_characteristics ch ON ch.id=m.characteristic_id WHERE m.shipment_id=CAST(:id AS bigint)
  ORDER BY m.piece_no,m.id`,{id:shipmentId},t);
 return Object.freeze({
  // Liste: açık (sevk edilmemiş), sevk edilmiş, kapanmış (ret/iptal) veya hepsi.
  async list(rawQuery) {
   const filter=listQuery(rawQuery);
   const where=[{open:`s.status IN ('draft','approved','accepted')`,shipped:`s.status='shipped'`,closed:`s.status IN ('rejected','cancelled')`,all:'true'}[filter.status]];
   const values={limit:filter.limit+1,offset:filter.offset};
   if(filter.q){where.push(`(s.number ILIKE :q ESCAPE '\\' OR s.coc_number ILIKE :q ESCAPE '\\' OR w.number ILIKE :q ESCAPE '\\' OR l.part_no ILIKE :q ESCAPE '\\' OR o.customer_po ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\')`);values.q=likePattern(filter.q);}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE ${where.join(' AND ')} ORDER BY s.id DESC LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,filter.limit).map(present),has_more:rows.length>filter.limit,limit:filter.limit,offset:filter.offset};
  },
  // Sevke hazır iş emirleri: üretimde veya tamamlanmış, kalan sevk edilebilir adedi olanlar.
  async ready(filter={}) {
   onlyQuery(filter,['offset']);
   const {offset}=paging(filter);
   return transaction(async t=>{
    const rows=await query(`SELECT w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,l.part_no,COALESCE((SELECT pc.is_critical FROM production.parts pc WHERE pc.id=l.part_id),false) AS part_critical,l.description AS part_name,l.drawing_revision,l.lot_no,
     to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,o.customer_po,c.code AS customer_code,${DEFAULT_DELIVERY} AS default_delivery_address
     FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
     WHERE w.status IN ('released','completed') AND l.status='open' ORDER BY COALESCE(l.due_date,o.due_date),w.id LIMIT 301 OFFSET :offset`,{offset},t);
    // Uygunluk filtresinden önce taranan aday sayısına göre ilerle.
    const next_offset=rows.length>300?offset+300:null;
    if(next_offset!==null) rows.pop();
    const left=await remaining(t,rows);
    return {next_offset,items:rows.filter(row=>(left.get(row.id)??0n)>0n).map(row=>({...row,default_delivery_address:row.default_delivery_address??null,available_quantity:unitsText(left.get(row.id))}))};
   });
  },
  // Ayrıntı ve COC çıktısı verisi (kalite onayından sonra).
  async detail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const row=found(await get(value,t)), base=present(row);
    // Denetim formu kalite onaylı kayıtta, girilmiş ölçüler denetimden sonra gösterilir (K-122).
    const item={...base,inspection_characteristics:row.status==='approved'?await characteristics(t,row.work_order_id):[],
     inspection_measurements:row.inspection_result?await measurements(t,value):[],
     // Bitmiş ürün deposundan gelen parçaların kaynağı (K-132): izlenebilirlik için COC'de de yazılır.
     finished_sources:await query(`SELECT f.number,w.number AS work_order_number,l.lot_no,sum(q.quantity)::text AS quantity FROM stock.finished_requests q JOIN stock.finished_lots f ON f.id=q.lot_id
      JOIN production.work_orders w ON w.id=f.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id WHERE q.work_order_id=CAST(:id AS bigint) AND q.status='approved'
      GROUP BY f.id,w.number,l.lot_no ORDER BY f.id`,{id:row.work_order_id},t)};
    if(!row.coc_number) return {item};
    const {profile}=await companyProfile.get(t);
    return {item:{...item,certificate:{coc_number:row.coc_number,issued_at:iso(row.quality_approved_at),approved_by:row.quality_approved_by_name??null,
     company:{legal_name:profile?.legal_name??null,short_name:profile?.short_name??null,address:profile?.address??null}}}};
   });
  },
  // Sevkiyat hazırlar: iş emrinden, kalan sevk edilebilir adedi aşmadan (kısmi sevk, K-064).
  async create(context,body) {
   const input=createInput(body);
   return runCommand(transaction,context,{name:'sales.shipments.create',parts:{body:input}},async t=>{
    const workOrder=await production.lockForShipment(t,input.workOrderId);
    if(!workOrder) throw new HttpError(422,'INVALID_WORK_ORDER');
    if(!['released','completed'].includes(workOrder.status)) throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    const left=(await remaining(t,[workOrder])).get(workOrder.id)??0n;
    if(units(input.quantity)>left) throw new HttpError(409,'SHIPMENT_QUANTITY_EXCEEDS');
    const [{year,order_line_id:lineId}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year,order_line_id::text AS order_line_id
     FROM production.work_orders WHERE id=CAST(:id AS bigint)`,{id:workOrder.id},t);
    const number=formatShipmentNumber(year,await nextNumber(t,{kind:'sales.shipment',year,actorId:context.actor.id}));
    const [row]=await write(`INSERT INTO sales.shipments(created_by,updated_by,number,work_order_id,order_line_id,quantity,notes,delivery_address)
     VALUES(:actorId,:actorId,:number,CAST(:workOrderId AS bigint),CAST(:lineId AS bigint),CAST(:quantity AS numeric),:notes,:deliveryAddress) RETURNING id::text AS id`,
     {actorId:context.actor.id,number,workOrderId:workOrder.id,lineId,quantity:input.quantity,notes:input.notes,deliveryAddress:input.deliveryAddress},t);
    await audit(t,context,{action:'sales.shipment.created',entityId:row.id,after:{number,work_order:workOrder.number,quantity:input.quantity,delivery_address:input.deliveryAddress}});
    return reply(t,row.id,201);
   });
  },
  // Kalite onayı: COC numarası verilir (K-034; her sevkiyata ayrı COC, K-065).
  async approve(context,id,body) {
   const targetId=recordId(id), input=approveInput(body);
   return runCommand(transaction,context,{name:'sales.shipments.approve',parts:{id:targetId,body:input}},async t=>{
    // Kilit sırası sevk ile aynı: önce iş emri, sonra sevkiyat.
    await production.lockForShipment(t,found(await get(targetId,t)).work_order_id);
    const row=await locked(t,targetId,input.version,['draft']);
    // K-107: "İlk ürün" işaretli iş emrinde onaylı FAI olmadan COC verilmez.
    await fai.assertShippable(t,row.work_order_id);
    // K-128: şüpheli ya da sahte çıkmış malzeme giden iş emri onaylanmaz ve sevk edilmez.
    await suspectMaterial.assertShippable(t,row.work_order_id);
    const coc=formatCocNumber(await nextNumber(t,{kind:'quality.coc',year:0,actorId:context.actor.id}));
    await write(`UPDATE sales.shipments SET status='approved',coc_number=:coc,quality_approved_at=now(),quality_approved_by=:actorId,quality_note=:note,version=version+1,
     updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,coc,note:input.note,actorId:context.actor.id},t);
    await audit(t,context,{action:'sales.shipment.quality-approved',entityId:targetId,before:{status:'draft'},after:{status:'approved',number:row.number,coc_number:coc,quantity:row.quantity}});
    return reply(t,targetId);
   });
  },
  // Ana yüklenici / müşteri denetimi (K-035, K-122): kabul → sevke hazır; ret → kayıt kapanır, adet serbest kalır. Örnek parça ölçüleri kaydedilir.
  // Reddedilen adet için UYG kendiliğinden açılır (kaynak customer_inspection, sevkiyattan önceki miktarlı adıma; adet sağlamdan düşer):
  // kabulde sevk adedi sunulan − reddedilen olur; retle kayıt kapanır, reddedilmeyen adet yeniden sevk edilebilir.
  async inspect(context,id,body) {
   const targetId=recordId(id), input=inspectInput(body);
   return runCommand(transaction,context,{name:'sales.shipments.inspect',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(targetId,t));
    // Kilit sırası sevk ile aynı: önce iş emri, sonra sevkiyat (UYG adımın sağlamını değiştirir).
    const workOrder=await production.lockForShipment(t,current.work_order_id);
    const row=await locked(t,targetId,input.version,['approved']);
    const presented=units(row.quantity), rejected=input.rejectedQuantity===null?0n:units(input.rejectedQuantity);
    if(rejected>presented) throw new HttpError(422,'REJECTED_QUANTITY_EXCEEDS');
    // Hepsi reddedildiyse sonuç "Ret" olmalı.
    if(input.result==='accepted' && rejected===presented) throw new HttpError(422,'ALL_REJECTED_USE_REJECT');
    let report=null, staffId=null;
    if(rejected>0n) {
     const staff=await staffAccounts.forUser(t,context.actor.id);
     if(!staff) throw new HttpError(422,'STAFF_ACCOUNT_REQUIRED');
     staffId=staff.id;
     const step=await production.returnStep(t,workOrder);
     if(!step) throw new HttpError(409,'RETURN_STEP_MISSING');
     const who=input.inspectorName?` (${input.inspectorName})`:'';
     report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:step.id,source:'customer_inspection',quantity:input.rejectedQuantity,
      description:`Müşteri muayenesi ${row.number} / ${row.coc_number}${who}: ${input.note}`.slice(0,2000),staffId},{actorId:context.actor.id,requestId:context.requestId});
    }
    const quantity=input.result==='accepted'?unitsText(presented-rejected):row.quantity;
    await write(`UPDATE sales.shipments SET status=:result,inspection_result=:result,inspected_on=CAST(:inspectedOn AS date),inspector_name=:inspectorName,inspection_note=:note,
     inspection_recorded_at=now(),inspection_recorded_by=:actorId,presented_quantity=quantity,quantity=CAST(:quantity AS numeric),rejected_quantity=CAST(:rejected AS numeric),
     nonconformance_id=CAST(:reportId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,result:input.result,inspectedOn:input.inspectedOn,inspectorName:input.inspectorName,note:input.note,actorId:context.actor.id,quantity,
      rejected:input.rejectedQuantity,reportId:report?.id??null},t);
    let failed=0;
    if(input.measurements.length) {
     const saved=await write(`INSERT INTO sales.shipment_measurements(created_by,updated_by,shipment_id,characteristic_id,piece_no,value,attribute_ok,result)
      SELECT :actorId,:actorId,CAST(:id AS bigint),ch.id,m.piece_no,m.value,m.attribute_ok,
       CASE WHEN ch.kind='attribute' THEN CASE WHEN m.attribute_ok THEN 'pass' ELSE 'fail' END WHEN m.value BETWEEN ch.lower_limit AND ch.upper_limit THEN 'pass' ELSE 'fail' END
      FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS m(characteristic_id bigint,piece_no integer,value numeric,attribute_ok boolean)
      JOIN production.work_order_characteristics ch ON ch.id=m.characteristic_id
      JOIN production.work_order_operations op ON op.id=ch.operation_id AND op.work_order_id=CAST(:workOrderId AS bigint)
      WHERE (ch.kind='variable' AND m.value IS NOT NULL) OR (ch.kind='attribute' AND m.attribute_ok IS NOT NULL)
      RETURNING result`,{actorId:context.actor.id,id:targetId,workOrderId:workOrder.id,rows:JSON.stringify(input.measurements)},t);
     // Başka iş emrinin ölçüsü ya da türüne uymayan değer: hiçbiri kaydedilmez.
     if(saved.length!==input.measurements.length) throw new HttpError(422,'INVALID_CHARACTERISTIC');
     failed=saved.filter(item=>item.result==='fail').length;
    }
    await audit(t,context,{action:'sales.shipment.inspected',entityId:targetId,reason:input.result==='rejected'||report?input.note:null,before:{status:'approved',quantity:row.quantity},
     after:{status:input.result,number:row.number,coc_number:row.coc_number,inspected_on:input.inspectedOn,quantity,rejected_quantity:input.rejectedQuantity,
      nonconformance:report?.number??null,detected_by_staff_id:staffId,measurements:input.measurements.length,failed_measurements:failed}});
    return reply(t,targetId);
   });
  },
  // Sevk et: denetimi kabul edilmiş ya da (kalemde müşteri muayenesi şartı yoksa) kalite onaylı sevkiyat (K-122). Plandaki sevkiyat adımı ilerler; bütün adet sevk edilince iş emri, kalem ve sipariş kapanır (K-066).
  async ship(context,id,body) {
   const targetId=recordId(id), input=shipInput(body);
   return runCommand(transaction,context,{name:'sales.shipments.ship',parts:{id:targetId,body:input}},async t=>{
    const current=found(await get(targetId,t));
    // Kilit sırası atölye komutlarıyla aynı: önce iş emri, sonra sevkiyat.
    await production.lockForShipment(t,current.work_order_id);
    const row=await locked(t,targetId,input.version,['approved','accepted']);
    if(row.status==='approved' && row.customer_inspection_required) throw new HttpError(409,'INSPECTION_REQUIRED');
    // K-105: müşteri PO'su gelmeden sevk edilmez (kalite onayı ve COC hazırlığı yapılabilir).
    if(!row.customer_po) throw new HttpError(409,'CUSTOMER_PO_REQUIRED');
    // K-107: onaylı FAI olmadan sevk edilmez (kalite onayından sonra iş emrine ilk ürün işareti konmuş olabilir).
    await fai.assertShippable(t,row.work_order_id);
    // K-128: şüpheli ya da sahte çıkmış malzeme giden iş emri onaylanmaz ve sevk edilmez.
    await suspectMaterial.assertShippable(t,row.work_order_id);
    await write(`UPDATE sales.shipments SET status='shipped',shipped_on=CAST(:shippedOn AS date),waybill_no=:waybillNo,carrier=:carrier,shipped_at=now(),shipped_by=:actorId,
     version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
     {id:targetId,shippedOn:input.shippedOn,waybillNo:input.waybillNo,carrier:input.carrier,actorId:context.actor.id},t);
    const progress=await production.shipmentChanged(t,{actorId:context.actor.id,requestId:context.requestId},row.work_order_id);
    // Kalem: iş emri tamamlandı, bekleyen sevkiyat kalmadı ve sevk edilebilir adedin tamamı sevk edildiyse kapanır; açık kalemi kalmayan sipariş tamamlanır.
    // Son koşul, planında sevkiyat adımı olmayan (veya önceden tamamlanmış) iş emrinde kısmi sevkin kalemi erken kapatmasını önler.
    let lineCompleted=false, orderCompleted=false;
    if(progress.completed) {
     const [open]=await query(`SELECT count(*)::int AS n FROM sales.shipments WHERE work_order_id=CAST(:id AS bigint) AND status IN ('draft','approved','accepted')`,{id:row.work_order_id},t);
     const left=open.n?null:(await remaining(t,[{id:row.work_order_id,quantity:row.work_order_quantity}])).get(row.work_order_id)??0n;
     if(!open.n && left<=0n) {
      lineCompleted=(await write(`UPDATE sales.order_lines SET status='completed',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='open' RETURNING id`,
       {id:row.order_line_id,actorId:context.actor.id},t)).length>0;
      if(lineCompleted) orderCompleted=(await write(`UPDATE sales.orders SET status='completed',version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND status='confirmed'
       AND NOT EXISTS (SELECT 1 FROM sales.order_lines l WHERE l.order_id=sales.orders.id AND l.status='open') RETURNING id`,{id:row.order_id,actorId:context.actor.id},t)).length>0;
     }
    }
    // K-133: sevk yılının kalite hedefleri bu sevkiyatla yeniden hesaplanır.
    await objectives.shipmentShipped(t,context,targetId);
    await audit(t,context,{action:'sales.shipment.shipped',entityId:targetId,before:{status:row.status},after:{status:'shipped',number:row.number,coc_number:row.coc_number,quantity:row.quantity,
     shipped_on:input.shippedOn,waybill_no:input.waybillNo,work_order:row.work_order_number,work_order_completed:progress.completed,order_line_completed:lineCompleted,order_completed:orderCompleted}});
    return reply(t,targetId);
   });
  },
  // İptal: sevk edilmemiş kayıt; adet yeniden sevk edilebilir olur. COC numarası kayıtta kalır, yeniden kullanılmaz.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(transaction,context,{name:'sales.shipments.cancel',parts:{id:targetId,body:input}},async t=>{
    const row=await locked(t,targetId,input.version,['draft','approved','accepted']);
    await write(`UPDATE sales.shipments SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'sales.shipment.cancelled',entityId:targetId,reason:input.reason,before:{status:row.status},after:{status:'cancelled',number:row.number,coc_number:row.coc_number}});
    return reply(t,targetId);
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / sevkiyat (Adım 12; K-034, K-035, K-064…K-067). Tablo sales.shipments.
 * Akış: hazırla (iş emrinden, kısmi adetle) → kalite onayı (COC-NNN verilir) → ana yüklenici denetimi (kabul/ret; K-122: yalnız kalemde müşteri muayenesi
 * şartı varsa zorunlu, örnek parça ölçüleri ve reddedilen adet → UYG) → sevk et. Sevk edilebilir adet
 * production'dan gelir (sevkiyat adımından önceki miktarlı adımın sağlamı); sevke ayrılmış ve sevk edilmiş adet düşülür. Sevk kaydı plandaki
 * sevkiyat adımını ilerletir; bütün adet sevk edilince iş emri tamamlanır, sipariş kalemi ve açık kalemi kalmayan sipariş kapanır.
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir. Fiyat alanı yoktur. İrsaliye/fatura V2'dedir (K-036); irsaliye no
 * yalnız bilgi olarak yazılır. Denetçi adı ana yüklenici temsilcisinin adıdır (serbest metin, isteğe bağlı).
 * Teslimat adresi: hazır listesi müşterinin Sevk (yoksa Fatura) adresini önerir; hazırlarken değiştirilebilir, sevkiyat kaydına kopyalanır
 * (müşteri adresi sonradan değişse de sevk belgesi değişmez). Ayrıntıda ve COC çıktısında gösterilir.
 */
