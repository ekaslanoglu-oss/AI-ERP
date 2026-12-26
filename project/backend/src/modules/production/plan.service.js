// Ortak biçim yardımcıları (core/format.js).
import { iso,trimDecimal } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId,onlyQuery,paging } from '../../core/validation.js';
// Girdi şemaları.
import { planInput,releaseInput,templateQuery,COVER_FIELDS,STAFF_FIELDS } from './plan.schemas.js';
// Şablon adımları (sistem işlem türü kodları). Hazır alımda yalnız bunlar (K-040).
const TEMPLATE_HEAD={purchase:['part_order','incoming_inspection'],in_house:['raw_material_order','raw_material_inspection'],subcontract:['subcontract_order','incoming_inspection']};
const TEMPLATE_TAIL=['final_inspection','packaging','shipping'];
// Ölçü (karakteristik) girilebilen adımlar: içeride talaşlı ve kontrol adımları (K-048).
const MEASURED_CATEGORIES=['machining','inspection'];
const FIRST_ARTICLE=['first_article_production','first_article_inspection'];
// Hazır alım adımında yalnız sipariş/sevk ve kontrol türleri (K-069).
const PURCHASE_CATEGORIES=['lifecycle','inspection'];
// İşlem türü bu yapılış şeklinde seçilebilir mi (K-058, K-069)? Dış proseste işlem türü yoktur.
const executionAllowed=(type,execution)=>!type||execution==='external_process'||(execution==='purchase'?PURCHASE_CATEGORIES.includes(type.category)
 :execution==='subcontract'?type.subcontract_allowed===true:type.in_house_allowed===true);
// Atölyede bizde yürüyen adım: İmalat veya Hazır alım (sipariş/kontrol adımı kendi personelimizle yürür).
const internal=execution=>execution==='in_house'||execution==='purchase';
const SHEET_KEYS=['sequence_label','fixture_no','vise_no','cam_program_no','cam_program_revision','cycle_minutes','setup_minutes','raw_material_size','measurement_ratio','notes','sub_operations','tools'];
const normalizeSheet=sheet=>sheet?Object.fromEntries(SHEET_KEYS.map(key=>[key,['sub_operations','tools'].includes(key)?(sheet[key]??[]):['cycle_minutes','setup_minutes','measurement_ratio'].includes(key)?trimDecimal(sheet[key]):(sheet[key]??null)])):null;
const OPERATION_KEYS=['execution','operation_type_id','process_type_id','machine_group_id','machine_id','description','document_no','planned_quantity','notes','process_standard'];
const CHARACTERISTIC_KEYS=['balloon_no','description','kind','nominal','lower_limit','upper_limit','unit','instrument','is_key','key_interval'];
const normalizeCharacteristic=ch=>Object.fromEntries(CHARACTERISTIC_KEYS.map(key=>[key,['nominal','lower_limit','upper_limit'].includes(key)?trimDecimal(ch[key]):key==='is_key'?ch.is_key===true:(ch[key]??null)]));
const normalizeOperation=item=>({...Object.fromEntries(OPERATION_KEYS.map(key=>[key,key==='planned_quantity'?trimDecimal(item[key]):(item[key]??null)])),sheet:normalizeSheet(item.sheet),
 characteristics:(item.characteristics??[]).map(normalizeCharacteristic),first_piece_waived:item.first_piece_waived===true,first_articles_join:item.first_articles_join===true});
