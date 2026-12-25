import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
export const SCRAP_STATUS={segregated:'Hurdaya ayrıldı',quarantined:'Hurda alanında',destroyed:'İmha edildi'};
const STATUS_CLASS={segregated:'bg-amber-100 text-amber-900',quarantined:'bg-sky-100 text-sky-900',destroyed:'bg-emerald-100 text-emerald-900'};
const FILTERS={open:'İmha bekleyenler',segregated:'Hurdaya ayrıldı',quarantined:'Hurda alanında',destroyed:'İmha edildi',all:'Tümü'};
const SOURCES={nonconformance:'Uygunsuzluk raporu',stock:'Stok partisi'};
export const METHODS={cut:'Kesildi',crushed:'Ezildi',painted:'Boyandı / işaretlendi',other:'Diğer'};
const COST_SOURCES={purchase_price:'satın alma fiyatı',work_order_material:'iş emrinin malzeme maliyeti',manual:'elle girildi'};
const MATERIALS={aluminum:'Alüminyum',steel:'Çelik',stainless:'Paslanmaz',titanium:'Titanyum',copper_brass:'Bakır / pirinç',other:'Diğer'};
const FORMS={chips:'Talaş',pieces:'Parça',mixed:'Karışık'};
const CURRENCIES=['TRY','USD','EUR'];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const num=(value,digits=4)=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:digits});
const money=costs=>{const e=Object.entries(costs??{});return e.length?e.map(([c,v])=>`${num(v,2)} ${c}`).join(' + '):'—';};
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.scrap.'+code);
const monthName=m=>new Date(m+'-01T00:00:00').toLocaleDateString('tr-TR',{month:'short',year:'numeric'});
const Status=({status})=><span className={'rounded px-2 py-0.5 text-xs font-semibold '+STATUS_CLASS[status]}>{SCRAP_STATUS[status]}</span>;
// Seçenekler (hurda nedenleri, etkin personel).
function useOptions(onSessionExpired,setError) {
 const [options,setOptions]=useState({reasons:[],staff:[]});
 useEffect(()=>{api('/quality/scrap/options').then(setOptions).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// seçenekler
 return options;
}
const StaffSelect=({staff,value,onChange})=><select className="field" required value={value} onChange={e=>onChange(e.target.value)}>
 <option value="">Seçin</option>{staff.map(s=><option key={s.id} value={s.id}>{s.full_name}{s.job_title?' · '+s.job_title:''}</option>)}</select>;

// Kalite → Hurda (K-125): kayıtlar (hurdaya ayrıldı → hurda alanında → imha edildi), hurda satışları ve aylık rapor.
export default function ScrapPage({user,initialId=null,onSessionExpired}) {
 const [tab,setTab]=useState('records');
 const tabs=[['records','Hurda kayıtları'],['sales','Hurda satışları'],['report','Hurda raporu']];
 return <div className="space-y-4">
  <nav className="flex flex-wrap gap-2" aria-label="Hurda bölümleri">{tabs.map(([k,l])=><button key={k} type="button" aria-pressed={tab===k}
   className={'rounded-lg px-3 py-1.5 text-sm '+(tab===k?'bg-teal-800 text-white':'border border-stone-300 bg-white hover:bg-stone-50')} onClick={()=>setTab(k)}>{l}</button>)}</nav>
  {tab==='records'&&<Records user={user} initialId={initialId} onSessionExpired={onSessionExpired}/>}
  {tab==='sales'&&<Sales user={user} onSessionExpired={onSessionExpired}/>}
  {tab==='report'&&<Report onSessionExpired={onSessionExpired}/>}
 </div>;
}

function Records({user,initialId=null,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'open',source:''}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [open,setOpen]=useState(initialId),[creating,setCreating]=useState(false);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/scrap'+query({...current,offset}));if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(false)}>← Hurda listesi</button>
  <h2 className="mt-4 font-semibold">Stoktan hurdaya ayır</h2>
  <StockScrapForm onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}} onCancel={()=>setCreating(false)}/></section>;
 return <section aria-labelledby="scrap-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="scrap-title" className="font-semibold">Hurda kayıtları</h2>
    <p className="mt-2 text-sm text-slate-500">Uygunsuzluk raporunda "hurda" kararı verilince ya da yeniden işlemde kurtarılamayan adet için kayıt kendiliğinden açılır. Depodaki malzeme
     buradan hurdaya ayrılır ve stoktan düşer. Hurda parça önce hurda alanına alınır, sonra kullanılamaz hâle getirilir (AS9100 8.7.1); imha edilmeyen kayıt açık kalır.</p></div>
   {can(user,'manage')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Stoktan hurdaya ayır</button>}
  </div>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-5">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, UYG, iş emri, parça, GKK, stok kodu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Kaynak</span><select className="field" value={filters.source} disabled={busy} onChange={e=>setFilters({...filters,source:e.target.value})}>
    <option value="">Hepsi</option>{Object.entries(SOURCES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan hurda kaydı yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara</th><th className="py-2 pr-3">Kaynak</th>
    <th className="py-2 pr-3">Parça / malzeme</th><th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">Neden</th><th className="py-2 pr-3">Tutar</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(r=><tr key={r.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(r.id)}>{r.number}</button>
     <span className="block text-xs text-slate-500">{time(r.created_at)}</span></td>
    <td className="py-2 pr-3">{r.nonconformance?<><span className="font-mono">{r.nonconformance.number}</span><span className="block text-xs text-slate-500">{r.nonconformance.work_order.number}</span></>
     :<><span className="font-mono">{r.lot.gkk_number}</span><span className="block text-xs text-slate-500">stok partisi</span></>}</td>
    <td className="py-2 pr-3">{r.nonconformance?<>{r.nonconformance.part_no}<span className="block text-xs text-slate-500">{r.nonconformance.part_name}</span></>
     :<>{r.lot.item_code}<span className="block text-xs text-slate-500">{r.lot.item_name}</span></>}</td>
    <td className="py-2 pr-3">{num(r.quantity)}</td>
    <td className="py-2 pr-3">{r.reason?.name??'—'}</td>
    <td className="py-2 pr-3">{r.cost?`${num(r.cost.total,2)} ${r.cost.currency}`:<span className="text-xs text-slate-400">bilinmiyor</span>}</td>
    <td className="py-2"><Status status={r.status}/></td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Stok partisinden hurda: parti arama, adet, neden, açıklama. Stoktan düşer.
function StockScrapForm({onDone,onCancel,onSessionExpired}) {
 const [q,setQ]=useState(''),[lots,setLots]=useState(null),[lot,setLot]=useState(null),[form,setForm]=useState({quantity:'',reason_id:'',description:''});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const options=useOptions(onSessionExpired,setError);
 const keys=useRef(commandKeys());
 async function search(event) {
  event.preventDefault();setError('');
  try {setLots((await api('/quality/scrap/lots'+query({q:q.trim()}))).items);}catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={lot_id:lot.id,quantity:form.quantity.trim().replace(',','.'),reason_id:form.reason_id||null,description:form.description.trim()};
  try {const item=(await api('/quality/scrap',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)})).item;keys.current.reset();onDone(item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <div className="mt-4 space-y-4">
  {!lot&&<form onSubmit={search} className="flex flex-wrap items-end gap-2 rounded-xl border border-stone-200 p-4">
   <label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">Parti ara (GKK, lot no, stok kodu / adı)</span>
    <input className="field" value={q} maxLength={100} onChange={e=>setQ(e.target.value)}/></label>
   <button className={ghost}>Ara</button>
   {lots&&<div className="w-full">{lots.length?<ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">{lots.map(l=><li key={l.id}>
    <button type="button" className="flex w-full flex-wrap justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-stone-50" onClick={()=>setLot(l)}>
     <span><span className="font-mono">{l.gkk_number}</span> · lot {l.lot_no} · {l.item_code} {l.item_name}</span><span className="text-slate-500">bakiye {num(l.balance)}</span></button></li>)}</ul>
    :<p className="text-sm text-slate-500">Bakiyesi olan parti bulunamadı.</p>}</div>}
  </form>}
  {lot&&<form onSubmit={submit} className="grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
   <p className="text-sm sm:col-span-3"><span className="font-mono">{lot.gkk_number}</span> · lot {lot.lot_no} · {lot.item_code} {lot.item_name} · bakiye {num(lot.balance)}
    <button type="button" className="ml-3 text-xs underline" onClick={()=>setLot(null)}>Başka parti</button></p>
   <label className="text-sm"><span className="mb-1 block font-medium">Hurda adet</span><input className="field" required inputMode="decimal" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></label>
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Neden (isteğe bağlı)</span><select className="field" value={form.reason_id} onChange={e=>setForm({...form,reason_id:e.target.value})}>
    <option value="">Seçilmedi</option>{options.reasons.map(r=><option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}</select></label>
   <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Açıklama</span><textarea className="field" rows={2} required maxLength={2000} value={form.description}
    placeholder="ör. Forklift çarptı, 3 boy çubuk eğildi" onChange={e=>setForm({...form,description:e.target.value})}/></label>
   <p className="text-xs text-amber-800 sm:col-span-3">Kaydedince bu adet stoktan düşer.</p>
   {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
   <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||!form.quantity.trim()||!form.description.trim()}>{busy?'Kaydediliyor…':'Hurdaya ayır'}</button>
    <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
  </form>}
  {!lot&&error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </div>;
}

function Detail({id,user,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[costOpen,setCostOpen]=useState(false);
 const keys=useRef(commandKeys());
 const options=useOptions(onSessionExpired,setError);
 async function load() {
  setError('');
  try {setItem((await api('/quality/scrap/'+encodeURIComponent(id))).item);}catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// kayıt değişince
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   await api(`/quality/scrap/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})});
   keys.current.reset();await load();setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}return false;}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← Hurda listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const manage=can(user,'manage');
 return <section aria-labelledby="scrap-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← Hurda listesi</button>
  <h2 id="scrap-detail-title" className="mt-4 flex flex-wrap items-center gap-3 font-semibold"><span className="font-mono">{item.number}</span> <Status status={item.status}/></h2>
  <p className="mt-1 text-sm text-slate-500">{SOURCES[item.source]} · açan {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  <dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-4">
   {item.nonconformance?<>
    <div><dt className="text-xs text-slate-500">Uygunsuzluk raporu</dt><dd className="font-mono">{item.nonconformance.number}</dd></div>
    <div><dt className="text-xs text-slate-500">İş emri / adım</dt><dd>{item.nonconformance.work_order.number} · adım {item.nonconformance.step_no}</dd></div>
    <div><dt className="text-xs text-slate-500">Parça</dt><dd>{item.nonconformance.part_no}{item.nonconformance.part_name?' · '+item.nonconformance.part_name:''}</dd></div>
    <div><dt className="text-xs text-slate-500">Tezgâh</dt><dd>{item.nonconformance.machine?`${item.nonconformance.machine.code} · ${item.nonconformance.machine.name}`:'—'}</dd></div></>
   :<>
    <div><dt className="text-xs text-slate-500">Parti</dt><dd><span className="font-mono">{item.lot.gkk_number}</span> · lot {item.lot.lot_no}</dd></div>
    <div className="sm:col-span-3"><dt className="text-xs text-slate-500">Malzeme</dt><dd>{item.lot.item_code} · {item.lot.item_name}</dd></div></>}
   <div><dt className="text-xs text-slate-500">Adet</dt><dd>{num(item.quantity)}</dd></div>
   <div><dt className="text-xs text-slate-500">Neden</dt><dd>{item.reason?`${item.reason.code} · ${item.reason.name}`:'—'}</dd></div>
   <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Maliyet</dt><dd>{item.cost?<>{num(item.cost.unit_cost)} {item.cost.currency} / adet → <b>{num(item.cost.total,2)} {item.cost.currency}</b>
    <span className="block text-xs text-slate-500">{COST_SOURCES[item.cost.source]}</span></>:'bilinmiyor'}
    {manage&&!costOpen&&<button type="button" className="ml-2 text-xs underline" onClick={()=>setCostOpen(true)}>{item.cost?'Düzelt':'Maliyet gir'}</button>}</dd></div>
   {item.description&&<div className="sm:col-span-4"><dt className="text-xs text-slate-500">Açıklama</dt><dd className="whitespace-pre-line">{item.description}</dd></div>}
  </dl>
  {costOpen&&<CostForm item={item} busy={busy} onCancel={()=>setCostOpen(false)} onSave={async body=>{if(await run('set-cost',{version:item.version,...body},'Maliyet kaydedildi.'))setCostOpen(false);}}/>}
  {/* Adımlar. */}
  <ol className="mt-6 space-y-3 text-sm">
   <li className="rounded-xl border border-stone-200 p-4"><p className="font-medium">1. Hurdaya ayrıldı</p><p className="text-slate-500">{time(item.created_at)} · {item.created_by??'—'}</p></li>
   <li className="rounded-xl border border-stone-200 p-4"><p className="font-medium">2. Hurda alanına alındı</p>
    {item.quarantine?<p className="text-slate-500">{item.quarantine.location} · {item.quarantine.staff} · {time(item.quarantine.at)} (kaydeden {item.quarantine.by})</p>
     :item.status==='segregated'&&manage?<QuarantineForm staff={options.staff} busy={busy} onSave={body=>run('quarantine',{version:item.version,...body},'Hurda alanına alındı.')}/>
     :<p className="text-slate-400">Bekliyor.</p>}</li>
   <li className="rounded-xl border border-stone-200 p-4"><p className="font-medium">3. İmha edildi (kullanılamaz hâle getirildi)</p>
    {item.destruction?<p className="text-slate-500">{day(item.destruction.on)} · {METHODS[item.destruction.method]}{item.destruction.note?' · '+item.destruction.note:''} · {item.destruction.staff}
     (kaydeden {item.destruction.by}, {time(item.destruction.at)})</p>
     :item.status==='quarantined'&&manage?<DestroyForm staff={options.staff} busy={busy} onSave={body=>run('destroy',{version:item.version,...body},'İmha kaydedildi.')}/>
     :<p className="text-slate-400">{item.status==='segregated'?'Önce hurda alanına alınmalı.':'Bekliyor.'}</p>}</li>
  </ol>
 </section>;
}
function QuarantineForm({staff,busy,onSave}) {
 const [location,setLocation]=useState(''),[staffId,setStaffId]=useState('');
 return <form className="mt-2 grid gap-2 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();onSave({location:location.trim(),staff_id:staffId});}}>
  <label className="text-sm"><span className="mb-1 block">Hurda alanı</span><input className="field" required maxLength={200} value={location} placeholder="ör. Hurda kafesi (kırmızı)" onChange={e=>setLocation(e.target.value)}/></label>
  <label className="text-sm"><span className="mb-1 block">Koyan kişi</span><StaffSelect staff={staff} value={staffId} onChange={setStaffId}/></label>
  <div className="flex items-end"><button className={ghost} disabled={busy||!location.trim()||!staffId}>Hurda alanına alındı</button></div>
 </form>;
}
function DestroyForm({staff,busy,onSave}) {
 const [form,setForm]=useState({destroyed_on:today(),method:'cut',note:'',staff_id:''});
 return <form className="mt-2 grid gap-2 sm:grid-cols-4" onSubmit={e=>{e.preventDefault();onSave({...form,note:form.note.trim()||null});}}>
  <label className="text-sm"><span className="mb-1 block">İmha günü</span><input type="date" className="field" required max={today()} value={form.destroyed_on} onChange={e=>setForm({...form,destroyed_on:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block">Yöntem</span><select className="field" value={form.method} onChange={e=>setForm({...form,method:e.target.value})}>
   {Object.entries(METHODS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block">Yapan kişi</span><StaffSelect staff={staff} value={form.staff_id} onChange={v=>setForm({...form,staff_id:v})}/></label>
  <label className="text-sm"><span className="mb-1 block">Not{form.method==='other'?'':' (isteğe bağlı)'}</span><input className="field" maxLength={1000} required={form.method==='other'} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
  <div className="sm:col-span-4"><button className={danger} disabled={busy||!form.staff_id||(form.method==='other'&&!form.note.trim())}>İmha edildi olarak kaydet</button></div>
 </form>;
}
function CostForm({item,busy,onSave,onCancel}) {
 const [unitCost,setUnitCost]=useState(item.cost?.unit_cost??''),[currency,setCurrency]=useState(item.cost?.currency??'TRY');
 return <form className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-stone-200 p-3" onSubmit={e=>{e.preventDefault();onSave({unit_cost:String(unitCost).trim().replace(',','.'),currency});}}>
  <label className="text-sm"><span className="mb-1 block font-medium">Birim maliyet (adet başı)</span><input className="field" required inputMode="decimal" value={unitCost} onChange={e=>setUnitCost(e.target.value)}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Para birimi</span><select className="field" value={currency} onChange={e=>setCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label>
  <button className={ghost} disabled={busy||!String(unitCost).trim()}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button>
 </form>;
}

function Sales({user,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'recorded'}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [creating,setCreating]=useState(false),[cancelling,setCancelling]=useState(null),[reason,setReason]=useState('');
 const keys=useRef(commandKeys());
 const pendingFilters=filtersPending(page,filters);
 async function load(current=filters,offset=0) {
  setBusy(true);setError('');
  try {setPage({...(await api('/quality/scrap/sales'+query({...current,offset}))),applied:current});}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 async function cancel(sale) {
  setBusy(true);setError('');setNotice('');
  const body={version:sale.version,reason:reason.trim()};
  try {await api(`/quality/scrap/sales/${encodeURIComponent(sale.id)}/actions/cancel`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id:sale.id,body})});keys.current.reset();
   setCancelling(null);setReason('');setNotice(`${sale.number} iptal edildi.`);await load();}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <section aria-labelledby="sales-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="sales-title" className="font-semibold">Hurda satışları</h2>
    <p className="mt-2 text-sm text-slate-500">Talaş ve hurda parçanın hurdacıya kilo ile satışı. Kayıt silinmez; yanlış girilen satış gerekçeyle iptal edilir.</p></div>
   {can(user,'sales')&&!creating&&<button type="button" className={button} onClick={()=>setCreating(true)}>Satış kaydet</button>}
  </div>
  {creating&&<SaleForm onSessionExpired={onSessionExpired} onCancel={()=>setCreating(false)} onDone={async sale=>{setCreating(false);setNotice(`${sale.number} kaydedildi.`);await load();}}/>}
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, alıcı, belge no)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    <option value="recorded">Geçerli</option><option value="cancelled">İptal</option><option value="all">Tümü</option></select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-6 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Satış kaydı yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara / gün</th><th className="py-2 pr-3">Alıcı</th>
    <th className="py-2 pr-3">Metal / biçim</th><th className="py-2 pr-3">Kilo</th><th className="py-2 pr-3">Tutar</th><th className="py-2 pr-3">Belge</th><th className="py-2"></th></tr></thead>
   <tbody>{page.items.map(s=><tr key={s.id} className={'border-b border-stone-100 align-top '+(s.status==='cancelled'?'text-slate-400 line-through':'')}>
    <td className="py-2 pr-3"><span className="font-mono">{s.number}</span><span className="block text-xs">{day(s.sold_on)}</span></td>
    <td className="py-2 pr-3">{s.buyer}</td><td className="py-2 pr-3">{MATERIALS[s.material]} · {FORMS[s.form]}</td><td className="py-2 pr-3">{num(s.weight_kg,3)} kg</td>
    <td className="py-2 pr-3">{s.amount?`${num(s.amount.value,2)} ${s.amount.currency}`:'—'}</td><td className="py-2 pr-3">{s.document_no??'—'}</td>
    <td className="py-2 no-underline">{s.cancelled?<span className="text-xs">İptal: {s.cancelled.reason}</span>:can(user,'sales')&&(cancelling===s.id
     ?<span className="flex flex-wrap gap-1"><input className="field" placeholder="İptal gerekçesi" maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
      <button type="button" className={danger} disabled={busy||!reason.trim()} onClick={()=>cancel(s)}>İptal et</button><button type="button" className={ghost} onClick={()=>setCancelling(null)}>Vazgeç</button></span>
     :<button type="button" className="text-xs text-red-700 underline" onClick={()=>{setCancelling(s.id);setReason('');}}>İptal</button>)}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}
function SaleForm({onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState({sold_on:today(),buyer:'',material:'aluminum',form:'chips',weight_kg:'',amount:'',currency:'TRY',document_no:'',note:''});
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 const set=patch=>setForm(f=>({...f,...patch}));
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const amount=form.amount.trim().replace(',','.');
  const body={sold_on:form.sold_on,buyer:form.buyer.trim(),material:form.material,form:form.form,weight_kg:form.weight_kg.trim().replace(',','.'),amount:amount||null,currency:amount?form.currency:null,
   document_no:form.document_no.trim()||null,note:form.note.trim()||null};
  try {const item=(await api('/quality/scrap/sales',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)})).item;keys.current.reset();onDone(item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <label className="text-sm"><span className="mb-1 block font-medium">Satış günü</span><input type="date" className="field" required max={today()} value={form.sold_on} onChange={e=>set({sold_on:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Alıcı (hurdacı)</span><input className="field" required maxLength={200} value={form.buyer} onChange={e=>set({buyer:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Metal</span><select className="field" value={form.material} onChange={e=>set({material:e.target.value})}>
   {Object.entries(MATERIALS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Biçim</span><select className="field" value={form.form} onChange={e=>set({form:e.target.value})}>
   {Object.entries(FORMS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Kilo</span><input className="field" required inputMode="decimal" value={form.weight_kg} onChange={e=>set({weight_kg:e.target.value})}/></label>
  <div className="flex gap-2"><label className="flex-1 text-sm"><span className="mb-1 block font-medium">Tutar (isteğe bağlı)</span><input className="field" inputMode="decimal" value={form.amount} onChange={e=>set({amount:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">&nbsp;</span><select className="field" value={form.currency} onChange={e=>set({currency:e.target.value})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
  <label className="text-sm"><span className="mb-1 block font-medium">İrsaliye / fatura no</span><input className="field" maxLength={50} value={form.document_no} onChange={e=>set({document_no:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Not</span><input className="field" maxLength={1000} value={form.note} onChange={e=>set({note:e.target.value})}/></label>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy||!form.buyer.trim()||!form.weight_kg.trim()}>{busy?'Kaydediliyor…':'Kaydet'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

function Report({onSessionExpired}) {
 const [range,setRange]=useState({from:'',to:''}),[report,setReport]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(current=range) {
  setBusy(true);setError('');
  try {setReport((await api('/quality/scrap/report'+query(current))).report);}catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme (son 12 ay)
 const row=(label,g,key)=><tr key={key} className="border-b border-stone-100"><td className="py-1.5 pr-3">{label}</td><td className="py-1.5 pr-3 text-right">{g.count}</td>
  <td className="py-1.5 pr-3 text-right">{num(g.quantity)}</td><td className="py-1.5 pr-3 text-right">{money(g.costs)}</td>
  <td className="py-1.5 text-right text-xs text-slate-500">{g.unknown_cost||''}</td></tr>;
 const table=(title,rows,first='')=><div className="overflow-x-auto"><h3 className="mb-2 text-sm font-semibold">{title}</h3><table className="w-full min-w-[520px] text-sm">
  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-1.5 pr-3 text-left">{first}</th><th className="py-1.5 pr-3 text-right">Kayıt</th>
   <th className="py-1.5 pr-3 text-right">Adet</th><th className="py-1.5 pr-3 text-right">Tutar</th><th className="py-1.5 text-right">Maliyeti bilinmeyen</th></tr></thead><tbody>{rows}</tbody></table></div>;
 const maxQuantity=report?Math.max(1,...report.by_month.map(m=>Number(m.quantity))):1;
 return <section aria-labelledby="report-title" className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
  <div><h2 id="report-title" className="font-semibold">Hurda raporu</h2>
   <p className="mt-2 text-sm text-slate-500">Hurda kaydının açıldığı aya göre. Tutar = adet × birim maliyet; para birimleri ayrı toplanır. Maliyeti bilinmeyen kayıtlar tutara girmez, ayrıca sayılır.</p></div>
  <form onSubmit={e=>{e.preventDefault();load(range);}} className="flex flex-wrap items-end gap-3">
   <label className="text-sm"><span className="mb-1 block font-medium">Başlangıç ayı</span><input type="month" className="field" value={range.from} onChange={e=>setRange({...range,from:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Bitiş ayı</span><input type="month" className="field" value={range.to} onChange={e=>setRange({...range,to:e.target.value})}/></label>
   <button className={button} disabled={busy}>Göster</button><span className="text-xs text-slate-500">Boş bırakılırsa son 12 ay (en çok 36 ay).</span>
  </form>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {report&&<>
   <div className="grid gap-3 sm:grid-cols-4">{[['Hurda kaydı',report.total.count],['Hurda adet',num(report.total.quantity)],['Hurda tutarı',money(report.total.costs)],
     ['Satılan hurda',`${num(report.sales.total.weight_kg,3)} kg`]].map(([l,v])=><div key={l} className="rounded-xl border border-stone-200 p-3"><p className="text-lg font-semibold">{v}</p><p className="text-xs text-slate-500">{l}</p></div>)}</div>
   <div><h3 className="mb-2 text-sm font-semibold">Aylara göre hurda adedi</h3>
    <div className="flex h-40 items-end gap-1" role="img" aria-label="Aylara göre hurda adedi">{report.by_month.map(m=><div key={m.month} className="flex flex-1 flex-col items-center justify-end gap-1">
     <span className="text-[10px] text-slate-500">{Number(m.quantity)?num(m.quantity,1):''}</span>
     <div className="w-full rounded-t bg-red-700/70" style={{height:`${Number(m.quantity)/maxQuantity*100}%`}} title={`${monthName(m.month)}: ${num(m.quantity)} adet, ${money(m.costs)}`}/>
     <span className="text-[10px] text-slate-500">{monthName(m.month)}</span></div>)}</div></div>
   {table('Aylar',report.by_month.map(m=>row(monthName(m.month),m,m.month)),'Ay')}
   <div className="grid gap-6 lg:grid-cols-2">
    {table('Kaynak',report.by_source.map(s=>row(SOURCES[s.source],s,s.source)),'Kaynak')}
    {table('Neden',report.by_reason.map((r,i)=>row(r.reason?.name??'Neden girilmemiş',r,i)),'Neden')}
    {table('Tezgâh (uygunsuzluk raporları)',report.by_machine.map((r,i)=>row(r.machine?.code??'Tezgâh bilinmiyor',r,i)),'Tezgâh')}
    {table('Parça / malzeme (en çok 20)',report.by_part.map((r,i)=>row(<>{r.code}<span className="block text-xs text-slate-500">{r.kind==='part'?'parça':'stok kalemi'}{r.name?' · '+r.name:''}</span></>,r,i)),'Parça / malzeme')}
   </div>
   <div className="grid gap-6 lg:grid-cols-2">
    <div><h3 className="mb-2 text-sm font-semibold">Hurda satışı: aylar</h3><table className="w-full text-sm"><tbody>{report.sales.by_month.filter(m=>m.count).map(m=>
     <tr key={m.month} className="border-b border-stone-100"><td className="py-1.5">{monthName(m.month)}</td><td className="py-1.5 text-right">{num(m.weight_kg,3)} kg</td><td className="py-1.5 text-right">{money(m.amounts)}</td></tr>)}
     {!report.sales.by_month.some(m=>m.count)&&<tr><td className="py-1.5 text-slate-400">Satış yok.</td></tr>}</tbody></table></div>
    <div><h3 className="mb-2 text-sm font-semibold">Hurda satışı: metal</h3><table className="w-full text-sm"><tbody>{report.sales.by_material.map(m=>
     <tr key={m.material} className="border-b border-stone-100"><td className="py-1.5">{MATERIALS[m.material]}</td><td className="py-1.5 text-right">{num(m.weight_kg,3)} kg</td><td className="py-1.5 text-right">{money(m.amounts)}</td></tr>)}
     {!report.sales.by_material.length&&<tr><td className="py-1.5 text-slate-400">Satış yok.</td></tr>}</tbody></table></div>
   </div>
  </>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Hurda" ekranı (K-125). Üç sekme: hurda kayıtları (liste, stoktan hurdaya ayırma, ayrıntı: kaynak, maliyet,
 * hurda alanına alma ve imha adımları, elle maliyet), hurda satışları (kayıt, gerekçeli iptal) ve hurda raporu (aylar, kaynak, neden, tezgâh, parça; satışlar).
 * Komutlar kısa yanıt döner, ekran ayrıntıyı yeniden okur. Düğmeler izne göre görünür; asıl denetim backend'de.
 */
