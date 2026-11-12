// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId } from '../../core/validation.js';
// Girdi şemaları.
import { planInput,releaseInput,templateQuery,COVER_FIELDS,STAFF_FIELDS } from './plan.schemas.js';
// Şablon adımları (sistem işlem türü kodları). Hazır alımda yalnız bunlar (K-040).
const TEMPLATE_HEAD={purchase:['part_order','incoming_inspection'],in_house:['raw_material_order','raw_material_inspection'],subcontract:['subcontract_order','incoming_inspection']};
const TEMPLATE_TAIL=['final_inspection','packaging','shipping'];
const FIRST_ARTICLE=['first_article_production','first_article_inspection'];
// Ondalık ve boş değer karşılaştırması için normalleştirme.
const decimal=value=>value===null||value===undefined?null:(String(value).includes('.')?String(value).replace(/0+$/,'').replace(/\.$/,''):String(value));
const SHEET_KEYS=['sequence_label','fixture_no','vise_no','cam_program_no','cam_program_revision','cycle_minutes','setup_minutes','raw_material_size','measurement_ratio','notes','sub_operations'];
const normalizeSheet=sheet=>sheet?Object.fromEntries(SHEET_KEYS.map(key=>[key,key==='sub_operations'?(sheet[key]??[]):['cycle_minutes','setup_minutes','measurement_ratio'].includes(key)?decimal(sheet[key]):(sheet[key]??null)])):null;
const OPERATION_KEYS=['execution','operation_type_id','process_type_id','machine_group_id','machine_id','description','document_no','planned_quantity','notes'];
const normalizeOperation=item=>({...Object.fromEntries(OPERATION_KEYS.map(key=>[key,key==='planned_quantity'?decimal(item[key]):(item[key]??null)])),sheet:normalizeSheet(item.sheet)});
const iso=value=>value instanceof Date?value.toISOString():value??null;
// Plan yanıtı.
function presentPlan(row,operations) {
 return {id:row.id,number:row.number,status:row.status,quantity:row.quantity,version:row.version,is_urgent:row.is_urgent===true,
  ...Object.fromEntries(COVER_FIELDS.map(key=>[key,row[key]??(key==='first_article_required'?false:null)])),
  material_ready_confirmed_at:iso(row.material_ready_confirmed_at),material_ready_confirmed_by_name:row.material_ready_confirmed_by_name??null,
  released_at:iso(row.released_at),released_by_name:row.released_by_name??null,
  order:{id:row.order_id,work_order_number:row.work_order_number,customer_po:row.customer_po,status:row.order_status,due_date:row.order_due_date},
  line:{id:row.order_line_id,line_no:row.line_no,part_no:row.part_no,description:row.description,drawing_revision:row.drawing_revision,quantity:row.line_quantity,
   lot_no:row.lot_no,material_grade:row.material_grade,material_size:row.material_size,due_date:row.due_date},
  customer:{code:row.customer_code,name:row.customer_name},operations:operations.map(presentOperation)};
}
const presentOperation=op=>({id:op.id,step_no:op.step_no,execution:op.execution,operation_type_id:op.operation_type_id,operation_type_name:op.operation_type_name??null,
 operation_type_code:op.operation_type_code??null,operation_category:op.operation_category??null,requires_machine_group:op.requires_machine_group===true,
 process_type_id:op.process_type_id,process_type_name:op.process_type_name??null,machine_group_id:op.machine_group_id,machine_group_name:op.machine_group_name??null,
 machine_id:op.machine_id,machine_code:op.machine_code??null,description:op.description??null,document_no:op.document_no??null,planned_quantity:op.planned_quantity??null,
 notes:op.notes??null,status:op.status,sheet:op.sheet?normalizeSheet(op.sheet):null});
