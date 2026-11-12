// React kancaları.
import { useEffect, useRef, useState } from 'react';
// İş emri planı istekleri.
import { getPlanOptions,getWorkOrderPlan,getPlanTemplate,getWorkOrderDocument,updateWorkOrderPlan,releaseWorkOrder } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Firma logosu (FRM-10 başlığı).
import logo from '../../../assets/admasol-logo.png';
// İzinler.
import { PRODUCTION_PERMISSIONS as P,can } from '../permissions.js';
const METHODS={purchase:'Hazır alım',in_house:'İmalat',subcontract:'Fason'};
const EXECUTIONS={in_house:'İçeride',subcontract:'Fason',external_process:'Dış proses'};
const STATUS={planned:'Planlandı',released:'Üretimde',cancelled:'İptal'};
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
const COVER=['method','first_article_required','measurement_ratio','cam_revision','cam_archive','design_archive','planned_start_date','target_date',
 'project_manager_id','production_manager_id','quality_manager_id','planning_engineer_id'];
const SHEET_TEXT=['sequence_label','fixture_no','vise_no','cam_program_no','cam_program_revision','raw_material_size','notes'];
// Sunucu planı → form.
const sheetForm=sheet=>sheet?{...Object.fromEntries(SHEET_TEXT.map(k=>[k,sheet[k]??''])),cycle_minutes:toInput(sheet.cycle_minutes),setup_minutes:toInput(sheet.setup_minutes),
 measurement_ratio:toInput(sheet.measurement_ratio),sub_operations:(sheet.sub_operations??[]).join('\n')}:null;
const operationForm=op=>({key:op.id??crypto.randomUUID(),execution:op.execution,operation_type_id:op.operation_type_id??'',process_type_id:op.process_type_id??'',
 machine_group_id:op.machine_group_id??'',machine_id:op.machine_id??'',description:op.description??'',document_no:op.document_no??'',planned_quantity:toInput(op.planned_quantity),
 notes:op.notes??'',sheet:sheetForm(op.sheet),open:false});
const toForm=plan=>({...Object.fromEntries(COVER.map(k=>[k,k==='first_article_required'?plan[k]===true:k==='measurement_ratio'?toInput(plan[k]):(plan[k]??'')])),
 operations:plan.operations.map(operationForm)});
// Form → API gövdesi.
const sheetBody=sheet=>sheet?{...Object.fromEntries(SHEET_TEXT.map(k=>[k,text(sheet[k])])),cycle_minutes:toDecimal(sheet.cycle_minutes),setup_minutes:toDecimal(sheet.setup_minutes),
 measurement_ratio:toDecimal(sheet.measurement_ratio),sub_operations:sheet.sub_operations.split('\n').map(x=>x.trim()).filter(Boolean)}:null;
const toBody=(form,version,reason)=>({version,method:form.method||null,first_article_required:form.first_article_required,measurement_ratio:toDecimal(form.measurement_ratio),
 cam_revision:text(form.cam_revision),cam_archive:text(form.cam_archive),design_archive:text(form.design_archive),planned_start_date:form.planned_start_date||null,
 target_date:form.target_date||null,project_manager_id:form.project_manager_id||null,production_manager_id:form.production_manager_id||null,
 quality_manager_id:form.quality_manager_id||null,planning_engineer_id:form.planning_engineer_id||null,
 operations:form.operations.map(op=>({execution:op.execution,operation_type_id:op.execution==='external_process'?null:(op.operation_type_id||null),
  process_type_id:op.execution==='external_process'?(op.process_type_id||null):null,machine_group_id:op.machine_group_id||null,machine_id:op.machine_id||null,
  description:text(op.description),document_no:text(op.document_no),planned_quantity:toDecimal(op.planned_quantity),notes:text(op.notes),sheet:sheetBody(op.sheet)})),
 ...(reason?{reason}:{})});
