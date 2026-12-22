// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const danger='rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const TARGETS={stock_lot:'Depodaki malzeme lotu',wip_lot:'Yarı mamul depo',shipping:'Sevk edilecek parçalar'};
const STATUS={active:['Kilitli','bg-red-50 text-red-800'],released:['Serbest bırakıldı','bg-teal-50 text-teal-800'],rejected:['Red','bg-orange-50 text-orange-800']};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR');
const can=(user,code)=>user.permissions.includes(code);
const target=h=>h.lot?`${h.lot.gkk_number}${h.lot.lot_no?' · lot '+h.lot.lot_no:''} · ${h.lot.item_code} ${h.lot.item_name}`
 :h.wip_lot?`${h.wip_lot.gkk_number} · ${h.work_order.number} · ${h.work_order.part_no}`:h.work_order?`${h.work_order.number} · ${h.work_order.part_no}`:'—';

// Kalite → Kalite blokajları (K-121): lot, yarı mamul ya da sevk edilecek parçaları kalite karar verene kadar kilitler.
export default function HoldsPage({user,onSessionExpired}) {
 const [status,setStatus]=useState('active'),[items,setItems]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[mode,setMode]=useState(null);
 async function load(next=status) {
  setError('');
  try {setItems((await api('/quality/holds?status='+next)).items);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load(status);},[status]);// filtre değişince
 const done=async text=>{setMode(null);setNotice(text);await load();};
 return <section aria-labelledby="holds-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="holds-title" className="font-semibold">Kalite blokajları</h2>
    <p className="mt-2 text-sm text-slate-500">Kilitli lot depodan çıkmaz ve ayrılmaz; kilitli yarı mamul üretime verilmez; sevk edilecek parçalarda kilitli adet sevk edilemez.
     Kalite "serbest" ya da "red" kararı verince kilit kalkar. Red: lot reddedilir; parçada hatalı adet için uygunsuzluk raporu açılır, kalan serbest kalır.</p></div>
   {can(user,'quality.holds.create')&&<button type="button" className={button} onClick={()=>setMode({name:'create'})}>Yeni blokaj</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {mode?.name==='create'&&<CreateForm onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)} onDone={number=>done(`${number} kilitlendi.`)}/>}
  <label className="mt-4 inline-block text-sm"><span className="mr-2">Durum</span><select className="field inline-block w-auto" value={status} onChange={e=>setStatus(e.target.value)}>
   <option value="active">Kilitli</option><option value="released">Serbest bırakılan</option><option value="rejected">Red</option><option value="all">Tümü</option></select></label>
  {items&&!items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Kayıt yok.</p>}
  {items&&items.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">No</th><th className="py-2 pr-3">Ne kilitli</th>
    <th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">Neden</th><th className="py-2 pr-3">Kilitleyen</th><th className="py-2 pr-3">Durum / karar</th><th className="py-2"></th></tr></thead>
   <tbody>{items.map(h=><tr key={h.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3 font-mono font-semibold">{h.number}</td>
    <td className="py-2 pr-3">{TARGETS[h.target_type]}<span className="block text-xs text-slate-500">{target(h)}</span></td>
    <td className="py-2 pr-3">{h.target_type==='stock_lot'?'Lotun tamamı':qty(h.quantity)}</td>
    <td className="py-2 pr-3 whitespace-pre-line">{h.reason}</td>
    <td className="py-2 pr-3">{h.created_by}<span className="block text-xs text-slate-500">{time(h.created_at)}</span></td>
    <td className="py-2 pr-3"><span className={'rounded px-2 py-0.5 text-xs font-semibold '+STATUS[h.status][1]}>{STATUS[h.status][0]}</span>
     {h.decided_at&&<span className="block text-xs text-slate-600">{h.decided_by} · {time(h.decided_at)}<br/>{h.decision_note}
      {h.rejected_quantity&&<> · hatalı {qty(h.rejected_quantity)}</>}{h.nonconformance&&<> · <span className="font-mono">{h.nonconformance.number}</span></>}</span>}</td>
    <td className="py-2">{h.status==='active'&&can(user,'quality.holds.release')&&(mode?.id===h.id
     ?<DecideForm hold={h} onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)}
       onDone={(decision,report)=>done(decision==='released'?`${h.number} serbest bırakıldı.`:`${h.number} reddedildi${report?`; ${report} açıldı`:''}.`)}/>
     :<button type="button" className={ghost} onClick={()=>setMode({name:'decide',id:h.id})}>Karar ver</button>)}</td></tr>)}</tbody></table></div>}
 </section>;
}

