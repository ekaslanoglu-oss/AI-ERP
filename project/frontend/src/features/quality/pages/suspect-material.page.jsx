// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Süzgeç değişince eski listenin devamı yüklenmesin.
import { filtersPending } from '../../../lib/page-data.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const danger='rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const TARGETS={stock_lot:'Depodaki malzeme partisi',wip_lot:'Dışarıdan hazır gelen parça'};
const STATUS={open:['İnceleniyor','bg-amber-50 text-amber-900'],genuine:['Gerçek','bg-teal-50 text-teal-800'],counterfeit:['Sahte','bg-red-50 text-red-800']};
const PARTIES={customer:'Müşteri',supplier:'Tedarikçi',other:'Diğer'};
const SCRAP={segregated:'hurdaya ayrıldı',quarantined:'hurda alanında',destroyed:'imha edildi'};
const SHIPMENT={draft:'hazırlanıyor',approved:'kalite onaylı',accepted:'denetim kabul',shipped:'sevk edildi'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?value.split('-').reverse().join('.'):'—';
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'});
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const can=(user,code)=>user.permissions.includes('quality.suspect-material.'+code);
const target=c=>c.lot?`${c.lot.gkk_number} · lot ${c.lot.lot_no} · ${c.lot.item_code} ${c.lot.item_name}`:`${c.part.gkk_number} · ${c.part.work_order.number} · ${c.part.part_no}`;
const Badge=({status})=><span className={'rounded px-2 py-0.5 text-xs font-semibold '+STATUS[status][1]}>{STATUS[status][0]}</span>;

// Kalite → Şüpheli malzeme (K-128): sahte olabilecek ya da belgesi tutmayan malzemenin incelemesi.
export default function SuspectMaterialPage({user,onSessionExpired}) {
 const [status,setStatus]=useState('open'),[q,setQ]=useState(''),[data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [creating,setCreating]=useState(false),[openId,setOpenId]=useState(null),[reload,setReload]=useState(0);
 useEffect(()=>{
  let live=true;
  const timer=setTimeout(async()=>{
   setError('');
   try {const result=await api(`/quality/suspect-material?status=${status}${q.trim()?'&q='+encodeURIComponent(q.trim()):''}`);if(live) setData({...result,applied:{status,q}});}
   catch(e){if(e.status===401)onSessionExpired();else if(live) setError(e.message);}
  },250);
  return ()=>{live=false;clearTimeout(timer);};
 },[status,q,reload]);// filtre / kayıt değişince
 async function more() {
  // Devam isteği ekrandaki listenin süzgeciyle gider; bu arada liste yenilendiyse sonuç eklenmez.
  const base=data,{applied}=base;
  try {const next=await api(`/quality/suspect-material?status=${applied.status}&offset=${base.items.length}${applied.q.trim()?'&q='+encodeURIComponent(applied.q.trim()):''}`);
   setData(d=>d===base?{...next,applied,items:[...base.items,...next.items]}:d);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 const changed=text=>{setNotice(text);setReload(n=>n+1);};
 if(openId) return <CaseDetail id={openId} user={user} onSessionExpired={onSessionExpired} onChanged={()=>setReload(n=>n+1)} onBack={()=>setOpenId(null)}/>;
 return <section aria-labelledby="suspect-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="suspect-title" className="font-semibold">Şüpheli malzeme</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Malzemenin sahte olabileceğinden ya da belgesinin doğru olmadığından şüphelenince kayıt açın. Malzeme karar verilene kadar kilitlenir;
     malzemenin gittiği iş emirleri sevk edilemez.</p></div>
   {can(user,'create')&&!creating&&<button type="button" className={button} onClick={()=>{setCreating(true);setNotice('');}}>Yeni kayıt</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {creating&&<CreateForm onSessionExpired={onSessionExpired} onCancel={()=>setCreating(false)} onDone={r=>{setCreating(false);
   changed(`${r.number} açıldı.${r.blocked_count?` ${r.blocked_count} iş emrinin sevkiyatı durduruldu.`:''}`);setOpenId(r.id);}}/>}
  <div className="mt-4 flex flex-wrap gap-4">
   <label className="text-sm"><span className="mr-2">Durum</span><select className="field inline-block w-auto" value={status} onChange={e=>setStatus(e.target.value)}>
    <option value="open">İnceleniyor</option><option value="counterfeit">Sahte</option><option value="genuine">Gerçek</option><option value="all">Tümü</option></select></label>
   <label className="text-sm"><span className="mr-2">Ara</span><input className="field inline-block w-64" value={q} placeholder="No, GKK, lot, parça, tedarikçi" onChange={e=>setQ(e.target.value)}/></label>
  </div>
  {data&&!data.items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Kayıt yok.</p>}
  {data&&data.items.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">No</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Şüphe</th>
    <th className="py-2 pr-3">Açan</th><th className="py-2 pr-3">Durum</th><th className="py-2"></th></tr></thead>
   <tbody>{data.items.map(c=><tr key={c.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3 font-mono font-semibold">{c.number}</td>
    <td className="py-2 pr-3">{target(c)}<span className="block text-xs text-slate-500">{c.supplier_name??'Tedarikçi yazılmamış'}</span></td>
    <td className="py-2 pr-3 whitespace-pre-line">{c.description}</td>
    <td className="py-2 pr-3">{c.created_by}<span className="block text-xs text-slate-500">{time(c.created_at)}</span></td>
    <td className="py-2 pr-3"><Badge status={c.status}/>{c.blocked_count>0&&<span className="mt-1 block text-xs text-red-800">{c.blocked_count} iş emri sevk edilemez</span>}</td>
    <td className="py-2"><button type="button" className={ghost} aria-label={c.number+' aç'} onClick={()=>setOpenId(c.id)}>Aç</button></td></tr>)}</tbody></table>
   {data.has_more&&<button type="button" className={ghost+' mt-3'} disabled={filtersPending(data,{status,q})} onClick={more}>Daha fazla</button>}</div>}
 </section>;
}

// Yeni kayıt: tür → aday arama → şüphe.
function CreateForm({onDone,onCancel,onSessionExpired}) {
 const [type,setType]=useState('stock_lot'),[q,setQ]=useState(''),[options,setOptions]=useState(null),[picked,setPicked]=useState(null),[description,setDescription]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''), keys=useRef(commandKeys());
 useEffect(()=>{
  let live=true;
  const timer=setTimeout(async()=>{
   try {const data=await api(`/quality/suspect-material/options?target_type=${type}${q.trim()?'&q='+encodeURIComponent(q.trim()):''}`);if(live) setOptions(data.items);}
   catch(e){if(e.status===401)onSessionExpired();else if(live) setError(e.message);}
  },250);
  return ()=>{live=false;clearTimeout(timer);};
 },[type,q]);// arama
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={target_type:type,target_id:picked.id,description:description.trim()};
  try {const result=await api('/quality/suspect-material',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)});keys.current.reset();onDone(result);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
  <label className="text-sm"><span className="mb-1 block font-medium">Ne şüpheli</span><select className="field" value={type} onChange={e=>{setType(e.target.value);setPicked(null);setOptions(null);}}>
   {Object.entries(TARGETS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara ({type==='stock_lot'?'GKK no, lot, döküm no, sertifika no, stok kodu':'GKK no, sertifika no, iş emri, parça no'})</span>
   <input className="field" value={q} onChange={e=>{setQ(e.target.value);setPicked(null);}}/></label>
  <div className="sm:col-span-3">{options===null?<p className="text-sm text-slate-500">Yükleniyor…</p>:!options.length?<p className="text-sm text-slate-500">Uygun kayıt yok.</p>
   :<ul className="max-h-56 overflow-y-auto rounded-lg border border-stone-200">{options.map(o=><li key={o.id}><label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-stone-50">
    <input type="radio" name="suspect-target" checked={picked?.id===o.id} onChange={()=>setPicked(o)}/><span>{o.label}</span>
    <span className="ml-auto text-xs text-slate-500">depoda {qty(o.remaining)}{o.unit?' '+o.unit:''}</span></label></li>)}</ul>}</div>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Neden şüpheli</span>
   <textarea className="field" rows={2} required maxLength={2000} value={description} placeholder="ör. Sertifikadaki döküm no malzemenin üstündekini tutmuyor" onChange={e=>setDescription(e.target.value)}/></label>
  <p className="text-sm text-slate-600 sm:col-span-3">Depoda kalan kilitlenir ve bu malzemenin gittiği bütün iş emirlerinin sevkiyatı durur.</p>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={danger} disabled={busy||!picked}>{busy?'Açılıyor…':'Kayıt aç ve kilitle'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

// Ayrıntı: malzeme, etkilenen iş emirleri ve sevkiyatlar, karar, bildirimler.
function CaseDetail({id,user,onBack,onChanged,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[mode,setMode]=useState(null),[busy,setBusy]=useState(false), keys=useRef(commandKeys());
 async function load() {
  try {setItem((await api('/quality/suspect-material/'+encodeURIComponent(id))).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// kayıt değişince
 async function run(action,input,message) {
  const body={version:item.version,...input};
  setBusy(true);setError('');setNotice('');
  try {const result=await api(`/quality/suspect-material/${encodeURIComponent(id)}/actions/${action}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({action,...body})});
   keys.current.reset();setMode(null);setNotice(message(result));onChanged();await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409) await load();}}
  finally{setBusy(false);}
 }
 return <section aria-labelledby="suspect-detail" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← Listeye dön</button>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {!item&&!error&&<p className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}
  {item&&<>
   <h2 id="suspect-detail" className="mt-4 flex flex-wrap items-center gap-3 font-semibold"><span className="font-mono">{item.number}</span><Badge status={item.status}/></h2>
   <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
    <Field label={TARGETS[item.target_type]}>{target(item)}</Field>
    <Field label="Tedarikçi">{item.supplier_name??'—'}</Field>
    <Field label="Sertifika no">{(item.lot??item.part).certificate_no??'—'}{item.lot?.heat_no&&` · döküm no ${item.lot.heat_no}`}</Field>
    <Field label="Depoda kalan">{qty(item.remaining)}{item.lot?.unit?' '+item.lot.unit:''}{item.hold&&<span className="text-slate-500"> · blokaj {item.hold.number}{item.hold.status==='active'?' (kilitli)':''}</span>}</Field>
    <Field label="Şüphe" wide>{item.description}<span className="block text-xs text-slate-500">{item.created_by} · {time(item.created_at)}</span></Field>
    {item.decided_at&&<Field label="Karar" wide>{item.decision_note}<span className="block text-xs text-slate-500">{item.decided_by} · {time(item.decided_at)}</span></Field>}
    {item.scrap&&<Field label="Hurda kaydı" wide><span className="font-mono">{item.scrap.number}</span> · {qty(item.scrap.quantity)} · {SCRAP[item.scrap.status]}
     {item.nonconformance&&<> · <span className="font-mono">{item.nonconformance.number}</span></>}
     {item.scrap.status!=='destroyed'&&<span className="block text-xs text-slate-500">Hurda alanı ve imha adımları Kalite → Hurda ekranından girilir.</span>}</Field>}
   </dl>
   {item.status==='open'&&can(user,'decide')&&(mode==='decide'?<DecideForm busy={busy} onCancel={()=>setMode(null)} onSubmit={body=>run('decide',body,r=>r.status==='genuine'?'Malzeme gerçek: kilit ve sevk engeli kalktı.'
     :`Malzeme sahte.${r.scrap_number?` Kalan ${r.scrap_number} ile hurdaya ayrıldı.`:''}${r.blocked_count?` ${r.blocked_count} iş emri siz engeli kaldırana kadar sevk edilemez.`:''}`)}/>
    :<button type="button" className={button+' mt-5'} onClick={()=>setMode('decide')}>Karar ver</button>)}

   <h3 className="mt-8 font-semibold">Bu malzemenin gittiği iş emirleri</h3>
   {!item.work_orders.length?<p className="mt-2 text-sm text-slate-500">Bu malzeme hiçbir iş emrinde kullanılmadı.</p>
    :<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm">
     <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">İş emri</th><th className="py-2 pr-3">Müşteri</th><th className="py-2 pr-3">Kullanılan</th>
      <th className="py-2 pr-3">Sevkiyatlar</th><th className="py-2">Sevk durumu</th></tr></thead>
     <tbody>{item.work_orders.map(w=><tr key={w.id} className="border-b border-stone-100 align-top">
      <td className="py-2 pr-3"><span className="font-mono font-semibold">{w.number}</span><span className="block text-xs text-slate-500">{w.part_no} · {qty(w.quantity)} adet</span></td>
      <td className="py-2 pr-3">{w.customer.name}<span className="block text-xs text-slate-500">{w.customer_po??'PO yok'}</span></td>
      <td className="py-2 pr-3">{qty(w.used_quantity)}</td>
      <td className="py-2 pr-3">{!w.shipments.length?'—':w.shipments.map(s=><span key={s.id} className={'block '+(s.status==='shipped'?'font-semibold text-red-800':'')}>{s.number} · {qty(s.quantity)} · {SHIPMENT[s.status]??s.status}
       {s.shipped_on&&' '+day(s.shipped_on)}</span>)}</td>
      <td className="py-2">{w.clearance?<><span className="font-semibold text-teal-800">Engel kaldırıldı</span><span className="block text-xs text-slate-500">{w.clearance.note}<br/>{w.clearance.by} · {time(w.clearance.at)}</span></>
       :!w.shipping_blocked?<span className="text-teal-800">Sevk edilebilir</span>
       :<><span className="font-semibold text-red-800">Sevk edilemez</span>{item.status==='counterfeit'&&can(user,'decide')&&(mode===w.id
        ?<ClearForm busy={busy} onCancel={()=>setMode(null)} onSubmit={note=>run('clear-work-order',{work_order_id:w.id,note},()=>`${w.number} yeniden sevk edilebilir.`)}/>
        :<button type="button" className={ghost+' mt-1 block'} onClick={()=>setMode(w.id)}>Engeli kaldır</button>)}</>}</td></tr>)}</tbody></table></div>}

   <h3 className="mt-8 font-semibold">Bildirimler</h3>
   {!item.notifications.length?<p className="mt-2 text-sm text-slate-500">Henüz kimseye haber verilmedi.</p>
    :<ul className="mt-2 divide-y divide-stone-100 text-sm">{item.notifications.map(x=><li key={x.id} className="py-2">{day(x.notified_on)} · {PARTIES[x.party_kind]} · <span className="font-medium">{x.party_name}</span>{x.note&&` · ${x.note}`}
     <span className="block text-xs text-slate-500">Yazan: {x.created_by}</span></li>)}</ul>}
   {can(user,'create')&&(mode==='notify'?<NotifyForm item={item} busy={busy} onCancel={()=>setMode(null)} onSubmit={body=>run('notify',body,()=>'Bildirim yazıldı.')}/>
    :<button type="button" className={ghost+' mt-3'} onClick={()=>setMode('notify')}>Bildirim yaz</button>)}
  </>}
 </section>;
}
const Field=({label,wide,children})=><div className={wide?'sm:col-span-2':''}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 whitespace-pre-line">{children}</dd></div>;

// Karar: gerçek / sahte. Tedarikçiye iade seçeneği bilerek yok.
function DecideForm({busy,onSubmit,onCancel}) {
 const [decision,setDecision]=useState(null),[note,setNote]=useState('');
 return <form onSubmit={e=>{e.preventDefault();onSubmit({decision,note:note.trim()});}} className="mt-5 grid max-w-2xl gap-3 rounded-xl border border-stone-200 p-4 text-sm">
  <label className="flex items-start gap-2"><input type="radio" name="suspect-decision" className="mt-1" required checked={decision==='genuine'} onChange={()=>setDecision('genuine')}/>
   <span><span className="font-medium">Gerçek</span><span className="block text-slate-500">Kilit ve sevk engeli kalkar.</span></span></label>
  <label className="flex items-start gap-2"><input type="radio" name="suspect-decision" className="mt-1" checked={decision==='counterfeit'} onChange={()=>setDecision('counterfeit')}/>
   <span><span className="font-medium">Sahte</span><span className="block text-slate-500">Depoda kalan hurdaya ayrılır, tedarikçiye iade edilmez. İş emirleri siz engeli kaldırana kadar sevk edilemez. Geri alınamaz.</span></span></label>
  <label><span className="mb-1 block font-medium">Karar notu</span><textarea className="field" rows={2} required maxLength={2000} value={note} placeholder="ör. Laboratuvar raporu, üreticinin yanıtı" onChange={e=>setNote(e.target.value)}/></label>
  <div className="flex gap-2"><button className={decision==='counterfeit'?danger:button} disabled={busy||!decision}>{busy?'Kaydediliyor…':'Kararı kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
function ClearForm({busy,onSubmit,onCancel}) {
 const [note,setNote]=useState('');
 return <form onSubmit={e=>{e.preventDefault();onSubmit(note.trim());}} className="mt-2 grid w-72 gap-2">
  <label><span className="mb-1 block text-xs">Neden sevk edilebilir</span><textarea className="field" rows={2} required maxLength={2000} value={note} placeholder="ör. Bu malzemeden yapılan parçalar ayrıldı" onChange={e=>setNote(e.target.value)}/></label>
  <div className="flex gap-2"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Engeli kaldır'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
function NotifyForm({item,busy,onSubmit,onCancel}) {
 const suggest=kind=>kind==='supplier'?item.supplier_name??'':kind==='customer'?item.work_orders[0]?.customer.name??'':'';
 const [kind,setKind]=useState('customer'),[name,setName]=useState(()=>suggest('customer')),[on,setOn]=useState(today),[note,setNote]=useState('');
 return <form onSubmit={e=>{e.preventDefault();onSubmit({party_kind:kind,party_name:name.trim(),notified_on:on,note:note.trim()||null});}} className="mt-3 grid max-w-3xl gap-3 rounded-xl border border-stone-200 p-4 text-sm sm:grid-cols-3">
  <label><span className="mb-1 block font-medium">Kime</span><select className="field" value={kind} onChange={e=>{setKind(e.target.value);setName(suggest(e.target.value));}}>
   {Object.entries(PARTIES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label><span className="mb-1 block font-medium">Firma / kişi</span><input className="field" required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
  <label><span className="mb-1 block font-medium">Gün</span><input className="field" type="date" required max={today()} value={on} onChange={e=>setOn(e.target.value)}/></label>
  <label className="sm:col-span-3"><span className="mb-1 block font-medium">Not (isteğe bağlı)</span><input className="field" maxLength={1000} value={note} placeholder="ör. E-posta ile, Ayşe Hanım" onChange={e=>setNote(e.target.value)}/></label>
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality — "Şüpheli malzeme" ekranı (K-128). Liste, yeni kayıt (aday arama), ayrıntı: etkilenen iş emirleri / sevkiyatlar, karar, sevk engelini kaldırma, bildirim.
 * Düğmeler izne göre görünür; asıl denetim backend'de (quality.suspect-material.*).
 */
