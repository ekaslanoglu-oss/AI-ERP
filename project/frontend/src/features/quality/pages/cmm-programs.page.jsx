import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
const STATUS={active:'Geçerli',obsolete:'Geçersiz'};
const FILTERS={active:'Geçerli',obsolete:'Geçersiz',all:'Tümü'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const canManage=user=>user.permissions.includes('quality.cmm-programs.manage');
const partText=r=>`${r.part.part_no}${r.revision?' rev. '+r.revision:''}${r.part.name?' · '+r.part.name:''} · ${r.customer_code}`;

// Kalite → CMM programları (K-119): parça revizyonunun CMM ölçüm programları. Onay yok; aynı adla yeni revizyon eskisini geçersiz yapar.
// Dosya yüklenmez, yeri yazılır. Geçerli programı olmayan parçada atölyede CMM adımı başlatılamaz.
export default function CmmProgramsPage({user,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'active'}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [open,setOpen]=useState(null),[creating,setCreating]=useState(null);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/cmm-programs'+query({...current,offset}));if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>setOpen(null)}
  onNewRevision={item=>{setOpen(null);setCreating({part_revision:item.part_revision,program_name:item.program_name,programmer_id:item.programmer.id,software:item.software});}}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(null)}>← CMM programları</button>
  <h2 className="mt-4 font-semibold">{creating.program_name?`${creating.program_name} için yeni revizyon`:'Yeni CMM programı'}</h2>
  <CreateForm preset={creating} onSessionExpired={onSessionExpired} onCancel={()=>setCreating(null)} onDone={item=>{setCreating(null);setOpen(item.id);}}/></section>;
 return <section aria-labelledby="cmm-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="cmm-title" className="font-semibold">CMM programları</h2>
    <p className="mt-2 text-sm text-slate-500">Parça revizyonu başına CMM ölçüm programları. Kaydedilen program hemen geçerli olur. Aynı adla yeni revizyon kaydedilince eskisi
     kendiliğinden geçersiz olur. Geçerli programı olmayan parçada atölyede CMM ölçüm adımı başlatılamaz. Dosya sisteme yüklenmez, nerede durduğu yazılır.</p></div>
   {canManage(user)&&<button type="button" className={button} onClick={()=>setCreating({})}>Yeni program</button>}
  </div>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (parça, program, müşteri, yer, yazan)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan program yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Parça</th><th className="py-2 pr-3">Program</th>
    <th className="py-2 pr-3">Yazılım</th><th className="py-2 pr-3">Dosyanın yeri</th><th className="py-2 pr-3">Yazan</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(g=><tr key={g.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3">{partText(g.part_revision)}</td>
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(g.id)}>{g.program_name}</button>
     <span className="block text-xs text-slate-500">rev. {g.program_revision}</span></td>
    <td className="py-2 pr-3">{g.software??'—'}</td>
    <td className="max-w-72 break-all py-2 pr-3 font-mono text-xs">{g.location}</td>
    <td className="py-2 pr-3">{g.programmer.name}</td>
    <td className="py-2">{STATUS[g.status]}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Yeni program ya da var olan programın yeni revizyonu (preset: parça revizyonu ve ad hazır gelir).
function CreateForm({preset,onDone,onCancel,onSessionExpired}) {
 const [options,setOptions]=useState(null),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [form,setForm]=useState({part_revision_id:preset.part_revision?.id??'',program_name:preset.program_name??'',program_revision:'',software:preset.software??'',location:'',
  programmer_staff_id:preset.programmer_id??'',notes:''});
 const keys=useRef(commandKeys());
 async function find(q='') {
  try {setOptions(await api('/quality/cmm-programs/options'+query({q})));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{find();},[]);// seçenekler
 const set=patch=>setForm(f=>({...f,...patch}));
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={part_revision_id:form.part_revision_id,program_name:form.program_name.trim(),program_revision:form.program_revision.trim(),software:form.software.trim()||null,
   location:form.location.trim(),programmer_staff_id:form.programmer_staff_id,notes:form.notes.trim()||null};
  try {const item=(await api('/quality/cmm-programs',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)})).item;keys.current.reset();onDone(item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 const revisions=options?.part_revisions??[];
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  {preset.part_revision?<p className="text-sm sm:col-span-4"><span className="font-medium">Parça:</span> {partText(preset.part_revision)}</p>
  :<div className="grid gap-2 sm:col-span-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-1"><span className="mb-1 block font-medium">Parça ara</span>
    <input className="field" value={search} maxLength={100} placeholder="Parça no, ad, müşteri" onChange={e=>setSearch(e.target.value)}
     onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();find(search.trim());}}}/></label>
   <div className="flex items-end"><button type="button" className={ghost} onClick={()=>find(search.trim())}>Ara</button></div>
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Parça revizyonu</span>
    <select className="field" required value={form.part_revision_id} onChange={e=>set({part_revision_id:e.target.value})}>
     <option value="">Seçin</option>{revisions.map(r=><option key={r.id} value={r.id}>{r.part_no}{r.revision?' rev. '+r.revision:''}{r.part_name?' · '+r.part_name:''} · {r.customer_code}{r.active_programs?` (${r.active_programs} program)`:''}</option>)}</select></label>
  </div>}
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Program adı</span>
   <input className="field" required maxLength={120} value={form.program_name} disabled={Boolean(preset.program_name)} onChange={e=>set({program_name:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Program revizyonu</span><input className="field" required maxLength={30} value={form.program_revision} onChange={e=>set({program_revision:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Yazılım (isteğe bağlı)</span><input className="field" maxLength={60} value={form.software} placeholder="ör. Calypso, PC-DMIS" onChange={e=>set({software:e.target.value})}/></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Dosyanın yeri</span>
   <input className="field font-mono" required maxLength={300} value={form.location} placeholder="ör. CMM bilgisayarı D:\Programlar\ABC-123" onChange={e=>set({location:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Programı yazan</span><select className="field" required value={form.programmer_staff_id} onChange={e=>set({programmer_staff_id:e.target.value})}>
   <option value="">Seçin</option>{(options?.staff??[]).map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.job_title}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Not (isteğe bağlı)</span><input className="field" maxLength={1000} value={form.notes} onChange={e=>set({notes:e.target.value})}/></label>
  {preset.program_name&&<p className="text-xs text-slate-500 sm:col-span-4">Kaydedince bu adın şu anki geçerli revizyonu kendiliğinden geçersiz olur.</p>}
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

// Bir program: bilgiler, düzeltme, yeni revizyon, geçersiz yapma.
function Detail({id,user,onBack,onSessionExpired,onNewRevision}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(null),[staff,setStaff]=useState([]),[obsoleting,setObsoleting]=useState(false),[reason,setReason]=useState('');
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {setItem((await api('/quality/cmm-programs/'+encodeURIComponent(id))).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// program değişince
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   const next=(await api(`/quality/cmm-programs/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})})).item;
   keys.current.reset();setItem(next);setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}return false;}
  finally{setBusy(false);}
 }
 async function startEdit() {
  setEditing({software:item.software??'',location:item.location,programmer_staff_id:item.programmer.id,notes:item.notes??''});
  try {setStaff((await api('/quality/cmm-programs/options?q=')).staff);} catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← CMM programları</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const active=item.status==='active', manage=canManage(user)&&active;
 return <section aria-labelledby="cmm-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← CMM programları</button>
  <h2 id="cmm-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.program_name}</span> rev. {item.program_revision} — {STATUS[item.status]}</h2>
  <p className="mt-1 text-sm text-slate-500">{partText(item.part_revision)} · kaydeden {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item.obsolete&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">Geçersiz: {item.obsolete.by}, {time(item.obsolete.at)} · {item.obsolete.reason}
   {item.obsolete.superseded_by?` (yerine rev. ${item.obsolete.superseded_by.program_revision})`:''}</p>}
  {editing?<form className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4" onSubmit={async e=>{e.preventDefault();
    if(await run('update',{version:item.version,software:editing.software.trim()||null,location:editing.location.trim(),programmer_staff_id:editing.programmer_staff_id,notes:editing.notes.trim()||null},'Program bilgisi kaydedildi.'))setEditing(null);}}>
   <label className="text-sm"><span className="mb-1 block font-medium">Yazılım</span><input className="field" maxLength={60} value={editing.software} onChange={e=>setEditing({...editing,software:e.target.value})}/></label>
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Dosyanın yeri</span><input className="field font-mono" required maxLength={300} value={editing.location} onChange={e=>setEditing({...editing,location:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Programı yazan</span><select className="field" value={editing.programmer_staff_id} onChange={e=>setEditing({...editing,programmer_staff_id:e.target.value})}>
    {!staff.some(s=>s.id===editing.programmer_staff_id)&&<option value={editing.programmer_staff_id}>{item.programmer.name}</option>}
    {staff.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.job_title}</option>)}</select></label>
   <label className="text-sm sm:col-span-4"><span className="mb-1 block font-medium">Not</span><input className="field" maxLength={1000} value={editing.notes} onChange={e=>setEditing({...editing,notes:e.target.value})}/></label>
   <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setEditing(null)}>Vazgeç</button></div>
  </form>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-3">
   <div><dt className="text-xs text-slate-500">Yazılım</dt><dd>{item.software??'—'}</dd></div>
   <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Dosyanın yeri</dt><dd className="break-all font-mono">{item.location}</dd></div>
   <div><dt className="text-xs text-slate-500">Programı yazan</dt><dd>{item.programmer.name}</dd></div>
   <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Not</dt><dd className="whitespace-pre-line">{item.notes??'—'}</dd></div>
  </dl>}
  {manage&&!editing&&<div className="mt-4 flex flex-wrap items-end gap-2">
   <button type="button" className={button} disabled={busy} onClick={()=>onNewRevision(item)}>Yeni revizyon</button>
   <button type="button" className={ghost} disabled={busy} onClick={startEdit}>Düzelt</button>
   {obsoleting?<><label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">Geçersiz yapma gerekçesi</span>
     <input className="field" maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
    <button type="button" className={danger} disabled={busy||!reason.trim()} onClick={async()=>{if(await run('obsolete',{version:item.version,reason:reason.trim()},'Program geçersiz yapıldı.'))setObsoleting(false);}}>Geçersiz yap</button>
    <button type="button" className={ghost} onClick={()=>setObsoleting(false)}>Vazgeç</button></>
   :<button type="button" className={danger} disabled={busy} onClick={()=>setObsoleting(true)}>Geçersiz yap</button>}
  </div>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "CMM programları" ekranı (K-119). Liste (durum, arama), yeni program (parça revizyonu arama + seçme, yazan personel),
 * ayrıntı: düzeltme (yazılım, yer, yazan, not), yeni revizyon (eskisi kendiliğinden geçersiz), gerekçeli geçersiz yapma. Dosya yüklenmez (Q08).
 * Düğmeler izne göre görünür; asıl denetim backend'de (quality.cmm-programs.*).
 */
