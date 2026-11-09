// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Parça kartı istekleri.
import { listParts,getPart,updatePart } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// İzinler.
import { PRODUCTION_PERMISSIONS as P,can } from '../permissions.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const day=value=>value?value.split('-').reverse().join('.'):'—';
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const LINE_STATUS={open:'Açık',completed:'Tamamlandı',cancelled:'İptal'};
// Parça ayrıntısı: ad ve malzeme önerisi düzenlenir, revizyonlar ve sipariş geçmişi görünür.
function PartDetail({id,user,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 async function load() {
  try {const part=(await getPart(id)).item;setItem(part);setForm({name:part.name??'',material_grade:part.material_grade??'',material_size:part.material_size??'',active:part.active});}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// id değişince yeniden yükle
 async function save(event) {
  event.preventDefault();
  const text=value=>value.trim()?value.trim():null;
  const body={version:item.version,name:text(form.name),material_grade:text(form.material_grade),material_size:text(form.material_size),active:form.active};
  setBusy(true);setError('');setNotice('');
  try {await updatePart(id,body,keys.current.keyFor(body));keys.current.reset();setNotice('Parça kartı kaydedildi.');await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 if(!item||!form) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'Parça getiriliyor…'}</p></section>;
 const disabled=busy||!can(user,P.partsUpdate);
 return <section className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Parçalar</button>
   <h2 className="mt-2 text-xl font-semibold font-mono">{item.part_no}{!item.active&&<span className="ml-3 rounded-full bg-stone-100 px-2.5 py-1 align-middle font-sans text-xs text-slate-500">Pasif</span>}</h2>
   <p className="mt-1 text-sm text-slate-500">{item.customer.code} · {item.customer.name} · Revizyonlar: {item.revisions.map(r=>r.revision??'(revizyonsuz)').join(', ')||'—'}</p></div>
  <form onSubmit={save} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <label className="text-sm lg:col-span-2"><span className="mb-1 block font-medium">Parça adı</span><input className="field" value={form.name} maxLength={500} disabled={disabled} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Malzeme cinsi (öneri)</span><input className="field" value={form.material_grade} maxLength={100} disabled={disabled} onChange={e=>setForm({...form,material_grade:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Malzeme ölçüsü (öneri)</span><input className="field" value={form.material_size} maxLength={100} disabled={disabled} onChange={e=>setForm({...form,material_size:e.target.value})}/></label>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} disabled={disabled} onChange={e=>setForm({...form,active:e.target.checked})}/>Etkin (pasif parça yeni siparişte onaylanamaz)</label>
   {!disabled&&<div className="lg:col-span-4"><button className={button} disabled={busy}>Kaydet</button></div>}
  </form>
  <p className="text-xs text-slate-500">Malzeme önerisi, sipariş onayında kalemde girilen değerle güncellenir ve sonraki siparişe öneri olarak gelir.</p>
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  <div><h3 className="text-sm font-semibold">Sipariş geçmişi</h3>
   {!item.orders.length?<p className="mt-2 text-sm text-slate-500">Henüz onaylı sipariş yok.</p>:<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">İş emri</th><th className="py-2 pr-3">PO</th><th className="py-2 pr-3">Rev.</th>
     <th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">Termin</th><th className="py-2 pr-3">Kafile no</th><th className="py-2">Durum</th></tr></thead>
    <tbody>{item.orders.map(o=><tr key={o.id} className={'border-b border-stone-100 '+(o.status==='cancelled'?'text-slate-400':'')}><td className="py-2 pr-3 font-mono">{o.work_order??'—'}</td><td className="py-2 pr-3">{o.customer_po}</td>
     <td className="py-2 pr-3">{o.drawing_revision??'—'}</td><td className="py-2 pr-3">{quantity(o.quantity)}</td><td className="py-2 pr-3">{day(o.due_date)}</td><td className="py-2 pr-3">{o.lot_no??'—'}</td><td className="py-2">{LINE_STATUS[o.status]}</td></tr>)}</tbody>
   </table></div>}</div>
 </section>;
}
// Parçalar sekmesi: arama ve liste. Parça kartı sipariş onayında otomatik açılır.
export default function PartsPage({user,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',active:'true'}),[page,setPage]=useState(null),[open,setOpen]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(current=filters,offset=0) {
  setBusy(true);setError('');
  try {setPage(await listParts({...current,offset}));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 if(open) return <PartDetail id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>{setOpen(null);load();}}/>;
 return <section aria-labelledby="parts-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="parts-title" className="font-semibold">Parçalar</h2>
  <p className="mt-2 text-sm text-slate-500">Parça kartı, parçanın ilk siparişi onaylanınca otomatik açılır (müşteri + parça no). Sonraki siparişlerde malzeme ve dış prosesler öneri olarak gelir.</p>
  <form onSubmit={event=>{event.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (parça no, ad, müşteri)</span><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.active} disabled={busy} onChange={e=>setFilters({...filters,active:e.target.value})}>
    <option value="true">Etkin</option><option value="false">Pasif</option><option value="">Tümü</option></select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan parça bulunamadı.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Parça no</th><th className="py-2 pr-4">Ad</th><th className="py-2 pr-4">Müşteri</th>
    <th className="py-2 pr-4">Revizyonlar</th><th className="py-2 pr-4">Malzeme</th><th className="py-2"><span className="sr-only">Aç</span></th></tr></thead>
   <tbody>{page.items.map(part=><tr key={part.id} className="border-b border-stone-100">
    <td className="py-3 pr-4 font-mono">{part.part_no}</td><td className="py-3 pr-4">{part.name??'—'}</td><td className="py-3 pr-4">{part.customer.code}</td>
    <td className="py-3 pr-4">{part.revisions.map(r=>r.revision??'—').join(', ')}</td><td className="py-3 pr-4">{[part.material_grade,part.material_size].filter(Boolean).join(' · ')||'—'}</td>
    <td className="py-3"><button type="button" onClick={()=>setOpen(part.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">Aç</button></td></tr>)}</tbody>
  </table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   <button className={ghost} disabled={busy||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Parçalar getiriliyor…</p>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — "Parçalar" ekranı (Adım 09, K-032). Liste, arama; ayrıntıda ad, malzeme önerisi,
 * etkinlik, revizyonlar ve fiyatsız sipariş geçmişi. Parça kartı elle oluşturulmaz; sipariş onayında açılır.
 */