const emptySheet=()=>({sequence_label:'',fixture_no:'',vise_no:'',cam_program_no:'',cam_program_revision:'',cycle_minutes:'',setup_minutes:'',raw_material_size:'',measurement_ratio:'',notes:'',sub_operations:''});
// İş emri ayrıntısı: kapak, yöntem ve şablon, işlem sırası, föyler, üretime açma, FRM-10.
export default function WorkOrderPlan({id,user,onBack,onSessionExpired}) {
 const [plan,setPlan]=useState(null),[form,setForm]=useState(null),[saved,setSaved]=useState(''),[options,setOptions]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reason,setReason]=useState(''),[material,setMaterial]=useState(false),[printing,setPrinting]=useState(null);
 const keys=useRef(commandKeys());
 async function load() {
  try {const item=(await getWorkOrderPlan(id)).item, next=toForm(item);setPlan(item);setForm(next);setSaved(JSON.stringify(next));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();getPlanOptions().then(setOptions).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[id]);// id değişince
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setReason('');setMaterial(false);setNotice(message);await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 if(printing) return <WorkOrderDocument doc={printing} onClose={()=>setPrinting(null)}/>;
 if(!plan||!form||!options) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'İş emri getiriliyor…'}</p></section>;
 const editable=['planned','released'].includes(plan.status)&&can(user,P.workOrdersUpdate), disabled=busy||!editable, dirty=JSON.stringify(form)!==saved;
 const types=new Map(options.operation_types.map(t=>[t.id,t]));
 const set=(key,value)=>setForm({...form,[key]:value});
 const setOp=(index,op)=>set('operations',form.operations.map((row,i)=>i===index?op:row));
 const move=(index,delta)=>{const list=[...form.operations];const [row]=list.splice(index,1);list.splice(index+delta,0,row);set('operations',list);};
 // Şablon: yönteme göre veya önceki iş emrinden; mevcut satırlar varsa onay istenir.
 async function applyTemplate(source) {
  if(form.operations.length && !window.confirm('İşlem sırası şablonla değiştirilecek. Kaydetmeden önce kontrol edebilirsiniz. Devam edilsin mi?')) return;
  setBusy(true);setError('');setNotice('');
  try {
   const query=source==='previous'?{source}:{source,method:form.method,first_article:String(form.first_article_required)};
   const result=(await getPlanTemplate(id,query)).item;
   if(source==='previous'&&!result.work_order_number){setNotice('Bu parça revizyonunun işlem sırası olan başka iş emri yok.');return;}
   setForm({...form,...(result.method?{method:result.method}:{}),...(source==='previous'&&result.first_article_required!==undefined?{first_article_required:result.first_article_required}:{}),
    operations:result.operations.map(operationForm)});
   setNotice(source==='previous'?`${result.work_order_number} iş emrinin işlem sırası getirildi. Kontrol edip kaydedin.`:'Şablon uygulandı. Talaşlı operasyonları ekleyip kaydedin.');
  } catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 const addOperation=()=>set('operations',[...form.operations,{key:crypto.randomUUID(),execution:form.method==='subcontract'?'subcontract':'in_house',operation_type_id:'',process_type_id:'',
  machine_group_id:'',machine_id:'',description:'',document_no:plan.line.part_no,planned_quantity:toInput(plan.quantity),notes:'',sheet:null,open:true}]);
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
    <p className="mt-1 text-sm text-slate-500">{plan.customer.code} · {plan.customer.name} · PO {plan.order.customer_po} · <span className="font-mono">{plan.line.part_no}</span>
     {plan.line.drawing_revision&&<> rev. {plan.line.drawing_revision}</>} · {quantity(plan.quantity)} adet · kafile {plan.line.lot_no||<span className="text-amber-700">girilmedi</span>} · termin {day(plan.line.due_date)}</p>
    {released&&<p className="mt-1 text-xs text-slate-500">Üretime açan: {plan.released_by_name}, {new Date(plan.released_at).toLocaleString('tr-TR')} · malzeme hazır beyanı alındı</p>}</div>
   <button type="button" className={ghost} disabled={busy||dirty} title={dirty?'Önce kaydedin':''} onClick={async()=>{try{setPrinting((await getWorkOrderDocument(id)).item);}catch(e){setError(e.message);}}}>Yazdır (FRM-10)</button>
  </div>
  {/* Kapak. */}
  <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><legend className="mb-2 text-sm font-semibold">Kapak</legend>
   <Field label="İmalat yöntemi"><select className="field" value={form.method} disabled={disabled} onChange={e=>set('method',e.target.value)}>
    <option value="">Seçin…</option>{Object.entries(METHODS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" checked={form.first_article_required} disabled={disabled||form.method==='purchase'} onChange={e=>set('first_article_required',e.target.checked)}/>İlk ürün (FAI) adımı</label>
   <Field label="Ölçüm aralığı (%)"><input className="field" inputMode="decimal" value={form.measurement_ratio} disabled={disabled} onChange={e=>set('measurement_ratio',e.target.value)}/></Field>
   <Field label="CAM rev. no"><input className="field" value={form.cam_revision} maxLength={30} disabled={disabled} onChange={e=>set('cam_revision',e.target.value)}/></Field>
   <Field label="CAM arşiv"><input className="field" value={form.cam_archive} maxLength={200} disabled={disabled} onChange={e=>set('cam_archive',e.target.value)}/></Field>
   <Field label="Tasarım arşiv"><input className="field" value={form.design_archive} maxLength={200} disabled={disabled} onChange={e=>set('design_archive',e.target.value)}/></Field>
   <Field label="İş emri başlatma tarihi"><input type="date" className="field" value={form.planned_start_date} disabled={disabled} onChange={e=>set('planned_start_date',e.target.value)}/></Field>
   <Field label="İş emri hedef tarihi"><input type="date" className="field" value={form.target_date} disabled={disabled} onChange={e=>set('target_date',e.target.value)}/></Field>
   {staffSelect('project_manager_id','Proje yöneticisi')}{staffSelect('production_manager_id','Üretim müdürü')}{staffSelect('quality_manager_id','Kalite müdürü')}{staffSelect('planning_engineer_id','Üretim planlama mühendisi')}
  </fieldset>
  {/* İşlem sırası. */}
  <div><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">İşlem sırası</h3>
   {editable&&<div className="flex flex-wrap gap-2">
    <button type="button" className={ghost} disabled={busy||!form.method} title={form.method?'':'Önce imalat yöntemini seçin'} onClick={()=>applyTemplate('method')}>Şablonu uygula</button>
    <button type="button" className={ghost} disabled={busy} onClick={()=>applyTemplate('previous')}>Önceki iş emrinden kopyala</button></div>}</div>
   {form.method==='purchase'&&<p className="mt-2 text-xs text-slate-500">Hazır alım: yalnız sipariş, girdi kontrol, son kontrol, paketleme ve sevkiyat adımları olabilir. İşlem gerekiyorsa yöntemi "Fason" seçin.</p>}
   <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Yapılış</th><th className="py-2 pr-2">İşlem</th>
     <th className="py-2 pr-2">Tezgâh grubu</th><th className="py-2 pr-2">Makine / ekipman</th><th className="py-2 pr-2">Doküman no</th><th className="py-2 pr-2">Adet</th><th className="py-2 pr-2">Açıklama</th><th/></tr></thead>
    <tbody>{form.operations.map((op,index)=>{const type=types.get(op.operation_type_id), external=op.execution==='external_process';
     return [<tr key={op.key} className="border-b border-stone-100 align-top">
      <td className="py-2 pr-2 pt-3">{index+1}</td>
      <td className="py-2 pr-2"><select className={small} value={op.execution} disabled={disabled} onChange={e=>setOp(index,{...op,execution:e.target.value,sheet:e.target.value==='in_house'?op.sheet:null})}>
       {Object.entries(EXECUTIONS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td>
      <td className="py-2 pr-2">{external
       ?<select className={small} value={op.process_type_id} required disabled={disabled} onChange={e=>setOp(index,{...op,process_type_id:e.target.value})}><option value="">Dış proses…</option>
        {options.process_types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}{op.process_type_id&&!options.process_types.some(t=>t.id===op.process_type_id)&&<option value={op.process_type_id}>Pasif tür</option>}</select>
       :<select className={small} value={op.operation_type_id} required disabled={disabled} onChange={e=>setOp(index,{...op,operation_type_id:e.target.value,
         sheet:op.execution==='in_house'&&types.get(e.target.value)?.category==='machining'?op.sheet:null})}><option value="">İşlem…</option>
        {options.operation_types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}{op.operation_type_id&&!type&&<option value={op.operation_type_id}>Pasif tür</option>}</select>}</td>
      <td className="py-2 pr-2">{!external&&<select className={small} value={op.machine_group_id} disabled={disabled} onChange={e=>setOp(index,{...op,machine_group_id:e.target.value})}>
       <option value="">{type?.requires_machine_group&&op.execution==='in_house'?'Seçin (zorunlu)':'—'}</option>{options.machine_groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>}</td>
      <td className="py-2 pr-2">{!external&&<select className={small} value={op.machine_id} disabled={disabled} onChange={e=>setOp(index,{...op,machine_id:e.target.value})}>
       <option value="">—</option>{options.machines.filter(m=>!op.machine_group_id||!m.machine_group_id||m.machine_group_id===op.machine_group_id).map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' — '+m.name:''}</option>)}
       {op.machine_id&&!options.machines.some(m=>m.id===op.machine_id)&&<option value={op.machine_id}>Pasif makine</option>}</select>}</td>
      <td className="py-2 pr-2"><input className={small+' !w-32'} value={op.document_no} maxLength={100} disabled={disabled} onChange={e=>setOp(index,{...op,document_no:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small+' !w-20'} inputMode="decimal" value={op.planned_quantity} disabled={disabled} onChange={e=>setOp(index,{...op,planned_quantity:e.target.value})}/></td>
      <td className="py-2 pr-2"><input className={small} value={op.description} maxLength={200} disabled={disabled} placeholder={type?.code==='other'?'Zorunlu':''} onChange={e=>setOp(index,{...op,description:e.target.value})}/></td>
      <td className="whitespace-nowrap py-2">
       {isMachining(op)&&<button type="button" className={ghost+' !px-2 !py-1'} onClick={()=>setOp(index,{...op,open:!op.open,sheet:op.sheet??emptySheet()})}>{op.open?'Föyü kapat':'Föy'}{op.sheet&&!op.open?' •':''}</button>}
       {editable&&<><button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy||index===0} aria-label="Yukarı" onClick={()=>move(index,-1)}>↑</button>
        <button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy||index===form.operations.length-1} aria-label="Aşağı" onClick={()=>move(index,1)}>↓</button>
        <button type="button" className={ghost+' ml-1 !px-2 !py-1'} disabled={busy} aria-label="Adımı sil" onClick={()=>set('operations',form.operations.filter((_,i)=>i!==index))}>×</button></>}
      </td></tr>,
      isMachining(op)&&op.open&&op.sheet&&<tr key={op.key+'-s'} className="border-b border-stone-100"><td/><td colSpan={8} className="pb-3">
       <div className="grid gap-3 rounded-lg bg-stone-50 p-3 sm:grid-cols-4">
        {[['sequence_label','Operasyon sıra adı (ör. 1. Operasyon)'],['fixture_no','Kalıp no'],['vise_no','Mengene no'],['cam_program_no','CAM / program no'],['cam_program_revision','Program rev.'],
         ['raw_material_size','Ham malzeme ölçüsü']].map(([k,l])=><Field key={k} label={l}><input className={small} value={op.sheet[k]} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,[k]:e.target.value}})}/></Field>)}
        {[['cycle_minutes','Birim parça süresi (dk)'],['setup_minutes','Ayar süresi (dk)'],['measurement_ratio','Ölçüm aralığı (%)']].map(([k,l])=><Field key={k} label={l}>
         <input className={small} inputMode="decimal" value={op.sheet[k]} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,[k]:e.target.value}})}/></Field>)}
        <Field label="Alt operasyonlar (her satıra bir tane)" className="sm:col-span-2"><textarea className="field" rows={3} value={op.sheet.sub_operations} disabled={disabled}
         placeholder={'Mengene bağlama\nKaba boşaltma\nFiniş'} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,sub_operations:e.target.value}})}/></Field>
        <Field label="Notlar" className="sm:col-span-2"><textarea className="field" rows={3} value={op.sheet.notes} maxLength={2000} disabled={disabled} onChange={e=>setOp(index,{...op,sheet:{...op.sheet,notes:e.target.value}})}/></Field>
       </div></td></tr>];})}</tbody></table></div>
   {!form.operations.length&&<p className="mt-2 text-sm text-slate-500">İşlem sırası boş. İmalat yöntemini seçip "Şablonu uygula" ile başlayın.</p>}
   {editable&&form.operations.length<60&&<button type="button" className={ghost+' mt-3'} disabled={busy||!form.method} onClick={addOperation}>+ Adım ekle</button>}
  </div>
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {/* Eylemler. */}
  {editable&&<div className="flex flex-wrap items-end gap-3">
   {released&&dirty&&<Field label="Değişiklik gerekçesi (iş emri üretimde)" className="min-w-72 flex-1"><input className="field" value={reason} maxLength={1000} onChange={e=>setReason(e.target.value)}/></Field>}
   <button type="button" className={button} disabled={busy||!dirty||(released&&!reason.trim())} onClick={()=>{const body=toBody(form,plan.version,released?reason.trim():null);
    run(()=>updateWorkOrderPlan(id,body,keys.current.keyFor(body)),'İş emri kaydedildi.');}}>{busy?'Kaydediliyor…':'Kaydet'}</button>
  </div>}
  {plan.status==='planned'&&can(user,P.workOrdersRelease)&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={material} disabled={busy} onChange={e=>setMaterial(e.target.checked)}/>
    {form.method==='purchase'?'Parça siparişi verildi / malzeme hazır':'Malzeme hazır'} (beyan eden olarak kaydedilirsiniz)</label>
   <button type="button" className={button} disabled={busy||dirty||!material} title={dirty?'Önce kaydedin':''}
    onClick={()=>{const body={version:plan.version,material_ready:true};run(()=>releaseWorkOrder(id,body,keys.current.keyFor(body)),'İş emri üretime açıldı.');}}>Üretime aç</button>
   <span className="text-xs text-slate-500">Yöntem, işlem sırası, tezgâh grupları ve kafile no tamam olmalı.</span>
  </div>}
 </section>;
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
    <tbody><tr>{[c.work_order_number.split('-').slice(0,3).join('-'),c.producer,c.customer_po,day(c.due_date),quantity(c.order_quantity),item,''].map((v,i)=><td key={i} className={cell}>{v}</td>)}</tr></tbody></table>
   <div className="mt-3 flex justify-between gap-3">
    <div className="space-y-2"><Box label="Parça tanımı" value={c.part_name}/><Box label="Parça numarası" value={c.part_no}/><Box label="Kafile no" value={c.lot_no}/>
     <Box label="Kafile miktarı" value={quantity(c.lot_quantity)}/><Box label="Ölçüm aralığı" value={c.measurement_ratio?Number(c.measurement_ratio)+'%':''}/></div>
    <div className="flex flex-1 items-center justify-center border border-stone-500 text-[10px] text-stone-400">Parça görseli (dosya deposu kararından sonra)</div>
    <div className="space-y-2"><Box label="Müşteri" value={c.customer}/><Box label="Proje yöneticisi" value={c.project_manager}/><Box label="Üretim müdürü" value={c.production_manager}/>
     <Box label="Kalite müdürü" value={c.quality_manager}/><Box label="Üretim planlama mühendisi" value={c.planning_engineer}/></div>
   </div>
   <table className="mt-3 w-full border-collapse text-center text-[10px]"><thead><tr>{['Teknik resim rev. no','CAM rev. no','CAM arşiv','Tasarım arşiv','İş emri başlatma tarihi','İş emri hedef tarihi','İş emri tamamlanma tarihi']
    .map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody><tr>{[c.drawing_revision,c.cam_revision,c.cam_archive,c.design_archive,day(c.planned_start_date),day(c.target_date),day(c.completed_at)].map((v,i)=><td key={i} className={cell}>{v}</td>)}</tr></tbody></table>
   {c.material&&<p className="mt-2 text-[9px]">Malzeme: {c.material}</p>}
  </article>
  {/* İşlem sırası. */}
  <article className={page}><FormHeader form={doc.form} title="İŞLEM SIRASI"/>
   <table className="mt-3 w-full border-collapse text-[9px]"><thead><tr>{['İşlem no','İşlem tanımı','Makina / ekipman no','Döküman no','İşlem başlangıç tarihi','İşlem bitiş tarihi','Adet',
    'Gerçekleştiren ad soyad','Gerçekleştiren imza','Hatalı ürün sayısı','Uygunsuzluk no','Kontrol eden ad soyad','Kontrol eden imza','Açıklama'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
    <tbody>{doc.operations.map(op=><tr key={op.step_no} className="h-[8mm]"><td className={cell+' text-center'}>{op.step_no}</td><td className={cell+' text-center font-semibold'}>{op.name.toLocaleUpperCase('tr-TR')}</td>
     <td className={cell+' text-center'}>{op.machine??''}</td><td className={cell+' text-center'}>{op.document_no??''}</td><td className={cell}/><td className={cell}/><td className={cell+' text-center text-stone-500'}>{quantity(op.planned_quantity)}</td>
     <td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}>{op.notes??''}</td></tr>)}</tbody></table>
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
    <div><p className={head}>Notlar</p><div className={cell+' min-h-[80mm] whitespace-pre-line text-[10px]'}>{s.notes??''}</div></div>
    <div className="space-y-2"><p className={head}>Operasyon görüntüsü</p><div className={cell+' flex h-[55mm] items-center justify-center text-stone-400'}>Görsel (sonraki adım)</div>
     <p className={head}>Parça bağlama şekli</p><div className={cell+' flex h-[55mm] items-center justify-center text-stone-400'}>Görsel (sonraki adım)</div></div>
   </div></article>)}
  {/* Boş kumpas ölçüm formları (her talaşlı operasyon için). */}
  {doc.sheets.map((s,index)=><article key={'k'+index} className={page}><FormHeader form={doc.form} title="KUMPAS ÖLÇÜMÜ FORMU"/>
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

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — iş emri ayrıntısı (Adım 10, FRM-10).
 * Kapak (yöntem, ilk ürün, ölçüm aralığı, CAM/tasarım arşivi, tarihler, dört sorumlu — personel listesinden), işlem sırası (yapılış şekli,
 * işlem türü veya dış proses türü, tezgâh grubu, makine, doküman no, adet, açıklama; talaşlı adımda föy), "Şablonu uygula", "Önceki iş
 * emrinden kopyala", Üretime aç (malzeme hazır beyanı) ve FRM-10 çıktısı (kapak, işlem sırası, operasyon föyleri, boş kumpas formları;
 * uygulama sütunları elle doldurulur, Adım 11'de dijital). Üretimdeki planda değişiklik gerekçe ister. Asıl doğrulama backend'dedir.
 */