// Plan yanıtı.
function presentPlan(row,operations) {
 return {id:row.id,number:row.number,status:row.status,quantity:row.quantity,version:row.version,is_urgent:row.is_urgent===true,
  ...Object.fromEntries(COVER_FIELDS.map(key=>[key,row[key]??(key==='first_article_required'?false:null)])),
  material_ready_confirmed_at:iso(row.material_ready_confirmed_at),material_ready_confirmed_by_name:row.material_ready_confirmed_by_name??null,
  released_at:iso(row.released_at),released_by_name:row.released_by_name??null,completed_at:iso(row.completed_at),
  order:{id:row.order_id,work_order_number:row.work_order_number,customer_po:row.customer_po,status:row.order_status,due_date:row.order_due_date},
  line:{id:row.order_line_id,line_no:row.line_no,part_no:row.part_no,part_critical:row.part_critical===true,description:row.description,drawing_revision:row.drawing_revision,quantity:row.line_quantity,
   lot_no:row.lot_no,material_grade:row.material_grade,material_standard:row.material_standard??null,material_size:row.material_size,due_date:row.due_date,
   // Siparişteki dış prosesler (K-070): işlem sırasında bulunmaları zorunlu.
   processes:(row.line_processes??[]).map(item=>({process_type_id:String(item.process_type_id),stage:item.stage,name:item.name??null,standard:item.standard??null}))},
  customer:{code:row.customer_code,name:row.customer_name},operations:operations.map(presentOperation)};
}
const presentOperation=op=>({id:op.id,step_no:op.step_no,execution:op.execution,operation_type_id:op.operation_type_id,operation_type_name:op.operation_type_name??null,
 operation_type_code:op.operation_type_code??null,operation_category:op.operation_category??null,requires_machine_group:op.requires_machine_group===true,
 process_type_id:op.process_type_id,process_type_name:op.process_type_name??null,machine_group_id:op.machine_group_id,machine_group_name:op.machine_group_name??null,
 machine_id:op.machine_id,machine_code:op.machine_code??null,description:op.description??null,document_no:op.document_no??null,planned_quantity:op.planned_quantity??null,
 notes:op.notes??null,process_standard:op.process_standard??null,status:op.status,skipped:op.skipped===true,sheet:op.sheet?normalizeSheet(op.sheet):null,
 characteristics:(op.characteristics??[]).map(ch=>({id:ch.id,...normalizeCharacteristic(ch)})),first_piece_waived:op.first_piece_waived===true,first_articles_join:op.first_articles_join===true,first_piece_required:op.first_piece_required===true,
 started_at:iso(op.started_at),started_by_name:op.started_by_name??null,completed_at:iso(op.completed_at),completed_by_name:op.completed_by_name??null});
// Standart rota kopyası (K-116): iş emri adımının durum / zaman alanları olmadan kaydı. Şablonda "önceki iş emri" ile aynı süzgeçten geçer.
const ROUTING_KEYS=['step_no','execution','operation_type_id','operation_type_name','operation_type_code','process_type_id','process_type_name','machine_group_id','machine_group_name',
 'machine_id','machine_code','description','document_no','planned_quantity','notes','process_standard','sheet','first_articles_join'];
