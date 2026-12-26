import { intervalBody,unassignedKeys } from '../key-measurements.js';
import { CriticalPart,KeyInput } from '../../../shared/critical.jsx';
import LinkedDocuments from '../../quality/linked-documents.jsx';
// Bitmiş ürün deposu bölümü (K-132).
import { WorkOrderFinished } from '../../stock/pages/finished-goods.jsx';
import RouteHistory from './routings.page.jsx';
import SkipRequests from '../skip-requests.jsx';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// İş emri planı istekleri.
import { getPlanOptions,getWorkOrderPlan,getPlanTemplate,getWorkOrderDocument,updateWorkOrderPlan,releaseWorkOrder,getWorkOrderProgress,cancelOperationEntry,saveRouting,getMaterialRequirements } from '../api.js';
// Komut anahtarı üretici.
import { api,commandKeys } from '../../../lib/api.js';
// Firma logosu (FRM-10 başlığı).
import logo from '../../../assets/admasol-logo.png';
// İzinler.
import { PRODUCTION_PERMISSIONS as P,can } from '../permissions.js';
import { RefreshButton } from '../../../shared/refresh-button.jsx';
// Şablon türleri (yalnız "Şablonu uygula" seçimi; iş emrine kaydedilmez, K-069).
const TEMPLATES={in_house:'İmalat',purchase:'Hazır alım',subcontract:'Fason'};
// Adım yapılışı (K-069): imalat yöntemi her adımda seçilir.
const EXECUTIONS={purchase:'Hazır alım',in_house:'İmalat',external_process:'Dış proses',subcontract:'Fason'};
// Hazır alım adımında yalnız sipariş/sevk ve kontrol türleri.
const PURCHASE_CATEGORIES=['lifecycle','inspection'];
const STATUS={planned:'Planlandı',released:'Üretimde',completed:'Tamamlandı',cancelled:'İptal'};
const STEP_STATUS={planned:'Bekliyor',started:'Devam ediyor',completed:'Bitti'};
const DISPOSITIONS={scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan',return:'İade'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-2 !py-1.5 text-sm';
const day=value=>value?String(value).slice(0,10).split('-').reverse().join('.'):'';
const quantity=value=>value===null||value===undefined||value===''?'':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
// Sunucu ondalığı → giriş; giriş → API ondalığı.
const toInput=value=>value===null||value===undefined?'':(String(value).includes('.')?String(value).replace(/0+$/,'').replace(/\.$/,''):String(value)).replace('.',',');
const toDecimal=value=>{const text=String(value??'').trim().replace(',','.');return text===''?null:text;};
const text=value=>typeof value==='string'&&value.trim()?value.trim():null;
function Field({label,children,className=''}) {
 return <label className={'text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const COVER=['first_article_required','measurement_ratio','cam_revision','cam_archive','design_archive','planned_start_date','target_date',
 'project_manager_id','production_manager_id','quality_manager_id','planning_engineer_id'];
const SHEET_TEXT=['sequence_label','fixture_no','vise_no','cam_program_no','cam_program_revision','raw_material_size','notes'];
// Sunucu planı → form.
const sheetForm=sheet=>sheet?{...Object.fromEntries(SHEET_TEXT.map(k=>[k,sheet[k]??''])),cycle_minutes:toInput(sheet.cycle_minutes),setup_minutes:toInput(sheet.setup_minutes),
 measurement_ratio:toInput(sheet.measurement_ratio),sub_operations:(sheet.sub_operations??[]).join('\n'),tools:(sheet.tools??[]).map(t=>({item_id:t.item_id,quantity:String(t.quantity??1),notes:t.notes??'',label:t.code+' · '+t.name}))}:null;
// Ölçü (karakteristik) satırı: sunucu ↔ form.
const characteristicForm=ch=>({balloon_no:ch.balloon_no??'',description:ch.description??'',kind:ch.kind??'variable',nominal:toInput(ch.nominal),lower_limit:toInput(ch.lower_limit),
 upper_limit:toInput(ch.upper_limit),unit:ch.unit??'',instrument:ch.instrument??'',is_key:ch.is_key===true,key_interval:ch.key_interval?String(ch.key_interval):''});
const characteristicBody=ch=>({balloon_no:ch.balloon_no.trim(),description:text(ch.description),kind:ch.kind,unit:text(ch.unit),instrument:text(ch.instrument),is_key:ch.is_key===true,key_interval:intervalBody(ch),
 ...(ch.kind==='variable'?{nominal:toDecimal(ch.nominal),lower_limit:toDecimal(ch.lower_limit),upper_limit:toDecimal(ch.upper_limit)}:{})});
const operationForm=op=>({key:op.id??crypto.randomUUID(),status:op.status??'planned',skipped:op.skipped===true,execution:op.execution,operation_type_id:op.operation_type_id??'',process_type_id:op.process_type_id??'',
 machine_group_id:op.machine_group_id??'',machine_id:op.machine_id??'',description:op.description??'',document_no:op.document_no??'',planned_quantity:toInput(op.planned_quantity),
 notes:op.notes??'',process_standard:op.process_standard??'',sheet:sheetForm(op.sheet),characteristics:(op.characteristics??[]).map(characteristicForm),first_piece_waived:op.first_piece_waived===true,first_articles_join:op.first_articles_join===true,open:false,measures:false});
const toForm=plan=>({...Object.fromEntries(COVER.map(k=>[k,k==='first_article_required'?plan[k]===true:k==='measurement_ratio'?toInput(plan[k]):(plan[k]??'')])),
 operations:plan.operations.map(operationForm)});
// Form → API gövdesi.
const sheetBody=sheet=>sheet?{...Object.fromEntries(SHEET_TEXT.map(k=>[k,text(sheet[k])])),cycle_minutes:toDecimal(sheet.cycle_minutes),setup_minutes:toDecimal(sheet.setup_minutes),
 measurement_ratio:toDecimal(sheet.measurement_ratio),sub_operations:sheet.sub_operations.split('\n').map(x=>x.trim()).filter(Boolean),
 tools:(sheet.tools??[]).filter(t=>t.item_id).map(t=>({item_id:t.item_id,quantity:Number(t.quantity)||1,notes:t.notes.trim()||null}))}:null;
const toBody=(form,version,reason)=>({version,first_article_required:form.first_article_required,measurement_ratio:toDecimal(form.measurement_ratio),
 cam_revision:text(form.cam_revision),cam_archive:text(form.cam_archive),design_archive:text(form.design_archive),planned_start_date:form.planned_start_date||null,
 target_date:form.target_date||null,project_manager_id:form.project_manager_id||null,production_manager_id:form.production_manager_id||null,
 quality_manager_id:form.quality_manager_id||null,planning_engineer_id:form.planning_engineer_id||null,
 operations:form.operations.map(op=>({execution:op.execution,operation_type_id:op.execution==='external_process'?null:(op.operation_type_id||null),
  process_type_id:op.execution==='external_process'?(op.process_type_id||null):null,machine_group_id:op.machine_group_id||null,machine_id:op.machine_id||null,
  description:text(op.description),document_no:text(op.document_no),planned_quantity:toDecimal(op.planned_quantity),notes:text(op.notes),sheet:sheetBody(op.sheet),
  // Uygulanacak standart yalnız dış proses adımında (K-070).
  process_standard:op.execution==='external_process'?text(op.process_standard??''):null,
  characteristics:op.characteristics.map(characteristicBody),first_piece_waived:op.first_piece_waived===true,first_articles_join:op.first_articles_join===true})),
 ...(reason?{reason}:{})});
// Siparişteki dış prosesler (K-070): işlem sırasında olmayanlar doğru yere eklenir; siparişte yazılan standart da gelir. Talaşlı öncesi → ilk talaşlı adımdan (yoksa son kontrolden)
// hemen önce; talaşlı sonrası → son kontrolden (yoksa paketleme / sevkiyattan) hemen önce. Başlamış adımların önüne eklenmez. Sıra siparişteki gibidir.
function withOrderProcesses(operations,plan,types) {
 const left=new Map();
 for(const op of operations) if(op.execution==='external_process'&&op.process_type_id) left.set(op.process_type_id,(left.get(op.process_type_id)??0)+1);
 const list=[...operations], added=[], started=operations.filter(op=>op.status!=='planned').length;
 const code=op=>op.execution==='external_process'?null:types.get(op.operation_type_id)?.code, category=op=>op.execution==='external_process'?null:types.get(op.operation_type_id)?.category;
 const firstIndex=(test)=>{const index=list.findIndex((op,i)=>i>=started&&test(op));return index;};
 for(const item of plan.line.processes??[]) {
  if((left.get(item.process_type_id)??0)>0){left.set(item.process_type_id,left.get(item.process_type_id)-1);continue;}
  const before=item.stage==='pre'?[op=>category(op)==='machining',op=>code(op)==='final_inspection']:[op=>code(op)==='final_inspection',op=>code(op)==='packaging',op=>code(op)==='shipping'];
  let index=-1;for(const test of before){index=firstIndex(test);if(index>=0)break;}
  if(index<0) index=list.length;
  list.splice(Math.max(index,started),0,{key:crypto.randomUUID(),status:'planned',execution:'external_process',operation_type_id:'',process_type_id:item.process_type_id,machine_group_id:'',machine_id:'',
   description:'',document_no:plan.line.part_no??'',planned_quantity:toInput(plan.quantity),notes:'',process_standard:item.standard??'',sheet:null,characteristics:[],first_piece_waived:false,first_articles_join:false,open:false,measures:false});
  added.push(item.name);
 }
 return {operations:list,added};
}
const emptySheet=()=>({sequence_label:'',fixture_no:'',vise_no:'',cam_program_no:'',cam_program_revision:'',cycle_minutes:'',setup_minutes:'',raw_material_size:'',measurement_ratio:'',notes:'',sub_operations:'',tools:[]});
// İş emri ayrıntısı: kapak, yöntem ve şablon, işlem sırası, föyler, üretime açma, FRM-10.
// Takım listesi (K-086): depodaki kesici takım / tutucu kartlarından seçilir; adet ve kısa not.
function Tools({list,options,disabled,onChange}) {
 const set=(i,patch)=>onChange(list.map((t,j)=>j===i?{...t,...patch}:t));
 return <div className="sm:col-span-4"><p className="mb-1 text-sm font-medium">Takım listesi</p>
  {!options.length&&!list.length?<p className="text-xs text-slate-500">Depoda kesici takım / tutucu kartı yok (Depo → Stok kartları).</p>:<>
  {list.map((t,i)=><div key={i} className="mb-2 flex flex-wrap items-center gap-2">
   <select className="field !w-80 !py-2" value={t.item_id} disabled={disabled} onChange={e=>set(i,{item_id:e.target.value})}><option value="">Takım / tutucu seçin…</option>
    {!options.some(o=>o.id===t.item_id)&&t.item_id&&<option value={t.item_id}>{t.label??t.item_id}</option>}
    {options.map(o=><option key={o.id} value={o.id}>{o.kind_name??(o.kind==='holder'?'Tutucu':'Takım')} · {o.code} · {o.name}{o.dimensions?' · '+o.dimensions:''}</option>)}</select>
   <input className="field !w-20 !py-2" inputMode="numeric" aria-label="Adet" value={t.quantity} disabled={disabled} onChange={e=>set(i,{quantity:e.target.value.replace(/\D/g,'')})}/>
   <input className="field !w-56 !py-2" maxLength={200} placeholder="Not (ör. T5, kaba)" value={t.notes} disabled={disabled} onChange={e=>set(i,{notes:e.target.value})}/>
   {!disabled&&<button type="button" className="rounded-lg border border-stone-300 px-2 py-1 text-sm" aria-label="Takımı sil" onClick={()=>onChange(list.filter((_,j)=>j!==i))}>×</button>}</div>)}
  {!disabled&&list.length<30&&<button type="button" className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm" onClick={()=>onChange([...list,{item_id:'',quantity:'1',notes:''}])}>+ Takım ekle</button>}</>}
 </div>;
}
// Tek "Tezgâh" kutusu (K-041): makineler tezgâh grubunun altında listelenir. "Herhangi bir …" yalnız grubu seçer (tezgâhı atölye belirler);
// makine seçilince grubu kendiliğinden gelir. Ölçüm aleti / diğer ekipmanın grubu yoktur; grubu atanmamış tezgâh ayrı başlıkta görünür.
function MachinePicker({op,type,options,machines,disabled,onChange}) {
 const required=type?.requires_machine_group&&op.execution==='in_house';
 const value=op.machine_id?'m:'+op.machine_id:op.machine_group_id?'g:'+op.machine_group_id:'';
 const machine=machines.get(op.machine_id), groupless=op.machine_id&&!op.machine_group_id;
 const pick=v=>{
  if(!v) return onChange({machine_group_id:'',machine_id:''});
  const [kind,id]=[v.slice(0,1),v.slice(2)];
  if(kind==='g') return onChange({machine_group_id:id,machine_id:''});
  onChange({machine_id:id,machine_group_id:machines.get(id)?.machine_group_id||''});
 };
 const label=m=>m.code+(m.name?' — '+m.name:'');
 const ungroupedTools=options.machines.filter(m=>!m.machine_group_id&&m.kind==='machine'), equipment=options.machines.filter(m=>m.kind!=='machine');
 return <>
  <select className={small} value={value} disabled={disabled} onChange={e=>pick(e.target.value)}>
   <option value="">{required?'Seçin (zorunlu)':'—'}</option>
   {options.machine_groups.map(g=><optgroup key={g.id} label={g.name}>
    <option value={'g:'+g.id}>Herhangi bir {g.name} (atölye seçer)</option>
    {options.machines.filter(m=>m.machine_group_id===g.id).map(m=><option key={m.id} value={'m:'+m.id}>{label(m)}</option>)}</optgroup>)}
   {ungroupedTools.length>0&&<optgroup label="Grubu atanmamış tezgâhlar">{ungroupedTools.map(m=><option key={m.id} value={'m:'+m.id}>{label(m)}</option>)}</optgroup>}
   {equipment.length>0&&<optgroup label="Ölçüm aleti / diğer ekipman">{equipment.map(m=><option key={m.id} value={'m:'+m.id}>{label(m)}</option>)}</optgroup>}
   {/* Kayıtlı ama artık listede olmayan (pasif) seçim kaybolmasın. */}
   {op.machine_id&&!machine&&<option value={'m:'+op.machine_id}>Pasif makine</option>}
   {!op.machine_id&&op.machine_group_id&&!options.machine_groups.some(g=>g.id===op.machine_group_id)&&<option value={'g:'+op.machine_group_id}>Pasif tezgâh grubu</option>}
  </select>
  {machine&&op.machine_group_id&&machine.machine_group_id&&machine.machine_group_id!==op.machine_group_id&&<p className="mt-1 text-xs text-red-700">Bu makine plandaki tezgâh grubunda değil; yeniden seçin.</p>}
  {required&&groupless&&<p className="mt-1 text-xs text-amber-800">Bu tezgâhın grubu yok; üretime açmak için Tanımlar → Makineler'den gruba bağlayın veya bir grup seçin.</p>}
 </>;
}

export default function WorkOrderPlan({id,user,onBack,onSessionExpired}) {
 const [history,setHistory]=useState(false),[progressTurn,setProgressTurn]=useState(0);
 const [plan,setPlan]=useState(null),[form,setForm]=useState(null),[saved,setSaved]=useState(''),[options,setOptions]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reason,setReason]=useState(''),[material,setMaterial]=useState(false),[printing,setPrinting]=useState(null),[template,setTemplate]=useState('in_house');
 const keys=useRef(commandKeys()), optionsRef=useRef(null);
 // Plan ve seçenekler; düzenlenebilir planda siparişteki eksik dış prosesler forma eklenir (kaydedilmemiş değişiklik olarak, K-070).
 async function load() {
  try {
   const [item,opts]=await Promise.all([getWorkOrderPlan(id).then(d=>d.item),optionsRef.current?Promise.resolve(optionsRef.current):getPlanOptions()]);
   optionsRef.current=opts;setOptions(opts);
   const next=toForm(item);setPlan(item);setSaved(JSON.stringify(next));
   const editableNow=['planned','released'].includes(item.status)&&can(user,P.workOrdersUpdate);
   const merged=editableNow?withOrderProcesses(next.operations,item,new Map(opts.operation_types.map(t=>[t.id,t]))):{operations:next.operations,added:[]};
   setForm({...next,operations:merged.operations});
   if(merged.added.length) setNotice('Siparişteki dış prosesler işlem sırasına eklendi: '+merged.added.join(', ')+'. Kontrol edip kaydedin.');
  }
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{optionsRef.current=null;load();},[id]);// id değişince
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setReason('');setMaterial(false);setNotice(message);await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 if(printing) return <WorkOrderDocument doc={printing} onClose={()=>setPrinting(null)}/>;
 if(!plan||!form||!options) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'İş emri getiriliyor…'}</p></section>;
 const editable=['planned','released'].includes(plan.status)&&can(user,P.workOrdersUpdate), disabled=busy||!editable, dirty=JSON.stringify(form)!==saved;
 // Başlamış adımlar (her zaman baştakiler) değiştirilemez (Adım 11).
 const startedCount=form.operations.filter(op=>op.status!=='planned').length, locked=index=>index<startedCount;
 const types=new Map(options.operation_types.map(t=>[t.id,t])), machines=new Map(options.machines.map(m=>[m.id,m]));
 // İşlem türü bu yapılış şeklinde listelenir mi (K-058, K-069)? Listede olmayan (pasif) tür engellenmez.
 const allows=(type,execution)=>!type||(execution==='purchase'?PURCHASE_CATEGORIES.includes(type.category):execution==='subcontract'?type.subcontract_allowed:type.in_house_allowed);
 const set=(key,value)=>setForm({...form,[key]:value});
 const setOp=(index,op)=>set('operations',form.operations.map((row,i)=>i===index?op:row));
 const move=(index,delta)=>{const list=[...form.operations];const [row]=list.splice(index,1);list.splice(index+delta,0,row);set('operations',list);};
 // Şablon: seçilen türe göre (İmalat / Hazır alım / Fason) veya önceki iş emrinden; mevcut satırlar varsa onay istenir.
 const prepare=result=>withOrderProcesses(result.operations.map(operationForm),plan,types);
 function applySequence(result,merged){
  if(busy&&result.source!=='method')return;
  if(!editable||startedCount)return;
  if(!result.operations.length||merged.operations.length>60){setError('Şablon boş veya 60 adım sınırını aşıyor.');return;}
  if(form.operations.length&&!window.confirm('Formdaki işlem sırası değiştirilecek. Devam edilsin mi?'))return;
  setForm({...form,...(result.source==='previous'?{first_article_required:result.first_article_required}:{}),operations:merged.operations});
  setHistory(false);setError('');
  setNotice((result.source==='previous'?result.work_order_number+' işlem sırası forma alındı.':result.source==='routing'?'Standart rota forma alındı'+(result.warnings?.length?' ('+result.warnings.join(' ')+')':'')+'.':'Şablon uygulandı. Talaşlı operasyonları ekleyin.')
   +(merged.added.length?' Eklenen dış prosesler · '+merged.added.join(', ')+'.':'')+' Kontrol edip kaydedin.');
 }
 async function applyTemplate(){
  setBusy(true);setError('');setNotice('');
  try{
   const result=(await getPlanTemplate(id,{source:'method',method:template,first_article:String(form.first_article_required)})).item;
   applySequence(result,prepare(result));
  }catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 // Parçanın standart rotası (K-116).
 async function applyRouting(){
  setBusy(true);setError('');setNotice('');
  try{
   const result=(await getPlanTemplate(id,{source:'routing'})).item;
   if(!result.operations.length){setError('Standart rotada aktarılabilecek etkin adım yok.');return;}
   setBusy(false);applySequence(result,prepare(result));
  }catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 const addOperation=()=>set('operations',[...form.operations,{key:crypto.randomUUID(),execution:'in_house',operation_type_id:'',process_type_id:'',
  machine_group_id:'',machine_id:'',description:'',document_no:plan.line.part_no,planned_quantity:toInput(plan.quantity),notes:'',sheet:null,characteristics:[],first_piece_waived:false,first_articles_join:false,status:'planned',open:false,measures:false}]);
 const isMachining=op=>op.execution==='in_house'&&types.get(op.operation_type_id)?.category==='machining';
 const released=plan.status==='released';
 const staffSelect=(key,label)=><Field label={label}><select className="field" value={form[key]} disabled={disabled} onChange={e=>set(key,e.target.value)}>
  <option value="">—</option>{options.staff.map(s=><option key={s.id} value={s.id}>{s.full_name} ({s.job_title_name})</option>)}
  {form[key]&&!options.staff.some(s=>s.id===form[key])&&<option value={form[key]}>Kayıtlı personel</option>}</select></Field>;
 return <section className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← İş emirleri</button>
    <h2 className="mt-2 text-xl font-semibold"><span className="font-mono">{plan.number}</span>{plan.first_article_required&&<span className="ml-2 text-sm text-slate-500">(FAI)</span>}
     <span className="ml-3 rounded-full bg-stone-100 px-2.5 py-1 align-middle text-xs font-medium">{STATUS[plan.status]}</span></h2>
    <p className="mt-1 text-sm text-slate-500">{plan.customer.code} · {plan.customer.name} · PO {plan.order.customer_po??'bekleniyor'} · <span className="font-mono">{plan.line.part_no}</span><CriticalPart show={plan.line.part_critical}/>
     {plan.line.drawing_revision&&<> rev. {plan.line.drawing_revision}</>} · {quantity(plan.quantity)} adet · kafile {plan.line.lot_no||<span className="text-amber-700">girilmedi</span>} · termin {day(plan.line.due_date)}</p>
    {released&&<p className="mt-1 text-xs text-slate-500">Üretime açan: {plan.released_by_name}, {new Date(plan.released_at).toLocaleString('tr-TR')} · malzeme hazır beyanı alındı</p>}</div>
   <button type="button" className={ghost} disabled={busy||dirty} title={dirty?'Önce kaydedin':''} onClick={async()=>{try{setPrinting((await getWorkOrderDocument(id)).item);}catch(e){setError(e.message);}}}>Yazdır (FRM-10)</button>
  </div>
  {released&&<SkipRequests workOrderId={id} onSessionExpired={onSessionExpired} onDecided={()=>{setProgressTurn(n=>n+1);if(!dirty)load();}}/>}
  {/* Kapak. */}
  <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><legend className="mb-2 text-sm font-semibold">Kapak</legend>
   {/* İmalat yöntemi kapakta yok (K-069): her adımın Yapılış'ında seçilir (Hazır alım, İmalat, Dış proses, Fason). */}
   <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" checked={form.first_article_required} disabled={disabled} onChange={e=>set('first_article_required',e.target.checked)}/>İlk ürün (FAI) adımı</label>
   <Field label="Ölçüm aralığı (%)"><input className="field" inputMode="decimal" value={form.measurement_ratio} disabled={disabled} onChange={e=>set('measurement_ratio',e.target.value)}/></Field>
   <Field label="CAM rev. no"><input className="field" value={form.cam_revision} maxLength={30} disabled={disabled} onChange={e=>set('cam_revision',e.target.value)}/></Field>
   <Field label="CAM arşiv"><input className="field" value={form.cam_archive} maxLength={200} disabled={disabled} onChange={e=>set('cam_archive',e.target.value)}/></Field>
   <Field label="İş emri başlatma tarihi"><input type="date" className="field" value={form.planned_start_date} disabled={disabled} onChange={e=>set('planned_start_date',e.target.value)}/></Field>
   <Field label="İş emri hedef tarihi"><input type="date" className="field" value={form.target_date} disabled={disabled} onChange={e=>set('target_date',e.target.value)}/></Field>
   {/* Tasarım arşiv ekrandan ve FRM-10'dan kaldırıldı; DB alanı duruyor, eski değer kayıtta korunur. Proje yöneticisi adım atlamayı onaylar (K-136). */}
   {staffSelect('project_manager_id','Proje yöneticisi')}{staffSelect('production_manager_id','Üretim müdürü')}{staffSelect('quality_manager_id','Kalite müdürü')}{staffSelect('planning_engineer_id','Üretim planlama mühendisi')}
  </fieldset>
  {/* İşlem sırası. */}
  <div><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">İşlem sırası</h3>
   {editable&&!startedCount&&<div className="flex flex-wrap gap-2">
    {/* Şablon türü burada seçilir; iş emrine kaydedilmez. */}
    <select className={small+' !w-auto'} value={template} disabled={busy} aria-label="Şablon türü" onChange={e=>setTemplate(e.target.value)}>
     {Object.entries(TEMPLATES).map(([v,l])=><option key={v} value={v}>{l} şablonu</option>)}</select>
    <button type="button" className={ghost} disabled={busy} onClick={()=>applyTemplate()}>Şablonu uygula</button>
    <button type="button" className={ghost} disabled={busy} aria-expanded={history} onClick={()=>setHistory(v=>!v)}>Önceki iş emrinden kopyala</button>
    {plan.routing&&<button type="button" className={ghost} disabled={busy} onClick={applyRouting} title={'Kaynak '+plan.routing.source_work_order_number}>Standart rotayı uygula</button>}</div>}</div>
   {plan.part_revision?.status==='obsolete'&&<p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Bu iş emrinin parça revizyonu geçersiz kılınmış. Açık iş emri sürer; yeni siparişte güncel revizyonu kullanın.</p>}
   {history&&editable&&!startedCount&&<RouteHistory key={id} {...{id,plan,form,options,busy,prepare,onSessionExpired}} apply={applySequence} close={()=>setHistory(false)}/>}
   {(()=>{
    // İlk ürünlerin kafileye katılacağı adım (K-054): ilk ürün üretiminden sonraki seri adımlar arasından seçilir.
    const code=op=>types.get(op.operation_type_id)?.code, start=form.operations.findIndex(op=>code(op)==='first_article_production');
    if(start<0) return null;
    const skip=['first_article_production','first_article_inspection','raw_material_order','part_order','subcontract_order'];
    const choices=form.operations.map((op,index)=>({op,index})).filter(({op,index})=>index>start&&!skip.includes(code(op)));
    const selected=form.operations.findIndex(op=>op.first_articles_join);
    const name=op=>op.execution==='external_process'?(options.process_types.find(t=>t.id===op.process_type_id)?.name??'Dış proses'):(types.get(op.operation_type_id)?.name??'İşlem')+(op.description?' / '+op.description:'');
    return <label className="mt-3 block max-w-xl text-sm"><span className="mb-1 block font-medium">İlk ürünler hangi adımda kafileye katılır?</span>
     <select className="field" value={selected<0?'':String(selected)} disabled={busy||!editable||(selected>=0&&locked(selected))}
      onChange={e=>set('operations',form.operations.map((op,index)=>({...op,first_articles_join:e.target.value!==''&&index===Number(e.target.value)})))}>
      <option value="">Otomatik: talaşlı adımlardan sonraki ilk adım (ilk ürün bütün talaşlı operasyonlardan geçtiyse)</option>
      {choices.map(({op,index})=><option key={op.key} value={index} disabled={locked(index)}>{index+1}. {name(op)}</option>)}</select>
     <span className="mt-1 block text-xs text-slate-500">İlk ürünler kafileye dahildir. İlk ürün yalnız ilk operasyondan geçtiyse, seriyle birlikte devam edeceği adımı seçin; o adıma kadar seri adımlar kalan adetle çalışır.</span></label>;
   })()}
   <p className="mt-2 text-xs text-slate-500">Yapılış: <b>Hazır alım</b> (yalnız sipariş ve kontrol adımları), <b>İmalat</b> (bizde yapılan), <b>Dış proses</b> (boya, kaplama, ısıl işlem gibi özel proses), <b>Fason</b> (dışarıda mekanik işleme).</p>
   {(plan.line.processes??[]).length>0&&<p className="mt-1 text-xs text-slate-600">Siparişteki dış prosesler: {plan.line.processes.map(p=>p.name+(p.standard?' – '+p.standard:'')+' ('+(p.stage==='pre'?'talaşlı öncesi':'talaşlı sonrası')+')').join(', ')}.
    İşlem sırasına kendiliğinden eklenir; üretime açmak için hepsi işlem sırasında olmalı. Değişiklik siparişte yapılır.</p>}
   <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Yapılış</th><th className="py-2 pr-2">İşlem</th>
     <th className="py-2 pr-2">Tezgâh</th><th className="py-2 pr-2">Doküman no</th><th className="py-2 pr-2">Adet</th><th className="py-2 pr-2">Açıklama</th><th/></tr></thead>
    <tbody>{form.operations.map((op,index)=>{const type=types.get(op.operation_type_id), external=op.execution==='external_process';
     const disabled=busy||!editable||locked(index), measured=type?.measurable===true&&((op.execution==='in_house'&&['machining','inspection'].includes(type?.category))||(op.execution==='purchase'&&type?.category==='inspection'));
     return [<tr key={op.key} className={'border-b border-stone-100 align-top '+(locked(index)?'bg-stone-50':'')}>
      <td className="py-2 pr-2 pt-3">{index+1}{op.status!=='planned'&&<span className="block text-[10px] text-teal-800">{op.skipped?'Atlandı':STEP_STATUS[op.status]}</span>}</td>
      <td className="py-2 pr-2"><select className={small} value={op.execution} disabled={disabled} onChange={e=>{const execution=e.target.value, keep=execution==='external_process'||allows(type,execution);
       setOp(index,{...op,execution,operation_type_id:keep?op.operation_type_id:'',sheet:execution==='in_house'&&keep?op.sheet:null});}}>
       {Object.entries(EXECUTIONS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td>
      <td className="py-2 pr-2">{external&&<select className={small} value={op.process_type_id} required disabled={disabled} onChange={e=>setOp(index,{...op,process_type_id:e.target.value})}><option value="">Dış proses…</option>
        {options.process_types.map(t=><option key={t.id} value={t.id}>{t.name} ({t.default_stage==='pre'?'talaşlı imalat öncesi':'talaşlı imalat sonrası'})</option>)}{op.process_type_id&&!options.process_types.some(t=>t.id===op.process_type_id)&&<option value={op.process_type_id}>Pasif tür</option>}</select>}
       {/* Dış proseste uygulanacak standart (ör. MIL-A-8625 Tip II); üretime açmadan önce zorunlu (K-070). */}
       {external&&<input className={small+' mt-1'} value={op.process_standard??''} maxLength={200} disabled={disabled}
        placeholder="Uygulanacak standart (zorunlu)" aria-label="Uygulanacak standart" onChange={e=>setOp(index,{...op,process_standard:e.target.value})}/>}
       {!external&&<select className={small} value={op.operation_type_id} required disabled={disabled} onChange={e=>setOp(index,{...op,operation_type_id:e.target.value,
         sheet:op.execution==='in_house'&&types.get(e.target.value)?.category==='machining'?op.sheet:null,
         // Ölçü alınmayan türe (ör. Görsel kontrol) geçince girilmiş ölçüler bırakılır.
         ...(types.get(e.target.value)?.measurable?{}:{characteristics:[],measures:false})})}><option value="">İşlem…</option>
        {options.operation_types.filter(t=>allows(t,op.execution)||t.id===op.operation_type_id).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}{op.operation_type_id&&!type&&<option value={op.operation_type_id}>Pasif tür</option>}</select>}</td>
      <td className="py-2 pr-2">{!external&&<MachinePicker op={op} type={type} options={options} machines={machines} disabled={disabled} onChange={value=>setOp(index,{...op,...value})}/>}</td>
      <td className="py-2 pr-2"><input className={small+' !w-32'} value={op.document_no} maxLength={100} disabled={disabled} onChange={e=>setOp(index,{...op,document_no:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small+' !w-20'} inputMode="decimal" value={op.planned_quantity} disabled={disabled} onChange={e=>setOp(index,{...op,planned_quantity:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small} value={op.description} maxLength={200} disabled={disabled} placeholder={type?.code==='other'?'Zorunlu':''} onChange={e=>setOp(index,{...op,description:e.target.value})}/></td>
      <td className="whitespace-nowrap py-2">
       {isMachining(op)&&<button type="button" className={ghost+' !px-2 !py-1'} onClick={()=>setOp(index,{...op,open:!op.open,sheet:op.sheet??emptySheet()})}>{op.open?'Föyü kapat':'Föyü aç'}{op.sheet&&!op.open?' •':''}</button>}
       {isMachining(op)&&(op.machine_group_id||type?.requires_machine_group)&&<label className="ml-1 inline-flex items-center gap-1 align-middle text-xs" title="CNC adımında her ayarda ilk parça kalite onayı istenir. Kutuyu kaldırırsanız bu adımda istenmez; değişiklik denetim kaydına yazılır.">
        <input type="checkbox" checked={!op.first_piece_waived} disabled={disabled} onChange={e=>setOp(index,{...op,first_piece_waived:!e.target.checked})}/>İlk parça onayı</label>}
       {measured&&<button type="button" className={ghost+' ml-1 !px-2 !py-1'} onClick={()=>setOp(index,{...op,measures:!op.measures})}>Ölçüler ({op.characteristics.length})</button>}
       {editable&&!locked(index)&&<><button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy||index===0||locked(index-1)} aria-label="Yukarı" onClick={()=>move(index,-1)}>↑</button>
        <button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy||index===form.operations.length-1} aria-label="Aşağı" onClick={()=>move(index,1)}>↓</button>
        <button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy} aria-label="Adımı sil" onClick={()=>set('operations',form.operations.filter((_,i)=>i!==index))}>×</button></>}
      </td></tr>,
      isMachining(op)&&op.open&&op.sheet&&<tr key={op.key+'-s'} className="border-b border-stone-100"><td/><td colSpan={7} className="pb-3">
       <div className="grid gap-3 rounded-lg bg-stone-50 p-3 sm:grid-cols-4">
        {[['sequence_label','Operasyon sıra adı (ör. 1. Operasyon)'],['fixture_no','Kalıp no'],['vise_no','Mengene no'],['cam_program_no','CAM / program no'],['cam_program_revision','Program rev.'],
         ['raw_material_size','Ham malzeme ölçüsü']].map(([k,l])=><Field key={k} label={l}><input className={small} value={op.sheet[k]} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,[k]:e.target.value}})}/></Field>)}
        {[['cycle_minutes','Birim parça süresi (dk)'],['setup_minutes','Ayar süresi (dk)'],['measurement_ratio','Ölçüm aralığı (%)']].map(([k,l])=><Field key={k} label={l}>
         <input className={small} inputMode="decimal" value={op.sheet[k]} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,[k]:e.target.value}})}/></Field>)}
        <Field label="Alt operasyonlar (her satıra bir tane)" className="sm:col-span-2"><textarea className="field" rows={3} value={op.sheet.sub_operations} disabled={disabled}
         placeholder={'Mengene bağlama\nKaba boşaltma\nFiniş'} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,sub_operations:e.target.value}})}/></Field>
        <Field label="Notlar" className="sm:col-span-2"><textarea className="field" rows={3} value={op.sheet.notes} maxLength={2000} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,notes:e.target.value}})}/></Field>
        <Tools list={op.sheet.tools??[]} options={options.tools??[]} disabled={disabled} onChange={tools=>setOp(index,{...op,sheet:{...op.sheet,tools}})}/>
       </div></td></tr>,
      measured&&op.measures&&<tr key={op.key+'-m'} className="border-b border-stone-100"><td/><td colSpan={7} className="pb-3">
       <Characteristics list={op.characteristics} disabled={disabled} balloonList={plan.balloon_list} keyDefault={plan.default_key_interval}
        elsewhere={new Map(form.operations.flatMap((other,i)=>i===index?[]:other.characteristics.map(ch=>[balloonKey(ch.balloon_no),i+1])))}
        onChange={characteristics=>setOp(index,{...op,characteristics})}/></td></tr>];})}</tbody></table></div>
   {/* Balon listesi kapsamı (K-090): listede olup hiçbir adıma atanmamış balonlar. */}
   {(()=>{
    const list=plan.balloon_list?.characteristics??[];
    if(!plan.balloon_list) return <p className="mt-2 text-xs text-slate-500">Bu parça revizyonunun balon listesi yok; ölçüler adımlara elle girilir. Liste Kalite → Balon listeleri'nden girilir.</p>;
    const assigned=new Set(form.operations.flatMap(op=>op.characteristics.map(ch=>balloonKey(ch.balloon_no))));
    const missing=list.filter(ch=>!assigned.has(balloonKey(ch.balloon_no)));
    return <p className={'mt-2 text-xs '+(missing.length?'text-amber-800':'text-teal-800')}>Balon listesi: {list.length} balon. {missing.length
     ?<>Hiçbir adıma atanmamış: <span className="font-mono">{missing.slice(0,30).map(ch=>ch.balloon_no).join(', ')}{missing.length>30?'…':''}</span> (ilgili adımın Ölçüler bölümünden "Balon listesinden ekle").</>
     :'Hepsi en az bir adıma atanmış.'}</p>;
   })()}
   {!form.operations.length&&<p className="mt-2 text-sm text-slate-500">İşlem sırası boş. Şablon türünü seçip "Şablonu uygula" ile başlayın ya da adım ekleyin.</p>}
   {editable&&form.operations.length<60&&<button type="button" className={ghost+' mt-3'} disabled={busy} onClick={addOperation}>+ Adım ekle</button>}
  </div>
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {/* Eylemler. */}
  {editable&&<div className="flex flex-wrap items-end gap-3">
   {released&&dirty&&<Field label="Değişiklik gerekçesi (iş emri üretimde)" className="min-w-72 flex-1"><input className="field" value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)}/></Field>}
   <button type="button" className={button} disabled={busy||!dirty||(released&&!reason.trim())} onClick={()=>{const body=toBody(form,plan.version,released?reason.trim():null);
    run(()=>updateWorkOrderPlan(id,body,keys.current.keyFor(body)),'İş emri kaydedildi.');}}>{busy?'Kaydediliyor…':'Kaydet'}</button>
  </div>}
  {/* Standart rota (K-116): kaydedilmiş işlem sırası parça revizyonunun rotası olur. */}
  {can(user,P.routingsManage)&&plan.part_revision?.status!=='obsolete'&&!['cancelled'].includes(plan.status)&&saved&&JSON.parse(saved).operations.length>0&&
   <div className="flex flex-wrap items-center gap-3 text-sm">
    <button type="button" className={ghost} disabled={busy||dirty} title={dirty?'Önce kaydedin':''} onClick={()=>{
     if(plan.routing&&!window.confirm('Parçanın standart rotası ('+plan.routing.source_work_order_number+' kaynaklı) bu iş emrinin kayıtlı işlem sırasıyla değiştirilecek. Devam edilsin mi?'))return;
     const body=plan.routing?{version:plan.routing.version,work_order_id:id,notes:null}:{part_revision_id:plan.part_revision.id,work_order_id:id,notes:null};
     run(()=>saveRouting(plan.routing?.id,body,keys.current.keyFor({routing:plan.routing?.id,body})),'Standart rota kaydedildi.');}}>Standart rota olarak kaydet</button>
    <span className="text-xs text-slate-500">{plan.routing?'Mevcut standart rota: '+plan.routing.source_work_order_number+' · '+plan.routing.steps+' adım':'Bu revizyonun standart rotası yok.'}</span>
   </div>}
  <LinkedDocuments user={user} by={{work_order_id:id}} onSessionExpired={onSessionExpired} title="Teknik resim ve dokümanlar"/>
  {plan.status!=='cancelled'&&<WorkOrderFinished id={id} user={user} status={plan.status} onSessionExpired={onSessionExpired}/>}
  {plan.part_revision?.bom_id&&<Requirements id={id} user={user} plan={plan} onSessionExpired={onSessionExpired}/>}
  {['released','completed'].includes(plan.status)&&<Progress key={progressTurn} id={id} user={user} onSessionExpired={onSessionExpired}/>}
  {plan.status==='planned'&&can(user,P.workOrdersRelease)&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
   <div className="min-w-64 flex-1"><StockCheck grade={plan.line.material_grade} onSessionExpired={onSessionExpired}/></div>
   <button type="button" className={button} disabled={busy||dirty} title={dirty?'Önce kaydedin':''}
    onClick={()=>{const missing=unassignedKeys(plan.balloon_list,plan.operations);
     if(missing.length&&!window.confirm('Balon listesindeki kritik ölçüler hiçbir adımda kritik olarak yok: '+missing.join(', ')+'.\n\nBu ölçülerin takibi yapılmaz. Yine de üretime açılsın mı?')) return;
     const body={version:plan.version,material_ready:true};run(()=>releaseWorkOrder(id,body,keys.current.keyFor(body)),'İş emri üretime açıldı.');}}>Üretime aç</button>
   <span className="text-xs text-slate-500">İşlem sırası, tezgâh grupları ve kafile no tamam olmalı.</span>
  </div>}
 </section>;
}
// Malzeme ihtiyacı (K-116): reçete × iş emri adedi; açılmış malzeme istekleri düşülür. Kalan için malzeme isteği açılabilir (stock.requests.create).
function Requirements({id,user,plan,onSessionExpired}) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[open,setOpen]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const load=()=>getMaterialRequirements(id).then(d=>{setData(d.item);setError('');}).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});
 useEffect(()=>{load();},[id,plan.version]);
 const canRequest=user.permissions.includes('stock.requests.create')&&['planned','released'].includes(plan.status);
 async function request(e){
  e.preventDefault();setBusy(true);setError('');setNotice('');
  const body={work_order_id:id,item_id:open.item_id,quantity:toDecimal(open.quantity),needed_by:open.needed_by,notes:'Reçeteden'};
  try{await api('/stock/requests',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)});keys.current.reset();setOpen(null);setNotice('Malzeme isteği açıldı.');await load();}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 if(!data) return <p className="text-sm text-slate-500">{error||'Malzeme ihtiyacı getiriliyor…'}</p>;
 return <div className="space-y-2"><h3 className="text-sm font-semibold">Malzeme ihtiyacı (reçete)</h3>
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs text-slate-500">{['Malzeme','Parça başı','Gereken','İstenen','Kalan',''].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
   <tbody>{data.lines.map(l=><tr key={l.line_no} className="border-t border-stone-100"><td className="p-2"><span className="font-mono">{l.item.code}</span> · {l.item.name}</td>
    <td className="p-2">{quantity(l.quantity_per_part)}</td><td className="p-2">{quantity(l.required)} {l.item.unit}</td><td className="p-2">{quantity(l.requested)}</td><td className="p-2">{quantity(l.to_request)}</td>
    <td className="p-2">{canRequest&&Number(l.to_request)>0&&l.item.active&&<button type="button" className={ghost+' !py-1'} onClick={()=>setOpen({item_id:l.item.id,code:l.item.code,quantity:toInput(l.to_request),
     needed_by:plan.planned_start_date||new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'})})}>Malzeme isteği aç</button>}</td></tr>)}</tbody></table></div>
  {open&&<form className="flex flex-wrap items-end gap-3 rounded-lg border border-stone-200 p-3" onSubmit={request}>
   <span className="text-sm font-mono">{open.code}</span>
   <Field label="Miktar"><input className="field" inputMode="decimal" value={open.quantity} onChange={e=>setOpen({...open,quantity:e.target.value})}/></Field>
   <Field label="İhtiyaç tarihi"><input type="date" className="field" value={open.needed_by} onChange={e=>setOpen({...open,needed_by:e.target.value})}/></Field>
   <button className={button} disabled={busy}>İstek aç</button><button type="button" className={ghost} onClick={()=>setOpen(null)}>Vazgeç</button></form>}
  {notice&&<p role="status" className="text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </div>;
}
// Stok durumu (malzeme beyanı yerine): iş emrinin malzeme cinsindeki hammadde stok kartları ve kullanılabilir miktarları (stock.items.read).
function StockCheck({grade,onSessionExpired}) {
 const [items,setItems]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  if(!grade){setItems([]);return;}
  api('/stock/items?'+new URLSearchParams({q:grade,usage:'raw_material',active:'true'}))
   .then(data=>setItems(data.items.filter(i=>(i.material_grade??'').trim().toLocaleLowerCase('tr-TR')===grade.trim().toLocaleLowerCase('tr-TR'))))
   .catch(e=>{if(e.status===401)onSessionExpired();else setError(e.status===403?'Stok bilgisi için depo okuma izni gerekir.':e.message);});
 },[grade]);
 if(error) return <p className="text-sm text-slate-500">{error}</p>;
 if(!grade) return <p className="text-sm text-amber-700">Siparişte malzeme cinsi yazılmamış; stok kontrol edilemedi.</p>;
 if(!items) return <p className="text-sm text-slate-500">Stok kontrol ediliyor…</p>;
 const available=items.filter(i=>Number(i.stock.available)>0);
 return <div className="text-sm">
  <p className={available.length?'font-semibold text-teal-800':'font-semibold text-red-700'}>{available.length?`✓ Stokta ${grade} var`:`✗ Stokta ${grade} yok`}</p>
  {items.length>0&&<ul className="mt-1 space-y-0.5 text-xs text-slate-600">{items.map(i=><li key={i.id}>{i.code} · {i.name}{i.dimensions?' · '+i.dimensions:''} — kullanılabilir {Number(i.stock.available).toLocaleString('tr-TR')} {i.unit}
   {Number(i.stock.quarantine)>0&&<span> (GKK bekleyen {Number(i.stock.quarantine).toLocaleString('tr-TR')})</span>}</li>)}</ul>}
 </div>;
}
// Ölçü düzenleyici (balon no, tanım, tür, nominal, alt/üst limit, birim, ölçüm aleti).
// Balon no karşılaştırma anahtarı (balon listesiyle aynı: büyük/küçük harf ve baş/son boşluk farkı sayılmaz).
const balloonKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR');
// balloonList: parça revizyonunun balon listesi (K-090; yoksa null). elsewhere: başka adımlara atanmış balon → adım no.
function Characteristics({list,disabled,onChange,balloonList=null,keyDefault=null,elsewhere=new Map()}) {
 const set=(index,row)=>onChange(list.map((x,i)=>i===index?row:x));
 const [picking,setPicking]=useState(false),[chosen,setChosen]=useState(()=>new Set());
 const here=new Set(list.map(ch=>balloonKey(ch.balloon_no)));
 const offered=(balloonList?.characteristics??[]).filter(ch=>!here.has(balloonKey(ch.balloon_no)));
 // Seçilen balonlar listeden kopyalanır (kritik işareti ve sıklığı ile, K-145); listedeki sonraki düzeltme bu adımı değiştirmez.
 const addChosen=()=>{const add=offered.filter(ch=>chosen.has(balloonKey(ch.balloon_no))).map(ch=>characteristicForm(ch));
  onChange([...list,...add].slice(0,100));setChosen(new Set());setPicking(false);};
 const toggle=key=>setChosen(prev=>{const next=new Set(prev);if(next.has(key))next.delete(key);else next.add(key);return next;});
 return <div className="rounded-lg bg-sky-50/60 p-3">
  {!disabled&&balloonList&&<div className="mb-3">
   <button type="button" className={ghost+' !py-1'} onClick={()=>{setPicking(!picking);setChosen(new Set());}}>{picking?'Balon listesini kapat':'Balon listesinden ekle ('+offered.length+')'}</button>
   {picking&&<div className="mt-2 rounded-lg border border-sky-200 bg-white p-3">
    {!offered.length?<p className="text-xs text-slate-500">Listedeki bütün balonlar bu adımda zaten var.</p>:<>
     <div className="mb-2 flex flex-wrap gap-2 text-xs">
      <button type="button" className="underline" onClick={()=>setChosen(new Set(offered.filter(ch=>!elsewhere.has(balloonKey(ch.balloon_no))).map(ch=>balloonKey(ch.balloon_no))))}>Başka adıma atanmamışları seç</button>
      <button type="button" className="underline" onClick={()=>setChosen(new Set(offered.map(ch=>balloonKey(ch.balloon_no))))}>Hepsini seç</button>
      <button type="button" className="underline" onClick={()=>setChosen(new Set())}>Seçimi temizle</button></div>
     <div className="max-h-64 overflow-auto"><table className="w-full text-left text-xs"><tbody>{offered.map(ch=>{const key=balloonKey(ch.balloon_no);return <tr key={key} className="border-t border-stone-100">
      <td className="py-1 pr-2"><input type="checkbox" checked={chosen.has(key)} aria-label={'Balon '+ch.balloon_no} onChange={()=>toggle(key)}/></td>
      <td className="py-1 pr-2 font-mono font-semibold">{ch.balloon_no}{ch.is_key&&<span className="ml-1 text-amber-800" title="Kritik ölçü">★</span>}</td>
      <td className="py-1 pr-2">{ch.description??''}</td>
      <td className="py-1 pr-2">{ch.kind==='variable'?[ch.nominal,ch.lower_limit,ch.upper_limit].map(toInput).join(' · ')+(ch.unit?' '+ch.unit:''):'Uygun / uygun değil'}</td>
      <td className="py-1 pr-2 text-slate-500">{ch.instrument??''}</td>
      <td className="py-1 text-slate-500">{elsewhere.has(key)?elsewhere.get(key)+'. adımda da var':''}</td></tr>;})}</tbody></table></div>
     <button type="button" className={ghost+' mt-2 !py-1'} disabled={!chosen.size||list.length+chosen.size>100} onClick={addChosen}>Seçilenleri ekle ({chosen.size})</button>
     {list.length+chosen.size>100&&<span className="ml-2 text-xs text-red-800">Bir adımda en çok 100 ölçü olabilir.</span>}</>}
   </div>}
  </div>}
  <p className="mb-2 text-xs text-slate-600">İlk parça ve ara ölçümlerde bu ölçüler girilir; kumpas ölçüm formu bunlarla basılır. Değişkende nominal ve limitler (ör. 20 · 19,95 · 20,05); "uygun/uygun değil" türünde değer girilmez. Kritik ölçüde "kaç parçada bir" boşsa {keyDefault??5} alınır; o ölçüm girilmeden sağlam adet kaydedilmez.</p>
  <table className="w-full text-left text-xs"><thead className="text-slate-500"><tr><th className="pr-1">Balon no</th><th className="pr-1" title="Kritik ölçü ve kaç parçada bir ölçüleceği">Kritik · kaçta bir</th><th className="pr-1">Tanım</th><th className="pr-1">Tür</th><th className="pr-1">Nominal</th>
   <th className="pr-1">Alt limit</th><th className="pr-1">Üst limit</th><th className="pr-1">Birim</th><th className="pr-1">Ölçüm aleti</th><th/></tr></thead>
   <tbody>{list.map((ch,index)=>{const variable=ch.kind==='variable';return <tr key={index}>
    <td className="pr-1"><input className={small+' !w-16'} value={ch.balloon_no} maxLength={20} disabled={disabled} required onChange={e=>set(index,{...ch,balloon_no:e.target.value})}/></td>
    <td className="whitespace-nowrap pr-1"><KeyInput row={ch} disabled={disabled} fallback={keyDefault} onChange={x=>set(index,{...ch,...x})}/></td>
    <td className="pr-1"><input className={small} value={ch.description} maxLength={200} disabled={disabled} onChange={e=>set(index,{...ch,description:e.target.value})}/></td>
    <td className="pr-1"><select className={small} value={ch.kind} disabled={disabled} onChange={e=>set(index,{...ch,kind:e.target.value})}><option value="variable">Ölçü (sayı)</option><option value="attribute">Uygun / uygun değil</option></select></td>
    {['nominal','lower_limit','upper_limit'].map(k=><td key={k} className="pr-1"><input className={small+' !w-20'} inputMode="decimal" value={variable?ch[k]:''} disabled={disabled||!variable} onChange={e=>set(index,{...ch,[k]:e.target.value})}/></td>)}
    <td className="pr-1"><input className={small+' !w-14'} value={ch.unit} maxLength={10} disabled={disabled} onChange={e=>set(index,{...ch,unit:e.target.value})}/></td>
    <td className="pr-1"><input className={small+' !w-24'} value={ch.instrument} maxLength={50} disabled={disabled} placeholder="KMP-05" onChange={e=>set(index,{...ch,instrument:e.target.value})}/></td>
    <td>{!disabled&&<button type="button" className={ghost+' !px-2 !py-1'} aria-label="Ölçüyü sil" onClick={()=>onChange(list.filter((_,i)=>i!==index))}>×</button>}</td></tr>;})}</tbody></table>
  {!disabled&&list.length<100&&<button type="button" className={ghost+' mt-2 !py-1'} onClick={()=>onChange([...list,{balloon_no:String(list.length+1),description:'',kind:'variable',nominal:'',lower_limit:'',upper_limit:'',unit:'mm',instrument:'',is_key:false,key_interval:''}])}>+ Ölçü</button>}
 </div>;
}
// Üretim takibi (ofis): adımların durumu, adetleri, kayıtları, uygunsuzlukları; yetkili kullanıcı yanlış kaydı gerekçeyle iptal eder.
function Progress({id,user,onSessionExpired}) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[cancel,setCancel]=useState(null),[busy,setBusy]=useState(false);
 const keys=useRef(commandKeys());
 const load=()=>getWorkOrderProgress(id).then(d=>{setData(d.item);setError('');}).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});
 useEffect(()=>{load();},[id]);// iş emri değişince
 const canCorrect=can(user,P.operationsCorrect);
 async function submit(entry) {
  setBusy(true);setError('');
  try {const body={reason:cancel.reason.trim()};await cancelOperationEntry(entry.id,body,keys.current.keyFor({id:entry.id,body}));keys.current.reset();setCancel(null);await load();}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 if(!data) return <p className="text-sm text-slate-500">{error||'Üretim takibi getiriliyor…'}</p>;
 return <div><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Üretim takibi</h3><RefreshButton before className={ghost+' !py-1'} onRefresh={load}/></div>
  {error&&<p role="alert" className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Adım</th><th className="py-2 pr-2">Durum</th>
    <th className="py-2 pr-2">Gelen</th><th className="py-2 pr-2">Sağlam</th><th className="py-2 pr-2">Hatalı</th><th className="py-2 pr-2">Kayıtlar</th></tr></thead>
   <tbody>{data.operations.map(op=><tr key={op.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-2">{op.step_no}</td>
    <td className="py-2 pr-2">{op.name}{op.setups.length>0&&<span className="block text-xs text-slate-500">{op.setups.map(s=>`ayar ${s.setup_no} ${s.machine_code??''} ${s.first_piece_status==='approved'?'✓':s.first_piece_status==='rejected'?'✗':s.first_piece_status==='pending'?'…':''}`).join(' · ')}</span>}</td>
    <td className="py-2 pr-2">{op.skipped?'Atlandı':STEP_STATUS[op.status]}{op.skipped&&op.skip_request&&<span className="block text-xs text-amber-800">{op.skip_request.reason} · onaylayan {op.skip_request.decided_by_name}</span>}{op.short_close_reason&&<span className="block text-xs text-red-700">eksik kapatıldı: {op.short_close_reason}</span>}{op.started_at&&<span className="block text-xs text-slate-500">{time(op.started_at)}{op.completed_at&&!op.skipped&&' → '+time(op.completed_at)}</span>}</td>
    <td className="py-2 pr-2">{op.quantity_step?quantity(op.available):'—'}</td><td className="py-2 pr-2">{op.quantity_step?quantity(op.good):'—'}</td>
    <td className="py-2 pr-2">{op.quantity_step?quantity(op.nonconforming):'—'}{op.nonconformances.map(n=><span key={n.id} className="block text-xs text-red-700">{n.number} {n.disposition?DISPOSITIONS[n.disposition]:'açık'}</span>)}</td>
    <td className="py-2 pr-2 text-xs">{op.entries.map(e=><div key={e.id} className={e.check_status==='cancelled'?'text-slate-400 line-through':''}>
     #{e.entry_no} {e.performed_by_name}: {quantity(e.good_quantity)}/{quantity(e.nonconforming_quantity)} · {e.check_status==='approved'?'✓ '+e.checked_by_name:e.check_status==='pending'?'kontrol bekliyor':'iptal: '+e.cancel_reason}
     {canCorrect&&e.check_status!=='cancelled'&&op.status!=='completed'&&(cancel?.id===e.id
      ?<span className="ml-1 inline-flex gap-1"><input className={small+' !w-48'} placeholder="İptal gerekçesi" value={cancel.reason} maxLength={1000} onChange={x=>setCancel({...cancel,reason:x.target.value})}/>
        <button type="button" className={ghost+' !px-2 !py-1'} disabled={busy||!cancel.reason.trim()} onClick={()=>submit(e)}>İptal et</button><button type="button" className={ghost+' !px-2 !py-1'} onClick={()=>setCancel(null)}>Vazgeç</button></span>
      :<button type="button" className="ml-1 text-teal-800 underline" onClick={()=>setCancel({id:e.id,reason:''})}>iptal</button>)}</div>)}</td>
   </tr>)}</tbody></table></div></div>;
}
// FRM-10 başlığı.
function FormHeader({form,title}) {
 return <><table className="w-full border-collapse"><tbody><tr>
  <td className="w-[24%] border border-stone-600 p-1.5 text-center"><img src={logo} alt={form.company||'Firma logosu'} className="mx-auto h-[13mm] w-auto object-contain"/></td>
  <td className="border border-stone-600 p-2 text-center"><p className="text-base font-bold">{(form.company??'').toLocaleUpperCase('tr-TR')}</p><p className="text-base font-bold">İŞ EMRİ FORMU</p></td>
  <td className="w-[22%] border border-stone-600 p-0 text-[9px]"><table className="w-full border-collapse"><tbody>
   <tr><td className="border-b border-stone-400 px-1.5 py-1">Dök.No.</td><td className="border-b border-l border-stone-400 px-1.5 text-right">{form.code}</td></tr>
   <tr><td className="border-b border-stone-400 px-1.5 py-1">Yayın Tarihi</td><td className="border-b border-l border-stone-400 px-1.5 text-right">{day(form.published_on)}</td></tr>
   <tr><td className="px-1.5 py-1">Rev.No./Rev.Tarihi</td><td className="border-l border-stone-400 px-1.5 text-right">{form.revision} / --</td></tr></tbody></table></td>
 </tr></tbody></table>
 <h3 className="mx-auto mt-3 w-2/3 border border-stone-600 bg-sky-50 py-1 text-center text-[11px] font-bold">{title}</h3></>;
}
const cell='border border-stone-500 px-1 py-1';
const head='border border-stone-500 bg-sky-50 px-1 py-1 text-center text-[8px] font-bold uppercase';
// FRM-10 çıktısı: kapak, işlem sırası, talaşlı imalat operasyon föyleri ve boş kumpas ölçüm formları. Tarayıcının yazdır / PDF'i ile.
function WorkOrderDocument({doc,onClose}) {
 const c=doc.cover, item=c.work_order_number+(c.first_article?' (FAI)':'');
 const Box=({label,value})=><div className="w-44"><p className={head}>{label}</p><p className={cell+' min-h-[7mm] text-center text-[10px]'}>{value||''}</p></div>;
 const page='relative mx-auto mb-6 max-w-[297mm] bg-white p-[8mm] text-black shadow print:mb-0 print:shadow-none print:break-after-page';
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[297mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button><button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  {/* Kapak sayfası. */}
  <article className={page}><FormHeader form={doc.form} title="KAPAK SAYFASI"/>
   <table className="mt-3 w-full border-collapse text-center text-[10px]"><thead><tr>{['İş emri numarası','Üretici firma','Sözleşme/sipariş no','Sözleşme termin tarihi','Toplam sipariş miktarı','Kalem no','İş emri risk seviyesi']
    .map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody><tr>{[c.work_order_number.split('-').slice(0,3).join('-'),c.producer,c.customer_po??'PO bekleniyor',day(c.due_date),quantity(c.order_quantity),item,''].map((v,i)=><td key={i} className={cell}>{v}</td>)}</tr></tbody></table>
   <div className="mt-3 flex justify-between gap-3">
    <div className="space-y-2"><Box label="Parça tanımı" value={c.part_name}/><Box label="Parça numarası" value={c.part_no}/><Box label="Kafile no" value={c.lot_no}/>
     <Box label="Kafile miktarı" value={quantity(c.lot_quantity)}/><Box label="Ölçüm aralığı" value={c.measurement_ratio?Number(c.measurement_ratio)+'%':''}/></div>
    <div className="flex flex-1 items-center justify-center border border-stone-500 text-[10px] text-stone-400">Parça görseli (dosya deposu kararından sonra)</div>
    <div className="space-y-2"><Box label="Müşteri" value={c.customer}/><Box label="Proje yöneticisi" value={c.project_manager}/><Box label="Üretim müdürü" value={c.production_manager}/>
     <Box label="Kalite müdürü" value={c.quality_manager}/><Box label="Üretim planlama mühendisi" value={c.planning_engineer}/></div>
   </div>
   <table className="mt-3 w-full border-collapse text-center text-[10px]"><thead><tr>{['Teknik resim rev. no','CAM rev. no','CAM arşiv','İş emri başlatma tarihi','İş emri hedef tarihi','İş emri tamamlanma tarihi']
    .map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody><tr>{[c.drawing_revision,c.cam_revision,c.cam_archive,day(c.planned_start_date),day(c.target_date),day(c.completed_at)].map((v,i)=><td key={i} className={cell}>{v}</td>)}</tr></tbody></table>
   {c.material&&<p className="mt-2 text-[9px]">Malzeme: {c.material}</p>}
  </article>
  {/* İşlem sırası. */}
  <article className={page}><FormHeader form={doc.form} title="İŞLEM SIRASI"/>
   <table className="mt-3 w-full border-collapse text-[9px]"><thead><tr>{['İşlem no','İşlem tanımı','Makina / ekipman no','Döküman no','İşlem başlangıç tarihi','İşlem bitiş tarihi','Adet',
    'Gerçekleştiren ad soyad','Gerçekleştiren imza','Hatalı ürün sayısı','Uygunsuzluk no','Kontrol eden ad soyad','Kontrol eden imza','Açıklama'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody>{doc.operations.map(op=><tr key={op.step_no} className="h-[8mm]"><td className={cell+' text-center'}>{op.step_no}</td><td className={cell+' text-center font-semibold'}>{op.name.toLocaleUpperCase('tr-TR')}</td>
     <td className={cell+' text-center'}>{op.machines_used?.length?op.machines_used.join(', '):(op.machine??'')}</td><td className={cell+' text-center'}>{op.document_no??''}</td>
     <td className={cell+' text-center'}>{day(op.started_at)}</td><td className={cell+' text-center'}>{day(op.completed_at)}</td>
     <td className={cell+' text-center'}>{op.good!==undefined&&op.good!==null?quantity(op.good):<span className="text-stone-500">{quantity(op.planned_quantity)}</span>}</td>
     <td className={cell+' text-center'}>{(op.performed_by??[]).join(', ')}</td><td className={cell}/><td className={cell+' text-center'}>{op.nonconforming!==undefined&&op.nonconforming!==null&&op.started_at?quantity(op.nonconforming):''}</td>
     <td className={cell+' text-center'}>{(op.nonconformances??[]).join(', ')}</td><td className={cell+' text-center'}>{(op.checked_by??[]).join(', ')}</td><td className={cell}/><td className={cell}>{op.notes??''}</td></tr>)}</tbody></table>
   {doc.operations.some(op=>op.started_at)&&<p className="mt-1 text-[8px]">Uygulama sütunları ERP atölye kayıtlarından basılmıştır (kişi PIN'iyle onaylı; imza alanları elle).</p>}
  </article>
  {/* Talaşlı imalat operasyon föyleri. */}
  {doc.sheets.map((s,index)=><article key={'s'+index} className={page}><FormHeader form={doc.form} title={`TALAŞLI İMALAT OPERASYON FÖYÜ-${index+1}`}/>
   <div className="mt-3 grid grid-cols-[1.2fr_1fr_1.4fr] gap-3 text-[9px]">
    <div><table className="w-full border-collapse"><tbody>
     {[['Talaşlı imalat operasyon sıra numarası',s.sequence_label],['İş emri no',item],['Makina adı / makina no',s.machine??s.machine_group],['Kalıp no',s.fixture_no],['Mengene no',s.vise_no],
      ['CAM no / prog. no / rev.',[s.cam_program_no,s.cam_program_revision].filter(Boolean).join(' / ')],['Birim parça süresi (dk)',s.cycle_minutes],['Ayar süresi (dk)',s.setup_minutes],
      ['Ham malzeme ölçüsü',s.raw_material_size]].map(([l,v])=><tr key={l}><th className={head+' w-1/2 text-left'}>{l}</th><td className={cell+' text-center'}>{v??''}</td></tr>)}</tbody></table>
     <table className="mt-2 w-full border-collapse"><thead><tr>{['Opr no','Operasyon tanımı','Başlangıç','Bitiş','Adet','Operatör','İmza'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
      <tbody>{[...s.sub_operations,...Array(Math.max(0,7-s.sub_operations.length)).fill('')].map((name,i)=><tr key={i} className="h-[7mm]"><td className={cell}/><td className={cell+' text-center'}>{name}</td>
       <td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/></tr>)}</tbody></table>
     <table className="mt-2 w-full border-collapse"><tbody>{['Üretilen toplam miktar','Toplam uygunsuz miktar','Kırılan takım sayısı','Atölye sorumlusu ad/soyad','Atölye sorumlusu imza']
      .map(l=><tr key={l} className="h-[7mm]"><th className={head+' w-1/2 text-left'}>{l}</th><td className={cell}/></tr>)}</tbody></table></div>
    <div><p className={head}>Notlar</p><div className={cell+' min-h-[60mm] whitespace-pre-line text-[10px]'}>{s.notes??''}</div>
     {(s.tools??[]).length>0&&<table className="mt-2 w-full border-collapse"><thead><tr>{['Takım / tutucu','Boyut','Adet'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
      <tbody>{s.tools.map((t,i)=><tr key={i}><td className={cell}>{t.code} · {t.name}{t.notes?' ('+t.notes+')':''}</td><td className={cell+' text-center'}>{t.dimensions??''}</td><td className={cell+' text-center'}>{t.quantity}</td></tr>)}</tbody></table>}</div>
    <div className="space-y-2"><p className={head}>Operasyon görüntüsü</p><div className={cell+' flex h-[55mm] items-center justify-center text-stone-400'}>Görsel (sonraki adım)</div>
     <p className={head}>Parça bağlama şekli</p><div className={cell+' flex h-[55mm] items-center justify-center text-stone-400'}>Görsel (sonraki adım)</div></div>
   </div></article>)}
  {/* Dolu kumpas ölçüm formları (ölçüsü olan adımlar). */}
  {(doc.measurement_forms??[]).map(f=><MeasurementForm key={'m'+f.step_no} doc={doc} form={f} item={item} page={page}/>)}
  {/* Boş kumpas ölçüm formları (ölçüsü tanımlanmamış talaşlı operasyonlar için). */}
  {doc.sheets.filter(s=>!(doc.measurement_forms??[]).some(f=>f.step_no===s.step_no)).map((s,index)=><article key={'k'+index} className={page}><FormHeader form={doc.form} title="KUMPAS ÖLÇÜMÜ FORMU"/>
   <table className="mt-3 w-1/2 border-collapse text-[9px]"><thead><tr>{['İlk parça ölçüm onaylayan','Tarih','İmza','Ölçüm aralığı','Operasyon no'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody><tr className="h-[7mm]"><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell+' text-center'}>{s.measurement_ratio?Number(s.measurement_ratio)+'%':''}</td><td className={cell+' text-center'}>{s.sequence_label}</td></tr></tbody></table>
   <div className="mt-3 grid grid-cols-[1.3fr_1fr] gap-3 text-[9px]">
    <table className="w-full border-collapse"><thead><tr>{['Balon no','Nominal değer','Alt limit','Üst limit','1','2','3','4','5','Ölçüm cihazı no'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
     <tbody>{Array(16).fill(0).map((_,i)=><tr key={i} className="h-[6mm]">{Array(10).fill(0).map((__,j)=><td key={j} className={cell}/>)}</tr>)}</tbody></table>
    <div><p className={head}>Operasyon balonlu teknik resmi</p><div className={cell+' flex h-[100mm] items-center justify-center text-stone-400'}>Teknik resim (dosya deposu kararından sonra)</div></div>
   </div>
   <table className="mt-3 w-full border-collapse text-[9px]"><tbody>{['Ölçümü yapan','Bölüm sorumlusu','Kalite kontrol sorumlusu'].map(l=><tr key={l} className="h-[8mm]"><th className={head+' w-1/4 text-left'}>{l} (ad soyad / imza)</th><td className={cell}/></tr>)}</tbody></table>
  </article>)}
 </div>;
}

// Dolu kumpas ölçümü formu: ölçüler satır, ilk parça (İP) ve örnek parçalar (kayıt/parça) sütun; tolerans dışı değer kalın ve işaretli.
function MeasurementForm({doc,form,item,page}) {
 const perPage=10, chunks=[];
 for(let i=0;i<Math.max(1,form.columns.length);i+=perPage) chunks.push(form.columns.slice(i,i+perPage));
 const valueText=v=>v.value!==null&&v.value!==undefined?String(Number(v.value)).replace('.',','):(v.ok?'U':'UD');
 return chunks.map((columns,part)=><article key={part} className={page}><FormHeader form={doc.form} title="KUMPAS ÖLÇÜMÜ FORMU"/>
  <table className="mt-3 w-full border-collapse text-[9px]"><thead><tr>{['İş emri no','Operasyon no','Ölçüm aralığı','İlk parça ölçüm onaylayan / tarih'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
   <tbody><tr className="h-[7mm]"><td className={cell+' text-center'}>{item}</td><td className={cell+' text-center'}>{form.sequence_label}</td>
    <td className={cell+' text-center'}>{form.measurement_ratio?Number(form.measurement_ratio)+'%':''}</td>
    <td className={cell+' text-center'}>{form.first_piece_approvals.map(a=>`ayar ${a.setup_no} ${a.machine??''}: ${a.by} ${day(a.at)}`).join(' · ')}</td></tr></tbody></table>
  <table className="mt-3 w-full border-collapse text-[9px]"><thead><tr>{['Balon no','Tanım','Nominal değer','Alt limit','Üst limit'].map(h=><th key={h} className={head}>{h}</th>)}
   {columns.map(c=><th key={c} className={head}>{c}</th>)}<th className={head}>Ölçüm cihazı</th></tr></thead>
   <tbody>{form.characteristics.map(ch=><tr key={ch.id} className="h-[6mm]"><td className={cell+' text-center font-semibold'}>{ch.is_key&&'★ '}{ch.balloon_no}</td><td className={cell}>{ch.description??''}</td>
    <td className={cell+' text-center'}>{ch.kind==='variable'?String(Number(ch.nominal)).replace('.',','):'U/UD'}</td>
    <td className={cell+' text-center'}>{ch.kind==='variable'?String(Number(ch.lower_limit)).replace('.',','):''}</td><td className={cell+' text-center'}>{ch.kind==='variable'?String(Number(ch.upper_limit)).replace('.',','):''}</td>
    {columns.map(c=>{const v=ch.values.find(x=>x.label===c);return <td key={c} className={cell+' text-center '+(v?.result==='fail'?'font-bold underline':'')}>{v?valueText(v)+(v.result==='fail'?' ✗':''):''}</td>;})}
    <td className={cell+' text-center'}>{[...new Set([ch.instrument,...ch.values.map(v=>v.instrument)].filter(Boolean))].join(', ')}</td></tr>)}</tbody></table>
  <p className="mt-1 text-[8px]">Sütunlar: İP = ilk parça (ayar no), kayıt/parça = adet kaydı no / parça no. ✗ = tolerans dışı (uygunsuzluk raporuna bağlıdır). U = uygun, UD = uygun değil.{form.characteristics.some(ch=>ch.is_key)&&' ★ = kritik ölçü ('+form.characteristics.filter(ch=>ch.is_key).map(ch=>`balon ${ch.balloon_no}: ${ch.key_interval} parçada bir`).join(', ')+').'}</p>
  <table className="mt-3 w-full border-collapse text-[9px]"><tbody>
   <tr className="h-[8mm]"><th className={head+' w-1/4 text-left'}>Ölçümü yapan</th><td className={cell}>{form.measured_by.join(', ')}</td></tr>
   {['Bölüm sorumlusu','Kalite kontrol sorumlusu'].map(l=><tr key={l} className="h-[8mm]"><th className={head+' w-1/4 text-left'}>{l} (ad soyad / imza)</th><td className={cell}/></tr>)}</tbody></table>
 </article>);
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — iş emri ayrıntısı (Adım 10, FRM-10).
 * Kapak (yöntem, ilk ürün, ölçüm aralığı, CAM arşivi, tarihler, dört sorumlu — personel listesinden; tasarım arşivi
 * ekrandan ve çıktıdan kaldırıldı, gönderimde mevcut değer aynen korunur), işlem sırası (yapılış şekli,
 * işlem türü veya dış proses türü, tezgâh grubu, makine, doküman no, adet, açıklama; talaşlı adımda föy), "Şablonu uygula", "Önceki iş
 * emrinden kopyala", Üretime aç (malzeme hazır beyanı) ve FRM-10 çıktısı (kapak, işlem sırası, operasyon föyleri, boş kumpas formları;
 * Adım 11: talaşlı ve kontrol adımlarına ölçüler (balon no, nominal, limitler); başlamış adımlar kilitli; üretim takibi (adım durumu, adetler,
 * kayıtlar, UYG; yetkiliye kayıt iptali); FRM-10 işlem sırası uygulama sütunları ve kumpas formları atölye kayıtlarıyla dolu basılır.
 * Üretimdeki planda değişiklik gerekçe ister. Asıl doğrulama backend'dedir.
 */