// İşlem adı (formda): tür veya dış proses adı + açıklama.
const operationName=op=>[op.operation_type_name??op.process_type_name,op.description].filter(Boolean).join(' / ');
// İş emri planı servisi. readers: tanım listeleri (settings), processTypes (settings), staff (users), companyProfile (settings).
export function createPlanService(repository,{definitions,processTypes,staff,companyProfile}) {
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // İşlem sırası doğrulaması. strict=true üretime açmada (tamamlık): tezgâh grubu ve "Diğer" açıklaması.
 async function validate(transaction,method,operations,current,{strict=false}={}) {
  if(!method && operations.length) throw new HttpError(422,'METHOD_REQUIRED');
  const ids=key=>[...new Set(operations.map(op=>op[key]).filter(Boolean))];
  const found=await repository.lookup(transaction,{operationTypes:ids('operation_type_id'),processTypes:ids('process_type_id'),machineGroups:ids('machine_group_id'),machines:ids('machine_id')});
  const used=key=>new Set(current.map(op=>op[key]).filter(Boolean));
  const allowed=(map,key,id,code)=>{
   if(!id) return null;
   const row=map.get(id);
   if(!row || (!row.active && !used(key).has(id))) throw new HttpError(422,code);
   return row;
  };
  for(const op of operations) {
   const type=allowed(found.types,'operation_type_id',op.operation_type_id,'UNKNOWN_OPERATION_TYPE');
   allowed(found.processes,'process_type_id',op.process_type_id,'UNKNOWN_PROCESS_TYPE');
   allowed(found.groups,'machine_group_id',op.machine_group_id,'UNKNOWN_MACHINE_GROUP');
   const machine=allowed(found.machines,'machine_id',op.machine_id,'UNKNOWN_MACHINE');
   if(op.execution==='external_process') {
    if(!op.process_type_id || op.operation_type_id || op.sheet) throw new HttpError(422,'INVALID_OPERATION');
   } else if(!type || op.process_type_id) throw new HttpError(422,'INVALID_OPERATION');
   // Hazır alım: yalnız içeride yaşam döngüsü ve kontrol adımları (K-040).
   if(method==='purchase' && (op.execution!=='in_house' || !['lifecycle','inspection'].includes(type?.category))) throw new HttpError(422,'PURCHASE_HAS_OPERATIONS');
   // Föy yalnız içeride talaşlı adımda.
   if(op.sheet && !(op.execution==='in_house' && type?.category==='machining')) throw new HttpError(422,'SHEET_NOT_ALLOWED');
   if(machine && op.machine_group_id && machine.machine_group_id && machine.machine_group_id!==op.machine_group_id) throw new HttpError(422,'MACHINE_GROUP_MISMATCH');
   if(strict && op.execution==='in_house' && type?.requires_machine_group && !op.machine_group_id) throw new HttpError(422,'MACHINE_GROUP_REQUIRED');
   if(strict && type?.code==='other' && !op.description) throw new HttpError(422,'DESCRIPTION_REQUIRED');
  }
 }
 // Yöntem şablonu: baş adımlar → [ilk ürün] → işlem öncesi dış prosesler → işlem sonrası dış prosesler → son kontrol, paketleme, sevkiyat.
 async function methodTemplate(transaction,plan,method,firstArticle) {
  const types=new Map((await repository.systemTypes(transaction)).filter(row=>row.active).map(row=>[row.code,row]));
  const step=code=>{
   const type=types.get(code);
   if(!type) return null;
   const production=['first_article_production','first_article_inspection'].includes(code);
   return {execution:code==='subcontract_order'?'subcontract':'in_house',operation_type_id:type.id,process_type_id:null,machine_group_id:null,machine_id:null,description:null,
    document_no:['part_order','raw_material_order','subcontract_order'].includes(code)?null:plan.part_no,planned_quantity:production?null:plan.quantity,notes:null,sheet:null};
  };
  const active=new Set((await processTypes.listActive(transaction)).map(row=>String(row.id)));
  const process=stage=>(plan.line_processes??[]).filter(item=>item.stage===stage&&active.has(String(item.process_type_id))).map(item=>({execution:'external_process',
   operation_type_id:null,process_type_id:String(item.process_type_id),machine_group_id:null,machine_id:null,description:null,document_no:plan.part_no,planned_quantity:plan.quantity,notes:null,sheet:null}));
  const head=TEMPLATE_HEAD[method].map(step);
  const middle=method==='purchase'?[]:[...(firstArticle?FIRST_ARTICLE.map(step):[]),...process('pre'),...process('post')];
  return [...head,...middle,...TEMPLATE_TAIL.map(step)].filter(Boolean);
 }
 return {
  // Plan ekranının seçenekleri: etkin işlem türleri, dış proses türleri, tezgâh grupları, makineler, personel.
  async options() {
   return repository.transaction(async t=>{
    const [types,processes,groups,machines,people]=await Promise.all([definitions.operationTypes.list(t,{activeOnly:true}),processTypes.listActive(t),
     definitions.machineGroups.list(t,{activeOnly:true}),definitions.machines.list(t,{activeOnly:true}),staff.listActive(t)]);
    return {operation_types:types.map(({version:_v,...row})=>row),process_types:processes.map(row=>({id:String(row.id),name:row.name,default_stage:row.default_stage})),
     machine_groups:groups.map(({version:_v,...row})=>row),machines:machines.map(({version:_v,...row})=>row),
     staff:people.map(row=>({id:row.id,full_name:row.full_name,job_title_name:row.job_title_name,department:row.department}))};
   });
  },
  // Plan: iş emri, sipariş/kalem bilgisi, kapak ve işlem sırası.
  async getPlan(id) {
   const value=recordId(id);
   return repository.transaction(async t=>({item:presentPlan(found(await repository.getPlan(value,t)),await repository.operations(value,t))}));
  },
  // Şablon: yönteme göre veya aynı parça revizyonunun önceki iş emrinden (pasif tür atlanır, pasif makine/grup boşaltılır). Kaydedilmez.
  async template(id,query) {
   const value=recordId(id), filter=templateQuery(query);
   return repository.transaction(async t=>{
    const plan=found(await repository.getPlan(value,t));
    if(filter.source==='method') return {item:{source:'method',method:filter.method,operations:await methodTemplate(t,plan,filter.method,filter.firstArticle)}};
    const previous=await repository.previousWorkOrder(value,plan.part_revision_id,t);
    if(!previous) return {item:{source:'previous',work_order_number:null,method:null,operations:[]}};
    const rows=await repository.operations(previous.id,t);
    const found_=await repository.lookup(t,{operationTypes:rows.map(r=>r.operation_type_id).filter(Boolean),processTypes:rows.map(r=>r.process_type_id).filter(Boolean),
     machineGroups:rows.map(r=>r.machine_group_id).filter(Boolean),machines:rows.map(r=>r.machine_id).filter(Boolean)});
    const ok=(map,id)=>!id||map.get(id)?.active===true;
    const operations=rows.filter(r=>ok(found_.types,r.operation_type_id)&&ok(found_.processes,r.process_type_id)).map(r=>({...normalizeOperation(presentOperation(r)),
     machine_group_id:ok(found_.groups,r.machine_group_id)?r.machine_group_id:null,machine_id:ok(found_.machines,r.machine_id)?r.machine_id:null,
     planned_quantity:r.operation_type_code&&FIRST_ARTICLE.includes(r.operation_type_code)?decimal(r.planned_quantity):plan.quantity}));
    return {item:{source:'previous',work_order_number:previous.number,method:previous.method,first_article_required:previous.first_article_required,operations}};
   });
  },
  // Planı kaydeder: kapak + yöntem + işlem sırası (tam belge). Üretimdeyse gerekçe zorunlu ve audit'te.
  async updatePlan(context,id,body) {
   const targetId=recordId(id), input=planInput(body);
   return runCommand(repository.transaction,context,{name:'production.work-orders.update-plan',parts:{id:targetId,body:input}},async t=>{
    const plan=found(await repository.getPlan(targetId,t,{lock:true}));
    if(plan.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(!['planned','released'].includes(plan.status)) throw new HttpError(409,'WORK_ORDER_NOT_OPEN');
    if(plan.status==='released' && !input.reason) throw new HttpError(400,'REASON_REQUIRED');
    const current=(await repository.operations(targetId,t)).map(presentOperation);
    await validate(t,input.cover.method,input.operations,current);
    for(const key of STAFF_FIELDS) await staff.check(t,input.cover[key],plan[key]);
    const before={},after={};
    for(const key of COVER_FIELDS) {
     const a=key==='measurement_ratio'?decimal(plan[key]):(plan[key]??(key==='first_article_required'?false:null)), b=key==='measurement_ratio'?decimal(input.cover[key]):input.cover[key];
     if(a!==b){before[key]=a;after[key]=b;}
    }
    const operationsChanged=JSON.stringify(current.map(normalizeOperation))!==JSON.stringify(input.operations.map(normalizeOperation));
    if(!Object.keys(after).length && !operationsChanged) return {status:200,body:{item:{id:targetId,version:plan.version,status:plan.status}}};
    if(!await repository.updateCover(targetId,input.version,input.cover,context.actor.id,t)) throw new HttpError(409,'VERSION_CONFLICT');
    if(operationsChanged) await repository.replaceOperations(targetId,input.operations,context.actor.id,t);
    await audit(t,context,{action:'production.work-order.plan-updated',entityType:'production.work_orders',entityId:targetId,reason:input.reason,
     before:{...before,...(operationsChanged?{operations:current.map(operationName)}:{})},
     after:{...after,...(operationsChanged?{operations:input.operations.length}:{}),status:plan.status}});
    const saved=await repository.getPlan(targetId,t);
    return {status:200,body:{item:{id:targetId,version:saved.version,status:saved.status}}};
   });
  },
  // Üretime aç (K-039): yöntem, işlem sırası (tamamlık), kafile no ve malzeme hazır beyanı.
  async release(context,id,body) {
   const targetId=recordId(id), input=releaseInput(body);
   return runCommand(repository.transaction,context,{name:'production.work-orders.release',parts:{id:targetId,body:input}},async t=>{
    const plan=found(await repository.getPlan(targetId,t,{lock:true}));
    if(plan.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(plan.status!=='planned') throw new HttpError(409,'WORK_ORDER_NOT_PLANNED');
    if(plan.order_status!=='confirmed') throw new HttpError(409,'ORDER_NOT_CONFIRMED');
    if(!plan.method) throw new HttpError(422,'METHOD_REQUIRED');
    if(!plan.lot_no) throw new HttpError(422,'LOT_NO_REQUIRED');
    const operations=(await repository.operations(targetId,t)).map(presentOperation);
    if(!operations.length) throw new HttpError(422,'OPERATIONS_REQUIRED');
    await validate(t,plan.method,operations.map(normalizeOperation),operations,{strict:true});
    if(!await repository.release(targetId,input.version,context.actor.id,t)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(t,context,{action:'production.work-order.released',entityType:'production.work_orders',entityId:targetId,before:{status:'planned'},
     after:{status:'released',number:plan.number,method:plan.method,lot_no:plan.lot_no,material_ready_confirmed:true,operations:operations.length}});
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
    return {item:{form:{code:profile?.wo_form_code??null,published_on:profile?.wo_form_published_on??null,revision:profile?.wo_form_revision??null,company:profile?.short_name??null},
     cover:{work_order_number:plan.number,first_article:plan.first_article_required===true,producer:profile?.short_name??null,customer_po:plan.customer_po,
      due_date:plan.due_date,order_quantity:plan.line_quantity,lot_no:plan.lot_no,lot_quantity:plan.quantity,part_no:plan.part_no,part_name:plan.description,
      measurement_ratio:plan.measurement_ratio,customer:plan.customer_name,drawing_revision:plan.drawing_revision,cam_revision:plan.cam_revision,cam_archive:plan.cam_archive,
      design_archive:plan.design_archive,planned_start_date:plan.planned_start_date,target_date:plan.target_date,completed_at:null,
      project_manager:names.get(plan.project_manager_id)??null,production_manager:names.get(plan.production_manager_id)??null,
      quality_manager:names.get(plan.quality_manager_id)??null,planning_engineer:names.get(plan.planning_engineer_id)??null,
      material:[plan.material_grade,plan.material_size].filter(Boolean).join(' · ')||null,status:plan.status},
     operations:operations.map(op=>({step_no:op.step_no,name:operationName(op),execution:op.execution,machine:op.machine_code,machine_group:op.machine_group_name,
      document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes})),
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
