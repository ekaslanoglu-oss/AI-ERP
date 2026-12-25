import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Bulgudan DÖF açma formu ve DÖF durum adları.
// Dosya seçme penceresi, yükleme ve açma.
import { FilePicker } from '../file-picker.jsx';
import { canView,downloadFile,fileSize,uploadFile,viewFile } from '../document-files.js';
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
export const AUDIT_TYPES={internal:'İç denetim',customer:'Müşteri denetimi',certification:'Belgelendirme kuruluşu'};
export const AUDIT_STATUS={planned:'Planlandı',performed:'Yapıldı',closed:'Kapandı',cancelled:'İptal'};
const FILTERS={active:'Planlanan ve yapılan',attention:'İşlem bekleyen (30 gün)',planned:'Planlandı',performed:'Yapıldı',closed:'Kapandı',cancelled:'İptal',all:'Tümü'};
export const FINDING_KINDS={major:'Majör uygunsuzluk',minor:'Minör uygunsuzluk',observation:'Gözlem',improvement:'İyileştirme fırsatı'};
const DEPARTMENTS={production:'Üretim',quality:'Kalite',planning:'Planlama',sales:'Satış',warehouse:'Depo',purchasing:'Satın alma',management:'Yönetim',other:'Diğer'};
const NEEDS_CAPA=['major','minor'];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.audits.'+code);
const kindClass=kind=>kind==='major'?'bg-red-100 text-red-800':kind==='minor'?'bg-amber-100 text-amber-900':'bg-sky-100 text-sky-900';

