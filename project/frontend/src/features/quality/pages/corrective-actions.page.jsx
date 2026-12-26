import {allAt,filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Firma logosu (rapor başlığı).
import logo from '../../../assets/admasol-logo.png';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
export const CAPA_STATUS={open:'Açık',closed:'Kapandı',cancelled:'İptal'};
const FILTERS={open:'Açık',closed:'Kapanan',cancelled:'İptal edilen',all:'Tümü'};
const EFFECT={effective:'Etkin',not_effective:'Etkin değil'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.corrective-actions.'+code);

// Kalite → DÖF (CAPA): liste ve 8D çalışma ekranı (K-094). DÖF Uygunsuzluklar ekranındaki UYG raporundan açılır.
export default function CorrectiveActionsPage({user,initialId=null,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'open',owner:''}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(initialId);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/corrective-actions'+query({...current,offset}));if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open)load();},[open]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>setOpen(null)}/>;
 return <section aria-labelledby="capa-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="capa-title" className="font-semibold">DÖF (CAPA)</h2>
  <p className="mt-2 text-sm text-slate-500">Düzeltici / önleyici faaliyetler 8D adımlarıyla yürütülür. DÖF, Uygunsuzluklar ekranındaki UYG raporundan ya da Denetimler ekranındaki bulgudan "DÖF aç" ile başlatılır.
   Adımlar (D1–D7) tamamlanınca etkinlik kararı verilir; etkin değilse kök neden analizine (D4) dönülür. Etkin ve D8 tamam olunca kapatılır.</p>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-5">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (DÖF/UYG/denetim no, konu, iş emri, parça, müşteri, sorumlu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><select className="field" value={filters.owner} disabled={busy} onChange={e=>setFilters({...filters,owner:e.target.value})}>
    <option value="">Herkes</option><option value="me">Bana atananlar</option></select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan DÖF yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">DÖF no</th><th className="py-2 pr-3">Konu</th>
    <th className="py-2 pr-3">Kaynak</th><th className="py-2 pr-3">Sorumlu</th><th className="py-2 pr-3">Termin</th><th className="py-2 pr-3">İlerleme</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(a=><tr key={a.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(a.id)}>{a.number}</button></td>
    <td className="max-w-72 py-2 pr-3">{a.title}</td>
    <td className="py-2 pr-3">{a.nonconformance?<><span className="font-mono">{a.nonconformance.number}</span>
     <span className="block text-xs text-slate-500">{a.nonconformance.part_no} · {a.nonconformance.work_order_number} · {a.nonconformance.customer_code}</span></>
     :a.audit_finding?<><span className="font-mono">{a.audit_finding.audit.number}</span><span className="block text-xs text-slate-500">denetim bulgusu {a.audit_finding.sequence}</span></>
     :a.management_review_action?<><span className="font-mono">{a.management_review_action.review.number}</span><span className="block text-xs text-slate-500">YGG kararı {a.management_review_action.sequence}</span></>
     :a.objective_miss?<><span className="font-mono">{a.objective_miss.objective.number}</span><span className="block text-xs text-slate-500">kalite hedefi</span></>:a.customer_complaint?<><span className="font-mono">{a.customer_complaint.number}</span><span className="block text-xs text-slate-500">müşteri şikâyeti · {a.customer_complaint.customer_code}</span></>:a.risk_action?<><span className="font-mono">{a.risk_action.risk.number}</span><span className="block text-xs text-slate-500">risk önlemi {a.risk_action.sequence}</span></>:'—'}</td>
    <td className="py-2 pr-3">{a.owner.name}</td>
    <td className={'py-2 pr-3 '+(a.overdue?'font-semibold text-red-700':'')}>{day(a.due_date)}{a.overdue&&<span className="block text-xs">gecikti</span>}</td>
    <td className="py-2 pr-3">{a.progress.done}/{a.progress.total}</td>
    <td className="py-2">{CAPA_STATUS[a.status]}{a.status==='open'&&a.effectiveness&&<span className={'block text-xs '+(a.effectiveness.result==='effective'?'text-teal-800':'text-amber-800')}>
     {a.effectiveness.result==='effective'?'Etkin — kapanışa hazır':'Etkin değil — D4\'e dönüldü'}</span>}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Bir DÖF: başlık, UYG özeti, 8D adımları, kanıtlar, etkinlik kararı, kapanış / iptal, rapor çıktısı.
function Detail({id,user,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[report,setReport]=useState(false);
 const [drafts,setDrafts]=useState({}),[owners,setOwners]=useState(null),[editing,setEditing]=useState(null);
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {const next=(await api('/quality/corrective-actions/'+encodeURIComponent(id))).item;setItem(next);setDrafts({});}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// DÖF değişince
 // Komut: başarılıysa güncel kayıt ekrana gelir; sürüm çakışmasında güncel hâl yüklenir.
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   const next=(await api(`/quality/corrective-actions/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})})).item;
   keys.current.reset();setItem(next);setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT'||e.code==='CAPA_NOT_OPEN')await load();}return false;}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← DÖF listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 if(report) return <Report item={item} onClose={()=>setReport(false)}/>;
 const isOpen=item.status==='open', effective=item.effectiveness?.result==='effective';
 const reviewReady=item.steps.filter(s=>s.before_review).every(s=>s.completed), closeReady=effective&&item.steps.every(s=>s.completed);
 const draftOf=s=>drafts[s.code]??{content:s.content??'',completed:s.completed};
 const dirty=s=>{const d=drafts[s.code];return d!==undefined&&(d.content!==(s.content??'')||d.completed!==s.completed);};
 const canStep=s=>isOpen&&can(user,'update')&&!(effective&&s.before_review);
 const back=()=>{if(item.steps.some(dirty)&&!window.confirm('Kaydedilmemiş adım değişiklikleri var. Çıkılsın mı?'))return;onBack();};
 async function startAssign() {
  setEditing({title:item.title,owner_user_id:item.owner.id,due_date:item.due_date??''});
  if(!owners) try {setOwners((await allAt(api,'/quality/corrective-actions/owners?limit=100')).items);} catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 const nc=item.nonconformance, finding=item.audit_finding;
 return <section aria-labelledby="capa-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><button type="button" className={ghost} onClick={back}>← DÖF listesi</button>
    <h2 id="capa-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — {item.title}</h2>
    <p className="mt-1 text-sm text-slate-500">{item.method_name} · {CAPA_STATUS[item.status]} · sorumlu {item.owner.name} · termin <span className={item.overdue?'font-semibold text-red-700':''}>{day(item.due_date)}{item.overdue?' (gecikti)':''}</span>
     · açan {item.created_by??'—'}, {time(item.created_at)}</p></div>
   <div className="flex flex-wrap gap-2">
    {isOpen&&can(user,'assign')&&<button type="button" className={ghost} disabled={busy} onClick={startAssign}>Konu / sorumlu / termin</button>}
    <button type="button" className={ghost} onClick={()=>setReport(true)}>8D raporu</button></div>
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item.closed&&<p className="mt-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">Kapandı: {item.closed.by}, {time(item.closed.at)}{item.closed.note?' · '+item.closed.note:''}</p>}
  {item.cancelled&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">İptal edildi: {item.cancelled.by}, {time(item.cancelled.at)} · {item.cancelled.reason}</p>}
  {editing&&<form className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4" onSubmit={async e=>{e.preventDefault();
    if(await run('assign',{version:item.version,title:editing.title.trim(),owner_user_id:editing.owner_user_id,due_date:editing.due_date||null},'Konu, sorumlu ve termin kaydedildi.'))setEditing(null);}}>
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Konu</span><input className="field" required maxLength={200} value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><select className="field" value={editing.owner_user_id} onChange={e=>setEditing({...editing,owner_user_id:e.target.value})}>
    {!(owners??[]).some(o=>o.id===editing.owner_user_id)&&<option value={editing.owner_user_id}>{item.owner.name}</option>}
    {(owners??[]).map(o=><option key={o.id} value={o.id}>{o.full_name}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Termin</span><input type="date" className="field" value={editing.due_date} onChange={e=>setEditing({...editing,due_date:e.target.value})}/></label>
   <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setEditing(null)}>Vazgeç</button></div>
  </form>}
  {nc&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
   <p className="font-medium">Kaynak: uygunsuzluk raporu <span className="font-mono">{nc.number}</span></p>
   <p className="mt-1 text-slate-600">{nc.work_order_number} · {nc.part_no}{nc.drawing_revision?' rev. '+nc.drawing_revision:''}{nc.part_name?' · '+nc.part_name:''} · kafile {nc.lot_no??'—'} · {nc.customer_code} · {qty(nc.quantity)} adet · tespit {time(nc.detected_at)}</p>
   <p className="mt-1 whitespace-pre-line">{nc.description}</p></div>}
  {finding&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
   <p className="font-medium">Kaynak: denetim <span className="font-mono">{finding.audit.number}</span>, bulgu {finding.sequence}{finding.clause?' · madde '+finding.clause:''}</p>
   <p className="mt-1 text-slate-600">{{internal:'İç denetim',customer:'Müşteri denetimi',certification:'Belgelendirme kuruluşu'}[finding.audit.audit_type]}{finding.audit.organization?' · '+finding.audit.organization:''}
    · {{major:'Majör uygunsuzluk',minor:'Minör uygunsuzluk',observation:'Gözlem',improvement:'İyileştirme fırsatı'}[finding.kind]} · bulgu {finding.status==='closed'?'kapandı':'açık'}</p>
   <p className="mt-1 whitespace-pre-line">{finding.description}</p>
   <p className="mt-1 text-xs text-slate-500">DÖF kapanınca bulgu da kapanır.</p></div>}
  {item.objective_miss&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm"><p className="font-medium">Kaynak: tutmayan kalite hedefi <span className="font-mono">{item.objective_miss.objective.number}</span> ({item.objective_miss.objective.title})</p></div>}
  {item.customer_complaint&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm"><p className="font-medium">Kaynak: müşteri şikâyeti <span className="font-mono">{item.customer_complaint.number}</span> ({item.customer_complaint.customer_code})</p><p className="mt-1 whitespace-pre-line">{item.customer_complaint.description}</p></div>}
  {item.risk_action&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
   <p className="font-medium">Kaynak: risk kaydı <span className="font-mono">{item.risk_action.risk.number}</span> ({item.risk_action.risk.title}), önlem {item.risk_action.sequence}
    · {item.risk_action.status==='done'?'tamamlandı':'açık'}</p>
   <p className="mt-1 whitespace-pre-line">{item.risk_action.description}</p></div>}
  {item.management_review_action&&<div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm">
   <p className="font-medium">Kaynak: yönetim gözden geçirmesi <span className="font-mono">{item.management_review_action.review.number}</span>, karar {item.management_review_action.sequence}
    · {item.management_review_action.status==='done'?'tamamlandı':'açık'}</p>
   <p className="mt-1 whitespace-pre-line">{item.management_review_action.description}</p>
   <p className="mt-1 text-xs text-slate-500">DÖF kapanınca YGG kararı da tamamlanır.</p></div>}
  {/* 8D adımları. */}
  <ol className="mt-6 space-y-3">{item.steps.map(s=>{const d=draftOf(s),editable=canStep(s);return <li key={s.code} className={'rounded-xl border p-4 '+(s.completed?'border-teal-200 bg-teal-50/30':'border-stone-200')}>
   <div className="flex flex-wrap items-baseline justify-between gap-2">
    <h3 className="text-sm font-semibold"><span className="font-mono">{s.code}</span> · {s.title}</h3>
    <span className="text-xs text-slate-500">{s.completed?`Tamamlandı: ${s.completed_by??''}, ${time(s.completed_at)}`:'Tamamlanmadı'}</span></div>
   {s.hint&&<p className="mt-1 text-xs text-slate-500">{s.hint}</p>}
   {editable?<>
    <textarea className="field mt-2 text-sm" rows={3} maxLength={4000} value={d.content} aria-label={s.code+' '+s.title} disabled={busy}
     onChange={e=>setDrafts({...drafts,[s.code]:{...d,content:e.target.value}})}/>
    <div className="mt-2 flex flex-wrap items-center gap-3">
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.completed} disabled={busy} onChange={e=>setDrafts({...drafts,[s.code]:{...d,completed:e.target.checked}})}/>Adım tamamlandı</label>
     <button type="button" className={ghost} disabled={busy||!dirty(s)||(d.completed&&!d.content.trim())}
      onClick={async()=>{if(await run('save-step',{version:item.version,code:s.code,content:d.content.trim()||null,completed:d.completed},s.code+' kaydedildi.'))setDrafts(x=>{const {[s.code]:_,...rest}=x;return rest;});}}>Kaydet</button>
     {d.completed&&!d.content.trim()&&<span className="text-xs text-amber-800">Tamamlanan adımın içeriği olmalı.</span>}
    </div></>
   :<p className="mt-2 whitespace-pre-line text-sm">{s.content||<span className="text-slate-400">—</span>}</p>}
   {item.evidence.filter(e=>e.step_code===s.code).map(e=><Evidence key={e.id} e={e}/>)}
  </li>;})}</ol>
  {isOpen&&effective&&<p className="mt-3 text-xs text-slate-500">Etkin kararı verildi: D1–D7 kilitli. D8'i tamamlayıp kapatın.</p>}
  {/* Genel kanıtlar ve kanıt ekleme. */}
  <div className="mt-6">
   <h3 className="text-sm font-semibold">Kanıtlar</h3>
   <p className="mt-1 text-xs text-slate-500">Ne yapıldığını ve belgenin yerini yazın (ör. "CMM raporu R-55, kalite klasörü"). Dosya yüklenmez; belge firmanın kendi arşivinde kalır.</p>
   {item.evidence.filter(e=>!e.step_code).map(e=><Evidence key={e.id} e={e}/>)}
   {!item.evidence.length&&<p className="mt-2 text-sm text-slate-400">Kanıt yok.</p>}
   {isOpen&&can(user,'update')&&<EvidenceForm steps={item.steps} busy={busy} onAdd={body=>run('add-evidence',body,'Kanıt eklendi.')}/>}
  </div>
  {/* Etkinlik kararları. */}
  <div className="mt-6">
   <h3 className="text-sm font-semibold">Etkinlik kararı</h3>
   {item.reviews.map(r=><p key={r.id} className={'mt-2 rounded-lg p-3 text-sm '+(r.result==='effective'?'bg-teal-50 text-teal-900':'bg-amber-50 text-amber-900')}>
    <b>{EFFECT[r.result]}</b>{r.returned_to?` → ${r.returned_to}'e dönüldü`:''} · {r.created_by}, {time(r.created_at)}<span className="block whitespace-pre-line">{r.note}</span></p>)}
   {!item.reviews.length&&<p className="mt-2 text-sm text-slate-400">Henüz karar yok.</p>}
   {isOpen&&!effective&&can(user,'verify-effectiveness')&&(reviewReady
    ?<ReviewForm busy={busy} onDecide={(result,note)=>run('verify-effectiveness',{version:item.version,result,note},result==='effective'?'Etkin kararı kaydedildi. D8\'i tamamlayıp kapatabilirsiniz.':'Etkin değil: D4\'ten itibaren adımlar yeniden açıldı.')}/>
    :<p className="mt-2 text-xs text-slate-500">Etkinlik kararı için {item.steps.filter(s=>s.before_review&&!s.completed).map(s=>s.code).join(', ')} tamamlanmalı.</p>)}
  </div>
  {isOpen&&can(user,'close')&&<CloseForm ready={closeReady} busy={busy} missing={effective?item.steps.filter(s=>!s.completed).map(s=>s.code):null}
   onClose={note=>run('close',{version:item.version,note},'DÖF kapandı.')} onCancel={reason=>run('cancel',{version:item.version,reason},'DÖF iptal edildi.')}/>}
 </section>;
}

function Evidence({e}) {
 return <p className="mt-2 rounded-lg border border-sky-100 bg-sky-50/50 p-2 text-xs"><span className="whitespace-pre-line">{e.note}</span>
  {e.reference&&<span className="block text-slate-600">Belge / yer: {e.reference}</span>}<span className="block text-slate-500">{e.created_by}, {time(e.created_at)}</span></p>;
}
function EvidenceForm({steps,busy,onAdd}) {
 const [form,setForm]=useState({step_code:'',note:'',reference:''});
 return <form className="mt-3 grid gap-2 rounded-xl border border-stone-200 p-3 sm:grid-cols-4" onSubmit={async e=>{e.preventDefault();
   if(await onAdd({step_code:form.step_code||null,note:form.note.trim(),reference:form.reference.trim()||null}))setForm({step_code:'',note:'',reference:''});}}>
  <label className="text-sm"><span className="mb-1 block font-medium">Adım</span><select className="field" value={form.step_code} onChange={e=>setForm({...form,step_code:e.target.value})}>
   <option value="">Genel</option>{steps.map(s=><option key={s.code} value={s.code}>{s.code} · {s.title}</option>)}</select></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Kanıt</span><textarea className="field" rows={2} required maxLength={2000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Belge no / yeri (isteğe bağlı)</span><input className="field" maxLength={300} value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})}/></label>
  <div className="sm:col-span-4"><button className={ghost} disabled={busy||!form.note.trim()}>Kanıt ekle</button></div>
 </form>;
}
function ReviewForm({busy,onDecide}) {
 const [note,setNote]=useState('');
 const decide=async result=>{if(result==='not_effective'&&!window.confirm('Etkin değil kararıyla D4–D8 yeniden açılacak (yazılanlar kalır). Devam edilsin mi?'))return;if(await onDecide(result,note.trim()))setNote('');};
 return <div className="mt-3 rounded-xl border border-stone-200 p-3">
  <label className="block text-sm"><span className="mb-1 block font-medium">Değerlendirme (ne kontrol edildi, ne zamandan beri tekrar yok)</span>
   <textarea className="field" rows={2} maxLength={2000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
  <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} disabled={busy||!note.trim()} onClick={()=>decide('effective')}>Etkin</button>
   <button type="button" className={danger} disabled={busy||!note.trim()} onClick={()=>decide('not_effective')}>Etkin değil (D4'e dön)</button></div>
 </div>;
}
function CloseForm({ready,busy,missing,onClose,onCancel}) {
 const [note,setNote]=useState(''),[cancelling,setCancelling]=useState(false),[reason,setReason]=useState('');
 return <div className="mt-6 rounded-xl border border-stone-200 p-4">
  <h3 className="text-sm font-semibold">Kapanış</h3>
  {ready?<><label className="mt-2 block text-sm"><span className="mb-1 block font-medium">Kapanış notu (isteğe bağlı)</span>
    <input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
   <button type="button" className={button+' mt-2'} disabled={busy} onClick={()=>onClose(note.trim()||null)}>DÖF'ü kapat</button></>
  :<p className="mt-2 text-xs text-slate-500">{missing?`Kapatmak için ${missing.join(', ')} tamamlanmalı.`:'Kapatmak için önce "Etkin" kararı verilmeli.'}</p>}
  <div className="mt-4 border-t border-stone-100 pt-3">{cancelling?<div className="flex flex-wrap items-end gap-2">
   <label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">İptal gerekçesi</span><input className="field" maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
   <button type="button" className={danger} disabled={busy||!reason.trim()} onClick={async()=>{if(await onCancel(reason.trim()))setCancelling(false);}}>İptal et</button>
   <button type="button" className={ghost} onClick={()=>setCancelling(false)}>Vazgeç</button></div>
   :<button type="button" className="text-xs text-red-700 underline" onClick={()=>setCancelling(true)}>Yanlış açıldıysa iptal et</button>}</div>
 </div>;
}

const cell='border border-stone-500 px-2 py-1.5 align-top';
const head='border border-stone-500 bg-sky-50 px-2 py-1.5 text-left text-[9px] font-bold uppercase';
// 8D raporu çıktısı (tarayıcının yazdır / PDF'i ile).
function Report({item,onClose}) {
 const nc=item.nonconformance, row=(label,value)=><tr><th className={head+' w-1/3'}>{label}</th><td className={cell}>{value||'—'}</td></tr>;
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="mx-auto max-w-[210mm] bg-white p-[10mm] text-[11px] text-black shadow print:shadow-none">
   <table className="w-full border-collapse"><tbody><tr>
    <td className="w-1/4 border border-stone-600 p-2 text-center"><img src={logo} alt="Firma logosu" className="mx-auto h-[12mm] w-auto object-contain"/></td>
    <td className="border border-stone-600 p-2 text-center text-base font-bold">DÜZELTİCİ / ÖNLEYİCİ FAALİYET (8D) RAPORU</td>
    <td className="w-1/4 border border-stone-600 p-2 text-center font-mono text-sm font-bold">{item.number}</td></tr></tbody></table>
   <table className="mt-4 w-full border-collapse"><tbody>
    {row('Konu',item.title)}{row('Durum',CAPA_STATUS[item.status])}{row('Sorumlu / termin',`${item.owner.name} · ${day(item.due_date)}`)}{row('Açan / tarih',`${item.created_by??''} · ${time(item.created_at)}`)}
    {item.management_review_action&&row('YGG / karar',`${item.management_review_action.review.number} · karar ${item.management_review_action.sequence}`)}
    {item.objective_miss&&row('Kalite hedefi',`${item.objective_miss.objective.number} · ${item.objective_miss.objective.title}`)}
    {item.customer_complaint&&row('Müşteri şikâyeti',`${item.customer_complaint.number} · ${item.customer_complaint.customer_code}`)}
    {item.risk_action&&row('Risk / önlem',`${item.risk_action.risk.number} · önlem ${item.risk_action.sequence}`)}
    {item.audit_finding&&<>{row('Denetim / bulgu',`${item.audit_finding.audit.number} · bulgu ${item.audit_finding.sequence}${item.audit_finding.clause?' · madde '+item.audit_finding.clause:''}`)}</>}
    {nc&&<>{row('UYG raporu',nc.number)}{row('İş emri / müşteri',`${nc.work_order_number} · ${nc.customer_code}`)}{row('Parça no / rev.',[nc.part_no,nc.drawing_revision].filter(Boolean).join(' rev. '))}
     {row('Kafile / uygunsuz adet',`${nc.lot_no??'—'} / ${qty(nc.quantity)}`)}</>}
   </tbody></table>
   {item.steps.map(s=><div key={s.code} className="mt-3 break-inside-avoid">
    <p className={head}>{s.code} · {s.title}{s.completed?` — ${s.completed_by??''} · ${time(s.completed_at)}`:' — tamamlanmadı'}</p>
    <p className={cell+' min-h-[10mm] whitespace-pre-line'}>{s.content??''}</p>
    {item.evidence.filter(e=>e.step_code===s.code).map(e=><p key={e.id} className={cell+' text-[10px]'}>Kanıt: {e.note}{e.reference?` (${e.reference})`:''} — {e.created_by}, {time(e.created_at)}</p>)}
   </div>)}
   {item.evidence.some(e=>!e.step_code)&&<><p className={head+' mt-3'}>Genel kanıtlar</p>{item.evidence.filter(e=>!e.step_code).map(e=><p key={e.id} className={cell+' text-[10px]'}>{e.note}{e.reference?` (${e.reference})`:''} — {e.created_by}, {time(e.created_at)}</p>)}</>}
   <p className={head+' mt-3'}>Etkinlik kararları</p>
   {item.reviews.length?item.reviews.map(r=><p key={r.id} className={cell}>{EFFECT[r.result]}{r.returned_to?` → ${r.returned_to}`:''} · {r.created_by}, {time(r.created_at)} · {r.note}</p>):<p className={cell}>—</p>}
   <table className="mt-3 w-full border-collapse"><tbody>{row('Kapanış',item.closed?`${item.closed.by} · ${time(item.closed.at)}${item.closed.note?' · '+item.closed.note:''}`:item.cancelled?`İptal: ${item.cancelled.reason}`:'Açık')}</tbody></table>
   <table className="mt-6 w-full border-collapse"><tbody><tr className="h-[16mm]">{['DÖF sorumlusu imza','Kalite müdürü imza','Üretim imza'].map(l=><td key={l} className={cell+' w-1/3 text-[9px] font-bold'}>{l}</td>)}</tr></tbody></table>
  </article>
 </div>;
}

// DÖF açma formu: UYG raporundan (nonconformance; Uygunsuzluklar ekranı), denetim bulgusundan ya da YGG kararından (source; Denetimler / YGG ekranı).
// source: {field:'audit_finding_id' | 'management_review_action_id' | 'risk_action_id' | 'objective_miss_id' | 'customer_complaint_id',id,label,description}. onCreated(item) açılan DÖF'le çağrılır.
export function OpenCapaForm({nonconformance=null,source=null,onCreated,onCancel,onSessionExpired}) {
 const from=source??{field:'nonconformance_id',id:nonconformance.id,label:nonconformance.number,description:nonconformance.description};
 const [form,setForm]=useState({title:from.description.slice(0,200),owner_user_id:'',due_date:''}),[owners,setOwners]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 useEffect(()=>{allAt(api,'/quality/corrective-actions/owners?limit=100').then(r=>setOwners(r.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// sorumlu seçenekleri
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={[from.field]:from.id,title:form.title.trim(),owner_user_id:form.owner_user_id,due_date:form.due_date||null};
  try {const item=(await api('/quality/corrective-actions',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)})).item;keys.current.reset();onCreated(item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="no-print mx-auto mb-4 grid max-w-[210mm] gap-3 rounded-xl bg-white p-4 shadow sm:grid-cols-4">
  <p className="text-sm font-semibold sm:col-span-4">{from.label} için DÖF (8D) aç</p>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Konu</span><input className="field" required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><select className="field" required value={form.owner_user_id} onChange={e=>setForm({...form,owner_user_id:e.target.value})}>
   <option value="">Seçin</option>{owners.map(o=><option key={o.id} value={o.id}>{o.full_name}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Termin (isteğe bağlı)</span><input type="date" className="field" value={form.due_date} onChange={e=>setForm({...form,due_date:e.target.value})}/></label>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy||!form.owner_user_id||!form.title.trim()}>{busy?'Açılıyor…':'DÖF aç'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "DÖF (CAPA)" ekranı (K-094). Liste (durum, sorumlu, arama; gecikenler kırmızı), ayrıntı: UYG özeti, 8D adımları
 * (içerik + tamamlandı; etkin kararından sonra D1–D7 kilitli), kanıt notları (dosya yok), etkinlik kararı (etkin değil → D4), kapanış / iptal, 8D raporu çıktısı.
 * OpenCapaForm Uygunsuzluklar ekranında UYG raporundan DÖF açar. Düğmeler izne göre görünür; asıl denetim backend'de (quality.corrective-actions.*).
 */
