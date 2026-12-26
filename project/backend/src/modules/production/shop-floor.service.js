// İstemciye gösterilebilir hata.
import { missingKeyMeasurements,passedPieces } from './key-measurements.js';
import { HttpError } from '../../core/http-error.js';
// Kalite kararı izni (K-055): kontrol adımının kaydı da kalite kararıdır.
import { QUALITY_PERMISSIONS,isCmmStepName } from '../quality/index.js';
// Atölye terminali izni (K-063).
import { PRODUCTION_PERMISSIONS } from './policies.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId,onlyQuery,paging } from '../../core/validation.js';
// Girdi şemaları.
import { startInput,newSetupInput,firstPieceMeasureInput,firstPieceDecisionInput,recordInput,personInput,completeInput,dispositionInput,closeReworkInput,cancelEntryInput,
 boardQuery,skipRequestInput,skipDecisionInput } from './shop-floor.schemas.js';
// Miktarsız (yalnız başlat/bitir) yaşam döngüsü adımları: sipariş adımları.
export const NON_QUANTITY_CODES=Object.freeze(['raw_material_order','part_order','subcontract_order']);
// İlk ürün (FAI) adımları yan adımdır; ilk ürünler kafileye dahildir (K-052). Bitmeden seri adımlar başlamaz.
export const FIRST_ARTICLE_CODES=Object.freeze(['first_article_production','first_article_inspection']);
// NUMERIC(18,4) metin ↔ 1/10000 birim (BigInt): kayan nokta hatası olmadan toplama ve karşılaştırma (core/format.js; sevkiyat da kullanır).
import { units,unitsText } from '../../core/format.js';
export { units,unitsText };
const sum=list=>list.reduce((total,value)=>total+value,0n);
// Kısmi aktarım hesabı (K-045): her miktarlı adımın kullanılabilir adedi önceki miktarlı adımın sağlam adedidir (ilk miktarlı adımda iş emri adedi).
// sağlam = kayıtların sağlamı + uygunsuzluktan kurtarılan; tüketilen = kayıtların sağlam + hatalısı + reddedilen ilk parçalar.
// İlk ürünler kafileye dahildir (K-052): ilk ürün üretimi kafileden planlanan adedi kadar alır; kontrolünün sınırı üretiminin sağlamıdır.
// İlk ürünlerin tükettiği adet, sonraki ilk seri adımın kullanılabilir adedinden düşülür (seri talaşlı adımlar kalan parçaları işler);
// kabul edilen ilk ürünler planda işaretlenen seri adımda (first_articles_join, K-054) kafileye geri katılır; işaret yoksa içeride talaşlı
// olmayan ilk seri adımda (tesviye, dış proses, kontrol…). İlk ürün bazen bütün talaşlı operasyonlardan, bazen yalnız birinden geçer.
// Ofisten (Dış proses ekranı) yürüyen adım: yapılışı Dış proses veya Fason olan miktarlı ana adım. Tabletten önceden adet girilmiş eski adım
// tablette kalır (geriye uyumluluk). Sevkiyat adımı gibi tabletten işlenmez (K-077).
export const EXTERNAL_EXECUTIONS=Object.freeze(['external_process','subcontract']);
export const isOfficeExternal=op=>EXTERNAL_EXECUTIONS.includes(op.execution)&&op.quantity_step&&!op.side_step&&!(op.entry_count>0);
// Hazır parça (K-111): "Parça siparişi" adımına Dış proses ekranından gelen parça kaydı (malzeme tedarikçiden) açılabilir. Kayıt açıldıktan sonra adım ofisten yürür:
// gelen parça GKK'dan geçer, yarı mamul depoya girer; depodan üretime verilen adet sonraki miktarlı adımın kafilesi olur; bütün parti gelip karar verilince
// ve depodaki parça verilince adım kendiliğinden biter. Kayıt yoksa adım eskisi gibi tabletten (sipariş-sevk personeli) yürür.
export const isPurchasedPartStep=op=>op.type_code==='part_order';
export const isOfficeDriven=op=>isOfficeExternal(op)||(isPurchasedPartStep(op)&&units(op.external_sent??'0')>0n);
// finished (K-132): received = bitmiş ürün deposundan çekilen, stored = bu iş emrinden depoya giren adet (BigInt). Çekilen adet kadar az üretilir; bozulan parça
// yerine çekildiyse üretilecek adet azalmaz. Fazla üretim (extra_entries) girildiği adımın kullanılabilir adedine eklenir, sonraki adımlara sağlamla geçer.
const NO_FINISHED=Object.freeze({received:0n,stored:0n});
// İş emrinde kaybedilen (hatalı − kurtarılan + dış proseste kaybolan) adet; müşteri iadesi sevk edilmiş parçadır, sayılmaz.
function lostUnits(operations,nonconformances) {
 const own=nonconformances.filter(n=>n.source!=='customer_return'), added=own.filter(n=>['first_piece','quality_hold','customer_inspection'].includes(n.source));
 const lost=sum(operations.map(op=>units(op.nc_entries)+units(op.external_lost??'0')))+sum(added.map(n=>units(n.quantity)))-sum(own.map(n=>units(n.recovered_quantity)));
 return lost>0n?lost:0n;
}
export function computeFlow(workOrderQuantity,operations,nonconformances,finished=NO_FINISHED) {
 const ordered=units(workOrderQuantity);
 let needed=finished.received>0n?ordered-finished.received+lostUnits(operations,nonconformances):ordered;
 needed=needed>ordered?ordered:needed>0n?needed:0n;
 let machiningSeen=false, officeSeen=false;
 const byOperation=new Map();
 for(const item of nonconformances) byOperation.set(item.operation_id,[...(byOperation.get(item.operation_id)??[]),item]);
 let previousGood=null, previousHeld=0n, firstArticle=null;
 // Atlanan adım (K-136) adet akışına girmez: önceki adımın sağlamı doğrudan sonraki adıma geçer. İlk ürünlerin katılacağı adım atlandıysa sonraki seri adımda katılırlar.
 const explicitJoin=operations.findIndex(op=>op.first_articles_join===true), joinSkipped=operations[explicitJoin]?.skipped===true;
 return operations.map((op,position)=>{
  // Yarı mamul depo (K-078, K-088): GKK kabulünden henüz üretime verilmemiş adet (depo girişi bekleyen veya rafta) sonraki adıma geçmez.
  const waiting=units(op.external_accepted??'0')-units(op.external_forwarded??'0');
  const list=byOperation.get(op.id)??[], quantityStep=!NON_QUANTITY_CODES.includes(op.type_code)&&op.skipped!==true, side=FIRST_ARTICLE_CODES.includes(op.type_code);
  const recovered=sum(list.map(n=>units(n.recovered_quantity))), firstPiece=sum(list.filter(n=>n.source==='first_piece').map(n=>units(n.quantity)));
  // Kalite blokajı reddi (K-121) ve müşteri / denetçi muayenesi reddi (K-122): sağlam sayılmış parçadan hatalı bulunan adet sağlamdan düşer, hatalıya geçer;
  // kurtarılırsa (recovered) yeniden sağlam olur.
  const holdRejected=sum(list.filter(n=>n.source==='quality_hold'||n.source==='customer_inspection').map(n=>units(n.quantity)));
  // Dış proses / fason adımında gönderilip GKK kararı bekleyen (yolda veya karantinada) adet de tüketilmiş sayılır (K-077): yeniden gönderilemez, sonraki adıma geçmez.
  const good=units(op.good_entries)+recovered-holdRejected, nonconforming=units(op.nc_entries)+firstPiece+holdRejected, consumed=units(op.good_entries)+units(op.nc_entries)+firstPiece+units(op.external_open??'0')+units(op.external_lost??'0');
  const extra=units(op.extra_entries??'0'), source=previousGood===null&&quantityStep&&!side, shipping=op.type_code==='shipping';
  const lot=previousGood??needed, planned=op.planned_quantity===null||op.planned_quantity===undefined?lot:units(op.planned_quantity);
  let available=null, held=0n, attempts=0n;
  if(op.type_code==='first_article_production') {
   available=planned<lot?planned:lot;
   firstArticle={consumed,produced:good,accepted:good,deducted:false,rejoined:false};
  } else if(op.type_code==='first_article_inspection') {
   available=firstArticle?firstArticle.produced:planned;
   if(firstArticle) firstArticle.accepted=good;
  } else if(quantityStep) {
   available=lot;
   if(firstArticle && !firstArticle.deducted){available-=firstArticle.consumed;firstArticle.deducted=true;}
   if(firstArticle && !firstArticle.rejoined && (explicitJoin>=0?position===explicitJoin||(joinSkipped&&position>explicitJoin):!(op.execution==='in_house'&&op.category==='machining'))){available+=firstArticle.accepted;firstArticle.rejoined=true;if(source) attempts-=firstArticle.accepted;}
   if(source) attempts+=consumed+(firstArticle?.consumed??0n);
   available+=extra;
   if(shipping) available+=finished.received-finished.stored;
   else if(source && finished.received>0n && available<consumed) available=consumed;
   held=previousHeld;
   previousGood=good-waiting;previousHeld=waiting;
  } else if(isPurchasedPartStep(op) && units(op.external_sent??'0')>0n) {
   // Hazır parça (K-111): sonraki miktarlı adım yalnız depodan üretime verilen parçayı kullanır; depoda bekleyen "held" olur (K-104).
   // Depodayken reddedilen adet (blokaj reddi K-121, sahte parça K-128) depodan çıkmış sayılır ama kullanılamaz: kurtarılmadıkça sonraki adıma geçmez.
   const recoveredHold=sum(list.filter(n=>n.source==='quality_hold').map(n=>units(n.recovered_quantity)));
   previousGood=units(op.external_accepted??'0')-waiting-holdRejected+recoveredHold;previousHeld=waiting;attempts=units(op.external_sent??'0');
  }
  // held: önceki dış proses adımından depoda bekleyen adet; passed: bu adımdan sonrakine geçen (sağlam − depoda bekleyen).
  // Fazla üretim yalnız parçanın ilk işlendiği adımda (kafilenin başladığı adım veya ilk talaşlı adım) ve içeride yapılırken girilir.
  const machining=quantityStep&&!side&&op.category==='machining', extraAllowed=quantityStep&&!side&&!shipping&&!officeSeen&&(op.execution==='in_house'||op.execution==='purchase')&&(source||(machining&&!machiningSeen));
  if(machining) machiningSeen=true;
  if(isOfficeDriven({...op,quantity_step:quantityStep,side_step:side})) officeSeen=true;
  return {...op,quantity_step:quantityStep,side_step:side,needed,attempts:attempts+(source?0n:extra),extra,extra_allowed:extraAllowed,good,nonconforming,recovered,consumed,available,held,waiting,passed:good-waiting,
   open_nonconformances:list.filter(n=>n.status!=='closed').length};
 });
}
// Sevk edilebilir toplam (blokaj ve sevke ayrılan düşülmeden): sevkiyat adımı varsa ona gelen, yoksa son seri adımdan geçen adet ± bitmiş ürün deposu.
function shippableOf(flow,finished) {
 const shipping=flow.find(op=>op.type_code==='shipping'), last=[...flow].reverse().find(op=>op.quantity_step&&!op.side_step);
 return shipping?shipping.available-(shipping.consumed-units(shipping.shipped_quantity)):(last?last.passed:0n)+finished.received-finished.stored;
}
// İş emrinin bitmiş ürün deposundan çekebileceği en çok adet: sipariş + müşteriden dönen − kullanılabilir hâlde olan (üretimde, bitmiş veya daha önce çekilmiş).
export function finishedNeed(workOrderQuantity,flow,nonconformances,finished) {
 const returns=nonconformances.filter(n=>n.source==='customer_return'), returned=sum(returns.map(n=>units(n.quantity)))-sum(returns.map(n=>units(n.recovered_quantity)));
 const side=flow.some(op=>op.attempts>0n)?0n:sum(flow.filter(op=>op.type_code==='first_article_production').map(op=>op.consumed));
 const usable=sum(flow.map(op=>op.attempts))+side-lostUnits(flow,nonconformances)-finished.stored, left=units(workOrderQuantity)+returned-finished.received-usable;
 return left>0n?left:0n;
}
// Atlanabilecek adım türü (K-136): kontrol, ilk ürün ve sevkiyat adımları atlanamaz.
const skippable=op=>op.category!=='inspection'&&op.type_code!=='shipping'&&!FIRST_ARTICLE_CODES.includes(op.type_code);
// Atölyede bizde yürüyen adım: İmalat veya Hazır alım (K-069).
const internal=execution=>execution==='in_house'||execution==='purchase';
const nameOf=op=>[op.type_name,op.description].filter(Boolean).join(' / ');
// Ölçüm türü kontrolü: değişkende değer, nitelikte uygun/uygun değil.
function checkMeasurements(list,characteristics,{maxPiece=1}={}) {
 const map=new Map(characteristics.map(ch=>[ch.id,ch])), seen=new Set();
 for(const item of list) {
  const ch=map.get(item.characteristicId);
  if(!ch) throw new HttpError(422,'UNKNOWN_CHARACTERISTIC');
  if((ch.kind==='variable')!==(item.value!==null)) throw new HttpError(422,'INVALID_MEASUREMENT');
  if(item.pieceNo>maxPiece) throw new HttpError(422,'INVALID_MEASUREMENT');
  const key=item.pieceNo+':'+item.characteristicId;
  if(seen.has(key)) throw new HttpError(422,'DUPLICATE_MEASUREMENT');
  seen.add(key);
 }
}
// Adet kayıtlarının sağlam toplamı.
const goodOf=entries=>Number(unitsText(sum(entries.map(e=>units(e.good_quantity)))));
// Atölye servisi. pins: PIN doğrulaması (users); staff: personel okuyucusu (users); nonconformances, measurements: quality işlemleri.
export function createShopFloorService(repository,{pins,staff,nonconformances,measurements,maintenance,schedule=null,skills=null,trainings=null,scrapReasons=null,cmmPrograms=null,columnMappings=null}) {
 const meta=(context,reason=null)=>({actorId:context.actor.id,requestId:context.requestId,reason});
 const audit=(t,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},t);
 const requireQuality=person=>{if(person.department!=='quality') throw new HttpError(422,'QUALITY_STAFF_REQUIRED');};
 // Hesap kuralı (K-063): kontrol adımı dışındaki adımların başlat / yeni ayar / adet kaydı / bitir işlemleri yalnız atölye terminali izni olan
 // hesaptan yapılır; yalnız kalite izni olan hesap üretim adımına işlem giremez (K-055'in simetriği).
 const requireTerminal=(context,op)=>{
  if(internal(op.execution)&&op.category==='inspection') return;
  if(!context.actor.permissions.includes(PRODUCTION_PERMISSIONS.shopFloorUse)) throw new HttpError(403,'SHOP_TERMINAL_REQUIRED');
 };
 // Görev bazlı adım yetkisi (K-062). action 'start': başlat / yeni ayar; 'work': adet kaydı / bitir.
 // Sipariş-sevk, fason ve dış proses adımı: works_lifecycle. Hazır alım adımı İmalat gibi (sipariş: works_lifecycle; girdi kontrol: kalite; K-069). Kontrol adımı: kalite bölümü. Talaşlı adım: başlatma starts_machining, çalışma works_machining.
 // Elle/diğer adım (tesviye vb.): works_manual (kendi başlatır, adet girer, bitirir).
 const requireStepRole=(person,op,action)=>{
  const allowed=!internal(op.execution)||op.category==='lifecycle'?person.works_lifecycle:op.category==='inspection'?null
   :op.category==='machining'?(action==='work'?person.works_machining:person.starts_machining):person.works_manual;
  if(allowed===null) return requireQuality(person);
  if(allowed!==true) throw new HttpError(422,'STAFF_NOT_AUTHORIZED_FOR_STEP');
 };
 // İş emrinin adım durumları + akış + uygunsuzluklar.
 function externalRows(flow,quantity) {
  const total=flow[0]?.needed??units(quantity);
   return flow.map((op,index)=>({op,index})).filter(({op})=>isOfficeExternal(op)||isPurchasedPartStep(op)).map(({op,index})=>({id:op.id,step_no:op.step_no,name:nameOf(op),execution:isPurchasedPartStep(op)?'part':op.execution,
    status:op.status,process_type_id:op.process_type_id??null,process_standard:op.process_standard??null,available:isPurchasedPartStep(op)?total:op.available,remaining:isPurchasedPartStep(op)?total-units(op.external_sent??'0'):op.available-op.consumed,
    sent:units(op.external_sent),open:units(op.external_open),accepted:units(op.external_accepted),rejected:units(op.external_rejected),waiting:op.waiting,
    skip_pending:op.skip_request?.status==='pending',
    blocked:flow.slice(0,index).some(row=>(!row.quantity_step||row.side_step)&&row.status!=='completed')}));
 }
 // Tek sayfa için operasyon ve uygunsuzlukları iki toplu okumayla getir.
 async function flowsForOrders(t,orders) {
  const states=await repository.operationStates(orders.map(w=>w.id),t);
  const reports=await nonconformances.forOperations(states.map(op=>op.id),t);
  const group=(rows,key)=>{
   const groups=new Map();
   for(const row of rows){
    if(!groups.has(row[key])) groups.set(row[key],[]);
    groups.get(row[key]).push(row);
   }
   return groups;
  };
  const ops=group(states,'work_order_id'), byOperation=group(reports,'operation_id'), finished=await finishedOf(t,orders.map(w=>w.id));
  return new Map(orders.map(w=>{
   const list=ops.get(w.id)??[];
   return [w.id,computeFlow(w.quantity,list,list.flatMap(op=>byOperation.get(op.id)??[]),finished.get(w.id))];
  }));
 }
 // Bitmiş ürün deposu (K-132): iş emrine çekilen ve iş emrinden depoya giren adet.
 const finishedOf=async(t,ids)=>{const rows=await repository.finishedTotals(ids,t), map=new Map(rows.map(r=>[r.id,{received:units(r.received),stored:units(r.stored)}]));
  return new Map(ids.map(id=>[id,map.get(id)??NO_FINISHED]));};
 async function state(t,workOrder) {
  const operations=await repository.operationStates([workOrder.id],t);
  const reports=await nonconformances.forOperations(operations.map(op=>op.id),t);
  const finished=(await finishedOf(t,[workOrder.id])).get(workOrder.id);
  return {operations:computeFlow(workOrder.quantity,operations,reports,finished),reports,finished};
 }
 // Adımların ayrıntısı (ayarlar, kayıtlar, ölçümler, uygunsuzluklar, örnekleme).
 async function details(t,workOrder,flow,operations,{single=false}={}) {
  const ids=operations.map(op=>op.id);
  // Aynı transaction bağlantısında sorgular sırayla (pg aynı istemcide paralel sorguyu desteklemez).
  const characteristics=await repository.characteristics(ids,t), setups=await repository.setups(ids,t), entries=await repository.entries(ids,t), values=await measurements.forOperations(ids,t);
  const pick=(list,id)=>list.filter(row=>row.operation_id===id);
  const result=[];
  for(const op of operations) {
   const opEntries=pick(entries,op.id), opValues=pick(values,op.id), opReports=pick(flow.reports,op.id), opCharacteristics=pick(characteristics,op.id);
   const active=new Set(opEntries.filter(e=>e.check_status!=='cancelled').map(e=>e.id));
   const ratio=op.sheet_ratio??workOrder.measurement_ratio??null;
   const pieces=Number(unitsText(units(op.good_entries)+units(op.nc_entries)));
   const measured=new Set(opValues.filter(v=>v.context==='sample'&&active.has(v.entry_id)).map(v=>v.entry_id+':'+v.piece_no)).size;
   // office_external: dış proses / fason adımı ofisteki Dış proses ekranından yürür; tablet düğme göstermez (K-077).
   const item={skipped:op.skipped===true,skip_request:op.skip_request??null,skip_allowed:op.status==='planned'&&skippable(op),extra_allowed:op.extra_allowed,extra_quantity:unitsText(op.extra),id:op.id,step_no:op.step_no,name:nameOf(op),status:op.status,execution:op.execution,category:op.category??null,type_code:op.type_code??null,office_external:isOfficeDriven(op),
    quantity_step:op.quantity_step,side_step:op.side_step,short_close_reason:op.short_close_reason??null,first_piece_required:op.first_piece_required===true,first_piece_waived:op.first_piece_waived===true,first_articles_join:op.first_articles_join===true,requires_machine:op.execution==='in_house'&&Boolean(op.machine_group_id||op.requires_machine_group),
    machine_group_id:op.machine_group_id??null,machine_group_name:op.machine_group_name??null,planned_machine_code:op.planned_machine_code??null,document_no:op.document_no??null,
    planned_quantity:op.planned_quantity??null,notes:op.notes??null,started_at:op.started_at,started_by_name:op.started_by_name??null,completed_at:op.completed_at,
    completed_by_name:op.completed_by_name??null,
    available:op.available===null?null:unitsText(op.available),good:unitsText(op.good),lost_quantity:unitsText(units(op.external_lost??'0')),nonconforming:unitsText(op.nonconforming),recovered:unitsText(op.recovered),
    consumed:unitsText(op.consumed),remaining:op.available===null?null:unitsText(op.available-op.consumed),pending_entries:op.pending_entries,held_in_stock:unitsText(op.held??0n),
    open_nonconformances:op.open_nonconformances,pending_setups:op.pending_setups,
    last_setup:op.last_setup_id?{id:op.last_setup_id,setup_no:op.last_setup_no,first_piece_status:op.last_first_piece,machine_code:op.last_machine_code??null}:null,
    sampling:{ratio,required:ratio&&opCharacteristics.length?Math.ceil(pieces*Number(ratio)/100):0,measured},
    // Kritik ölçü (K-145): bu adımda geçer ölçülen parça; tablet kalan ölçümü sağlam adede göre hesaplar.
    good_recorded:goodOf(opEntries.filter(e=>active.has(e.id))),
    characteristics:opCharacteristics.map(({operation_id:_o,...ch})=>({...ch,...(ch.is_key?{key_measured:passedPieces(opValues.filter(v=>v.context==='sample'&&active.has(v.entry_id)),ch.id)}:{})})),
    setups:pick(setups,op.id).map(({operation_id:_o,...s})=>({...s,measurements:opValues.filter(v=>v.context==='first_piece'&&v.setup_id===s.id)})),
    entries:opEntries.map(({operation_id:_o,...e})=>({...e,measurements:opValues.filter(v=>v.entry_id===e.id),
     nonconformance_numbers:opReports.filter(n=>n.entry_id===e.id).map(n=>n.number)})),
    nonconformances:opReports.map(({operation_id:_o,...n})=>n)};
   if(single) {
    item.sheet=await repository.sheet(op.id,t);
    item.machines=await repository.machines(op.machine_group_id,t);
   }
   result.push(item);
  }
  return result;
 }
 const head=wo=>({id:wo.id,number:wo.number,status:wo.status,quantity:wo.quantity,measurement_ratio:wo.measurement_ratio??null,is_urgent:wo.is_urgent===true,
  urgent_note:wo.urgent_note??null,first_article_required:wo.first_article_required===true,part_no:wo.part_no,part_critical:wo.part_critical===true,part_name:wo.part_name,
  completed_quantity:wo.completed_quantity??null,drawing_revision:wo.drawing_revision??null,lot_no:wo.lot_no??null,material:[wo.material_grade,wo.material_standard,wo.material_size].filter(Boolean).join(' · ')||null,
  due_date:wo.due_date,customer_code:wo.customer_code});
 // Tek adım ayrıntısı (atölye ekranı).
 async function operationDetail(t,operationId) {
  const workOrderId=await repository.workOrderOf('operation',operationId,t);
  if(!workOrderId) throw new HttpError(404,'NOT_FOUND');
  const workOrder=found(await repository.workOrderHead(workOrderId,t)), flow=await state(t,workOrder);
  const op=flow.operations.find(row=>row.id===operationId);
  const [item]=await details(t,workOrder,flow,[op],{single:true});
  return {item:{...item,work_order:head(workOrder),steps:flow.operations.map(o=>({id:o.id,step_no:o.step_no,name:nameOf(o),status:o.status,skipped:o.skipped===true}))}};
 }
 // Atölye komutu: PIN doğrulaması (kendi transaction'ı) → idempotent komut → iş emri kilidi → güncel durum.
 async function act(context,{kind,id,name,input},work) {
  const targetId=recordId(id), {pin:_pin,...rest}=input;
  const person=await pins.verify(context,input.staffId,input.pin);
  return runCommand(repository.transaction,context,{name,parts:{id:targetId,body:rest}},async t=>{
   const workOrderId=await repository.workOrderOf(kind,targetId,t);
   if(!workOrderId) throw new HttpError(404,'NOT_FOUND');
   const workOrder=await repository.lockWorkOrder(workOrderId,t);
   return work(t,{workOrder,flow:await state(t,workOrder),person,targetId});
  });
 }
 const operationIn=(flow,id)=>{const index=flow.operations.findIndex(op=>op.id===id);return {op:flow.operations[index],index};};
 const operationAudit=(person,extra={})=>({staff_id:person.id,staff_name:person.full_name,...extra});
 // Başlama koşulu: önceki miktarsız ve ilk ürün adımları bitmiş, kaynak adımda sağlam parça var.
 function checkCanStart(operations,index) {
  const before=operations.slice(0,index);
  if(before.some(op=>(!op.quantity_step||op.side_step)&&op.status!=='completed')) throw new HttpError(409,'PREVIOUS_STEP_NOT_COMPLETED');
  // Kullanılabilir adet yoksa (kaynak adımda sağlam parça yok) başlamaz; ilk ürünlerin geri katıldığı adımda kabul edilen ilk ürünler de sayılır.
  const current=operations[index];
  // Önceki dış proses adımının kabul edilen parçaları depodaysa (K-088) hata, depodan üretime verilmesi gerektiğini söyler.
  if(current.quantity_step && current.available<=0n) throw new HttpError(409,current.held>0n?'STOCK_ISSUE_PENDING':'PREVIOUS_STEP_NO_GOOD');
 }
 // Adım atlama koşulu (K-136): istekte ve onayda aynı denetim.
 async function checkCanSkip(t,workOrder,flow,index) {
  if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
  const op=flow.operations[index];
  if(op.status!=='planned') throw new HttpError(409,'OPERATION_ALREADY_STARTED');
  if(!skippable(op)) throw new HttpError(409,'STEP_NOT_SKIPPABLE');
  // Sıra korunur: başlamış adımlar her zaman baştadır (plan düzeltme buna dayanır).
  if(flow.operations.slice(0,index).some(row=>row.status==='planned')) throw new HttpError(409,'PREVIOUS_STEP_NOT_STARTED');
  if(units(op.external_sent??'0')>0n) throw new HttpError(409,'OPERATION_ALREADY_STARTED');
  if(await repository.linkedPurchase(op.id,t)) throw new HttpError(409,'SKIP_PURCHASE_ORDER_LINKED');
  // Parçanın hiç işlenmeden sevk edilebilir hâle gelmemesi için en az bir seri adım kalmalı.
  const serial=row=>row.quantity_step&&!row.side_step&&row.type_code!=='shipping';
  if(serial(op) && !flow.operations.some(row=>row.id!==op.id&&serial(row))) throw new HttpError(409,'LAST_PRODUCTION_STEP');
 }
 // Makine: tezgâhlı adımda zorunlu, etkin tezgâh ve adımın grubunda olmalı.
 async function resolveMachine(t,op,machineId) {
  const needed=op.execution==='in_house'&&Boolean(op.machine_group_id||op.requires_machine_group);
  if(!machineId){if(needed) throw new HttpError(422,'MACHINE_REQUIRED');return null;}
  const machine=await repository.machine(machineId,t);
  if(!machine || !machine.active || machine.kind!=='machine') throw new HttpError(422,'INVALID_MACHINE');
  if(op.machine_group_id && machine.machine_group_id!==op.machine_group_id) throw new HttpError(422,'MACHINE_GROUP_MISMATCH');
  // Tezgâh kilidi (K-106): açık / süren arıza emri veya süren planlı bakım varsa 409 MACHINE_UNDER_MAINTENANCE.
  await maintenance.assertMachineAvailable(machine.id,t);
  return machine;
 }
 // Komut yanıtı kısadır: yalnız adım ve iş emri kimliği. Yanıt idempotency kaydına yazılır (en çok 64 KB); adımın bütün ayrıntısı
 // (ölçümler, kayıtlar) bu sınırı aşabildiği için ekran güncel hâli GET /shop-floor/operations/:id ile yeniden okur (teklifteki kural).
 const reply=(workOrder,operationId)=>({status:200,body:{item:{operation_id:String(operationId),work_order_id:String(workOrder.id)}}});
 // Sevkiyat adımı tabletten işlenmez; ofisteki sevk kaydıyla ilerler (Adım 12, K-066).
 // Dış proses / fason adımı da ofisteki Dış proses ekranından yürür (K-077).
 const forbidShipping=op=>{if(op.type_code==='shipping') throw new HttpError(409,'SHIPPING_FROM_OFFICE');if(isOfficeDriven(op)) throw new HttpError(409,'EXTERNAL_FROM_OFFICE');};
 // Sevk kaydı veya önceki adımın bitişi sonrası: sevkiyat adımını başlatır; önceki adımlar bitmiş ve bütün adet sevk edilmişse bitirir, son adımsa iş emrini tamamlar.
 async function shipmentChanged(t,meta,workOrderId) {
  const workOrder=await repository.workOrderHead(workOrderId,t);
  const {operations:flow,reports}=await state(t,workOrder), index=flow.findIndex(op=>op.type_code==='shipping');
  if(index<0 || workOrder.status!=='released') return {completed:workOrder.status==='completed'};
  const op=flow[index];
  if(units(op.shipped_quantity)<=0n) return {completed:false};
  const entry={actorId:meta.actorId,requestId:meta.requestId,entityType:'production.work_order_operations',entityId:op.id};
  let status=op.status;
  if(status==='planned') {
   await repository.startOperation(op.id,{staffId:null,firstPiece:false,actorId:meta.actorId},t);
   await repository.audit({...entry,action:'production.operation.started',before:{status:'planned'},after:{status:'started',work_order:workOrder.number,step_no:op.step_no,source:'shipment'}},t);
   status='started';
  }
  // Siparişin istediği adet (müşteriden dönen dahil) sevk edilince adım biter; artan parça (K-132) sonra da depoya alınabilir.
  const wanted=units(workOrder.quantity)+sum(reports.filter(n=>n.source==='customer_return').map(n=>units(n.quantity))), target=op.available<wanted?op.available:wanted;
  if(status!=='started' || flow.slice(0,index).some(row=>row.status!=='completed') || op.consumed<target || op.held>0n) return {completed:false};
  await repository.completeOperation(op.id,{staffId:null,reason:null,actorId:meta.actorId},t);
  await repository.audit({...entry,action:'production.operation.completed',before:{status:'started'},after:{status:'completed',work_order:workOrder.number,step_no:op.step_no,
   good:unitsText(op.good),source:'shipment'}},t);
  if(flow.some(row=>row.id!==op.id&&row.status!=='completed')) return {completed:false};
  await repository.completeWorkOrder(workOrder.id,{quantity:unitsText(op.good),actorId:meta.actorId},t);
  await repository.audit({actorId:meta.actorId,requestId:meta.requestId,action:'production.work-order.completed',entityType:'production.work_orders',entityId:workOrder.id,before:{status:'released'},
   after:{status:'completed',number:workOrder.number,quantity:workOrder.quantity,completed_quantity:unitsText(op.good)}},t);
  return {completed:true};
 }
 // Dış proses / fason adımları (K-077): gönderim kaydı adımı başlatır; önceki adımlar bitmiş, gönderilen her parti dönmüş ve GKK kararı verilmiş,
 // kullanılabilir adedin tamamı işlenmiş, açık UYG yoksa ve GKK'nın kabul ettiği parçaların tamamı yarı mamul depodan üretime verilmişse (K-104) adım biter.
