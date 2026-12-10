import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Satın alma talebi istekleri.
import { listPurchaseRequests,purchaseRequestAction,listSuppliers } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const text=value=>value.trim()||null;
const STATUS={open:['Açık (sipariş bekliyor)','bg-amber-400/15 text-amber-300'],ordered:['Sipariş verildi','bg-sky-400/15 text-sky-300'],received:['Teslim alındı','bg-emerald-400/15 text-emerald-300'],
 cancelled:['İptal','bg-slate-400/15 text-slate-300']};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Satın alma talepleri (K-087): depodaki eksik malzeme talepleri; onaylı tedarikçiyle siparişe çevrilir, mal kabulle kapanır.
export default function PurchaseRequestsPage({user,onSessionExpired}) {
 const can=code=>user.permissions.includes(code), approve=can('purchasing.requests.approve');
 const [status,setStatus]=useState('active'),[items,setItems]=useState(null),[suppliers,setSuppliers]=useState([]),[form,setForm]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const listSequence=useRef(0);
 useEffect(()=>()=>{listSequence.current++;},[]);
 async function load(value=status){
  const ticket=++listSequence.current;
  setBusy(true);setError('');setItems(null);
  try{
   const result=await allChoices(listPurchaseRequests,{status:value});
   if(ticket===listSequence.current)setItems(result.items);
  }catch(e){if(ticket===listSequence.current)fail(e);}
  finally{if(ticket===listSequence.current)setBusy(false);}
 }
 useEffect(()=>{load();if(approve) allChoices(listSuppliers,{usable:'true'}).then(d=>setSuppliers(d.items)).catch(fail);},[]);// ilk yükleme
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setNotice(message);setForm(null);await load();}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 const open=(items??[]).filter(r=>r.status==='open').length, late=(items??[]).filter(r=>r.overdue||r.order?.late).length;
 return <section aria-labelledby="pr-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="pr-title" className="font-semibold">Satın alma talepleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Depoda yetmeyen malzeme için açılan talepler. Çıkış isteği açılırken stok yetmiyorsa talep kendiliğinden gelir; depo sonradan "Satın almaya aktar"
     ile de gönderebilir. Talep "Satın alma siparişleri" ekranında fiyatlı bir siparişe kalem olarak eklenir veya buradan hızlıca onaylı tedarikçiyle siparişe çevrilir;
     mal kabulde talep (ya da sipariş kalemi) seçilince ve gelen adet karşılayınca kapanır.</p></div>
   <div className="flex items-end gap-2"><Field label="Göster"><select className="field" value={status} disabled={busy} onChange={e=>{setStatus(e.target.value);load(e.target.value);}}>
    <option value="active">Açık ve siparişte</option><option value="received">Teslim alınan</option><option value="cancelled">İptal</option><option value="all">Tümü</option></select></Field>
    <button type="button" className={ghost} disabled={busy} onClick={()=>load()}>Yenile</button></div>
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
   {[['Listelenen talep',items?.length??'…'],['Sipariş bekleyen',items?open:'…',open?'text-amber-400':''],['Geciken',items?late:'…',late?'text-orange-400':'']].map(([label,value,tone])=>
    <div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className={'font-display mt-1 text-2xl font-semibold '+(tone??'')}>{value}</p></div>)}
  </div>
  {!items?(busy?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:null):!items.length?<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Talep yok.</p>:
  <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[1080px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Talep</th><th className="py-2.5 pr-3">Malzeme</th><th className="py-2.5 pr-3">Adet</th>
    <th className="py-2.5 pr-3">İhtiyaç</th><th className="py-2.5 pr-3">Sipariş</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{items.map(r=>{const [label,tone]=STATUS[r.status];return <tr key={r.id} className="border-b border-stone-100 align-top">
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{r.number}</span><span className="block text-xs text-slate-500">{r.source==='auto'?'Otomatik':'Depodan aktarıldı'} · {time(r.created_at)}</span>
     {r.work_order&&<span className="block font-mono text-xs text-teal-800">{r.work_order.number}</span>}</td>
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{r.item.code}</span><span className="block text-xs text-slate-500">{[r.item.name,r.item.material_grade,r.item.dimensions].filter(Boolean).join(' · ')}</span></td>
    <td className="py-3 pr-3 font-semibold">{qty(r.quantity)}{Number(r.received_quantity)>0&&<span className="block text-xs font-normal text-slate-500">{qty(r.received_quantity)} geldi</span>}</td>
    <td className="py-3 pr-3">{day(r.needed_by)}{r.overdue&&<span className="block text-xs text-orange-400">Gecikti</span>}</td>
    <td className="py-3 pr-3">{r.order?<>{r.order.supplier.code} · {r.order.supplier.name}<span className="block text-xs text-slate-500">{[r.order.order_no&&'Sipariş '+r.order.order_no,'Verildi '+day(r.order.ordered_on),
     r.order.expected_on&&'Teslim '+day(r.order.expected_on)].filter(Boolean).join(' · ')}</span>{r.order.late&&<span className="block text-xs text-orange-400">Teslim gecikti</span>}</>:'—'}</td>
    <td className="py-3">{form?.id===r.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
      if(form.name==='order'){const body={version:r.version,supplier_id:form.supplier_id,order_no:text(form.order_no),ordered_on:form.ordered_on,expected_on:form.expected_on||null,notes:null};
       run(()=>purchaseRequestAction(r.id,'order',body,keys.current.keyFor({id:r.id,body})),'Talep siparişe çevrildi.');}
      else {const body={version:r.version,reason:form.reason.trim()};run(()=>purchaseRequestAction(r.id,'cancel',body,keys.current.keyFor({id:r.id,body})),'Talep iptal edildi.');}}}>
      {form.name==='order'?<><Field label="Tedarikçi"><select className="field !w-56 !py-2" required value={form.supplier_id} onChange={e=>setForm({...form,supplier_id:e.target.value})}><option value="">Seçin…</option>
        {suppliers.map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}</option>)}</select></Field>
       <Field label="Sipariş no"><input className="field !w-28 !py-2" maxLength={50} value={form.order_no} onChange={e=>setForm({...form,order_no:e.target.value})}/></Field>
       <Field label="Sipariş tarihi"><input type="date" className="field !py-2" required value={form.ordered_on} onChange={e=>setForm({...form,ordered_on:e.target.value})}/></Field>
       <Field label="Beklenen teslim"><input type="date" className="field !py-2" min={form.ordered_on} value={form.expected_on} onChange={e=>setForm({...form,expected_on:e.target.value})}/></Field></>
      :<Field label="İptal gerekçesi"><input className="field !w-56 !py-2" required maxLength={1000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field>}
      <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></form>
     :<div className="flex flex-wrap items-center gap-2"><Chip tone={tone}>{label}</Chip>
      {r.purchase_order&&<span className="text-xs text-slate-500">Satın alma siparişi <span className="font-mono">{r.purchase_order.number}</span></span>}
      {approve&&r.status==='open'&&!r.purchase_order&&<button type="button" className={ghost} onClick={()=>setForm({id:r.id,name:'order',supplier_id:'',order_no:'',ordered_on:today(),expected_on:''})}>Siparişe çevir</button>}
      {approve&&['open','ordered'].includes(r.status)&&!r.purchase_order&&Number(r.received_quantity)===0&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setForm({id:r.id,name:'cancel',reason:''})}>İptal</button>}
      {r.cancel_reason&&<span className="w-full text-xs text-slate-500">{r.cancel_reason}</span>}</div>}</td></tr>;})}</tbody></table></div>}
  {approve&&!suppliers.length&&<p className="mt-3 text-xs text-amber-800">Onaylı tedarikçi yok; siparişe çevirmek için Satın alma → Tedarikçiler'de onay durumunu belirleyin.</p>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — "Satın alma talepleri" ekranı (K-087). Depodaki eksik malzeme talepleri; onaylı tedarikçiyle siparişe çevirme
 * (sipariş no, beklenen teslim) ve iptal. Mal kabul Depo ekranında talep seçilerek yapılır. Düğmeler izne göre; asıl yetki backend'dedir.
 */