// Kalite → Denetimler (K-118): iç ve dış denetimler; plan → yapıldı (bulgular) → kapandı. onOpenCapa(id): DÖF ekranında o DÖF'ü açar.
export default function AuditsPage({user,initialId=null,onSessionExpired,onOpenCapa}) {
 const [filters,setFilters]=useState({q:'',status:'active',type:''}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [open,setOpen]=useState(initialId),[creating,setCreating]=useState(false);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/audits'+query({...current,offset}));if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onOpenCapa={onOpenCapa} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(false)}>← Denetim listesi</button>
  <h2 className="mt-4 font-semibold">Yeni denetim planı</h2>
  <PlanForm onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}} onCancel={()=>setCreating(false)}/></section>;
 return <section aria-labelledby="audits-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="audits-title" className="font-semibold">Denetimler</h2>
    <p className="mt-2 text-sm text-slate-500">İç denetimler ile müşteri ve belgelendirme kuruluşu denetimleri. Denetim planlanır, yapılınca bulgular girilir.
     Majör / minör uygunsuzluk için bulgudan DÖF açılır ve DÖF kapanınca bulgu kapanır; gözlem ve iyileştirme fırsatı notla kapatılır. Bütün bulgular kapanınca denetim kapatılır.</p></div>
   {can(user,'create')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni denetim</button>}
  </div>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-5">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, kapsam, kuruluş, madde, denetçi)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Tür</span><select className="field" value={filters.type} disabled={busy} onChange={e=>setFilters({...filters,type:e.target.value})}>
    <option value="">Hepsi</option>{Object.entries(AUDIT_TYPES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan denetim yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara</th><th className="py-2 pr-3">Tür</th>
    <th className="py-2 pr-3">Kapsam</th><th className="py-2 pr-3">Denetçi</th><th className="py-2 pr-3">Plan / yapıldı</th><th className="py-2 pr-3">Bulgular</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(a=><tr key={a.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(a.id)}>{a.number}</button></td>
    <td className="py-2 pr-3">{AUDIT_TYPES[a.audit_type]}{a.organization&&<span className="block text-xs text-slate-500">{a.organization}</span>}</td>
    <td className="max-w-72 py-2 pr-3">{a.scope}{a.department&&<span className="block text-xs text-slate-500">Bölüm: {DEPARTMENTS[a.department]}</span>}</td>
    <td className="py-2 pr-3">{a.auditor.name}{a.independence_warning&&<span className="block text-xs text-amber-800">kendi bölümü</span>}</td>
    <td className={'py-2 pr-3 '+(a.overdue?'font-semibold text-red-700':'')}>{day(a.planned_on)}{a.overdue&&<span className="block text-xs">gecikti</span>}
     {a.performed&&<span className="block text-xs text-slate-500">yapıldı {day(a.performed.on)}</span>}</td>
    <td className="py-2 pr-3">{a.findings.total?<>{a.findings.total} bulgu{a.findings.open?<span className="block text-xs text-amber-800">{a.findings.open} açık</span>:null}
     {(a.findings.major||a.findings.minor)?<span className="block text-xs text-slate-500">majör {a.findings.major} · minör {a.findings.minor}</span>:null}</>:'—'}</td>
    <td className="py-2">{AUDIT_STATUS[a.status]}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Plan formu: yeni denetim (item yok) ya da planlı denetimin düzeltmesi (item var).
function PlanForm({item=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState(()=>({audit_type:item?.audit_type??'internal',organization:item?.organization??'',department:item?.department??'',scope:item?.scope??'',
  clauses:item?.clauses??'',planned_on:item?.planned_on??'',auditor_mode:item&&!item.auditor.staff_id?'name':'staff',auditor_staff_id:item?.auditor.staff_id??'',auditor_name:item&&!item.auditor.staff_id?item.auditor.name:''}));
 const [auditors,setAuditors]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 useEffect(()=>{api('/quality/audits/auditors').then(r=>setAuditors(r.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// denetçi seçenekleri
 const set=patch=>setForm(f=>({...f,...patch}));
 const internal=form.audit_type==='internal', chosen=auditors.find(a=>a.id===form.auditor_staff_id);
 const warning=internal&&form.auditor_mode==='staff'&&chosen&&form.department&&chosen.department===form.department;
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={audit_type:form.audit_type,organization:form.organization.trim()||null,department:form.department||null,scope:form.scope.trim(),clauses:form.clauses.trim()||null,
   planned_on:form.planned_on,auditor_staff_id:form.auditor_mode==='staff'?form.auditor_staff_id||null:null,auditor_name:form.auditor_mode==='name'?form.auditor_name.trim()||null:null};
  const path=item?`/quality/audits/${encodeURIComponent(item.id)}/actions/update`:'/quality/audits', payload=item?{version:item.version,...body}:body;
  try {const next=(await api(path,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor(payload)})).item;keys.current.reset();onDone(next);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <label className="text-sm"><span className="mb-1 block font-medium">Tür</span><select className="field" value={form.audit_type} onChange={e=>set({audit_type:e.target.value})}>
   {Object.entries(AUDIT_TYPES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">{internal?'Kuruluş (isteğe bağlı)':'Denetleyen kuruluş'}</span>
   <input className="field" maxLength={200} required={!internal} value={form.organization} placeholder={internal?'':'Müşteri ya da belgelendirme kuruluşu'} onChange={e=>set({organization:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Denetlenen bölüm (isteğe bağlı)</span><select className="field" value={form.department} onChange={e=>set({department:e.target.value})}>
   <option value="">Bütün firma / belirtilmedi</option>{Object.entries(DEPARTMENTS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Plan tarihi</span><input type="date" className="field" required value={form.planned_on} onChange={e=>set({planned_on:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Kapsam (proses, ürün, konu)</span>
   <textarea className="field" rows={2} required maxLength={1000} value={form.scope} onChange={e=>set({scope:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Standart maddeleri (isteğe bağlı)</span>
   <input className="field" maxLength={500} value={form.clauses} placeholder="ör. AS9100D 7.1.5, 8.5.1" onChange={e=>set({clauses:e.target.value})}/></label>
  <fieldset className="text-sm sm:col-span-4"><legend className="mb-1 font-medium">Denetçi</legend>
   <div className="flex flex-wrap gap-4">
    <label className="flex items-center gap-2"><input type="radio" checked={form.auditor_mode==='staff'} onChange={()=>set({auditor_mode:'staff'})}/>Personelden seç</label>
    <label className="flex items-center gap-2"><input type="radio" checked={form.auditor_mode==='name'} onChange={()=>set({auditor_mode:'name'})}/>Adını yaz (dışarıdan gelen denetçi)</label></div>
   <div className="mt-2 max-w-md">{form.auditor_mode==='staff'
    ?<select className="field" required value={form.auditor_staff_id} onChange={e=>set({auditor_staff_id:e.target.value})}>
     <option value="">Seçin</option>{item?.auditor.staff_id&&!auditors.some(a=>a.id===item.auditor.staff_id)&&<option value={item.auditor.staff_id}>{item.auditor.name}</option>}
     {auditors.map(a=><option key={a.id} value={a.id}>{a.full_name} · {a.job_title}</option>)}</select>
    :<input className="field" required maxLength={120} value={form.auditor_name} placeholder="Ad soyad" onChange={e=>set({auditor_name:e.target.value})}/>}</div>
   {warning&&<p role="status" className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Denetçi denetlenen bölümde ({DEPARTMENTS[form.department]}) çalışıyor. AS9100'e göre kişi kendi işini denetlememeli. Kayıt yine de yapılabilir.</p>}
  </fieldset>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':item?'Kaydet':'Planla'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

// Bir denetim: plan bilgisi, yapıldı kaydı, bulgular (DÖF bağlantısı), kapanış / iptal.
function Detail({id,user,onBack,onSessionExpired,onOpenCapa}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false),[capaFor,setCapaFor]=useState(null);
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {setItem((await api('/quality/audits/'+encodeURIComponent(id))).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// denetim değişince
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   const next=(await api(`/quality/audits/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})})).item;
   keys.current.reset();setItem(next);setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}return false;}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← Denetim listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const planned=item.status==='planned', performed=item.status==='performed', openFindings=item.findings.filter(f=>f.status==='open');
 const canCapa=user.permissions.includes('quality.corrective-actions.create'), canReadCapa=user.permissions.includes('quality.corrective-actions.read');
 return <section aria-labelledby="audit-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← Denetim listesi</button>
  <h2 id="audit-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — {AUDIT_TYPES[item.audit_type]}{item.organization?' · '+item.organization:''}</h2>
  <p className="mt-1 text-sm text-slate-500">{AUDIT_STATUS[item.status]} · plan {day(item.planned_on)}{item.overdue?' (gecikti)':''} · denetçi {item.auditor.name}
   {item.department?' · bölüm '+DEPARTMENTS[item.department]:''} · planlayan {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item.independence_warning&&<p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Denetçi denetlenen bölümde çalışıyor (AS9100: kişi kendi işini denetlememeli).</p>}
  {editing?<PlanForm item={item} onSessionExpired={onSessionExpired} onCancel={()=>setEditing(false)} onDone={next=>{setItem(next);setEditing(false);setNotice('Plan kaydedildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-3">
   <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Kapsam</dt><dd className="whitespace-pre-line">{item.scope}</dd></div>
   <div><dt className="text-xs text-slate-500">Standart maddeleri</dt><dd>{item.clauses??'—'}</dd></div>
   {item.performed&&<div className="sm:col-span-3"><dt className="text-xs text-slate-500">Yapıldı: {day(item.performed.on)} (kaydeden {item.performed.by}, {time(item.performed.at)})</dt>
    <dd className="whitespace-pre-line">{item.performed.summary??'—'}</dd></div>}
  </dl>}
  {item.closed&&<p className="mt-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">Kapandı: {item.closed.by}, {time(item.closed.at)}{item.closed.note?' · '+item.closed.note:''}</p>}
  {item.cancelled&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">İptal edildi: {item.cancelled.by}, {time(item.cancelled.at)} · {item.cancelled.reason}</p>}
  {planned&&!editing&&can(user,'create')&&<div className="mt-4"><button type="button" className={ghost} disabled={busy} onClick={()=>setEditing(true)}>Planı düzelt</button></div>}
  {planned&&can(user,'record-finding')&&!editing&&<PerformForm busy={busy} onPerform={(on,summary)=>run('perform',{version:item.version,performed_on:on,summary},'Denetim yapıldı olarak kaydedildi. Bulguları girebilirsiniz.')}/>}
  {planned&&can(user,'create')&&!editing&&<CancelForm busy={busy} onCancel={reason=>run('cancel',{version:item.version,reason},'Denetim iptal edildi.')}/>}
  {/* Bulgular. */}
  {!planned&&item.status!=='cancelled'&&<div className="mt-6">
   <h3 className="text-sm font-semibold">Bulgular</h3>
   {!item.findings.length&&<p className="mt-2 text-sm text-slate-400">Bulgu yok.</p>}
   <ol className="mt-2 space-y-3">{item.findings.map(f=><Finding key={f.id} f={f} item={item} user={user} busy={busy} run={run} canCapa={canCapa} canReadCapa={canReadCapa}
    onOpenCapa={onOpenCapa} onStartCapa={()=>setCapaFor(f)}/>)}</ol>
   {capaFor&&<div className="mt-4"><OpenCapaForm source={{field:'audit_finding_id',id:capaFor.id,label:`${item.number} bulgu ${capaFor.sequence}`,description:capaFor.description}}
    onSessionExpired={onSessionExpired} onCancel={()=>setCapaFor(null)} onCreated={async created=>{setCapaFor(null);await load();setNotice(`DÖF ${created.number} açıldı.`);}}/></div>}
   {performed&&can(user,'record-finding')&&<FindingForm busy={busy} onSave={body=>run('record-finding',{version:item.version,...body},'Bulgu eklendi.')}/>}
  </div>}
  <AuditFiles key={item.id} item={item} user={user} busy={busy} run={run} onSessionExpired={onSessionExpired}/>
  {performed&&can(user,'close')&&<div className="mt-6 rounded-xl border border-stone-200 p-4">
   <h3 className="text-sm font-semibold">Denetimi kapat</h3>
   {openFindings.length?<p className="mt-2 text-xs text-slate-500">Kapatmak için açık bulgular kapanmalı: {openFindings.map(f=>f.sequence).join(', ')}.</p>
    :<CloseForm busy={busy} onClose={note=>run('close',{version:item.version,note},'Denetim kapandı.')}/>}
  </div>}
 </section>;
}

// Denetim dosyaları (K-131): rapor, kanıt fotoğrafı vb. Kapanan / iptal edilen denetimde yalnız okunur.
function AuditFiles({item,user,busy,run,onSessionExpired}) {
 const empty={file:null,location:'',description:''};
 const [value,setValue]=useState(empty),[adding,setAdding]=useState(false),[working,setWorking]=useState(false),[error,setError]=useState(''),[removing,setRemoving]=useState(null);
 const editable=['planned','performed'].includes(item.status)&&can(user,'record-finding'), locked=busy||working;
 // Yüklenen dosyanın kimliği saklanır: kayıt başarısız olursa aynı dosya yeniden gönderilmez.
 const uploaded=useRef({file:null,id:null});
 async function attempt(work) {
  setWorking(true);setError('');
  try {await work();} catch(e){if(e.status===401)onSessionExpired();else setError(e.message);} finally{setWorking(false);}
 }
 const add=e=>{e.preventDefault();attempt(async()=>{
  if(value.file&&uploaded.current.file!==value.file) uploaded.current={file:value.file,id:(await uploadFile(value.file,'audits')).id};
  const body={version:item.version,file_id:value.file?uploaded.current.id:null,location:value.location.trim()||null,description:value.description.trim()||null};
  if(await run('add-file',body,'Dosya eklendi.')){setValue(empty);setAdding(false);}
 });};
 return <div className="mt-6">
  <h3 className="text-sm font-semibold">Dosyalar</h3>
  {error&&<p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {!item.files.length&&<p className="mt-2 text-sm text-slate-400">Dosya yok.</p>}
  <ul className="mt-2 space-y-2">{item.files.map(f=><li key={f.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-2 text-sm">
   <div className="min-w-0"><p className="break-all">{f.description??f.file?.name??f.location}</p>
    <p className="break-all text-xs text-slate-500">{[f.file&&`${f.file.name} (${fileSize(f.file.size)})`,f.location&&'Yeri: '+f.location,`${f.created_by??'—'}, ${time(f.created_at)}`].filter(Boolean).join(' · ')}</p></div>
   <div className="flex gap-2">
    {canView(f.file)&&<button type="button" className={ghost} disabled={locked} onClick={()=>attempt(()=>viewFile(f,'audits'))}>Aç</button>}
    {f.file&&<button type="button" className={ghost} disabled={locked} onClick={()=>attempt(()=>downloadFile(f,'audits'))}>İndir</button>}
    {editable&&(removing===f.id?<><button type="button" className={danger} disabled={locked} onClick={async()=>{if(await run('remove-file',{version:item.version,audit_file_id:f.id},'Dosya kaldırıldı.'))setRemoving(null);}}>Evet, kaldır</button>
      <button type="button" className={ghost} onClick={()=>setRemoving(null)}>Vazgeç</button></>
     :<button type="button" className={ghost} disabled={locked} onClick={()=>setRemoving(f.id)}>Kaldır</button>)}
   </div></li>)}</ul>
  {editable&&(adding?<form className="mt-3 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4" onSubmit={add}>
    <FilePicker enabled={item.uploads_enabled} value={value} onChange={setValue} disabled={locked}/>
    <label className="text-sm sm:col-span-4"><span className="mb-1 block font-medium">Açıklama (isteğe bağlı)</span>
     <input className="field" maxLength={200} value={value.description} disabled={locked} placeholder="ör. Denetim raporu" onChange={e=>setValue({...value,description:e.target.value})}/></label>
    <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={locked||(!value.file&&!value.location.trim())}>{working?'Yükleniyor…':'Kaydet'}</button>
     <button type="button" className={ghost} disabled={locked} onClick={()=>{setAdding(false);setValue(empty);}}>Vazgeç</button></div></form>
   :<button type="button" className={ghost+' mt-3'} disabled={locked} onClick={()=>setAdding(true)}>Denetime dosya ekle</button>)}
 </div>;
}

function Finding({f,item,user,busy,run,canCapa,canReadCapa,onOpenCapa,onStartCapa}) {
 const [mode,setMode]=useState(null),[note,setNote]=useState('');
 const editable=item.status==='performed'&&f.status==='open'&&can(user,'record-finding');
 return <li className={'rounded-xl border p-4 '+(f.status==='closed'?'border-teal-200 bg-teal-50/30':'border-stone-200')}>
  <div className="flex flex-wrap items-baseline justify-between gap-2">
   <p className="text-sm"><span className="font-semibold">{f.sequence}.</span> <span className={'rounded px-2 py-0.5 text-xs font-medium '+kindClass(f.kind)}>{FINDING_KINDS[f.kind]}</span>
    {f.clause&&<span className="ml-2 text-xs text-slate-500">madde {f.clause}</span>}</p>
   <span className="text-xs text-slate-500">{f.status==='closed'?`Kapandı: ${f.closed.by??''}, ${time(f.closed.at)}`:'Açık'}</span></div>
  {mode==='edit'?<FindingForm initial={f} busy={busy} onCancel={()=>setMode(null)}
    onSave={async body=>{const done=await run('update-finding',{version:item.version,finding_id:f.id,...body},'Bulgu düzeltildi.');if(done)setMode(null);return done;}}/>
   :<p className="mt-2 whitespace-pre-line text-sm">{f.description}</p>}
  {f.closed&&<p className="mt-2 text-xs text-teal-900">Kapanış: {f.closed.note}</p>}
  {f.capa&&<p className="mt-2 text-sm">DÖF: {canReadCapa&&onOpenCapa?<button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>onOpenCapa(f.capa.id)}>{f.capa.number}</button>
   :<span className="font-mono">{f.capa.number}</span>} ({CAPA_STATUS[f.capa.status]})</p>}
  {editable&&mode!=='edit'&&<div className="mt-3 flex flex-wrap items-end gap-2">
   {!f.capa&&canCapa&&<button type="button" className={NEEDS_CAPA.includes(f.kind)?button:ghost} disabled={busy} onClick={onStartCapa}>DÖF aç</button>}
   {!f.capa&&<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('edit')}>Düzelt</button>}
   {!f.capa&&!f.capa_required&&(mode==='close'
    ?<><label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">Kapanış notu</span><input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
     <button type="button" className={ghost} disabled={busy||!note.trim()} onClick={async()=>{if(await run('close-finding',{version:item.version,finding_id:f.id,note:note.trim()},'Bulgu kapandı.'))setMode(null);}}>Kapat</button>
     <button type="button" className={ghost} onClick={()=>setMode(null)}>Vazgeç</button></>
    :<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('close')}>Notla kapat</button>)}
   {f.capa_required&&!f.capa&&<span className="text-xs text-amber-800">Bu bulgu DÖF kapanınca kapanır.</span>}
  </div>}
 </li>;
}
function FindingForm({initial=null,busy,onSave,onCancel}) {
 const [form,setForm]=useState({kind:initial?.kind??'minor',clause:initial?.clause??'',description:initial?.description??''});
 return <form className="mt-3 grid gap-2 rounded-xl border border-stone-200 p-3 sm:grid-cols-4" onSubmit={async e=>{e.preventDefault();
   if(await onSave({kind:form.kind,clause:form.clause.trim()||null,description:form.description.trim()})&&!initial)setForm({kind:'minor',clause:'',description:''});}}>
  {!initial&&<p className="text-sm font-semibold sm:col-span-4">Bulgu ekle</p>}
  <label className="text-sm"><span className="mb-1 block font-medium">Tür</span><select className="field" value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}>
   {Object.entries(FINDING_KINDS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Madde (isteğe bağlı)</span><input className="field" maxLength={100} value={form.clause} placeholder="ör. 7.1.5" onChange={e=>setForm({...form,clause:e.target.value})}/></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Açıklama</span><textarea className="field" rows={2} required maxLength={4000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
  <div className="flex gap-2 sm:col-span-4"><button className={ghost} disabled={busy||!form.description.trim()}>{initial?'Kaydet':'Bulgu ekle'}</button>
   {onCancel&&<button type="button" className={ghost} onClick={onCancel}>Vazgeç</button>}</div>
 </form>;
}
function PerformForm({busy,onPerform}) {
 const [on,setOn]=useState(today()),[summary,setSummary]=useState('');
 return <div className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <p className="text-sm font-semibold sm:col-span-4">Denetim yapıldı</p>
  <label className="text-sm"><span className="mb-1 block font-medium">Yapıldığı gün</span><input type="date" className="field" max={today()} value={on} onChange={e=>setOn(e.target.value)}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Sonuç özeti (isteğe bağlı)</span><textarea className="field" rows={2} maxLength={4000} value={summary} onChange={e=>setSummary(e.target.value)}/></label>
  <div className="sm:col-span-4"><button type="button" className={button} disabled={busy||!on} onClick={()=>onPerform(on,summary.trim()||null)}>Yapıldı olarak kaydet</button></div>
 </div>;
}
function CancelForm({busy,onCancel}) {
 const [open,setOpen]=useState(false),[reason,setReason]=useState('');
 return <div className="mt-4">{open?<div className="flex flex-wrap items-end gap-2">
  <label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">İptal gerekçesi</span><input className="field" maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
  <button type="button" className={danger} disabled={busy||!reason.trim()} onClick={async()=>{if(await onCancel(reason.trim()))setOpen(false);}}>İptal et</button>
  <button type="button" className={ghost} onClick={()=>setOpen(false)}>Vazgeç</button></div>
  :<button type="button" className="text-xs text-red-700 underline" onClick={()=>setOpen(true)}>Denetimi iptal et</button>}</div>;
}
function CloseForm({busy,onClose}) {
 const [note,setNote]=useState('');
 return <><label className="mt-2 block text-sm"><span className="mb-1 block font-medium">Kapanış notu (isteğe bağlı)</span>
  <input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
  <button type="button" className={button+' mt-2'} disabled={busy} onClick={()=>onClose(note.trim()||null)}>Denetimi kapat</button></>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Denetimler" ekranı (K-118). Liste (durum, tür, arama; geciken plan kırmızı), yeni plan / plan düzeltme
 * (denetçi personelden ya da elle; iç denetimde denetçi denetlenen bölümdeyse uyarı, engel yok), yapıldı kaydı, bulgular (tür, madde, açıklama),
 * dosyalar (AuditFiles, K-131), bulgudan DÖF açma (OpenCapaForm), gözlem / iyileştirme fırsatını notla kapatma, kapanış ve iptal. Düğmeler izne göre görünür; asıl denetim backend'de.
 */
