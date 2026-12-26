// React kancaları.
import { CriticalPart } from '../../../shared/critical.jsx';
import SkipRequests from '../skip-requests.jsx';
import { useEffect, useRef, useState } from 'react';
// İş emri istekleri.
import { listWorkOrders,markWorkOrderUrgent } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// İzinler.
import { PRODUCTION_PERMISSIONS as P,can } from '../permissions.js';
// İş emri ayrıntısı (Adım 10).
import Operations from './operations.page.jsx';
import WorkOrderPlan from './work-order-plan.jsx';
// Eski iş emirlerindeki imalat yöntemi (K-069'dan önce kapakta seçilirdi; yeni iş emirlerinde boş).
const METHODS={purchase:'Hazır alım',in_house:'İmalat',subcontract:'Fason'};
// Seçenek adları.
const STATUS={planned:'Planlandı',released:'Üretimde',completed:'Tamamlandı',cancelled:'İptal'};
const FILTERS={open:'Açık',completed:'Tamamlanan',cancelled:'İptal edilen',all:'Tümü'};
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const day=value=>value?value.split('-').reverse().join('.'):'—';
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
// Termin yaklaşıyor mu? (gün sayısı sistem ayarından gelir; yalnız ekranda vurgu)
function dueStyle(value,status,soon) {
 if(!value||status!=='planned') return '';
 const days=(new Date(value+'T00:00:00')-new Date(new Date().toDateString()))/86400000;
 return days<0?'font-semibold text-red-700':days<=soon?'font-semibold text-amber-700':'';
}
// İş emirleri sekmesi: sipariş iş emri numarası grup başlığı, kalem iş emirleri altında sırayla.
export default function WorkOrdersPage({user,initialId=null,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'open',urgent:''}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[urgent,setUrgent]=useState(null);
 const keys=useRef(commandKeys());
 const [operations,setOperations]=useState(false);
 const changed=page&&JSON.stringify(page.applied)!==JSON.stringify(filters);
 const [open,setOpen]=useState(initialId);
 async function load(current=filters,offset=0) {
  setBusy(true);setError('');
  try {setPage({...await listWorkOrders({...current,offset}),applied:current});}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 async function mark(workOrder,value,note) {
  const body={version:workOrder.version,urgent:value,note:value?(note.trim()||null):null};
  setBusy(true);setError('');
  try {await markWorkOrderUrgent(workOrder.id,body,keys.current.keyFor({id:workOrder.id,body}));keys.current.reset();setUrgent(null);await load(page?.applied??filters,page?.offset??0);}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load(page?.applied??filters,page?.offset??0);}}
  finally{setBusy(false);}
 }
 const canMark=can(user,P.workOrdersMarkUrgent);
 if(open) return <WorkOrderPlan id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>{setOpen(null);load(page?.applied??filters,page?.offset??0);}}/>;
 return <section aria-labelledby="work-orders-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="work-orders-title" className="font-semibold">İş emirleri</h2>
  <p className="mt-2 text-sm text-slate-500">Her sipariş bir iş emri numarası (IE-yıl-sıra) alır; kalemleri bu numaranın altında -001, -002… olarak dizilir. Acil kalemi olan sipariş en üstte,
   sonra en yakın termin gelir. Üretimdeki iş emrinde sıradaki adım görünür; ayrıntıda üretim takibi ve FRM-10 çıktısı vardır.</p>
  <SkipRequests onOpen={setOpen} onSessionExpired={onSessionExpired}/>
  <button type="button" className={ghost+' mt-4'} aria-expanded={operations} onClick={()=>setOperations(v=>!v)}>{operations?'İş emirlerine dön':'Operasyonları listele'}</button>
  {operations?<Operations onOpen={setOpen} onSessionExpired={onSessionExpired}/>:<>
  {changed&&<p className="mt-3 text-sm">Filtreler değişti. Yeni sonuçlar için Listele düğmesine basın.</p>}
  <form onSubmit={event=>{event.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-5">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (iş emri no, PO, parça no, kafile, müşteri)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" checked={filters.urgent==='true'} disabled={busy} onChange={e=>setFilters({...filters,urgent:e.target.checked?'true':''})}/>Yalnız acil</label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan iş emri bulunamadı.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">İş emri</th><th className="py-2 pr-3">Parça</th><th className="py-2 pr-3">Adet</th>
    <th className="py-2 pr-3">Kafile no</th><th className="py-2 pr-3">Termin</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Dış proses</th><th className="py-2 pr-3">Durum</th><th className="py-2"><span className="sr-only">İşlemler</span></th></tr></thead>
   {page.items.map(group=><tbody key={group.order.id} className="border-b-2 border-stone-200">
    <tr className={group.has_urgent?'bg-red-50/60':'bg-stone-50'}><th colSpan={9} className="px-2 py-2 text-left font-normal">
     <span className="font-mono font-semibold">{group.order.work_order_number}</span> · {group.order.customer.code} {group.order.customer.name} · PO {group.order.customer_po??'bekleniyor'}
     {group.has_urgent&&<span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-800">ACİL</span>}
     {group.order.status==='cancelled'&&<span className="ml-2 text-xs text-slate-500">(sipariş iptal)</span>}</th></tr>
    {group.work_orders.map(wo=>{const cancelled=wo.status==='cancelled';return [<tr key={wo.id} className={'border-t border-stone-100 align-top '+(cancelled?'text-slate-400 line-through':'')}>
     <td className="py-2 pl-4 pr-3 font-mono"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(wo.id)}>{wo.number}</button>
      {wo.first_article_required&&<span className="ml-1 text-xs text-slate-500">(FAI)</span>}{wo.is_urgent&&!cancelled&&<span className="ml-1 rounded bg-red-50 px-1 text-xs text-red-700">acil</span>}
      {wo.urgent_note&&!cancelled&&<span className="block max-w-40 text-xs text-red-700">{wo.urgent_note}</span>}</td>
     <td className="py-2 pr-3"><span className="font-mono">{wo.part_no}</span><CriticalPart show={wo.part_critical}/>{wo.drawing_revision&&<span className="text-slate-500"> rev. {wo.drawing_revision}</span>}
      {wo.description&&<span className="block text-xs text-slate-500">{wo.description}</span>}
      {(wo.method||wo.routing_summary)&&<span className="block text-xs text-teal-800">{[METHODS[wo.method],wo.routing_summary].filter(Boolean).join(' · ')}</span>}</td>
     <td className="py-2 pr-3">{quantity(wo.quantity)}</td>
     <td className="py-2 pr-3">{wo.lot_no||<span className="text-amber-700">girilmedi</span>}</td>
     <td className={'py-2 pr-3 '+dueStyle(wo.due_date,wo.status,page.due_soon_days)}>{day(wo.due_date)}</td>
     <td className="py-2 pr-3">{[wo.material_grade,wo.material_standard,wo.material_size].filter(Boolean).join(' · ')||'—'}</td>
     <td className="py-2 pr-3 text-xs">{wo.processes.length?wo.processes.map(p=>`${p.name} (${p.stage==='pre'?'talaşlı imalat öncesi':'talaşlı imalat sonrası'})`).join(', '):'—'}</td>
     <td className={'py-2 pr-3 '+(wo.status==='released'?'font-medium text-teal-800':'')}>{STATUS[wo.status]}
      {wo.status==='completed'&&wo.completed_quantity!==null&&Number(wo.completed_quantity)<Number(wo.quantity)&&<span className="block text-xs font-medium text-red-700">eksik: {quantity(wo.completed_quantity)} / {quantity(wo.quantity)}</span>}
      {wo.status==='released'&&wo.current_step&&<span className="block text-xs font-normal text-slate-600">{wo.current_step.step_no}. {wo.current_step.name}{wo.current_step.status==='started'?' (devam)':''}</span>}</td>
     <td className="whitespace-nowrap py-2">{canMark&&!cancelled&&(wo.is_urgent
      ?<button type="button" className={ghost} disabled={busy} onClick={()=>mark(wo,false,'')}>Aciliyeti kaldır</button>
      :<button type="button" className={ghost} disabled={busy} onClick={()=>setUrgent({id:wo.id,note:''})}>Acil</button>)}</td>
    </tr>,
    urgent?.id===wo.id&&<tr key={wo.id+'-u'}><td colSpan={9} className="pb-3 pl-4">
     <form onSubmit={e=>{e.preventDefault();mark(wo,true,urgent.note);}} className="flex flex-wrap items-end gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3">
      <label className="text-sm"><span className="mb-1 block font-medium">Aciliyet notu (isteğe bağlı)</span><input className="field !w-72" value={urgent.note} maxLength={500} disabled={busy} onChange={e=>setUrgent({...urgent,note:e.target.value})}/></label>
      <button className={button} disabled={busy}>Acil işaretle</button><button type="button" className={ghost} disabled={busy} onClick={()=>setUrgent(null)}>Vazgeç</button></form></td></tr>];})}
   </tbody>)}
  </table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   <button className={ghost} disabled={busy||changed||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total} sipariş</span>
   <button className={ghost} disabled={busy||changed||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">İş emirleri getiriliyor…</p>}
  </>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — "İş emirleri" ekranı (Adım 09; ileride İŞ TAKİBİ panosunun temeli).
 * Siparişin iş emri numarası grup başlığıdır; kalemler altında numara sırasıyla dizilir, iptal edilen kalem üstü çizili görünür.
 * Gruplar acil olan önce, sonra en yakın termine göre sıralanır (sunucu). Fiyat gösterilmez. Acil işareti izne bağlıdır.
 */
