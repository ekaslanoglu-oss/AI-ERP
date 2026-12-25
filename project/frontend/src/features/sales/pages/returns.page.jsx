// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Müşteri iadesi istekleri (K-115).
import { listReturns,getReturn,createReturn,returnAction,returnableShipments } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const decimal=value=>String(value??'').trim().replace(',','.');
const STATUS={registered:['Kayıtlı','bg-sky-100 text-sky-800'],received:['Teslim alındı · kalite kararı','bg-amber-100 text-amber-800'],closed:['Kapandı','bg-emerald-100 text-emerald-800'],cancelled:['İptal','bg-stone-200 text-stone-600']};
const DISPOSITION={scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan',return:'İade'};
const NC_STATUS={open:'Karar bekliyor',rework:'Yeniden işlemde',closed:'Kapandı'};
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const Chip=({status})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+STATUS[status][1]}>{STATUS[status][0]}</span>;
// Müşteri iadeleri: sevk edilmiş sevkiyattan kayıt, giriş kalitede teslim alma (UYG açılır), UYG kararından sonra kapatma.
export default function ReturnsPage({user,initialId=null,onSessionExpired,onOpenNonconformances}) {
 const can=code=>user.permissions.includes(code), create=can('sales.returns.create'), receive=can('sales.returns.receive');
 const [status,setStatus]=useState('open'),[q,setQ]=useState(''),[items,setItems]=useState(null),[item,setItem]=useState(null),[form,setForm]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 async function load(value=status) {
  setBusy(true);setError('');
  try{setItems((await listReturns({status:value,q,limit:100})).items);}catch(e){fail(e);}finally{setBusy(false);}
 }
 useEffect(()=>{load();if(initialId)open(initialId);},[]);// ilk yükleme; aramadan gelinirse kayıt açılır
 const open=id=>getReturn(id).then(d=>{setItem(d.item);setForm(null);setError('');}).catch(fail);
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try{const data=await work();keys.current.reset();setNotice(message);setForm(null);if(data?.id)setItem((await getReturn(data.id)).item);await load();return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 const act=(action,body,message)=>run(()=>returnAction(item.id,action,body,keys.current.keyFor({id:item.id,action,body})),message);
 return <section aria-labelledby="returns-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="returns-title" className="font-semibold">Müşteri iadeleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Müşteriden dönen parça sevkiyata bağlı kaydedilir. Giriş kalite teslim alınca uygunsuzluk raporu (UYG) açılır ve
     sipariş satırı yeniden açılır. Kalite kararı Uygunsuzluklar ekranında verilir; kurtarılan adet yeniden sevk edilebilir. UYG kapanınca iade kapatılır.</p></div>
   {!item&&!form&&create&&<button type="button" className={button} onClick={()=>{setForm({name:'create',q:'',options:null,shipment:null,quantity:'',reason:'',customer_reference:''});setNotice('');}}>+ İade kaydı</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {form?.name==='create'&&<CreateForm form={form} setForm={setForm} busy={busy} fail={fail}
   onSubmit={body=>run(()=>createReturn(body,keys.current.keyFor(body)),'İade kaydedildi; parça gelince giriş kalitede teslim alın.')}/>}
  {item&&form?.name!=='create'?<Detail item={item} form={form} setForm={setForm} busy={busy} create={create} receive={receive} act={act}
   onBack={()=>{setItem(null);setNotice('');}} onOpenNonconformances={onOpenNonconformances}/>:!form&&<>
   <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load();}}>
    <Field label="Durum"><select className="field !py-2" value={status} onChange={e=>{setStatus(e.target.value);load(e.target.value);}}>
     <option value="open">Açık</option><option value="closed">Kapanan</option><option value="cancelled">İptal</option><option value="all">Hepsi</option></select></Field>
    <Field label="Ara (iade, sevkiyat, iş emri, parça, müşteri, RMA)" className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></Field>
    <button className={button} disabled={busy}>Ara</button></form>
   {!items&&<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>}
   {items&&!items.length&&<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Bu durumda iade yok.</p>}
   {items?.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">İade</th><th className="py-2.5 pr-3">Müşteri</th>
     <th className="py-2.5 pr-3">Parça / iş emri</th><th className="py-2.5 pr-3">Sevkiyat</th><th className="py-2.5 pr-3">Adet</th><th className="py-2.5 pr-3">UYG</th><th className="py-2.5">Durum</th></tr></thead>
    <tbody>{items.map(r=><tr key={r.id} onClick={()=>open(r.id)} className="cursor-pointer border-b border-stone-100 align-top hover:bg-stone-50">
     <td className="py-3 pr-3"><span className="font-mono font-semibold">{r.number}</span><span className="block text-xs text-slate-500">{time(r.created_at)}{r.customer_reference?' · '+r.customer_reference:''}</span></td>
     <td className="py-3 pr-3"><span className="font-mono">{r.customer.code}</span><span className="block text-xs text-slate-500">{r.customer.name}</span></td>
     <td className="py-3 pr-3"><span className="font-mono font-semibold">{r.line.part_no}</span><span className="block font-mono text-xs text-teal-800">{r.work_order.number}</span></td>
     <td className="py-3 pr-3 font-mono">{r.shipment.number}<span className="block text-xs text-slate-500">{day(r.shipment.shipped_on)}</span></td>
     <td className="py-3 pr-3">{qty(r.quantity)}</td>
     <td className="py-3 pr-3">{r.nonconformance?<><span className="font-mono">{r.nonconformance.number}</span><span className="block text-xs text-slate-500">{NC_STATUS[r.nonconformance.status]}</span></>:'—'}</td>
     <td className="py-3"><Chip status={r.status}/></td></tr>)}</tbody></table></div>}
  </>}
 </section>;
}
// Yeni iade: iade edilebilir sevkiyat ara → seç → adet, gerekçe, müşteri iade no.
function CreateForm({form,setForm,busy,fail,onSubmit}) {
 const search=()=>returnableShipments(form.q).then(d=>setForm(f=>({...f,options:d.items}))).catch(fail);
 useEffect(()=>{search();},[]);// ilk liste
 const s=form.shipment;
 return <div className="mt-6 space-y-4 rounded-2xl border-2 border-teal-700 p-4">
  <h3 className="font-semibold">Yeni iade kaydı</h3>
  {!s&&<><div className="flex flex-wrap items-end gap-3"><Field label="Sevkiyat ara (SVK, COC, iş emri, parça, müşteri, irsaliye)" className="min-w-[16rem] flex-1">
    <input className="field" maxLength={100} value={form.q} onChange={e=>setForm({...form,q:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search();}}}/></Field>
    <button type="button" className={ghost} onClick={search}>Ara</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
   {form.options&&!form.options.length&&<p className="text-sm text-slate-500">İade açılabilecek sevk edilmiş sevkiyat bulunamadı.</p>}
   {form.options?.length>0&&<ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">{form.options.map(o=><li key={o.id}>
    <button type="button" className="flex w-full flex-wrap items-baseline gap-x-4 px-3 py-2 text-left text-sm hover:bg-stone-50" onClick={()=>setForm({...form,shipment:o,quantity:String(o.returnable).replace('.',',')})}>
     <span className="font-mono font-semibold">{o.number}</span><span>{o.customer_code} · {o.part_no}</span><span className="font-mono text-xs text-teal-800">{o.work_order_number}</span>
     <span className="text-xs text-slate-500">{day(o.shipped_on)}{o.waybill_no?' · irs. '+o.waybill_no:''} · iade edilebilir {qty(o.returnable)} / {qty(o.quantity)}</span></button></li>)}</ul>}</>}
  {s&&<form className="space-y-4" onSubmit={e=>{e.preventDefault();
    onSubmit({shipment_id:s.id,quantity:decimal(form.quantity),reason:form.reason.trim(),customer_reference:form.customer_reference.trim()||null});}}>
   <p className="text-sm"><span className="font-mono font-semibold">{s.number}</span> · {s.customer_code} · {s.part_no} · <span className="font-mono">{s.work_order_number}</span>
    <button type="button" className="ml-3 text-xs text-teal-800 underline" onClick={()=>setForm({...form,shipment:null})}>Değiştir</button></p>
   <div className="grid gap-4 sm:grid-cols-3">
    <Field label={`İade adedi (en çok ${qty(s.returnable)})`}><input className="field" inputMode="decimal" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
    <Field label="Müşteri iade no (RMA)"><input className="field" maxLength={100} value={form.customer_reference} onChange={e=>setForm({...form,customer_reference:e.target.value})}/></Field>
    <Field label="İade gerekçesi (müşteri şikâyeti)" className="sm:col-span-3"><input className="field" required maxLength={1000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field></div>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
 </div>;
}
function Detail({item,form,setForm,busy,create,receive,act,onBack,onOpenNonconformances}) {
 const r=item, nc=r.nonconformance;
 const row=(title,value)=><div><dt className="text-xs text-slate-500">{title}</dt><dd className="mt-0.5">{value||'—'}</dd></div>;
 return <div className="mt-6 space-y-5">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Müşteri iadeleri</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{r.number}</span><Chip status={r.status}/></h3></div>
  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
   {row('Müşteri',r.customer.code+' · '+r.customer.name)}{row('Müşteri PO',r.order.customer_po)}{row('Müşteri iade no',r.customer_reference)}{row('İade adedi',qty(r.quantity))}
   {row('Parça',<><span className="font-mono">{r.line.part_no}</span>{r.line.drawing_revision?' rev. '+r.line.drawing_revision:''}{r.line.part_name?' · '+r.line.part_name:''}</>)}
   {row('İş emri',<span className="font-mono">{r.work_order.number}</span>)}{row('Kafile',r.line.lot_no)}
   {row('Sevkiyat',<><span className="font-mono">{r.shipment.number}</span>{r.shipment.coc_number?' · '+r.shipment.coc_number:''} · {day(r.shipment.shipped_on)}</>)}
   {row('Kaydeden',[r.created_by,time(r.created_at)].filter(Boolean).join(' · '))}
   {row('Teslim alan',r.received_at?[r.received_by,day(r.received_on)].filter(Boolean).join(' · '):null)}
   {row('Kapatan',r.closed_at?[r.closed_by,time(r.closed_at)].filter(Boolean).join(' · '):null)}
  </dl>
  {[['Gerekçe',r.reason],['Teslim notu',r.receive_note],['İptal gerekçesi',r.cancel_reason]].filter(([,v])=>v).map(([l,v])=><p key={l} className="rounded-lg bg-stone-50 p-3 text-sm"><span className="font-medium">{l}:</span> {v}</p>)}
  {nc&&<section className="rounded-xl border border-stone-200 p-4 text-sm">
   <h4 className="font-semibold">Uygunsuzluk raporu <span className="font-mono">{nc.number}</span></h4>
   <p className="mt-1">{NC_STATUS[nc.status]}{nc.disposition?' · '+DISPOSITION[nc.disposition]:''}{nc.status==='closed'?' · kurtarılan '+qty(nc.recovered_quantity)+' adet (yeniden sevk edilebilir)':''}</p>
   {nc.status!=='closed'&&<p className="mt-1 text-slate-500">Kararı kalite personeli Uygunsuzluklar ekranında (PIN ile) verir.
    {onOpenNonconformances&&<button type="button" className="ml-2 text-teal-800 underline" onClick={onOpenNonconformances}>Uygunsuzluklara git</button>}</p>}
  </section>}
  {!form&&<div className="flex flex-wrap gap-3">
   {receive&&r.status==='registered'&&<button type="button" className={button} disabled={busy} onClick={()=>setForm({name:'receive',received_on:today(),note:''})}>Teslim al (giriş kalite)</button>}
   {receive&&r.status==='received'&&<button type="button" className={button} disabled={busy||nc?.status!=='closed'} title={nc?.status!=='closed'?'Önce UYG kapanmalı':''}
    onClick={()=>act('close',{version:r.version},'İade kapatıldı.')}>İadeyi kapat</button>}
   {create&&r.status==='registered'&&<button type="button" className={ghost+' !border-red-300 text-red-700'} disabled={busy} onClick={()=>setForm({name:'cancel',reason:''})}>İptal</button>}
  </div>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    if(form.name==='receive') act('receive',{version:r.version,received_on:form.received_on,note:form.note.trim()||null},'İade teslim alındı; UYG açıldı, sipariş satırı yeniden açıldı.');
    else act('cancel',{version:r.version,reason:form.reason.trim()},'İade kaydı iptal edildi.');}}>
   {form.name==='receive'?<><h4 className="font-semibold">Teslim al</h4><div className="grid gap-4 sm:grid-cols-3">
    <Field label="Teslim tarihi"><input type="date" className="field" required min={r.shipment.shipped_on??undefined} max={today()} value={form.received_on} onChange={e=>setForm({...form,received_on:e.target.value})}/></Field>
    <Field label="Not" className="sm:col-span-2"><input className="field" maxLength={1000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></Field></div>
    <p className="text-sm text-slate-600">Teslim alan, hesabınıza bağlı kalite personelidir. {qty(r.quantity)} adet için UYG açılır; karar verilene kadar sevk edilemez.</p></>
   :<><h4 className="font-semibold">İade kaydını iptal et</h4><Field label="Gerekçe"><input className="field" required maxLength={1000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field></>}
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} disabled={busy} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
 </div>;
}
