// Ortak biçim yardımcıları (core/format.js).
import { trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId } from '../../core/validation.js';
// Girdi şemaları.
import { orderListQuery,convertInput,orderUpdateInput,lineInfoInput,setPoInput,changeDueInput,confirmInput,cancelInput } from './orders.schemas.js';
// Yanıt biçimleri.
import { presentOrder,presentOrderSummary,presentOrderResult } from './orders.presenter.js';
// Müşteri adresinin tek satırı (teklif çıktısıyla aynı kural).
import { partyAddress } from './quotes.service.js';
// Şahıs müşterinin kimlik numarası okunursa "Hassas okumalar"a yazılır.
import { logSensitiveRead } from '../accounting/index.js';
// Tekillik ihlali → kod.
const ORDER_CONFLICTS=Object.freeze({orders_customer_po_unique:'DUPLICATE_CUSTOMER_PO',orders_work_order_number_unique:'VERSION_CONFLICT',
 work_orders_number_unique:'VERSION_CONFLICT',work_orders_open_line_unique:'VERSION_CONFLICT',parts_customer_part_no_unique:'VERSION_CONFLICT'});
// Dış proses listelerinin eşitliği.
const processKey=list=>JSON.stringify(list.map(item=>[String(item.process_type_id),item.stage,item.standard??null,item.notes??null]));
// Taslak kalemindeki karşılaştırılan alanlar.
const LINE_FIELDS=['line_no','quantity','due_date','lot_no','material_grade','material_standard','material_size','customer_inspection_required'];
const HEADER_FIELDS=['customer_po','order_date','due_date','delivery_place','freight_by','payment_terms','notes'];
const same=(field,a,b)=>field==='quantity'?trimDecimal(a)===trimDecimal(b):(a??null)===(b??null);
// Sipariş servisi. production: parça kartı ve iş emri işlemleri; processTypes: dış proses türü okuyucusu (settings).
export function createOrdersService(repository,{production,processTypes,parties,companyProfile}) {
 const meta=(context,reason=null)=>({actorId:context.actor.id,requestId:context.requestId,reason});
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // Dış proses türleri var olmalı; yeni eklenen tür etkin olmalı (kalemde zaten olan pasif tür kalabilir).
 async function checkProcesses(transaction,lines) {
  const ids=[...new Set(lines.flatMap(line=>line.processes.map(item=>item.process_type_id)))];
  const types=new Map((await processTypes.getMany(ids,transaction)).map(row=>[String(row.id),row]));
  for(const line of lines) {
   const existing=new Set((line.before?.processes??[]).map(item=>String(item.process_type_id)));
   for(const item of line.processes) {
    const type=types.get(item.process_type_id);
    if(!type) throw new HttpError(422,'UNKNOWN_PROCESS_TYPE');
    if(!type.active && !existing.has(item.process_type_id)) throw new HttpError(422,'PROCESS_TYPE_INACTIVE');
   }
  }
 }
 // Termin bugünden (İstanbul günü) önce olamaz; boş termin denetlenmez.
 async function checkDueDates(transaction,dates) {
  const list=dates.filter(Boolean);
  if(!list.length) return;
  const today=await repository.today(transaction);
  if(list.some(date=>date<today)) throw new HttpError(422,'DUE_DATE_IN_PAST');
 }
 // Taslak kalemlerini tam liste olarak eşitler. Parça bilgisi ve fiyat teklif kaleminden kopyalanır.
 async function syncDraftLines(transaction,context,order,input) {
  const current=await repository.lockLines(order.id,transaction), byId=new Map(current.map(line=>[line.id,line]));
  if(input.some(line=>line.id && !byId.has(line.id))) throw new HttpError(422,'UNKNOWN_LINE');
  const quoteLines=new Map((await repository.quoteLines(order.quote_id,transaction)).map(line=>[line.id,line]));
  for(const line of input) {
   if(!quoteLines.has(line.quote_line_id)) throw new HttpError(422,'UNKNOWN_QUOTE_LINE');
   if(line.id && byId.get(line.id).quote_line_id!==line.quote_line_id) throw new HttpError(422,'INVALID_LINE');
  }
  await checkProcesses(transaction,input.map(line=>({...line,before:line.id?byId.get(line.id):null})));
  // Yalnız yeni girilen veya değiştirilen kalem termini denetlenir (eski taslaktaki geçmiş tarih onayda yakalanır).
  await checkDueDates(transaction,input.filter(line=>!line.id||(byId.get(line.id).due_date??null)!==line.due_date).map(line=>line.due_date));
  const kept=new Set(input.filter(line=>line.id).map(line=>line.id)), summary={added:[],updated:[],removed:[]};
  for(const line of current.filter(row=>!kept.has(row.id))) {await repository.deleteLine(line.id,transaction);summary.removed.push(line.line_no);}
  for(const [index,item] of input.entries()) {
   const lineNo=index+1, before=item.id?byId.get(item.id):null;
   const values={line_no:lineNo,quantity:item.quantity,due_date:item.due_date,lot_no:item.lot_no,material_grade:item.material_grade,material_standard:item.material_standard,material_size:item.material_size,
    customer_inspection_required:item.customer_inspection_required};
   if(!before) {
    const source=quoteLines.get(item.quote_line_id);
    const id=await repository.insertLine(order.id,{...values,quote_line_id:item.quote_line_id,part_no:source.part_no,description:source.description,
     drawing_revision:source.drawing_revision,unit_price:source.unit_price},context.actor.id,transaction);
    if(item.processes.length) await repository.replaceProcesses(id,item.processes,context.actor.id,transaction);
    summary.added.push(lineNo); continue;
   }
   const fieldsChanged=LINE_FIELDS.some(field=>!same(field,values[field],before[field]));
   const processesChanged=processKey(item.processes)!==processKey(before.processes);
   if(fieldsChanged) await repository.updateLine({...values,id:before.id},context.actor.id,transaction);
   if(processesChanged) await repository.replaceProcesses(before.id,item.processes,context.actor.id,transaction);
   if(fieldsChanged || processesChanged) summary.updated.push(lineNo);
  }
  return summary;
 }
 // Kilitli sipariş + sürüm + durum denetimi.
 async function lockOrder(transaction,id,version,statuses,code='INVALID_ORDER_STATUS') {
  const order=found(await repository.getOrder(id,transaction,{lock:true}));
  if(order.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
  if(!statuses.includes(order.status)) throw new HttpError(409,code);
  return order;
 }
 // Onaylı siparişin açık kalemi (kilitli).
 async function openLine(transaction,order,lineId) {
  const line=(await repository.lockLines(order.id,transaction)).find(row=>row.id===lineId);
  if(!line) throw new HttpError(404,'NOT_FOUND');
  if(line.status!=='open') throw new HttpError(409,'LINE_NOT_OPEN');
  return line;
 }
 const bump=async(transaction,context,order)=>{if(!await repository.bumpVersion(order.id,order.version,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');};
 const result=async(transaction,id,status=200)=>({status,body:presentOrderResult(await repository.getOrder(id,transaction))});
 return {
  // Sayfalı liste.
  async listOrders(query) {
   const filter=orderListQuery(query);
   const page=await repository.transaction(t=>repository.listOrders(filter,t));
   return {items:page.items.map(presentOrderSummary),total:page.total,limit:filter.limit,offset:filter.offset};
  },
  // Ayrıntı.
  async getOrder(id) {
   const value=recordId(id);
   return repository.transaction(async t=>({item:presentOrder(found(await repository.getOrder(value,t)),await repository.getLines(value,t))}));
  },
  // Sipariş formu çıktısı (müşteriye sipariş onayı): sipariş ayrıntısı + firma (tedarikçi) + müşteri cari bilgisi + form doküman bilgisi.
  // Dondurulmaz; her istekte güncel kayıttan üretilir. İptal edilen kalemler, fiyatlar ve banka bilgisi çıktıya girmez.
  async getDocument(context,id) {
   const value=recordId(id);
   return repository.transaction(async t=>{
    const row=found(await repository.getOrder(value,t));
    // Fiyatlar formda yok (sipariş ekranıyla aynı); yanıttan da çıkarılır.
    const {subtotal,vat_rate,vat_amount,total,...detail}=presentOrder(row,(await repository.getLines(value,t)).filter(line=>line.status!=='cancelled'));
    const order={...detail,lines:detail.lines.map(({unit_price,line_total,...line})=>line)};
    const party=await parties.get(t,row.customer_party_id);
    if(party) await logSensitiveRead(t,context,party,{resourceType:'sales.orders',resourceId:order.id,purpose:'Sipariş formu çıktısı: müşteri vergi / kimlik numarası'});
    const {profile}=await companyProfile.get(t);
    return {item:{order,
     form:profile?{code:profile.order_form_code??null,published_on:profile.order_form_published_on??null,revision:profile.order_form_revision??null}:null,
     supplier:profile?{legal_name:profile.legal_name,short_name:profile.short_name,address:profile.address,tax_office:profile.tax_office??null,tax_id:profile.tax_id??null,
      email:profile.email??null,phone:profile.phone??null,contact_name:context.actor.full_name??null}:null,
     customer:{code:row.customer_code,legal_name:party?.legal_name??row.customer_name,address:partyAddress(party),tax_office:party?.tax_office??null,tax_id:party?.tax_id??null,
      contact_name:row.quote_contact_name??null,contact_email:row.quote_contact_email??null}}};
   });
  },
  // Sipariş formunda seçilebilecek dış proses türleri (etkinler).
  async listProcessTypes() {
   const rows=await repository.transaction(t=>processTypes.listActive(t));
   return {items:rows.map(row=>({id:String(row.id),name:row.name,default_stage:row.default_stage}))};
  },
  // Kabul edilmiş tekliften taslak sipariş: kalemler, para birimi ve şartlar kopyalanır; malzeme ve dış prosesler önceki siparişten önerilir.
  async convertQuote(context,quoteId,body) {
   const targetId=recordId(quoteId), input=convertInput(body);
   return runCommand(repository.transaction,context,{name:'sales.quotes.convert-to-order',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const quote=found(await repository.lockQuote(targetId,transaction));
    if(quote.status!=='accepted') throw new HttpError(409,'QUOTE_NOT_ACCEPTED');
    if(!quote.customer_active) throw new HttpError(422,'CUSTOMER_INACTIVE');
    const quoteLines=await repository.quoteLines(targetId,transaction);
    const known=new Set(quoteLines.map(line=>line.id));
    if(input.quoteLineIds?.some(id=>!known.has(id))) throw new HttpError(422,'UNKNOWN_QUOTE_LINE');
    const selected=input.quoteLineIds?quoteLines.filter(line=>input.quoteLineIds.includes(line.id)):quoteLines;
    if(!selected.length) throw new HttpError(422,'ORDER_HAS_NO_LINES');
    const partNos=selected.map(line=>line.part_no);
    const parts=new Map((await production.findParts(transaction,{customerId:quote.customer_id,partNos})).map(part=>[part.part_no,part]));
    const processes=await repository.lastProcesses(quote.customer_id,[...new Set(partNos)],transaction);
    const orderDate=input.order_date??await repository.today(transaction);
    const id=await repository.insertOrder({actorId:context.actor.id,customerId:quote.customer_id,quoteId:targetId,customer_po:input.customer_po,order_date:orderDate,
     currency:quote.currency,vat_rate:quote.vat_rate,delivery_place:quote.delivery_place,freight_by:quote.freight_by,payment_terms:quote.payment_terms},transaction);
    for(const [index,line] of selected.entries()) {
     const part=parts.get(line.part_no);
     const lineId=await repository.insertLine(id,{line_no:index+1,quote_line_id:line.id,part_no:line.part_no,description:line.description,drawing_revision:line.drawing_revision,
      quantity:line.quantity,unit_price:line.unit_price,due_date:null,lot_no:null,// Malzeme cinsi ve ölçü teklif kaleminden (K-102); boşsa parça kartından.
      material_grade:line.material_grade??part?.material_grade??null,material_standard:null,material_size:line.material_size??part?.material_size??null,customer_inspection_required:false},context.actor.id,transaction);
     const suggested=processes.get(line.part_no)??[];
     if(suggested.length) await repository.replaceProcesses(lineId,suggested,context.actor.id,transaction);
    }
    await audit(transaction,context,{action:'sales.order.created',entityType:'sales.orders',entityId:id,
     after:{quote_id:targetId,quote_number:quote.number,customer_id:quote.customer_id,customer_po:input.customer_po,order_date:orderDate,status:'draft',
      quote_line_ids:selected.map(line=>line.id)}});
    return result(transaction,id,201);
   });
  },
  // Taslak güncellemesi: tam başlık + kalemlerin tam listesi.
  async updateOrder(context,id,body) {
   const targetId=recordId(id), input=orderUpdateInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.update',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['draft'],'ORDER_NOT_EDITABLE');
    const before={},after={};
    for(const key of HEADER_FIELDS) if(!same(key,input.header[key],order[key])){before[key]=order[key]??null;after[key]=input.header[key];}
    if('due_date' in after) await checkDueDates(transaction,[after.due_date]);
    const lines=await syncDraftLines(transaction,context,order,input.lines);
    const linesChanged=lines.added.length+lines.updated.length+lines.removed.length>0;
    if(!Object.keys(after).length && !linesChanged) return {status:200,body:presentOrderResult(order)};
    if(!await repository.updateHeader(targetId,input.version,input.header,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.order.updated',entityType:'sales.orders',entityId:targetId,before,
     after:{...after,lines_added:lines.added,lines_updated:lines.updated,lines_removed:lines.removed}});
    return result(transaction,targetId);
   });
  },
  // Onay: parça kartları (K-032), sipariş iş emri numarası ve kalem iş emirleri tek transaction'da.
  async confirmOrder(context,id,body) {
   const targetId=recordId(id), input=confirmInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.confirm',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['draft']);
    if(!order.customer_active) throw new HttpError(422,'CUSTOMER_INACTIVE');
    if(order.quote_status!=='accepted') throw new HttpError(409,'QUOTE_NOT_ACCEPTED');
    const lines=await repository.lockLines(targetId,transaction);
    if(!lines.length) throw new HttpError(422,'ORDER_HAS_NO_LINES');
    if(!order.due_date) throw new HttpError(422,'DUE_DATE_REQUIRED');
    await checkDueDates(transaction,[order.due_date,...lines.map(line=>line.due_date)]);
    const baseNumber=await production.allocateOrderNumber(transaction,{actorId:context.actor.id});
    const workOrders=[],partsCreated=[];
    for(const line of lines) {
     const part=await production.ensurePartRevision(transaction,{customerId:order.customer_id,partNo:line.part_no,name:line.description,revision:line.drawing_revision,
      materialGrade:line.material_grade,materialSize:line.material_size},meta(context));
     if(part.partCreated) partsCreated.push(line.part_no);
     await repository.setLinePart(line.id,part,context.actor.id,transaction);
     const workOrder=await production.createWorkOrder(transaction,{baseNumber,lineNo:line.line_no,orderId:targetId,orderLineId:line.id,
      partRevisionId:part.partRevisionId,quantity:line.quantity},meta(context));
     workOrders.push(workOrder.number);
    }
    if(!await repository.confirm(targetId,input.version,baseNumber,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.order.confirmed',entityType:'sales.orders',entityId:targetId,before:{status:'draft'},
     after:{status:'confirmed',due_date:order.due_date,work_order_number:baseNumber,work_orders:workOrders,parts_created:partsCreated}});
    return result(transaction,targetId);
   });
  },
  // Sipariş iptali: taslak doğrudan; onaylıda açık kalemler ve iş emirleri de iptal olur.
  async cancelOrder(context,id,body) {
   const targetId=recordId(id), input=cancelInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.cancel',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['draft','confirmed']);
    let cancelledWorkOrders=[];
    if(order.status==='confirmed') {
     const open=(await repository.lockLines(targetId,transaction)).filter(line=>line.status==='open').map(line=>line.id);
     cancelledWorkOrders=await production.cancelWorkOrders(transaction,{orderLineIds:open,reason:input.reason},meta(context));
     await repository.cancelLines(open,input.reason,context.actor.id,transaction);
    }
    if(!await repository.cancel(targetId,input.version,input.reason,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.order.cancelled',entityType:'sales.orders',entityId:targetId,reason:input.reason,before:{status:order.status},
     after:{status:'cancelled',work_orders_cancelled:cancelledWorkOrders}});
    return result(transaction,targetId);
   });
  },
  // Onaylı siparişte kalem bilgisi: kafile no, malzeme, dış prosesler (adet, fiyat ve termin değişmez).
  async updateLineInfo(context,id,lineId,body) {
   const targetId=recordId(id), targetLine=recordId(lineId), input=lineInfoInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.update-line',parts:{id:targetId,lineId:targetLine,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['confirmed']);
    const line=await openLine(transaction,order,targetLine);
    await checkProcesses(transaction,[{processes:input.processes,before:line}]);
    const before={},after={};
    for(const key of ['lot_no','material_grade','material_standard','material_size','customer_inspection_required']) if((line[key]??null)!==input[key]){before[key]=line[key]??null;after[key]=input[key];}
    const processesChanged=processKey(input.processes)!==processKey(line.processes);
    if(!Object.keys(after).length && !processesChanged) return {status:200,body:presentOrderResult(order)};
    if(Object.keys(after).length) await repository.updateLineInfo(targetLine,input,context.actor.id,transaction);
    if(processesChanged) {
     await repository.replaceProcesses(targetLine,input.processes,context.actor.id,transaction);
     before.processes=line.processes;after.processes=input.processes;
    }
    await bump(transaction,context,order);
    await audit(transaction,context,{action:'sales.order-line.updated',entityType:'sales.order_lines',entityId:targetLine,before,after:{...after,line_no:line.line_no}});
    return result(transaction,targetId);
   });
  },
  // Sonradan gelen müşteri PO'su (K-105): onaylı (veya tamamlanmış) siparişe bir kez girilir; müşteri başına tekil, audit'e yazılır.
  async setCustomerPo(context,id,body) {
   const targetId=recordId(id), input=setPoInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.set-po',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['confirmed','completed']);
    if(order.customer_po) throw new HttpError(409,'CUSTOMER_PO_ALREADY_SET');
    if(!await repository.setCustomerPo(targetId,input.version,input.customer_po,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.order.customer-po-set',entityType:'sales.orders',entityId:targetId,before:{customer_po:null},
     after:{customer_po:input.customer_po,work_order_number:order.work_order_number??null}});
    return result(transaction,targetId);
   });
  },
  // Sipariş termini değişikliği: kendi termini olmayan bütün kalemler ve iş emirleri buna uyar; ilk termin korunur, gerekçe audit'te.
  async changeOrderDue(context,id,body) {
   const targetId=recordId(id), input=changeDueInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.change-order-due',parts:{id:targetId,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['confirmed']);
    if(order.due_date===input.due_date) return {status:200,body:presentOrderResult(order)};
    await checkDueDates(transaction,[input.due_date]);
    if(!await repository.changeOrderDue(targetId,input.version,input.due_date,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'sales.order.due-changed',entityType:'sales.orders',entityId:targetId,reason:input.reason,
     before:{due_date:order.due_date},after:{due_date:input.due_date,original_due_date:order.original_due_date}});
    return result(transaction,targetId);
   });
  },
  // Kalem termini: kendi tarihini verir veya kaldırır (null → sipariş termini); gerekçe audit'te. İş emri etkin termini okur.
  async changeDue(context,id,lineId,body) {
   const targetId=recordId(id), targetLine=recordId(lineId), input=changeDueInput(body,{nullable:true});
   return runCommand(repository.transaction,context,{name:'sales.orders.change-due',parts:{id:targetId,lineId:targetLine,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['confirmed']);
    const line=await openLine(transaction,order,targetLine);
    if((line.due_date??null)===input.due_date) return {status:200,body:presentOrderResult(order)};
    await checkDueDates(transaction,[input.due_date]);
    await repository.changeDue(targetLine,input.due_date,context.actor.id,transaction);
    await bump(transaction,context,order);
    await audit(transaction,context,{action:'sales.order-line.due-changed',entityType:'sales.order_lines',entityId:targetLine,reason:input.reason,
     before:{due_date:line.due_date??null},after:{due_date:input.due_date,order_due_date:order.due_date,line_no:line.line_no}});
    return result(transaction,targetId);
   });
  },
  // Kalem iptali: iş emri de iptal olur; açık kalem kalmazsa sipariş de iptal edilir.
  async cancelLine(context,id,lineId,body) {
   const targetId=recordId(id), targetLine=recordId(lineId), input=cancelInput(body);
   return runCommand(repository.transaction,context,{name:'sales.orders.cancel-line',parts:{id:targetId,lineId:targetLine,body:input},conflicts:ORDER_CONFLICTS},async transaction=>{
    const order=await lockOrder(transaction,targetId,input.version,['confirmed']);
    const line=await openLine(transaction,order,targetLine);
    const workOrders=await production.cancelWorkOrders(transaction,{orderLineIds:[targetLine],reason:input.reason},meta(context));
    await repository.cancelLines([targetLine],input.reason,context.actor.id,transaction);
    await audit(transaction,context,{action:'sales.order-line.cancelled',entityType:'sales.order_lines',entityId:targetLine,reason:input.reason,
     before:{status:'open'},after:{status:'cancelled',line_no:line.line_no,work_orders_cancelled:workOrders}});
    const remaining=(await repository.lockLines(targetId,transaction)).filter(row=>row.status==='open');
    if(remaining.length) await bump(transaction,context,order);
    else {
     if(!await repository.cancel(targetId,input.version,input.reason,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
     await audit(transaction,context,{action:'sales.order.cancelled',entityType:'sales.orders',entityId:targetId,reason:input.reason,before:{status:'confirmed'},
      after:{status:'cancelled',last_line_cancelled:line.line_no}});
    }
    return result(transaction,targetId);
   });
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / sipariş servisi (Adım 09, K-031…K-033).
 * Akış: kabul edilmiş teklif → taslak sipariş (müşteri PO zorunlu, kalemler teklif kaleminden) → düzenleme → onay. Onayda
 * tek transaction'da parça kartı/revizyonu açılır (production), siparişe IE-YYYY-NNNN verilir ve her kalem IE-YYYY-NNNN-NNN
 * iş emrini alır. Onaydan sonra adet ve fiyat değişmez; kafile no, malzeme ve dış prosesler düzenlenir, termin gerekçeyle
 * değişir (ilk termin saklanır), kalem veya sipariş iptal edilir. Termin siparişin üst kısmındadır ve onayda zorunludur; kalem
 * termini isteğe bağlıdır, boşsa sipariş termini geçerlidir; sipariş termini ayrı komutla değişir (planlanmış iş emirleri de iptal olur). Kafile no onayda boş
 * olabilir; üretime açmadan önce zorunluluğu rota adımında denetlenir. Her komut Idempotency-Key, iyimser kilit ve audit'lidir.
 */