// Parça depoda (depo girişi bekliyor veya rafta) iken adım "başladı"da kalır; atölye sıradaki adıma geçmiş gibi görünmez. Bütün adımlar bittiyse iş emri tamamlanır.
 async function externalChanged(t,meta,workOrderId) {
  const workOrder=await repository.workOrderHead(workOrderId,t);
  if(workOrder.status!=='released') return {completed:workOrder.status==='completed'};
  const {operations:flow,finished}=await state(t,workOrder);
  for(let index=0;index<flow.length;index++) {
   const op=flow[index];
   const part=isPurchasedPartStep(op);
   if(!(isOfficeExternal(op)||part) || units(op.external_sent)<=0n) continue;
   const entry={actorId:meta.actorId,requestId:meta.requestId,entityType:'production.work_order_operations',entityId:op.id};
   if(op.status==='planned') {
    await repository.startOperation(op.id,{staffId:null,firstPiece:false,actorId:meta.actorId},t);
    await repository.audit({...entry,action:'production.operation.started',before:{status:'planned'},after:{status:'started',work_order:workOrder.number,step_no:op.step_no,source:'external'}},t);
    flow[index]={...op,status:'started'};
   }
   const current=flow[index];
   if(current.status!=='started' || flow.slice(0,index).some(row=>row.status!=='completed')) continue;
   // Hazır parça adımı: iş emri adedi kadar parça gelip karara bağlanmış, ret UYG'leri kapanmış ve depodaki parça üretime verilmiş olmalı.
   if(part?units(current.external_open)>0n || units(current.external_sent)<current.needed || current.open_nonconformances || current.waiting>0n
    :units(current.external_open)>0n || current.consumed<current.available || current.open_nonconformances || current.held>0n || current.waiting>0n) continue;
   await repository.completeOperation(op.id,{staffId:null,reason:null,actorId:meta.actorId},t);
   await repository.audit({...entry,action:'production.operation.completed',before:{status:'started'},after:{status:'completed',work_order:workOrder.number,step_no:op.step_no,
    good:unitsText(op.good),nonconforming:unitsText(op.nonconforming),lost_quantity:unitsText(units(op.external_lost??'0')),source:'external'}},t);
   flow[index]={...current,status:'completed'};
  }
  // Son adım dış prosesse ve kabul edilen parça hâlâ depodaysa iş emri tamamlanmaz; depodan verilince (K-088) yeniden denenir.
  if(flow.some(row=>row.status!=='completed'||row.waiting>0n)) return {completed:false};
  const last=[...flow].reverse().find(row=>row.quantity_step&&!row.side_step), completed=last?unitsText(last.good+(last.type_code==='shipping'?0n:finished.received)):null;
  await repository.completeWorkOrder(workOrder.id,{quantity:completed,actorId:meta.actorId},t);
  await repository.audit({actorId:meta.actorId,requestId:meta.requestId,action:'production.work-order.completed',entityType:'production.work_orders',entityId:workOrder.id,before:{status:'released'},
   after:{status:'completed',number:workOrder.number,quantity:workOrder.quantity,completed_quantity:completed}},t);
  return {completed:true};
 }
 // Ofisten yürüyen adımlar (dış proses, sevkiyat) bir değişiklikten sonra yeniden değerlendirilir.
 async function officeStepsChanged(t,meta,workOrderId) {
  const result=await externalChanged(t,meta,workOrderId);
  return result.completed?result:shipmentChanged(t,meta,workOrderId);
 }
 return {
  // --- Sevkiyat (Adım 12): sales modülü çağırır, çağıranın transaction'ında. ---
  // İş emri satırını kilitler; başlığı döner (yoksa null).
  lockForShipment:(t,workOrderId)=>repository.lockWorkOrder(workOrderId,t),
  // Sevk edilebilir toplam adet (iş emri → BigInt 1/10000): sevkiyat adımı varsa ondan önceki miktarlı adımın sağlamı (tabletten eski usul girilmiş
  // kayıtlar düşülür), yoksa son seri adımın sağlamı. Sevke ayrılan ve sevk edilen adedi çağıran düşer.
  async shippableTotals(t,workOrders) {
   const flows=await flowsForOrders(t,workOrders), finished=await finishedOf(t,workOrders.map(w=>w.id));
   const result=new Map();
   for(const workOrder of workOrders) {
    result.set(workOrder.id,shippableOf(flows.get(workOrder.id),finished.get(workOrder.id)));
   }
   // Kalite blokajı (K-121): sevk edilecek parçalarda etkin blokaj adedi sevk edilemez.
   for(const row of await repository.shippingHolds(workOrders.map(w=>w.id),t)) result.set(row.id,(result.get(row.id)??0n)-units(row.quantity));
   return result;
  },
  shipmentChanged,
  // --- Bitmiş ürün deposu (K-132): stock modülü çağırır, çağıranın transaction'ında. ---
  async pullLimit(t,workOrder) {const flow=await state(t,workOrder);return finishedNeed(workOrder.quantity,flow.operations,flow.reports,flow.finished);},
  // Çekilen adet onaylandı. Sipariş tamamen depodan karşılanıyorsa ve hiç parça işlenmediyse sevkiyat dışındaki adımlar gerekçesiyle kapanır (yapılacak iş kalmadı).
  async finishedReceived(t,meta,workOrderId) {
   const workOrder=await repository.workOrderHead(workOrderId,t), flow=(await state(t,workOrder)).operations;
   if(workOrder.status==='released' && flow.length && flow[0].needed===0n && flow.every(op=>op.type_code==='shipping'||(op.attempts===0n&&op.consumed===0n))) {
    const reason='Bitmiş ürün deposundan karşılandı';
    for(const op of flow.filter(row=>row.type_code!=='shipping'&&row.status!=='completed')) {
     if(op.status==='planned') await repository.startOperation(op.id,{staffId:null,firstPiece:false,actorId:meta.actorId},t);
     await repository.completeOperation(op.id,{staffId:null,reason,actorId:meta.actorId},t);
     await repository.audit({actorId:meta.actorId,requestId:meta.requestId,action:'production.operation.completed',entityType:'production.work_order_operations',entityId:op.id,reason,before:{status:op.status},
      after:{status:'completed',work_order:workOrder.number,step_no:op.step_no,source:'finished-stock'}},t);
    }
   }
   return officeStepsChanged(t,meta,workOrderId);
  },
  // Müşteri iadesi (K-115): iade UYG'sinin bağlanacağı adım — sevkiyat adımından önceki (yoksa son) miktarlı, yan olmayan adım. Kurtarılan adet bu adımın
  // sağlamına eklenir ve sevk edilebilir adede yeniden girer.
  async returnStep(t,workOrder) {
   const flow=(await state(t,workOrder)).operations, index=flow.findIndex(op=>op.type_code==='shipping');
   const before=index<0?flow:flow.slice(0,index);
   const op=[...before].reverse().find(row=>row.quantity_step&&!row.side_step);
   return op?{id:op.id,step_no:op.step_no}:null;
  },
  // --- Dış proses (K-077): external modülü çağırır, çağıranın transaction'ında. ---
  lockForExternal:(t,workOrderId)=>repository.lockWorkOrder(workOrderId,t),
  // İş emrinin ofisten yürüyen dış proses / fason adımları: kalan gönderilebilir adet (BigInt) ve engel (önceki miktarsız / ilk ürün adımı bitmemiş).
  async externalSteps(t,workOrder) {
   const flow=(await state(t,workOrder)).operations;
   return externalRows(flow,workOrder.quantity);
  },
  async externalStepsForOrders(t,orders) {
   const flows=await flowsForOrders(t,orders);
   return new Map(orders.map(w=>[w.id,externalRows(flows.get(w.id),w.quantity)]));
  },
  externalChanged:officeStepsChanged,
  // Yarı mamul çıkışı (K-088): dış proses adımından sonraki miktarlı adım (yoksa null: iş emrinin son adımı, parça sevkiyata gider) ve adımın depoda bekleyen adedi.
  async semiFinishedTarget(t,workOrder,operationId) {
   const flow=(await state(t,workOrder)).operations, index=flow.findIndex(op=>op.id===operationId);
   if(index<0) return null;
   const next=flow.slice(index+1).find(op=>op.quantity_step&&!op.side_step)??null;
   return {waiting:flow[index].waiting,next:next?{id:next.id,step_no:next.step_no,name:nameOf(next),status:next.status}:null};
  },
  // Personel seçim listesi (PIN durumu ile; özet yok).
  async staffList() {
   // Yetkinlikler (K-117): tablet talaşlı adımda eksik / süresi geçmiş yetkinliği uyarı olarak gösterir; işlem durmaz.
   const [rows,owned,reasons,mappings,lacking]=await repository.transaction(async t=>{const list=await staff.listActive(t);
    return [list,skills?await skills.forStaff(t,list.map(row=>row.id)):[],scrapReasons?await scrapReasons.list(t,{activeOnly:true}):[],
     columnMappings?await columnMappings.active(t):[],trainings?await trainings.forStaff(t,list.map(row=>row.id)):[]];});
   return {items:rows.map(row=>({id:row.id,skills:owned.filter(k=>k.staff_id===row.id).map(({staff_id:_s,...k})=>k),
    // Eksik eğitimler (K-140): yalnız uyarı.
    trainings:lacking.filter(k=>k.staff_id===row.id).map(({topic,state})=>({topic,state})),full_name:row.full_name,employee_no:row.employee_no??null,job_title_name:row.job_title_name,department:row.department,
    starts_machining:row.starts_machining===true,works_machining:row.works_machining===true,works_manual:row.works_manual===true,works_lifecycle:row.works_lifecycle===true,
    has_pin:row.has_pin===true,pin_temporary:row.pin_temporary===true,pin_locked:row.pin_locked===true})),
    // Hurda / uygunsuzluk nedenleri (K-117): kalite kararında seçilir.
    scrap_reasons:reasons.map(r=>({id:r.id,code:r.code,name:r.name})),
    // CMM rapor sütun eşleme şablonları (K-120): tablette rapordan ölçü doldurma.
    cmm_mappings:mappings};
  },
  // Atölye panosu: üretimdeki iş emirleri ve adımlarının durumu.
  async board(query) {
   const filter=boardQuery(query);
   return repository.transaction(async t=>{
    const workOrders=await repository.board(filter,t);
    const next_offset=workOrders.length>100?filter.offset+100:null;
    if(next_offset!==null) workOrders.pop();
    const flows=await flowsForOrders(t,workOrders);
    const plan=schedule&&workOrders.length?await schedule.positions(t):new Map();
    return {next_offset,items:workOrders.map(wo=>{
     const operations=flows.get(wo.id);
     const current=operations.find(op=>op.status!=='completed')??null;
     return {...head(wo),current_step_id:current?.id??null,operations:operations.map(op=>({id:op.id,step_no:op.step_no,name:nameOf(op),status:op.status,skipped:op.skipped===true,skip_pending:op.status==='planned'&&op.skip_request?.status==='pending',
      quantity_step:op.quantity_step,machine_group_id:op.machine_group_id??null,machine_group_name:op.machine_group_name??null,first_piece_required:op.first_piece_required===true,
      available:op.available===null?null:unitsText(op.available),good:unitsText(op.good),nonconforming:unitsText(op.nonconforming),
      remaining:op.available===null?null:unitsText(op.available-op.consumed),pending_entries:op.pending_entries,held_in_stock:unitsText(op.held??0n),open_nonconformances:op.open_nonconformances,
      lost_quantity:unitsText(units(op.external_lost??'0')),first_piece_status:op.last_first_piece??null,machine_code:op.last_machine_code??null,schedule:op.status==='planned'?plan.get(op.id)??null:null}))};
    })};
   });
  },
  // Adım ayrıntısı.
  operation:id=>repository.transaction(t=>operationDetail(t,recordId(id))),
  // Kalite kutusu: kontrol bekleyen kayıtlar, ilk parça kararları, açık uygunsuzluklar.
  async inbox(query={}) {
   onlyQuery(query,['offset']);
   const {offset}=paging(query);
   return repository.transaction(async t=>{
    const entries=await repository.pendingEntries(t,offset), setups=await repository.pendingSetups(t,offset);
    // Uygunsuzlukların tamamı yalnızca ilk sayfada gelir.
    const reports=offset===0?await nonconformances.openList(t):[];
    const next_offset=entries.length>200||setups.length>200?offset+200:null;
    if(entries.length>200) entries.pop();
    if(setups.length>200) setups.pop();
    return {next_offset,entries,setups,nonconformances:reports.map(row=>({id:row.id,number:row.number,status:row.status,source:row.source,quantity:row.quantity,description:row.description,
     work_order_id:row.work_order_id,work_order_number:row.work_order_number,part_no:row.part_no,operation_id:row.operation_id,step_no:row.step_no,
     operation_name:[row.operation_name,row.operation_description].filter(Boolean).join(' / '),detected_by_name:row.detected_by_name,
     detected_at:row.detected_at instanceof Date?row.detected_at.toISOString():row.detected_at}))};
   });
  },
  // Ofis: iş emrinin bütün adımlarının ilerlemesi (kayıtlar, ayarlar, ölçümler, uygunsuzluklar).
  async progress(id) {
   const value=recordId(id);
   return repository.transaction(async t=>{
    const workOrder=found(await repository.workOrderHead(value,t)), flow=await state(t,workOrder);
    return {item:{work_order:head(workOrder),operations:await details(t,workOrder,flow,flow.operations)}};
   });
  },
  // FRM-10 için (çağıranın transaction'ında): adım başına ilerleme ve ölçümler.
  async documentData(t,workOrderId) {
   const workOrder=await repository.workOrderHead(workOrderId,t);
   if(!workOrder) return [];
   const flow=await state(t,workOrder);
   return details(t,workOrder,flow,flow.operations);
  },
  // Başlat (K-043): personel + PIN; tezgâhlı adımda makine; talaşlı adımda ayar 1 açılır ve ilk parça beklenir (K-047).
  async start(context,id,body) {
   const input=startInput(body);
   return act(context,{kind:'operation',id,name:'production.operations.start',input},async(t,{workOrder,flow,person,targetId})=>{
    if(workOrder.status!=='released') throw new HttpError(409,'WORK_ORDER_NOT_RELEASED');
    const {op,index}=operationIn(flow,targetId);
    forbidShipping(op);
    if(op.status!=='planned') throw new HttpError(409,'OPERATION_ALREADY_STARTED');
    if(op.skip_request?.status==='pending') throw new HttpError(409,'SKIP_REQUEST_PENDING');
    checkCanStart(flow.operations,index);
    // CMM ölçüm adımı (adında "CMM" geçen kontrol adımı) parça revizyonunun geçerli CMM programı olmadan başlamaz (K-119).
    if(cmmPrograms && op.category==='inspection' && isCmmStepName(op.type_name)) await cmmPrograms.assertProgramForWorkOrder(workOrder.id,t);
    // Depo (K-081): iş emrine malzeme tahsis edildiyse ilk talaşlı adım, tahsisler çıkış fişiyle verilmeden başlamaz.
    const firstMachining=op.category==='machining'&&!flow.operations.slice(0,index).some(row=>row.category==='machining'&&row.status!=='planned'&&!row.skipped);
    if(firstMachining && await repository.unissuedMaterials(workOrder.id,t)) throw new HttpError(409,'MATERIAL_NOT_ISSUED');
    requireTerminal(context,op);
    requireStepRole(person,op,'start');
    const machine=await resolveMachine(t,op,input.machineId);
    // Planlanandan farklı tezgâh (K-061): gerekçe zorunlu; ayara ve audit'e yazılır.
    const deviates=Boolean(machine&&op.machine_id&&machine.id!==op.machine_id);
    if(deviates && !input.machineReason) throw new HttpError(422,'MACHINE_CHANGE_REASON_REQUIRED');
    const machineReason=deviates?input.machineReason:null;
    // İlk parça onayı yalnız CNC (tezgâh gruplu) talaşlı adımda (K-051) ve planda kapatılmadıysa (K-053).
    const firstPiece=op.execution==='in_house'&&op.category==='machining'&&Boolean(op.machine_group_id||op.requires_machine_group)&&op.first_piece_waived!==true;
    await repository.startOperation(targetId,{staffId:person.id,firstPiece,actorId:context.actor.id},t);
    let setup=null;
    if(op.quantity_step && (firstPiece||machine)) setup=await repository.insertSetup(targetId,{machineId:machine?.id??null,reason:machineReason,staffId:person.id,
     firstPieceStatus:firstPiece?'pending':'not_required',actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation.started',entityType:'production.work_order_operations',entityId:targetId,before:{status:'planned'},reason:machineReason,
     after:operationAudit(person,{status:'started',work_order:workOrder.number,step_no:op.step_no,machine:machine?.code??null,...(deviates?{planned_machine:op.planned_machine_code}:{}),first_piece_required:firstPiece,first_piece_waived:op.first_piece_waived===true,setup_no:setup?.setup_no??null})});
    return reply(workOrder,targetId);
   });
  },
  // Yeni ayar: tezgâh, program veya bağlama değişikliği; talaşlı adımda ilk parça yeniden istenir.
  async newSetup(context,id,body) {
   const input=newSetupInput(body);
   return act(context,{kind:'operation',id,name:'production.operations.new-setup',input},async(t,{workOrder,flow,person,targetId})=>{
    const {op}=operationIn(flow,targetId);
    if(op.status!=='started') throw new HttpError(409,'OPERATION_NOT_STARTED');
    if(!op.quantity_step || !(op.first_piece_required || op.machine_group_id || op.requires_machine_group)) throw new HttpError(409,'SETUP_NOT_APPLICABLE');
    if(op.last_first_piece==='pending') throw new HttpError(409,'FIRST_PIECE_PENDING');
    requireTerminal(context,op);
    requireStepRole(person,op,'start');
    const machine=await resolveMachine(t,op,input.machineId);
    const setup=await repository.insertSetup(targetId,{machineId:machine?.id??null,reason:input.reason,staffId:person.id,
     firstPieceStatus:op.first_piece_required?'pending':'not_required',actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation.setup-started',entityType:'production.operation_setups',entityId:setup.id,reason:input.reason,
     after:operationAudit(person,{work_order:workOrder.number,step_no:op.step_no,setup_no:setup.setup_no,machine:machine?.code??null,
      ...(machine&&op.machine_id&&machine.id!==op.machine_id?{planned_machine:op.planned_machine_code}:{}),first_piece_required:op.first_piece_required===true})});
    return reply(workOrder,targetId);
   });
  },
  // İlk parça ölçümü (parça 1): ölçen kişi PIN'iyle; sonuç limitlerle DB'de hesaplanır, tolerans dışı değer saklanır.
  async measureFirstPiece(context,id,body) {
   const input=firstPieceMeasureInput(body);
   return act(context,{kind:'setup',id,name:'production.first-piece.measure',input},async(t,{workOrder,flow,person,targetId})=>{
    // İlk parçayı kalite ölçer (K-055).
    requireQuality(person);
    const setup=await repository.setup(targetId,t), {op}=operationIn(flow,setup.operation_id);
    if(op.status!=='started') throw new HttpError(409,'OPERATION_NOT_STARTED');
    if(setup.first_piece_status!=='pending' || op.last_setup_id!==setup.id) throw new HttpError(409,'FIRST_PIECE_NOT_PENDING');
    const characteristics=await repository.characteristics([op.id],t);
    if(!characteristics.length) throw new HttpError(422,'NO_CHARACTERISTICS');
    checkMeasurements(input.measurements,characteristics);
    const saved=await measurements.insert(t,input.measurements.map(m=>({context:'first_piece',setupId:setup.id,pieceNo:1,value:m.value,ok:m.ok,instrument:m.instrument,
     staffId:person.id,characteristicId:m.characteristicId})),meta(context));
    await audit(t,context,{action:'quality.first-piece.measured',entityType:'production.operation_setups',entityId:setup.id,
     after:operationAudit(person,{work_order:workOrder.number,step_no:op.step_no,setup_no:setup.setup_no,measurements:saved.length,failed:saved.filter(m=>m.result==='fail').length})});
    return reply(workOrder,op.id);
   });
  },
  // İlk parça kararı (kalite): onayda bütün ölçüler ölçülmüş ve hepsi uygun olmalı; red uygunsuzluk raporu açar (1 adet), ayar durur.
  async decideFirstPiece(context,id,body) {
   const input=firstPieceDecisionInput(body);
   return act(context,{kind:'setup',id,name:'production.first-piece.decide',input},async(t,{workOrder,flow,person,targetId})=>{
    requireQuality(person);
    const setup=await repository.setup(targetId,t), {op}=operationIn(flow,setup.operation_id);
    if(op.status!=='started') throw new HttpError(409,'OPERATION_NOT_STARTED');
    if(setup.first_piece_status!=='pending' || op.last_setup_id!==setup.id) throw new HttpError(409,'FIRST_PIECE_NOT_PENDING');
    let report=null;
    if(input.decision==='approved') {
     const characteristics=await repository.characteristics([op.id],t);
     const values=(await measurements.forOperations([op.id],t)).filter(m=>m.context==='first_piece'&&m.setup_id===setup.id);
     if(characteristics.some(ch=>!values.some(m=>m.characteristic_id===ch.id))) throw new HttpError(422,'FIRST_PIECE_NOT_MEASURED');
     if(values.some(m=>m.result==='fail')) throw new HttpError(422,'FIRST_PIECE_HAS_FAILURES');
    } else {
     if(op.available-op.consumed<units('1')) throw new HttpError(409,'QUANTITY_EXCEEDS_AVAILABLE');
     report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:op.id,setupId:setup.id,source:'first_piece',quantity:'1',description:input.description,
      staffId:person.id},meta(context));
    }
    await repository.decideSetup(setup.id,{status:input.decision,staffId:person.id,note:input.note,actorId:context.actor.id},t);
    await audit(t,context,{action:input.decision==='approved'?'quality.first-piece.approved':'quality.first-piece.rejected',entityType:'production.operation_setups',entityId:setup.id,
     before:{first_piece_status:'pending'},after:operationAudit(person,{first_piece_status:input.decision,work_order:workOrder.number,step_no:op.step_no,setup_no:setup.setup_no,
      nonconformance:report?.number??null})});
    return reply(workOrder,op.id);
   });
  },
  // Adet kaydı: kısmi aktarım sınırı, ilk parça onayı, örnek ölçümleri; tolerans dışı parça hatalı sayılmalı; hatalı adet uygunsuzluk açar.
  async record(context,id,body) {
   const input=recordInput(body);
   return act(context,{kind:'operation',id,name:'production.operations.record',input},async(t,{workOrder,flow,person,targetId})=>{
    const {op}=operationIn(flow,targetId);
    forbidShipping(op);
    if(op.status!=='started') throw new HttpError(409,'OPERATION_NOT_STARTED');
    if(!op.quantity_step) throw new HttpError(409,'NOT_A_QUANTITY_STEP');
    if(op.first_piece_required && op.last_first_piece!=='approved') throw new HttpError(409,'FIRST_PIECE_NOT_APPROVED');
    requireTerminal(context,op);
    requireStepRole(person,op,'work');
    const inspection=op.category==='inspection';
    // Kontrol adımının kaydı ikinci onay beklemez (K-051); bu yüzden kalite hesabı ve kalite personeli ister (K-055).
    if(inspection) {
     if(!context.actor.permissions.includes(QUALITY_PERMISSIONS.inspectionsDecide)) throw new HttpError(403,'QUALITY_ACCOUNT_REQUIRED');
     requireQuality(person);
    }
    const total=units(input.good)+units(input.nonconforming);
    // Fazla üretim (K-132): malzemeden fazla parça çıktıysa operatör ayrıca onaylayarak girer; aşan kısım kayıtta saklanır.
    const extra=op.consumed+total>op.available?op.consumed+total-op.available:0n;
    if(extra>0n && !op.extra_allowed) throw new HttpError(409,'QUANTITY_EXCEEDS_AVAILABLE');
    if(extra>0n && !input.extraConfirmed) throw new HttpError(409,'EXTRA_NOT_CONFIRMED');
    const characteristics=await repository.characteristics([op.id],t);
    checkMeasurements(input.measurements,characteristics,{maxPiece:Number(input.good)+Number(input.nonconforming)});
    // Kritik ölçü (K-145): önceki geçerli kayıtların ölçümleri.
    const keyed=Number(input.good)>0&&characteristics.some(ch=>ch.is_key);
    const earlier=keyed?(await repository.entries([op.id],t)).filter(e=>e.check_status!=='cancelled'):[], active=new Set(earlier.map(e=>e.id));
    const previous=keyed?(await measurements.forOperations([op.id],t)).filter(v=>v.context==='sample'&&active.has(v.entry_id)):[];
    const entry=await repository.insertEntry(targetId,{setupId:op.last_setup_id??null,staffId:person.id,good:input.good,nonconforming:input.nonconforming,extra:unitsText(extra),notes:input.notes,
     approved:inspection,actorId:context.actor.id},t);
    const saved=await measurements.insert(t,input.measurements.map(m=>({context:'sample',entryId:entry.id,setupId:op.last_setup_id??null,pieceNo:m.pieceNo,value:m.value,ok:m.ok,
     instrument:m.instrument,staffId:person.id,characteristicId:m.characteristicId})),meta(context));
    const failedPieces=new Set(saved.filter(m=>m.result==='fail').map(m=>m.piece_no)).size;
    if(failedPieces>Number(input.nonconforming)) throw new HttpError(422,'FAILED_PIECES_NOT_COUNTED');
    if(keyed && missingKeyMeasurements({characteristics,previous,saved,good:goodOf(earlier),adding:Number(input.good)}).length) throw new HttpError(422,'KEY_MEASUREMENTS_MISSING');
    let report=null;
    if(Number(input.nonconforming)>0) report=await nonconformances.open(t,{workOrderId:workOrder.id,operationId:op.id,entryId:entry.id,source:inspection?'inspection':'production',
     quantity:input.nonconforming,description:input.description,staffId:person.id},meta(context));
    await audit(t,context,{action:'production.operation.recorded',entityType:'production.operation_entries',entityId:entry.id,
     after:operationAudit(person,{work_order:workOrder.number,step_no:op.step_no,entry_no:entry.entry_no,good_quantity:input.good,nonconforming_quantity:input.nonconforming,...(extra>0n?{extra_quantity:unitsText(extra)}:{}),
      measurements:saved.length,failed_pieces:failedPieces,nonconformance:report?.number??null,check_status:inspection?'approved':'pending'})});
    return reply(workOrder,targetId);
   });
  },
  // Kontrol eden onayı (K-046): kalite bölümü, gerçekleştirenden farklı kişi.
  async checkEntry(context,id,body) {
   const input=personInput(body);
   return act(context,{kind:'entry',id,name:'production.operation-entries.check',input},async(t,{workOrder,flow,person,targetId})=>{
    requireQuality(person);
    const entry=found(await repository.entry(targetId,t)), {op}=operationIn(flow,entry.operation_id);
    if(entry.check_status!=='pending') throw new HttpError(409,'ENTRY_NOT_PENDING');
    if(entry.performed_by_staff_id===person.id) throw new HttpError(422,'SELF_CHECK_NOT_ALLOWED');
    await repository.approveEntry(targetId,{staffId:person.id,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation-entry.checked',entityType:'production.operation_entries',entityId:targetId,before:{check_status:'pending'},
     after:operationAudit(person,{check_status:'approved',work_order:workOrder.number,step_no:op.step_no,entry_no:entry.entry_no})});
    return reply(workOrder,op.id);
   });
  },
  // Adımı bitir: önceki adımlar bitmiş; miktarlı adımda kayıt var, hepsi onaylı, açık uygunsuzluk ve bekleyen ilk parça yok. Kalan adet varsa
  // eksik kapatma gerekçesi zorunlu (K-051). Son adım iş emrini tamamlar; tamamlanan adet son seri adımın sağlamıdır.
  async complete(context,id,body) {
   const input=completeInput(body);
   return act(context,{kind:'operation',id,name:'production.operations.complete',input},async(t,{workOrder,flow,person,targetId})=>{
    const {op,index}=operationIn(flow,targetId);
    forbidShipping(op);
    if(op.status!=='started') throw new HttpError(409,'OPERATION_NOT_STARTED');
    // Önceki dış proses adımının parçaları yarı mamul depodaysa (K-088, K-104) önce bu söylenir: o adım da depo boşalınca biter.
    if(op.quantity_step && op.held>0n) throw new HttpError(409,'STOCK_ISSUE_PENDING');
    if(flow.operations.slice(0,index).some(row=>row.status!=='completed')) throw new HttpError(409,'PREVIOUS_STEP_NOT_COMPLETED');
    requireTerminal(context,op);
    requireStepRole(person,op,'work');
    if(op.quantity_step) {
     if(!op.entry_count) throw new HttpError(422,'NO_ENTRIES');
     if(op.pending_entries) throw new HttpError(409,'ENTRIES_PENDING_CHECK');
     if(op.open_nonconformances) throw new HttpError(409,'NONCONFORMANCE_OPEN');
     if(op.pending_setups) throw new HttpError(409,'FIRST_PIECE_PENDING');
     // Önceki dış proses adımından depoda bekleyen parça varken adım kapanmaz (K-088): önce depodan üretime verilir.
     if(op.held>0n) throw new HttpError(409,'STOCK_ISSUE_PENDING');
    }
    const short=op.quantity_step&&op.available-op.consumed>0n;
    if(short && !input.reason) throw new HttpError(422,'SHORT_CLOSE_REASON_REQUIRED');
    await repository.completeOperation(targetId,{staffId:person.id,reason:short?input.reason:null,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation.completed',entityType:'production.work_order_operations',entityId:targetId,before:{status:'started'},
     after:operationAudit(person,{status:'completed',work_order:workOrder.number,step_no:op.step_no,good:unitsText(op.good),nonconforming:unitsText(op.nonconforming),
      ...(short?{short_closed:true,remaining:unitsText(op.available-op.consumed),short_close_reason:input.reason}:{})})});
    if(flow.operations.every(row=>row.id===targetId||row.status==='completed')) {
     const last=[...flow.operations].reverse().find(row=>row.quantity_step&&!row.side_step), completed=last?unitsText(last.good+(last.type_code==='shipping'?0n:flow.finished.received)):null;
     await repository.completeWorkOrder(workOrder.id,{quantity:completed,actorId:context.actor.id},t);
     await audit(t,context,{action:'production.work-order.completed',entityType:'production.work_orders',entityId:workOrder.id,before:{status:'released'},
      after:{status:'completed',number:workOrder.number,quantity:workOrder.quantity,completed_quantity:completed}});
    }
    // Dış proses veya sevkiyat adımı bu adımı bekliyorduysa (bütün adet dönmüş / sevk edilmiş) şimdi biter; son adımsa iş emri tamamlanır.
    else await officeStepsChanged(t,{actorId:context.actor.id,requestId:context.requestId},workOrder.id);
    return reply(workOrder,targetId);
   });
  },
  // Adım atlama isteği (K-136): atölyede herhangi bir personel PIN'iyle, gerekçeyle açar; karar gelene kadar adım başlatılamaz.
  async requestSkip(context,id,body) {
   const input=skipRequestInput(body);
   return act(context,{kind:'operation',id,name:'production.operations.request-skip',input},async(t,{workOrder,flow,person,targetId})=>{
    const {op,index}=operationIn(flow,targetId);
    if(op.skip_request?.status==='pending') throw new HttpError(409,'SKIP_REQUEST_PENDING');
    await checkCanSkip(t,workOrder,flow,index);
    const row=await repository.insertSkip({workOrderId:workOrder.id,operationId:op.id,stepNo:op.step_no,stepName:nameOf(op),reason:input.reason,staffId:person.id,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation.skip-requested',entityType:'production.operation_skip_requests',entityId:row.id,reason:input.reason,
     after:operationAudit(person,{status:'pending',work_order:workOrder.number,step_no:op.step_no,step_name:nameOf(op)})});
    return reply(workOrder,targetId);
   });
  },
  // İsteği geri alma (atölye): adım yeniden başlatılabilir.
  async withdrawSkip(context,id,body) {
   return act(context,{kind:'skip',id,name:'production.skip-requests.withdraw',input:personInput(body)},async(t,{workOrder,person,targetId})=>{
    const row=await repository.skip(targetId,t);
    if(row.status!=='pending') throw new HttpError(409,'SKIP_REQUEST_CLOSED');
    await repository.closeSkip(targetId,{status:'withdrawn',staffId:person.id,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation.skip-withdrawn',entityType:'production.operation_skip_requests',entityId:targetId,before:{status:'pending'},
     after:operationAudit(person,{status:'withdrawn',work_order:workOrder.number,step_no:row.step_no,step_name:row.step_name})});
    return reply(workOrder,row.operation_id);
   });
  },
  // Karar bekleyen istekler (ofis).
  async skipRequests(actor,query={}) {
   onlyQuery(query,['work_order_id','offset']);
   const {offset}=paging(query), workOrderId=query.work_order_id===undefined?null:recordId(query.work_order_id);
   const items=await repository.transaction(t=>repository.pendingSkips(t,{workOrderId,offset}));
   const next_offset=items.length>100?offset+100:null;
   if(next_offset!==null) items.pop();
   const approver=actor.permissions.includes(PRODUCTION_PERMISSIONS.skipApprove);
   return {items:items.map(({project_manager_user_id:manager,...item})=>({...item,project_manager_has_account:Boolean(manager),may_decide:approver||manager===String(actor.id)})),next_offset};
  },
  // Karar: iş emrinde seçilen proje yöneticisi veya adım atlama onayı izni olan (proje yöneticisi yoksa / izindeyse) kendi hesabından verir (PIN yok). Onayda adım atlanır; bekleyen ofis adımları ve iş emri yeniden değerlendirilir.
  async decideSkip(context,id,body) {
   const targetId=recordId(id), input=skipDecisionInput(body);
   return runCommand(repository.transaction,context,{name:'production.skip-requests.decide',parts:{id:targetId,body:input}},async t=>{
    const workOrderId=await repository.workOrderOf('skip',targetId,t);
    if(!workOrderId) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await repository.lockWorkOrder(workOrderId,t), row=found(await repository.skip(targetId,t));
    if(!context.actor.permissions.includes(PRODUCTION_PERMISSIONS.skipApprove) && await repository.projectManagerUser(workOrderId,t)!==String(context.actor.id)) throw new HttpError(403,'NOT_PROJECT_MANAGER');
    if(row.status!=='pending') throw new HttpError(409,'SKIP_REQUEST_CLOSED');
    if(row.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const approved=input.decision==='approved', entry={actorId:context.actor.id,requestId:context.requestId}, about={work_order:workOrder.number,step_no:row.step_no,step_name:row.step_name};
    if(approved) {
     const flow=await state(t,workOrder);
     await checkCanSkip(t,workOrder,flow,operationIn(flow,row.operation_id).index);
     await repository.skipOperation(row.operation_id,{actorId:context.actor.id},t);
     await repository.audit({...entry,action:'production.operation.skipped',entityType:'production.work_order_operations',entityId:row.operation_id,reason:row.reason,before:{status:'planned'},
      after:{status:'completed',skipped:true,...about}},t);
    }
    await repository.closeSkip(targetId,{status:input.decision,note:input.note,actorId:context.actor.id},t);
    await repository.audit({...entry,action:approved?'production.operation.skip-approved':'production.operation.skip-rejected',entityType:'production.operation_skip_requests',entityId:targetId,reason:input.note,
     before:{status:'pending'},after:{status:input.decision,...about}},t);
    if(approved) await officeStepsChanged(t,entry,workOrder.id);
    return {status:200,body:{item:{id:targetId,status:input.decision,work_order_id:String(workOrder.id)}}};
   });
  },
  // Uygunsuzluk kararı (K-049): kalite personeli; olduğu gibi kullanmada müşteri sapma no zorunlu.
  async disposition(context,id,body) {
   const input=dispositionInput(body);
   return act(context,{kind:'nonconformance',id,name:'quality.nonconformances.disposition',input},async(t,{workOrder,person,targetId})=>{
    requireQuality(person);
    const report=await nonconformances.decide(t,targetId,{disposition:input.disposition,note:input.note,deviationNo:input.deviationNo,staffId:person.id,reasonId:input.reasonId},meta(context));
    // GKK reddinin UYG'si kapanınca dış proses adımı bitebilir.
    await officeStepsChanged(t,meta(context),workOrder.id);
    return reply(workOrder,report.operation_id);
   });
  },
  // Yeniden işlem sonrası kalite kontrolü: kabul edilen adet sağlama döner.
  async closeRework(context,id,body) {
   const input=closeReworkInput(body);
   return act(context,{kind:'nonconformance',id,name:'quality.nonconformances.close-rework',input},async(t,{workOrder,person,targetId})=>{
    requireQuality(person);
    const report=await nonconformances.closeRework(t,targetId,{accepted:input.accepted,note:input.note,staffId:person.id},meta(context));
    await officeStepsChanged(t,meta(context),workOrder.id);
    return reply(workOrder,report.operation_id);
   });
  },
  // Ofis: yanlış adet kaydını gerekçeyle iptal (silinmez). Uygunsuzluk açılmış veya sonraki adımın kullandığı adet iptal edilemez.
  async cancelEntry(context,id,body) {
   const targetId=recordId(id), input=cancelEntryInput(body);
   return runCommand(repository.transaction,context,{name:'production.operation-entries.cancel',parts:{id:targetId,body:input}},async t=>{
    const workOrderId=await repository.workOrderOf('entry',targetId,t);
    if(!workOrderId) throw new HttpError(404,'NOT_FOUND');
    const workOrder=await repository.lockWorkOrder(workOrderId,t), flow=await state(t,workOrder);
    const entry=found(await repository.entry(targetId,t)), {op,index}=operationIn(flow,entry.operation_id);
    if(entry.check_status==='cancelled') throw new HttpError(409,'ENTRY_ALREADY_CANCELLED');
    if(op.status==='completed') throw new HttpError(409,'OPERATION_COMPLETED');
    if(flow.reports.some(n=>n.entry_id===entry.id)) throw new HttpError(409,'ENTRY_HAS_NONCONFORMANCE');
    // Kayıt çıkarılmış hâliyle akış yeniden hesaplanır: herhangi bir adımın tükettiği adet kullanılabilir adedini aşacaksa iptal edilemez.
    const without=flow.operations.map(row=>row.id===op.id?{...row,good_entries:unitsText(units(row.good_entries)-units(entry.good_quantity)),
     nc_entries:unitsText(units(row.nc_entries)-units(entry.nonconforming_quantity)),extra_entries:unitsText(units(row.extra_entries??'0')-units(entry.extra_quantity))}:row);
    const after=computeFlow(workOrder.quantity,without,flow.reports,flow.finished);
    if(after.some(row=>row.quantity_step&&row.consumed>row.available) || shippableOf(after,flow.finished)<0n) throw new HttpError(409,'ENTRY_QUANTITY_USED');
    await repository.cancelEntry(targetId,{reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.operation-entry.cancelled',entityType:'production.operation_entries',entityId:targetId,reason:input.reason,
     before:{check_status:entry.check_status},after:{check_status:'cancelled',work_order:workOrder.number,step_no:op.step_no,entry_no:entry.entry_no,
      good_quantity:entry.good_quantity,nonconforming_quantity:entry.nonconforming_quantity}});
    return reply(workOrder,op.id);
   });
  },
  // Kendi PIN'ini belirleme (geçici PIN sonrası).
  changePin:(context,body)=>pins.change(context,body??{}),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / atölye servisi (Adım 11, K-043…K-049; B04, B06).
 * Tablet ortak hesapla açık kalır; her komutta işlemi yapan personel PIN'iyle tanınır (users/pin.js), audit'e personel kimliği yazılır.
 * Akış: Başlat (makine; talaşlı adımda ayar + ilk parça bekler) → ilk parça ölçümü → kalite kararı (onay / red + UYG) → adet kaydı
 * (kısmi aktarım sınırı, örnek ölçümler, hatalı adet → UYG) → kontrol eden onayı (kalite, farklı kişi) → Bitir (önceki adımlar bitmiş,
 * kayıtlar onaylı, açık UYG yok) → son adımda iş emri tamamlanır. Her komut iş emri satırını kilitler; Idempotency-Key ile tek kez
 * işlenir; PIN istek özetine girmez. Uygunsuzluk ve ölçüm kayıtları quality modülünün işlemleriyle aynı transaction'da yazılır.
 * Komut yanıtı yalnız {operation_id, work_order_id} içerir (idempotency kaydı 64 KB ile sınırlı; çok ölçümlü adımın ayrıntısı bunu aşar);
 * ekran adımın güncel hâlini GET ile okur.
 */