// Yeni blokaj: tür → aday arama → (sevkte adet) → neden.
function CreateForm({onDone,onCancel,onSessionExpired}) {
 const [type,setType]=useState('stock_lot'),[q,setQ]=useState(''),[options,setOptions]=useState(null),[picked,setPicked]=useState(null),[quantity,setQuantity]=useState(''),[reason,setReason]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 useEffect(()=>{
  let live=true;
  const timer=setTimeout(async()=>{
   try {const data=await api(`/quality/holds/options?target_type=${type}${q.trim()?'&q='+encodeURIComponent(q.trim()):''}`);if(live) setOptions(data.items);}
   catch(e){if(e.status===401)onSessionExpired();else if(live) setError(e.message);}
  },250);
  return ()=>{live=false;clearTimeout(timer);};
 },[type,q]);// arama
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={target_type:type,target_id:picked.id,...(type==='shipping'?{quantity:quantity.trim()}:{}),reason:reason.trim()};
  try {const result=await api('/quality/holds',{method:'POST',body,idempotencyKey:keys.current.keyFor(body)});keys.current.reset();onDone(result.number);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
  <label className="text-sm"><span className="mb-1 block font-medium">Ne kilitlenecek</span><select className="field" value={type} onChange={e=>{setType(e.target.value);setPicked(null);setOptions(null);}}>
   {Object.entries(TARGETS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara ({type==='stock_lot'?'GKK no, lot no, stok kodu':type==='wip_lot'?'GKK no, iş emri, parça no':'iş emri, parça no'})</span>
   <input className="field" value={q} onChange={e=>setQ(e.target.value)}/></label>
  <div className="sm:col-span-3">{options===null?<p className="text-sm text-slate-500">Yükleniyor…</p>:!options.length?<p className="text-sm text-slate-500">Kilitlenebilecek kayıt yok.</p>
   :<ul className="max-h-56 overflow-y-auto rounded-lg border border-stone-200">{options.map(o=><li key={o.id}><label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-stone-50">
    <input type="radio" name="target" checked={picked?.id===o.id} onChange={()=>{setPicked(o);if(type==='shipping') setQuantity(o.quantity);}}/>
    <span>{o.label}</span><span className="ml-auto text-xs text-slate-500">{type==='shipping'?'sevk edilebilir ':type==='wip_lot'?'rafta ':'stok '}{qty(o.quantity)}{o.unit?' '+o.unit:''}</span></label></li>)}</ul>}</div>
  {type==='shipping'&&<label className="text-sm"><span className="mb-1 block font-medium">Kilitlenecek adet</span>
   <input className="field" inputMode="numeric" required value={quantity} onChange={e=>setQuantity(e.target.value.replace(/\D/g,''))}/></label>}
  {type!=='shipping'&&<p className="self-end text-sm text-slate-600">{type==='stock_lot'?'Lotun tamamı kilitlenir.':'Raftaki kalanın tamamı kilitlenir.'}</p>}
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Neden</span>
   <textarea className="field" rows={2} required maxLength={2000} value={reason} placeholder="ör. Sertifikada sıcaklık değeri hatalı" onChange={e=>setReason(e.target.value)}/></label>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={danger} disabled={busy||!picked}>{busy?'Kilitleniyor…':'Kilitle'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

// Karar: serbest / red (yarı mamul ve sevkte hatalı adet).
function DecideForm({hold,onDone,onCancel,onSessionExpired}) {
 const [decision,setDecision]=useState('released'),[note,setNote]=useState(''),[rejected,setRejected]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys()), parts=hold.target_type!=='stock_lot';
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={version:hold.version,decision,note:note.trim(),...(decision==='rejected'&&parts?{rejected_quantity:rejected.trim()}:{})};
  try {const result=await api(`/quality/holds/${encodeURIComponent(hold.id)}/actions/decide`,{method:'POST',body,idempotencyKey:keys.current.keyFor(body)});keys.current.reset();
   onDone(decision,result.nonconformance_number);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="grid w-72 gap-2 rounded-lg border border-stone-200 p-3 text-sm">
  <label className="flex items-center gap-2"><input type="radio" checked={decision==='released'} onChange={()=>setDecision('released')}/>Serbest (kullanılabilir)</label>
  <label className="flex items-center gap-2"><input type="radio" checked={decision==='rejected'} onChange={()=>setDecision('rejected')}/>
   {parts?'Red: hatalı adet için uygunsuzluk raporu açılır':'Red: lot reddedilir'}</label>
  {decision==='rejected'&&parts&&<label><span className="mb-1 block">Hatalı adet (en çok {qty(hold.quantity)})</span>
   <input className="field" inputMode="numeric" required value={rejected} onChange={e=>setRejected(e.target.value.replace(/\D/g,''))}/></label>}
  <label><span className="mb-1 block">Karar notu</span><textarea className="field" rows={2} required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
  {error&&<p role="alert" className="text-red-800">{error}</p>}
  <div className="flex gap-2"><button className={decision==='rejected'?danger:button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality — "Kalite blokajları" ekranı (K-121). Liste (durum filtresi), yeni blokaj (aday arama /quality/holds/options), karar (serbest / red).
 * Düğmeler izne göre görünür; asıl denetim backend'de (quality.holds.*). Lot durumu Depo ekranında "Kalite blokajı", yarı mamulde rozet olarak görünür.
 */
