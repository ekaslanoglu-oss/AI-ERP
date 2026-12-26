// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId,onlyQuery,paging,searchText,bad,bodyId } from '../../core/validation.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Girdi şemaları ve numara biçimleri.
import { partListQuery,partUpdateInput,workOrderListQuery,markUrgentInput,formatOrderWorkOrderNumber,formatWorkOrderNumber } from './schemas.js';
// Yanıt biçimleri.
import { productionRow,presentPart,presentPartOrder,presentWorkOrder,presentWorkOrderGroups } from './presenter.js';
// Parça kartı ve iş emri uçlarının servisi.
export function createProductionService(repository) {
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 return {
  async productionRows(type,raw,id){
   const rev=type==='part-revisions';
   onlyQuery(raw,id!==undefined?[]:['limit','offset','q',...(rev?['part_id','status']:['work_order_id','status'])]);
   if(raw.status!==undefined&&!(rev?['draft','released','obsolete']:['planned','started','completed']).includes(raw.status))throw bad('INVALID_FILTER');
   const filter={...paging(raw),q:searchText(raw.q),status:raw.status};
   if(id!==undefined)filter.id=recordId(id);
   if(raw.part_id!==undefined)filter.part=bodyId(raw.part_id,'INVALID_FILTER');
   if(raw.work_order_id!==undefined)filter.work=bodyId(raw.work_order_id,'INVALID_FILTER');
   const rows=await repository.transaction(t=>repository.productionRows(type,filter,t));
   if(filter.id)return {item:productionRow(type,found(rows[0]))};
   return {items:rows.slice(0,filter.limit).map(r=>productionRow(type,r)),limit:filter.limit,offset:filter.offset,has_more:rows.length>filter.limit};
  },
  async orderHistory(id,raw){
   onlyQuery(raw,['limit','offset','revision_id']);
   const part=recordId(id),{offset,limit}=paging(raw),revision=raw.revision_id===undefined?null:bodyId(raw.revision_id,'INVALID_FILTER');
   return repository.transaction(async t=>{
    const item=found(await repository.getPart(part,t));
    if(revision&&!item.revisions.some(r=>String(r.id)===revision))throw bad('INVALID_FILTER');
    const rows=await repository.partOrders(part,t,{revision,limit:limit+1,offset});
    return {items:rows.slice(0,limit).map(presentPartOrder),limit,offset,has_more:rows.length>limit};
   });
  },
  // Parça listesi.
  async listParts(query) {
   const filter=partListQuery(query);
   const page=await repository.transaction(t=>repository.listParts(filter,t));
   return {items:page.items.map(presentPart),total:page.total,limit:filter.limit,offset:filter.offset};
  },
  // Parça ayrıntısı ve sipariş geçmişi.
  async getPart(id,params={}) {
   onlyQuery(params,['history']);
   if(params.history!==undefined&&params.history!=='separate')throw bad('INVALID_FILTER');
   const value=recordId(id);
   return repository.transaction(async t=>{
    const part=found(await repository.getPart(value,t));
    if(params.history==='separate')return {item:presentPart(part)};
    return {item:{...presentPart(part),orders:(await repository.partOrders(value,t)).map(presentPartOrder)}};
   });
  },
  // Parça kartı güncellemesi (ad, malzeme önerisi, etkinlik).
  async updatePart(context,id,body) {
   const targetId=recordId(id), input=partUpdateInput(body);
   return runCommand(repository.transaction,context,{name:'production.parts.update',parts:{id:targetId,body:input}},async transaction=>{
    const part=found(await repository.getPart(targetId,transaction,{lock:true}));
    if(part.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const before={},after={};
    input.is_critical??=part.is_critical;
    for(const key of ['name','material_grade','material_size','active','is_critical']) if((part[key]??null)!==(input[key]??null)){before[key]=part[key]??null;after[key]=input[key];}
    if(Object.keys(after).length) {
     if(!await repository.updatePart(targetId,input.version,input,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
     await audit(transaction,context,{action:'production.part.updated',entityType:'production.parts',entityId:targetId,before,after});
    }
    return {status:200,body:{item:presentPart(await repository.getPart(targetId,transaction))}};
   });
  },
  // Gruplu iş emri listesi.
  async listWorkOrders(query) {
   const filter=workOrderListQuery(query);
   const page=await repository.transaction(async t=>({...await repository.listWorkOrderGroups(filter,t),due_soon_days:await repository.dueSoonDays(t)}));
   return {items:presentWorkOrderGroups(page),due_soon_days:page.due_soon_days,active_count:page.active_count,overdue_count:page.overdue_count,total:page.total,limit:filter.limit,offset:filter.offset};
  },
  // İş emri ayrıntısı.
  async getWorkOrder(id) {
   const value=recordId(id);
   return {item:presentWorkOrder(found(await repository.transaction(t=>repository.getWorkOrder(value,t))))};
  },
  // Acil işareti koyar/kaldırır (yalnız planlanmış iş emri).
  async markUrgent(context,id,body) {
   const targetId=recordId(id), input=markUrgentInput(body);
   return runCommand(repository.transaction,context,{name:'production.work-orders.mark-urgent',parts:{id:targetId,body:input}},async transaction=>{
    const current=found(await repository.getWorkOrder(targetId,transaction,{lock:true}));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(!['planned','released'].includes(current.status)) throw new HttpError(409,'WORK_ORDER_NOT_OPEN');
    if(current.is_urgent!==input.urgent || (current.urgent_note??null)!==input.note) {
     if(!await repository.setUrgent(targetId,input.version,input,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
     await audit(transaction,context,{action:input.urgent?'production.work-order.urgent-marked':'production.work-order.urgent-cleared',entityType:'production.work_orders',
      entityId:targetId,before:{is_urgent:current.is_urgent,urgent_note:current.urgent_note??null},after:{is_urgent:input.urgent,urgent_note:input.note}});
    }
    return {status:200,body:{item:presentWorkOrder(await repository.getWorkOrder(targetId,transaction))}};
   });
  },
 };
}
// sales modülünün sipariş onayı/iptali için çağıranın transaction'ında çalışan işlemler.
export function createProductionOperations(repository) {
 const audit=(transaction,{actorId,requestId,reason=null},entry)=>repository.audit({...entry,actorId,requestId,reason},transaction);
 return Object.freeze({
  // Müşteri + parça no listesine göre mevcut parça kartları (sipariş taslağında malzeme önerisi).
  findParts:(transaction,{customerId,partNos})=>repository.findParts(customerId,[...new Set(partNos)],transaction),
  // Sipariş iş emri numarası: IE-YYYY-NNNN (yıllık sayaç; transaction geri alınırsa sayaç da geri alınır).
  async allocateOrderNumber(transaction,{actorId}) {
   const year=await repository.year(transaction);
   return formatOrderWorkOrderNumber(year,await nextNumber(transaction,{kind:'production.work-order',year,actorId}));
  },
  // Parça kartı ve revizyonunu bulur, yoksa açar (K-032). Pasif parça 422. Malzeme verilmişse karttaki öneri güncellenir.
  async ensurePartRevision(transaction,{customerId,partNo,name,revision,materialGrade,materialSize},meta) {
   let part=await repository.lockPartByNumber(customerId,partNo,transaction), created=false;
   if(!part) {
    const id=await repository.insertPart({customerId,partNo,name,materialGrade,materialSize},meta.actorId,transaction);
    part=await repository.lockPartByNumber(customerId,partNo,transaction);
    if(id) {
     created=true;
     await audit(transaction,meta,{action:'production.part.created',entityType:'production.parts',entityId:id,
      after:{customer_id:customerId,part_no:partNo,name,material_grade:materialGrade,material_size:materialSize}});
    }
   }
   if(!part.active) throw new HttpError(422,'PART_INACTIVE');
   const grade=materialGrade??part.material_grade??null, size=materialSize??part.material_size??null;
   if(!created && (grade!==(part.material_grade??null) || size!==(part.material_size??null))) {
    await repository.updatePartMaterial(part.id,{materialGrade:grade,materialSize:size},meta.actorId,transaction);
    await audit(transaction,meta,{action:'production.part.updated',entityType:'production.parts',entityId:part.id,
     before:{material_grade:part.material_grade??null,material_size:part.material_size??null},after:{material_grade:grade,material_size:size}});
   }
   // Taslak veya geçersiz revizyonla sipariş onaylanmaz (K-116); yeni revizyon yayında açılır (K-032).
   const existing=await repository.findRevision(part.id,revision,transaction);
   if(existing?.status==='obsolete') throw new HttpError(422,'PART_REVISION_OBSOLETE');
   if(existing?.status==='draft') throw new HttpError(422,'PART_REVISION_NOT_RELEASED');
   let revisionId=existing?.id??null;
   if(!revisionId) {
    revisionId=await repository.insertRevision(part.id,revision,meta.actorId,transaction);
    await audit(transaction,meta,{action:'production.part-revision.created',entityType:'production.part_revisions',entityId:revisionId,after:{part_id:part.id,revision}});
   }
   return {partId:part.id,partRevisionId:revisionId,partCreated:created};
  },
  // Kalem iş emri açar: numara = sipariş numarası + kalem eki.
  async createWorkOrder(transaction,{baseNumber,lineNo,orderId,orderLineId,partRevisionId,quantity},meta) {
   const number=formatWorkOrderNumber(baseNumber,lineNo);
   const id=await repository.insertWorkOrder({number,orderId,orderLineId,partRevisionId,quantity},meta.actorId,transaction);
   await audit(transaction,meta,{action:'production.work-order.created',entityType:'production.work_orders',entityId:id,
    after:{number,order_id:orderId,order_line_id:orderLineId,part_revision_id:partRevisionId,quantity,status:'planned'}});
   return {id,number};
  },
  // Kalemlerin açık iş emirlerini iptal eder. Üretime açılmış iş emri de, hiçbir adımı başlamadıysa iptal edilir; başlamış adım 409.
  async cancelWorkOrders(transaction,{orderLineIds,reason},meta) {
   const open=await repository.lockOpenWorkOrders(orderLineIds,transaction);
   if(open.some(row=>!['planned','released'].includes(row.status))) throw new HttpError(409,'WORK_ORDER_STARTED');
   // Adım 11: herhangi bir adımı başlamış iş emri iptal edilemez.
   if((await repository.startedWorkOrders(open.map(row=>row.id),transaction)).length) throw new HttpError(409,'WORK_ORDER_STARTED');
   // Bitmiş ürün deposundan parça çekilmiş veya istenmiş iş emri iptal edilemez: parça kaybolur (K-132).
   if((await repository.finishedLinked(open.map(row=>row.id),transaction)).length) throw new HttpError(409,'FINISHED_GOODS_LINKED');
   await repository.cancelWorkOrders(open.map(row=>row.id),reason,meta.actorId,transaction);
   for(const row of open) await audit(transaction,{...meta,reason},{action:'production.work-order.cancelled',entityType:'production.work_orders',entityId:row.id,
    before:{status:row.status},after:{status:'cancelled',number:row.number}});
   return open.map(row=>row.number);
  },
  // Siparişin iş emirleri (sipariş ekranı için).
  orderWorkOrders:(transaction,orderId)=>repository.orderWorkOrders(orderId,transaction),
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / servis (Adım 09).
 * API: parça kartı listesi/ayrıntısı/güncellemesi; gruplu iş emri listesi, ayrıntı, acil işareti. Her komut Idempotency-Key,
 * iyimser kilit ve audit'lidir.
 * Operasyonlar (createProductionOperations): sales sipariş onayı ve iptali bunları kendi transaction'ında çağırır. Parça kartı
 * yoksa açılır (eşzamanlı onayda tekillik kısıtı + kilitli yeniden okuma), revizyon yoksa eklenir; iş emri numarası
 * IE-YYYY-NNNN-NNN. Bütün yazmalar audit'lidir.
 */
