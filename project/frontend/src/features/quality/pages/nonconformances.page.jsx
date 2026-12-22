import {useListState} from '../../../app/router.jsx';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useRef, useEffect, useState } from 'react';
// Backend'e istek atan ortak yardımcı.
import { api } from '../../../lib/api.js';
// Firma logosu (rapor başlığı).
import logo from '../../../assets/admasol-logo.png';
// DÖF açma formu ve durum adları (K-094).
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const STATUS={open:'Karar bekliyor',rework:'Yeniden işlemde',closed:'Kapandı'};
const FILTERS={open:'Açık',closed:'Kapanan',all:'Tümü'};
const SOURCES={first_piece:'İlk parça kontrolü',production:'Üretim',inspection:'Kontrol',incoming:'Giriş kontrolü (GKK)'};
const DISPOSITIONS={scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan (sapma)',return:'İade'};
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const num=value=>value===null||value===undefined?'':String(Number(value)).replace('.',',');
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
// Uygunsuzluklar sekmesi: liste ve UYG raporu (yazdırılabilir). Karar ve kapanış atölye ekranında kalite personelinin PIN'iyle yapılır.
// onOpenCapa(id): DÖF ekranında o DÖF'ü açar.
export default function NonconformancesPage({openId,selectId,user,onSessionExpired,onOpenCapa}) {
 const [filters,setFilters,initialOffset,rememberList]=useListState({q:'',status:'open'}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[report,setReport]=useState(null);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/nonconformances'+query({...current,offset}));if(ticket!==pageTicket.current)return;rememberList({...response,applied:current});setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!openId)load(page?.applied??filters,page?.offset??initialOffset);},[openId]);// ilk yükleme
 const open=selectId;
 useEffect(()=>{
  if(!openId)return;
  let active=true;
  setError('');
  api('/quality/nonconformances/'+encodeURIComponent(openId)).then(data=>{
   if(active)setReport(data.item);
  }).catch(e=>{if(active){if(e.status===401)onSessionExpired();else setError(e.message);}});
  return ()=>{active=false;};
 },[openId]);
 if(openId&&String(report?.id)!==openId)return <div role="status">{error||'Rapor yükleniyor…'} <button onClick={()=>selectId(null)}>Listeye dön</button></div>;
 if(openId&&report) return <Report item={report} canCreateCapa={user.permissions.includes('quality.corrective-actions.create')} canReadCapa={user.permissions.includes('quality.corrective-actions.read')}
  onOpenCapa={onOpenCapa} onSessionExpired={onSessionExpired} onClose={()=>{setReport(null);selectId(null);}}/>;
 return <section aria-labelledby="nc-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="nc-title" className="font-semibold">Uygunsuzluklar</h2>
  <p className="mt-2 text-sm text-slate-500">Atölyede hatalı adet girildiğinde veya ilk parça reddedildiğinde açılan UYG raporları. Etkilenen adet karar verilene kadar bloke kalır;
   karar (hurda, yeniden işlem, olduğu gibi kullan, iade) Atölye → Kalite kutusundan kalite personelinin PIN'iyle verilir.</p>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (UYG no, iş emri, parça, kafile, müşteri kodu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan rapor yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">UYG no</th><th className="py-2 pr-3">İş emri / adım</th>
    <th className="py-2 pr-3">Parça</th><th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">Açıklama</th><th className="py-2 pr-3">Durum / karar</th><th className="py-2 pr-3">DÖF</th><th className="py-2">Tespit</th></tr></thead>
   <tbody>{page.items.map(n=><tr key={n.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>open(n.id)}>{n.number}</button></td>
    <td className="py-2 pr-3"><span className="font-mono">{n.work_order.number}</span><span className="block text-xs text-slate-500">{n.operation.step_no}. {n.operation.name} · {SOURCES[n.source]}</span></td>
    <td className="py-2 pr-3"><span className="font-mono">{n.work_order.part_no}</span><span className="block text-xs text-slate-500">kafile {n.work_order.lot_no??'—'} · {n.work_order.customer_code}</span></td>
    <td className="py-2 pr-3">{qty(n.quantity)}{Number(n.recovered_quantity)>0&&<span className="block text-xs text-teal-800">sağlama dönen {qty(n.recovered_quantity)}</span>}</td>
    <td className="max-w-72 py-2 pr-3">{n.description}</td>
    <td className="py-2 pr-3">{STATUS[n.status]}{n.disposition&&<span className="block text-xs">{DISPOSITIONS[n.disposition]}</span>}</td>
    <td className="py-2 pr-3 text-xs">{n.corrective_action?<span className="font-mono">{n.corrective_action.number}<span className="block font-sans text-slate-500">{CAPA_STATUS[n.corrective_action.status]}</span></span>:'—'}</td>
    <td className="py-2 text-xs">{n.detected_by.name}<span className="block text-slate-500">{time(n.detected_at)}</span></td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}
const cell='border border-stone-500 px-2 py-1.5 align-top';
const head='border border-stone-500 bg-sky-50 px-2 py-1.5 text-left text-[9px] font-bold uppercase';
// UYG raporu çıktısı (tarayıcının yazdır / PDF'i ile).
// DÖF: raporun DÖF'ü varsa açılır, yoksa (izin varsa) buradan açılır.
function Report({item,onClose,canCreateCapa,canReadCapa,onOpenCapa,onSessionExpired}) {
 const n=item, row=(label,value)=><tr><th className={head+' w-1/3'}>{label}</th><td className={cell}>{value||'—'}</td></tr>;
 const [opening,setOpening]=useState(false), capa=n.corrective_action;
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap justify-end gap-2">
   {capa&&canReadCapa&&<button type="button" className={ghost+' bg-white'} onClick={()=>onOpenCapa(capa.id)}>DÖF: <span className="font-mono">{capa.number}</span> ({CAPA_STATUS[capa.status]})</button>}
   {!capa&&canCreateCapa&&!opening&&<button type="button" className={ghost+' bg-white'} onClick={()=>setOpening(true)}>DÖF aç</button>}
   <button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  {opening&&<OpenCapaForm nonconformance={n} onSessionExpired={onSessionExpired} onCancel={()=>setOpening(false)} onCreated={created=>onOpenCapa(created.id)}/>}
  <article className="mx-auto max-w-[210mm] bg-white p-[10mm] text-[11px] text-black shadow print:shadow-none">
   <table className="w-full border-collapse"><tbody><tr>
    <td className="w-1/4 border border-stone-600 p-2 text-center"><img src={logo} alt="Firma logosu" className="mx-auto h-[12mm] w-auto object-contain"/></td>
    <td className="border border-stone-600 p-2 text-center text-base font-bold">UYGUNSUZLUK RAPORU</td>
    <td className="w-1/4 border border-stone-600 p-2 text-center font-mono text-sm font-bold">{n.number}</td></tr></tbody></table>
   <table className="mt-4 w-full border-collapse"><tbody>
    {row('İş emri no',n.work_order.number)}{row('Müşteri',n.work_order.customer_code)}{row('Parça no / rev.',[n.work_order.part_no,n.work_order.drawing_revision].filter(Boolean).join(' rev. '))}
    {row('Parça tanımı',n.work_order.part_name)}{row('Kafile no / iş emri adedi',`${n.work_order.lot_no??'—'} / ${qty(n.work_order.quantity)}`)}
    {row('İşlem',`${n.operation.step_no}. ${n.operation.name}`)}{row('Kaynak',`${SOURCES[n.source]}${n.setup_no?` · ayar ${n.setup_no}`:''}${n.machine_code?` · ${n.machine_code}`:''}${n.entry_no?` · kayıt #${n.entry_no}`:''}`)}
    {row('Uygunsuz adet',qty(n.quantity))}{row('Tespit eden / tarih',`${n.detected_by.name} (${n.detected_by.job_title}) · ${time(n.detected_at)}`)}
   </tbody></table>
   <p className={head+' mt-4'}>Uygunsuzluğun tanımı</p><p className={cell+' min-h-[20mm] whitespace-pre-line'}>{n.description}</p>
   {n.measurements?.length>0&&<><p className={head+' mt-4'}>Ölçüm kayıtları</p>
    <table className="w-full border-collapse"><thead><tr>{['Parça','Balon','Tanım','Nominal','Alt','Üst','Ölçülen','Sonuç','Ölçen'].map(h=><th key={h} className={head}>{h}</th>)}</tr></thead>
     <tbody>{n.measurements.map((m,i)=><tr key={i} className={m.result==='fail'?'font-bold':''}><td className={cell}>{m.piece_no}</td><td className={cell}>{m.balloon_no}</td><td className={cell}>{m.description??''}</td>
      <td className={cell}>{num(m.nominal)}</td><td className={cell}>{num(m.lower_limit)}</td><td className={cell}>{num(m.upper_limit)}</td>
      <td className={cell}>{m.value!==null?num(m.value):(m.attribute_ok?'Uygun':'Uygun değil')}</td><td className={cell}>{m.result==='fail'?'Tolerans dışı':'Uygun'}</td><td className={cell}>{m.measured_by}</td></tr>)}</tbody></table></>}
   <p className={head+' mt-4'}>Kalite kararı</p>
   <table className="w-full border-collapse"><tbody>
    {row('Karar',n.disposition?DISPOSITIONS[n.disposition]:STATUS[n.status])}{row('Müşteri sapma onay no',n.customer_deviation_no)}{row('Karar notu',n.disposition_note)}
    {row('Karar veren / tarih',n.disposition_by?`${n.disposition_by} · ${time(n.disposition_at)}`:'')}{row('Sağlama dönen adet',qty(n.recovered_quantity))}
    {row('Kapanış',n.closed_at?`${n.closed_by??''} · ${time(n.closed_at)}${n.close_note?' · '+n.close_note:''}`:'Açık')}{row('DÖF',capa?`${capa.number} (${CAPA_STATUS[capa.status]})`:'')}</tbody></table>
   <table className="mt-6 w-full border-collapse"><tbody><tr className="h-[16mm]">{['Tespit eden imza','Kalite imza','Üretim imza'].map(l=><td key={l} className={cell+' w-1/3 text-[9px] font-bold'}>{l}</td>)}</tr></tbody></table>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Uygunsuzluklar" ekranı (Adım 11, K-049). Liste (durum, arama) ve UYG raporu çıktısı: iş emri, parça,
 * kafile, işlem, kaynak (ilk parça / üretim / kontrol), adet, tanım, ölçüm kayıtları (tolerans dışı kalın), kalite kararı ve kapanış.
 * Fiyat yoktur. Karar verme bu ekranda değil, atölye ekranında PIN'le yapılır. Yetki: quality.nonconformances.read (backend denetler).
 */