export function routingSnapshot(rows) {
 return rows.map(row=>{const op=presentOperation(row);
  return {...Object.fromEntries(ROUTING_KEYS.map(key=>[key,op[key]??(key==='first_articles_join'?false:null)])),characteristics:op.characteristics.map(({id:_id,...rest})=>rest)};});
}
// İşlem adı (formda): tür veya dış proses adı + açıklama.
// Dış proseste uygulanacak standart da yazılır (K-070; FRM-10 işlem sırası).
const operationName=op=>[op.operation_type_name??op.process_type_name,op.description,op.process_standard?'Standart: '+op.process_standard:null].filter(Boolean).join(' / ');
// İş emri planı servisi. readers: tanım listeleri (settings), processTypes (settings), staff (users), companyProfile (settings).
// progress: atölye ilerlemesi (Adım 11; FRM-10'un uygulama sütunları ve kumpas formu için).
// balloonList: parça revizyonunun balon listesi (quality, K-090); verilmezse plan yanıtında balloon_list null.
export function createPlanService(repository,{definitions,processTypes,staff,companyProfile,progress=null,balloonList=null}) {
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // İşlem sırası doğrulaması. strict=true üretime açmada (tamamlık): tezgâh grubu ve "Diğer" açıklaması.
 async function validate(transaction,operations,current,{strict=false}={}) {
  const ids=key=>[...new Set(operations.map(op=>op[key]).filter(Boolean))];
  const found=await repository.lookup(transaction,{operationTypes:ids('operation_type_id'),processTypes:ids('process_type_id'),machineGroups:ids('machine_group_id'),machines:ids('machine_id')});
  const used=key=>new Set(current.map(op=>op[key]).filter(Boolean));
  const allowed=(map,key,id,code)=>{
   if(!id) return null;
   const row=map.get(id);
   if(!row || (!row.active && !used(key).has(id))) throw new HttpError(422,code);
   return row;
  };
  // Planda zaten kayıtlı tür–yapılış çifti, işaret sonradan kaldırılsa da kalabilir (pasif tür gibi).
  const usedPairs=new Set(current.map(op=>op.operation_type_id+':'+op.execution));
  let firstArticleSeen=false, joins=0;
  // Başlamış adımlar her zaman baştadır (updatePlan aynen kalmalarını ayrıca denetler).
  const startedCount=current.filter(op=>op.status&&op.status!=='planned').length;
  for(const [index,op] of operations.entries()) {
   const type=allowed(found.types,'operation_type_id',op.operation_type_id,'UNKNOWN_OPERATION_TYPE');
   // İlk ürünlerin katılacağı adım (K-054): en çok bir tane; ilk ürün üretiminden sonraki miktarlı seri adım olmalı.
   if(type?.code==='first_article_production') firstArticleSeen=true;
   if(op.first_articles_join && (++joins>1 || !firstArticleSeen || ['first_article_production','first_article_inspection','raw_material_order','part_order','subcontract_order'].includes(type?.code)))
    throw new HttpError(422,'FIRST_ARTICLE_JOIN_INVALID');
   allowed(found.processes,'process_type_id',op.process_type_id,'UNKNOWN_PROCESS_TYPE');
   allowed(found.groups,'machine_group_id',op.machine_group_id,'UNKNOWN_MACHINE_GROUP');
   const machine=allowed(found.machines,'machine_id',op.machine_id,'UNKNOWN_MACHINE');
   if(op.execution==='external_process') {
    if(!op.process_type_id || op.operation_type_id || op.sheet) throw new HttpError(422,'INVALID_OPERATION');
    // Uygulanacak standart üretime açmadan önce zorunlu (K-070).
    if(strict && !op.process_standard) throw new HttpError(422,'PROCESS_STANDARD_REQUIRED');
   } else if(!type || op.process_type_id) throw new HttpError(422,'INVALID_OPERATION');
   else if(op.process_standard) throw new HttpError(422,'INVALID_PROCESS_STANDARD');
   // Hazır alım adımı: yalnız sipariş/sevk ve kontrol türleri (K-069); tür işaretinden bağımsız, eski kayıtta da geçerli.
   if(op.execution==='purchase' && !PURCHASE_CATEGORIES.includes(type?.category)) throw new HttpError(422,'PURCHASE_STEP_NOT_ALLOWED');
   if(!executionAllowed(type,op.execution) && !usedPairs.has(op.operation_type_id+':'+op.execution)) throw new HttpError(422,'OPERATION_EXECUTION_NOT_ALLOWED');
   // Föy yalnız İmalat talaşlı adımda; ölçüler İmalat talaşlı ve İmalat/Hazır alım kontrol adımlarında (balon no adımda tekil).
   // Türde 'Ölçü alınır' kapalıysa (K-073, ör. Görsel kontrol) ölçü yok; başlamış adım olduğu gibi kalır (eski kayıt).
   if(op.sheet && !(op.execution==='in_house' && type?.category==='machining')) throw new HttpError(422,'SHEET_NOT_ALLOWED');
   // Takım listesi (K-086, K-109): yalnız "takım gibi" kullanılan türün kartı (kesici takım, tutucu veya depo tanımlı takım türü); yeni seçilen pasif kart eklenmez (planda kayıtlı olan kalır). Kod, ad, boyut föye kopyalanır.
   if(op.sheet?.tools?.length) {
    const known=new Set(current.flatMap(row=>(row.sheet?.tools??[]).map(tool=>String(tool.item_id))));
    const items=new Map((await repository.toolItems(op.sheet.tools.map(tool=>String(tool.item_id)),transaction)).map(row=>[row.id,row]));
    op.sheet.tools=op.sheet.tools.map(tool=>{const item=items.get(String(tool.item_id));
     if(!item || item.kind_usage!=='tool' || (!item.active && !known.has(item.id))) throw new HttpError(422,'INVALID_TOOLS');
     return {item_id:item.id,code:item.code,name:item.name,kind:item.kind,dimensions:item.dimensions??null,quantity:tool.quantity??1,notes:tool.notes??null};});
   }
   const characteristics=op.characteristics??[];
   if(characteristics.length && !(internal(op.execution) && MEASURED_CATEGORIES.includes(type?.category) && (type?.measurable || index<startedCount))) throw new HttpError(422,'CHARACTERISTICS_NOT_ALLOWED');
   if(new Set(characteristics.map(ch=>ch.balloon_no.toLocaleUpperCase('tr-TR'))).size!==characteristics.length) throw new HttpError(422,'DUPLICATE_BALLOON');
   // Tezgâh grubu seçiliyse makine yalnız o gruptan (grupsuz ekipman da seçilemez); başlamış adım olduğu gibi kalır (eski kayıt).
   if(machine && op.machine_group_id && machine.machine_group_id!==op.machine_group_id && index>=startedCount) throw new HttpError(422,'MACHINE_GROUP_MISMATCH');
   if(strict && op.execution==='in_house' && type?.requires_machine_group && !op.machine_group_id) throw new HttpError(422,'MACHINE_GROUP_REQUIRED');
   if(strict && type?.code==='other' && !op.description) throw new HttpError(422,'DESCRIPTION_REQUIRED');
  }
 }
 // Şablon (seçilen türe göre; iş emrine kaydedilmez, K-069): baş adımlar → [ilk ürün] → işlem öncesi dış prosesler → işlem sonrası dış prosesler → son kontrol, paketleme, sevkiyat.
 async function methodTemplate(transaction,plan,method,firstArticle) {
  const types=new Map((await repository.systemTypes(transaction)).filter(row=>row.active).map(row=>[row.code,row]));
  const head=new Set(TEMPLATE_HEAD[method]);
  const step=code=>{
   const type=types.get(code);
   if(!type) return null;
   const production=['first_article_production','first_article_inspection'].includes(code);
   // Yapılış: hazır alım şablonunun baş adımları (parça siparişi, girdi kontrol) Hazır alım; fason siparişi Fason; diğerleri İmalat
   // (tür İmalat'a işaretli değilse Fason).
   return {execution:method==='purchase'&&head.has(code)?'purchase':(code==='subcontract_order'&&type.subcontract_allowed)||!type.in_house_allowed?'subcontract':'in_house',operation_type_id:type.id,process_type_id:null,machine_group_id:null,machine_id:null,description:null,
    document_no:['part_order','raw_material_order','subcontract_order'].includes(code)?null:plan.part_no,planned_quantity:production?null:plan.quantity,notes:null,sheet:null};
  };
  const active=new Set((await processTypes.listActive(transaction)).map(row=>String(row.id)));
  const process=stage=>(plan.line_processes??[]).filter(item=>item.stage===stage&&active.has(String(item.process_type_id))).map(item=>({execution:'external_process',
   operation_type_id:null,process_type_id:String(item.process_type_id),machine_group_id:null,machine_id:null,description:null,document_no:plan.part_no,planned_quantity:plan.quantity,notes:null,
   // Siparişte yazılan standart dış proses adımına geçer (K-070).
   process_standard:item.standard??null,sheet:null}));
  const first=TEMPLATE_HEAD[method].map(step);
  // İmalatta Tesviye, işlem sonrası dış proseslerden (yoksa son kontrolden) hemen önce (K-050).
  const middle=method==='purchase'?[]:[...(firstArticle?FIRST_ARTICLE.map(step):[]),...process('pre'),...(method==='in_house'?[step('deburring')]:[]),...process('post')];
  return [...first,...middle,...TEMPLATE_TAIL.map(step)].filter(Boolean);
 }
 return {
  // Plan ekranının seçenekleri: etkin işlem türleri, dış proses türleri, tezgâh grupları, makineler, personel.
  async options() {
   return repository.transaction(async t=>{
    const [types,processes,groups,machines,people,tools]=await Promise.all([definitions.operationTypes.list(t,{activeOnly:true}),processTypes.listActive(t),
     definitions.machineGroups.list(t,{activeOnly:true}),definitions.machines.list(t,{activeOnly:true}),staff.listActive(t),repository.toolOptions(t)]);
    return {operation_types:types.map(({version:_v,...row})=>row),process_types:processes.map(row=>({id:String(row.id),name:row.name,default_stage:row.default_stage})),
     machine_groups:groups.map(({version:_v,...row})=>row),machines:machines.map(({version:_v,...row})=>row),
     staff:people.map(row=>({id:row.id,full_name:row.full_name,job_title_name:row.job_title_name,department:row.department})),tools};
   });
  },
  // Plan: iş emri, sipariş/kalem bilgisi, kapak, işlem sırası ve parça revizyonunun balon listesi (K-090; adımlara listeden ölçü eklemek için).
  async getPlan(id) {
   const value=recordId(id);
   return repository.transaction(async t=>{
    const row=found(await repository.getPlan(value,t));
    // Parça revizyonu durumu ve standart rotası (K-116).
    const [revision,routing]=await Promise.all([repository.revisionState(row.part_revision_id,t),repository.routing(row.part_revision_id,t)]);
    return {item:{...presentPlan(row,await repository.operations(value,t)),default_key_interval:await repository.defaultKeyInterval(t),balloon_list:balloonList?await balloonList.forPartRevision(t,row.part_revision_id):null,
     part_revision:{id:String(row.part_revision_id),status:revision?.status??'released',bom_id:revision?.bom_id??null},
     routing:routing?{id:routing.id,version:routing.version,source_work_order_number:routing.source_work_order_number,updated_at:iso(routing.updated_at),steps:routing.operations.length}:null}};
   });
  },
  // Şablon: yönteme göre veya aynı parça revizyonunun önceki iş emrinden (pasif tür ve artık izinli olmayan yapılış atlanır, pasif makine/grup boşaltılır). Kaydedilmez.
  async routeHistory(id,query){
   const target=recordId(id);
   onlyQuery(query,['limit','offset']);
   const page=paging(query);
   return repository.transaction(async t=>{
    const plan=found(await repository.getPlan(target,t));
    const rows=await repository.routeHistory(target,plan.part_revision_id,page,t);
    return {...page,has_more:rows.length>page.limit,items:rows.slice(0,page.limit).map(r=>({
     id:r.id,number:r.number,status:r.status,version:r.version,quantity:r.quantity,created_on:r.created_on,steps:r.steps
    }))};
   });
  },
  async template(id,query) {
   const value=recordId(id), filter=templateQuery(query);
   return repository.transaction(async t=>{
    const plan=found(await repository.getPlan(value,t));
    if(filter.source==='method') return {item:{source:'method',method:filter.method,operations:await methodTemplate(t,plan,filter.method,filter.firstArticle)}};
    let previous=null,rows;
    if(filter.source==='routing'){
     // Parça revizyonunun standart rotası (K-116).
     const routing=await repository.routing(plan.part_revision_id,t);
     if(!routing) return {item:{source:'routing',routing_id:null,operations:[]}};
     rows=routing.operations;
     previous={routing};
    }else{
     previous=await repository.previousWorkOrder(value,plan.part_revision_id,t,filter.sourceId);
     if(filter.sourceId&&!previous)throw new HttpError(404,'NOT_FOUND');
     if(!previous) return {item:{source:'previous',work_order_number:null,operations:[]}};
     rows=await repository.operations(previous.id,t);
    }
    const found_=await repository.lookup(t,{operationTypes:rows.map(r=>r.operation_type_id).filter(Boolean),processTypes:rows.map(r=>r.process_type_id).filter(Boolean),
     machineGroups:rows.map(r=>r.machine_group_id).filter(Boolean),machines:rows.map(r=>r.machine_id).filter(Boolean)});
    const ok=(map,id)=>!id||map.get(id)?.active===true;
    const warnings=[];
    const toolIds=[...new Set(rows.flatMap(row=>(row.sheet?.tools??[]).map(tool=>String(tool.item_id))))];
    const availableTools=new Set((toolIds.length?await repository.toolItems(toolIds,t):[])
     .filter(x=>x.active&&x.kind_usage==='tool').map(x=>x.id));
    const usable=rows.filter(r=>{
     const type=found_.types.get(r.operation_type_id);
     const keep=ok(found_.types,r.operation_type_id)&&ok(found_.processes,r.process_type_id)&&executionAllowed(type,r.execution);
     const label=r.step_no+'. adım · '+(r.operation_type_name||r.process_type_name||r.description||r.execution);
     if(!keep)warnings.push(label+' pasif veya uyumsuz olduğu için alınmayacak.');
     else{
      if(!ok(found_.groups,r.machine_group_id)||!ok(found_.machines,r.machine_id))warnings.push(label+' için pasif tezgâh veya grup seçimi temizlenecek.');
      for(const tool of r.sheet?.tools??[])if(!availableTools.has(String(tool.item_id)))
       warnings.push(label+' için '+(tool.code||tool.item_id)+' takımı kullanılamıyor. Kaydetmeden önce takım listesini kontrol edin.');
      if(type?.measurable===false&&r.characteristics?.length)warnings.push(label+' için eski ölçüler taşınmayacak.');
      if(r.execution==='external_process'){
       const matches=(plan.line_processes??[]).filter(p=>String(p.process_type_id)===r.process_type_id);
       if(!matches.length)warnings.push(label+' hedef siparişin dış proses listesinde yok.');
       else if(!matches.some(p=>(p.standard??null)===(r.process_standard??null)))warnings.push(label+' standardı hedef siparişten farklı. Kaynak standardını kontrol edin.');
      }
     }
     return keep;
    });
    const operations=usable.map(r=>({...normalizeOperation(presentOperation(r)),
     machine_group_id:ok(found_.groups,r.machine_group_id)?r.machine_group_id:null,machine_id:ok(found_.machines,r.machine_id)?r.machine_id:null,
     planned_quantity:r.operation_type_code&&FIRST_ARTICLE.includes(r.operation_type_code)?trimDecimal(r.planned_quantity):plan.quantity,
     // Ölçü alınmayan türün (K-073) eski ölçüleri kopyalanmaz.
     ...(found_.types.get(r.operation_type_id)?.measurable===false?{characteristics:[]}:{}),
     // İlk parça onayını kapatma kararı kopyalanmaz; her iş emrinde yeniden verilir.
     first_piece_waived:false}));
    if(previous.routing)return {item:{source:'routing',warnings,routing_id:previous.routing.id,routing_version:previous.routing.version,
     work_order_number:previous.routing.source_work_order_number,updated_at:iso(previous.routing.updated_at),operations}};
    return {item:{source:'previous',warnings,source_id:previous.id,source_status:previous.status,source_version:previous.version,work_order_number:previous.number,first_article_required:previous.first_article_required,operations}};
   });
  },
  // Planı kaydeder: kapak + işlem sırası (tam belge). Üretimdeyse gerekçe zorunlu ve audit'te.
  async updatePlan(context,id,body) {
   const targetId=recordId(id), input=planInput(body);
   return runCommand(repository.transaction,context,{name:'production.work-orders.update-plan',parts:{id:targetId,body:input}},async t=>{
    const plan=found(await repository.getPlan(targetId,t,{lock:true}));
    if(plan.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(!['planned','released'].includes(plan.status)) throw new HttpError(409,'WORK_ORDER_NOT_OPEN');
    if(plan.status==='released' && !input.reason) throw new HttpError(400,'REASON_REQUIRED');
    // Sıklığı yazılmamış kritik ölçü varsayılanla kaydedilir (K-145): ayar sonradan değişse de iş emri aynı kalır.
    const unset=input.operations.flatMap(op=>op.characteristics).filter(ch=>ch.is_key&&ch.key_interval===null);
    if(unset.length) {const interval=await repository.defaultKeyInterval(t);for(const ch of unset) ch.key_interval=interval;}
    const current=(await repository.operations(targetId,t)).map(presentOperation);
    // Başlamış adımlar (her zaman baştaki adımlar, yapılışları dahil) aynen kalmalı (Adım 11).
    const started=current.filter(op=>op.status!=='planned');
    if(started.some((op,index)=>!input.operations[index] || JSON.stringify(normalizeOperation(op))!==JSON.stringify(normalizeOperation(input.operations[index]))))
     throw new HttpError(409,'OPERATION_STARTED');
    await validate(t,input.operations,current);
    for(const key of STAFF_FIELDS) await staff.check(t,input.cover[key],plan[key]);
    const before={},after={};
    for(const key of COVER_FIELDS) {
     const a=key==='measurement_ratio'?trimDecimal(plan[key]):(plan[key]??(key==='first_article_required'?false:null)), b=key==='measurement_ratio'?trimDecimal(input.cover[key]):input.cover[key];
     if(a!==b){before[key]=a;after[key]=b;}
    }
    const operationsChanged=JSON.stringify(current.map(normalizeOperation))!==JSON.stringify(input.operations.map(normalizeOperation));
    // Atlama isteği (K-136) bekleyen adım plan değişikliğiyle silinmesin.
    if(operationsChanged && await repository.skipPending(targetId,t)) throw new HttpError(409,'SKIP_REQUEST_PENDING');
    if(!Object.keys(after).length && !operationsChanged) return {status:200,body:{item:{id:targetId,version:plan.version,status:plan.status}}};
    if(!await repository.updateCover(targetId,input.version,input.cover,context.actor.id,t)) throw new HttpError(409,'VERSION_CONFLICT');
    if(operationsChanged) await repository.replaceOperations(targetId,input.operations,context.actor.id,t,started.length);
    await audit(t,context,{action:'production.work-order.plan-updated',entityType:'production.work_orders',entityId:targetId,reason:input.reason,
     before:{...before,...(operationsChanged?{operations:current.map(operationName)}:{})},
     after:{...after,...(operationsChanged?{operations:input.operations.length,first_piece_waived_steps:input.operations.map((op,i)=>op.first_piece_waived?i+1:null).filter(Boolean)}:{}),
      status:plan.status}});
    const saved=await repository.getPlan(targetId,t);
    return {status:200,body:{item:{id:targetId,version:saved.version,status:saved.status}}};
   });
  },
  // Üretime aç (K-039, K-069): işlem sırası (tamamlık), kafile no ve malzeme hazır beyanı. Yöntem adımların yapılışındadır.
  async release(context,id,body) {
   const targetId=recordId(id), input=releaseInput(body);
   return runCommand(repository.transaction,context,{name:'production.work-orders.release',parts:{id:targetId,body:input}},async t=>{
    const plan=found(await repository.getPlan(targetId,t,{lock:true}));
    if(plan.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(plan.status!=='planned') throw new HttpError(409,'WORK_ORDER_NOT_PLANNED');
    if(plan.order_status!=='confirmed') throw new HttpError(409,'ORDER_NOT_CONFIRMED');
    if(!plan.lot_no) throw new HttpError(422,'LOT_NO_REQUIRED');
    const operations=(await repository.operations(targetId,t)).map(presentOperation);
    if(!operations.length) throw new HttpError(422,'OPERATIONS_REQUIRED');
    await validate(t,operations.map(normalizeOperation),operations,{strict:true});
    // Siparişteki her dış proses işlem sırasında bulunmalı (K-070; aynı tür iki kez varsa iki adım).
    const left=new Map();
    for(const op of operations) if(op.execution==='external_process') left.set(String(op.process_type_id),(left.get(String(op.process_type_id))??0)+1);
    for(const item of plan.line_processes??[]) {
     const id=String(item.process_type_id), count=left.get(id)??0;
     if(!count) throw new HttpError(422,'ORDER_PROCESS_MISSING');
     left.set(id,count-1);
    }
    if(!await repository.release(targetId,input.version,context.actor.id,t)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(t,context,{action:'production.work-order.released',entityType:'production.work_orders',entityId:targetId,before:{status:'planned'},
     after:{status:'released',number:plan.number,lot_no:plan.lot_no,material_ready_confirmed:true,operations:operations.length}});
    const saved=await repository.getPlan(targetId,t);
    return {status:200,body:{item:{id:targetId,version:saved.version,status:saved.status}}};
   });
  },
  // FRM-10 verisi: doküman başlığı, kapak, işlem sırası, talaşlı föyler (ve boş kumpas formları). Fiyat yok.
  async document(id) {
   const value=recordId(id);
   return repository.transaction(async t=>{
    const plan=found(await repository.getPlan(value,t));
    const operations=(await repository.operations(value,t)).map(presentOperation);
    const {profile}=await companyProfile.get(t);
    const names=new Map((await repository.staffNames(STAFF_FIELDS.map(key=>plan[key]).filter(Boolean),t)).map(row=>[row.id,row.full_name]));
    const machining=operations.filter(op=>op.execution==='in_house'&&op.operation_category==='machining');
    // Atölye ilerlemesi (Adım 11): adım başına tarih, adet, kişiler, UYG no ve ölçümler.
    const done=new Map((progress?await progress.documentData(t,value):[]).map(item=>[item.id,item]));
    const unique=list=>[...new Set(list.filter(Boolean))];
    const execution=op=>{
     const item=done.get(op.id);
     if(!item) return {};
     // Atlanan adım (K-136) formda gerekçesi ve onaylayanıyla görünür; tarih, adet ve kişi basılmaz.
     if(item.skipped) return {skipped:true,planned_quantity:null,notes:['ATLANDI: '+(item.skip_request?.reason??''),item.skip_request?.decided_by_name&&'Onaylayan: '+item.skip_request.decided_by_name].filter(Boolean).join(' · ')};
     const entries=item.entries.filter(e=>e.check_status!=='cancelled');
     return {started_at:item.started_at,completed_at:item.completed_at,good:item.quantity_step?item.good:null,nonconforming:item.quantity_step?item.nonconforming:null,
      performed_by:unique([item.started_by_name,...entries.map(e=>e.performed_by_name)]),checked_by:unique(entries.map(e=>e.checked_by_name)),
      nonconformances:item.nonconformances.map(n=>n.number),machines_used:unique(item.setups.map(s=>s.machine_code))};
    };
    // Kumpas ölçüm formu: ölçüsü olan adımlar; ilk parça (her ayar) ve örnek ölçümler.
    const measurementForms=operations.filter(op=>op.characteristics.length).map(op=>{
     const item=done.get(op.id), sheetIndex=machining.findIndex(m=>m.id===op.id);
     const values=item?[...item.setups.flatMap(s=>s.measurements.map(m=>({...m,label:'İP'+(item.setups.length>1?s.setup_no:'')}))),
      ...item.entries.filter(e=>e.check_status!=='cancelled').flatMap(e=>e.measurements.map(m=>({...m,label:e.entry_no+'/'+m.piece_no})))]:[];
     const approved=item?.setups.filter(s=>s.first_piece_status==='approved')??[];
     return {step_no:op.step_no,name:operationName(op),sequence_label:sheetIndex>=0?(op.sheet?.sequence_label??`${sheetIndex+1}. Operasyon`):operationName(op),
      measurement_ratio:op.sheet?.measurement_ratio??plan.measurement_ratio??null,
      first_piece_approvals:approved.map(s=>({setup_no:s.setup_no,machine:s.machine_code,by:s.decided_by_name,at:s.decided_at})),
      columns:[...new Set(values.map(v=>v.label))],
      characteristics:op.characteristics.map(ch=>({...ch,values:values.filter(v=>v.characteristic_id===ch.id).map(v=>({label:v.label,value:v.value,ok:v.attribute_ok,result:v.result,
       instrument:v.instrument,by:v.measured_by_name}))})),
      measured_by:unique(values.map(v=>v.measured_by_name))};
    });
    return {item:{form:{code:profile?.wo_form_code??null,published_on:profile?.wo_form_published_on??null,revision:profile?.wo_form_revision??null,company:profile?.short_name??null},
     cover:{work_order_number:plan.number,first_article:plan.first_article_required===true,producer:profile?.short_name??null,customer_po:plan.customer_po,
      due_date:plan.due_date,order_quantity:plan.line_quantity,lot_no:plan.lot_no,lot_quantity:plan.quantity,part_no:plan.part_no,part_name:plan.description,
      measurement_ratio:plan.measurement_ratio,customer:plan.customer_name,drawing_revision:plan.drawing_revision,cam_revision:plan.cam_revision,cam_archive:plan.cam_archive,
      design_archive:plan.design_archive,planned_start_date:plan.planned_start_date,target_date:plan.target_date,completed_at:iso(plan.completed_at),
      project_manager:names.get(plan.project_manager_id)??null,production_manager:names.get(plan.production_manager_id)??null,
      quality_manager:names.get(plan.quality_manager_id)??null,planning_engineer:names.get(plan.planning_engineer_id)??null,
      material:[plan.material_grade,plan.material_standard,plan.material_size].filter(Boolean).join(' · ')||null,status:plan.status},
     operations:operations.map(op=>({step_no:op.step_no,name:operationName(op),execution:op.execution,machine:op.machine_code,machine_group:op.machine_group_name,
      document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,...execution(op)})),
     measurement_forms:measurementForms,
     // Föy alanları önce, sonra varsayılanlar (boş föyde sıra etiketi ve ham malzeme ölçüsü siparişten).
     sheets:machining.map((op,index)=>({...(op.sheet??normalizeSheet({})),step_no:op.step_no,name:operationName(op),
      sequence_label:op.sheet?.sequence_label??`${index+1}. Operasyon`,machine:op.machine_code,machine_group:op.machine_group_name,
      raw_material_size:op.sheet?.raw_material_size??plan.material_size??null}))}};
   });
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / iş emri planı servisi (Adım 10, K-039…K-043, FRM-10).
 * Plan: kapak (ölçüm aralığı, CAM/tasarım arşivi, tarihler, dört sorumlu — personel listesinden), imalat yöntemi (hazır alım / imalat /
 * fason) ve işlem sırası (yapılış şekli içeride/fason/dış proses; talaşlı adımda föy). Şablonlar sistem işlem türü kodlarıyla kurulur;
 * siparişteki dış prosesler yerine yerleşir. Kayıtta yapı ve referanslar, üretime açmada tamamlık (tezgâh grubu, "Diğer" açıklaması),
 * kafile no ve malzeme hazır beyanı denetlenir. Üretimdeki planda değişiklik gerekçe ister. Her komut idempotent, sürüm kilitli, audit'li.
 */
