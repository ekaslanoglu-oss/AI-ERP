import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Satın alma talebi istekleri.
import { listPurchaseRequests,purchaseRequestAction } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const STATUS={open:['Sipariş bekliyor','bg-amber-400/15 text-amber-300'],ordered:['Sipariş verildi','bg-sky-400/15 text-sky-300'],received:['Teslim alındı','bg-emerald-400/15 text-emerald-300'],
 cancelled:['İptal','bg-slate-400/15 text-slate-300']};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Satın alma talepleri bölümü (K-087, K-110): "Satın alma siparişleri" ekranının üstünde. Depoda yetmeyen malzeme talepleri; işaretlenen talepler
// "Seçilenlerle sipariş oluştur" ile satın alma siparişi formuna kalem olarak gelir (fiyat isteğe bağlı). Eski fiyatsız "Siparişe çevir" kısa yolu ekrandan kaldırıldı;
// o yolla sipariş verilmiş talepler listede görünür ve mal kabulü sürer.
export default function PurchaseRequestsPanel({user,onSessionExpired,onCreateOrder,onRequestQuote=null,refresh=0}) {
 const can=code=>user.permissions.includes(code), approve=can('purchasing.requests.approve');
 // İşaretleme: sipariş oluşturma veya teklif isteme (K-112) için.
 const canOrder=(can('purchasing.orders.create')&&Boolean(onCreateOrder))||Boolean(onRequestQuote);
 const [status,setStatus]=useState('open'),[items,setItems]=useState(null),[picked,setPicked]=useState([]),[cancel,setCancel]=useState(null);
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
   if(ticket===listSequence.current){setItems(result.items);setPicked(p=>p.filter(id=>result.items.some(r=>r.id===id&&orderable(r))));}
  }catch(e){if(ticket===listSequence.current)fail(e);}
  finally{if(ticket===listSequence.current)setBusy(false);}
 }
 useEffect(()=>{load();},[refresh]);// ilk yükleme ve sipariş kaydından sonra
 // Siparişe eklenebilir: açık ve henüz bir satın alma siparişi kalemine bağlı değil.
 const orderable=r=>r.status==='open'&&!r.purchase_order;
 const toggle=id=>setPicked(picked.includes(id)?picked.filter(x=>x!==id):[...picked,id]);
 const selectable=(items??[]).filter(orderable);
 async function doCancel(r) {
  setBusy(true);setError('');setNotice('');
  const body={version:r.version,reason:cancel.reason.trim()};
  try {await purchaseRequestAction(r.id,'cancel',body,keys.current.keyFor({id:r.id,body}));keys.current.reset();setCancel(null);setNotice('Talep iptal edildi.');await load();}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 const waiting=(items??[]).filter(orderable).length;
 const open=waiting,late=(items??[]).filter(r=>r.overdue||r.order?.late).length;
 return <div className="mt-6 rounded-2xl border border-stone-200 p-4">
  <div className="flex flex-wrap items-end justify-between gap-3">
   <div><h3 className="font-semibold">Satın alma talepleri {status==='open'&&waiting>0&&<span className="ml-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-300">{waiting}</span>}</h3>
    <p className="mt-1 max-w-3xl text-xs text-slate-500">Depoda yetmeyen malzeme için açılan talepler (çıkış isteğinde stok yetmezse kendiliğinden, ya da depodan "Satın almaya aktar"). Talepleri işaretleyip
     "Seçilenlerle teklif iste" (birden çok tedarikçiden fiyat) ya da "Seçilenlerle sipariş oluştur" deyin; fiyat bilinmiyorsa boş bırakılır, sonradan girilir. Mal kabulde sipariş kalemi seçilince talep kapanır.</p></div>
   <div className="flex items-end gap-2"><Field label="Göster"><select className="field !py-2" value={status} disabled={busy} onChange={e=>{setStatus(e.target.value);setPicked([]);load(e.target.value);}}>
    <option value="open">Sipariş bekleyen</option><option value="active">Bekleyen ve siparişte</option><option value="received">Teslim alınan</option><option value="cancelled">İptal</option><option value="all">Tümü</option></select></Field>
    {onRequestQuote&&<button type="button" className={ghost} disabled={busy||!picked.length}
     onClick={()=>onRequestQuote((items??[]).filter(r=>picked.includes(r.id)))}>Seçilenlerle teklif iste{picked.length?` (${picked.length})`:''}</button>}
    {can('purchasing.orders.create')&&onCreateOrder&&<button type="button" className={button} disabled={busy||!picked.length}
     onClick={()=>onCreateOrder((items??[]).filter(r=>picked.includes(r.id)))}>Seçilenlerle sipariş oluştur{picked.length?` (${picked.length})`:''}</button>}</div>
  </div>
  {error&&<p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-3 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
    <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
   {[['Listelenen talep',items?.length??'…'],['Sipariş bekleyen',items?open:'…',open?'text-amber-400':''],['Geciken',items?late:'…',late?'text-orange-400':'']].map(([label,value,tone])=>
    <div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className={'font-display mt-1 text-2xl font-semibold '+(tone??'')}>{value}</p></div>)}
  </div>
  {!items?<p className="mt-4 text-sm text-slate-500">Yükleniyor…</p>:!items.length?<p role="status" className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-4 text-center text-sm text-slate-500">
   {status==='open'?'Sipariş bekleyen talep yok.':'Talep yok.'}</p>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[960px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
    <th className="w-8 py-2 pr-2">{canOrder&&selectable.length>0&&<input type="checkbox" aria-label="Tümünü seç" checked={selectable.every(r=>picked.includes(r.id))}
     onChange={e=>setPicked(e.target.checked?selectable.map(r=>r.id):[])}/>}</th>
    <th className="py-2 pr-3">Talep</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">İhtiyaç</th><th className="py-2 pr-3">Sipariş</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{items.map(r=>{const [label,tone]=STATUS[r.status];return <tr key={r.id} className={'border-b border-stone-100 align-top'+(picked.includes(r.id)?' bg-teal-50':'')}>
    <td className="py-2.5 pr-2">{canOrder&&orderable(r)&&<input type="checkbox" aria-label={r.number+' seç'} checked={picked.includes(r.id)} onChange={()=>toggle(r.id)}/>}</td>
    <td className="py-2.5 pr-3"><span className="font-mono font-semibold">{r.number}</span><span className="block text-xs text-slate-500">{r.source==='auto'?'Otomatik':'Depodan aktarıldı'} · {time(r.created_at)}</span>
     {r.work_order&&<span className="block font-mono text-xs text-teal-800">{r.work_order.number}</span>}</td>
    <td className="py-2.5 pr-3"><span className="font-mono font-semibold">{r.item.code}</span><span className="block text-xs text-slate-500">{[r.item.name,r.item.material_grade,r.item.dimensions].filter(Boolean).join(' · ')}</span></td>
    <td className="py-2.5 pr-3 font-semibold">{qty(r.quantity)}{Number(r.received_quantity)>0&&<span className="block text-xs font-normal text-slate-500">{qty(r.received_quantity)} geldi</span>}</td>
    <td className="py-2.5 pr-3">{day(r.needed_by)}{r.overdue&&<span className="block text-xs text-orange-400">Gecikti</span>}</td>
    <td className="py-2.5 pr-3">{r.purchase_order?<span className="font-mono">{r.purchase_order.number}</span>:r.order?<>{r.order.supplier.code} · {r.order.supplier.name}
     <span className="block text-xs text-slate-500">{[r.order.order_no&&'Sipariş '+r.order.order_no,'Verildi '+day(r.order.ordered_on),r.order.expected_on&&'Teslim '+day(r.order.expected_on)].filter(Boolean).join(' · ')}</span>
     {r.order.late&&<span className="block text-xs text-orange-400">Teslim gecikti</span>}</>:'—'}</td>
    <td className="py-2.5">{cancel?.id===r.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();doCancel(r);}}>
      <Field label="İptal gerekçesi"><input className="field !w-56 !py-2" required maxLength={1000} value={cancel.reason} onChange={e=>setCancel({...cancel,reason:e.target.value})}/></Field>
      <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setCancel(null)}>Vazgeç</button></form>
     :<div className="flex flex-wrap items-center gap-2"><Chip tone={tone}>{label}</Chip>
      {approve&&['open','ordered'].includes(r.status)&&!r.purchase_order&&Number(r.received_quantity)===0&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setCancel({id:r.id,reason:''})}>İptal</button>}
      {r.cancel_reason&&<span className="w-full text-xs text-slate-500">{r.cancel_reason}</span>}</div>}</td></tr>;})}</tbody></table></div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — satın alma talepleri bölümü (K-087, K-110). "Satın alma siparişleri" ekranının içinde durur (ayrı menü yok):
 * talepler listelenir, işaretlenenler sipariş formuna kalem olarak aktarılır, gerekçeli iptal. Düğmeler izne göre; asıl yetki backend'dedir.
 */
