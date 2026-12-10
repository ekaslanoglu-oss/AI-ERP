// React durum kancaları.
import { useEffect, useRef, useState } from 'react';
// Teslim istekleri.
import { listFailedDeliveries,getFailedDelivery,retryFailedDelivery } from '../api.js';
// Komut anahtarı üretici (aynı içerik tekrarında aynı anahtar).
import { commandKeys } from '../../../lib/api.js';
// Durum adları ve rozet renkleri.
const STATUSES={dead:['Başarısız','bg-red-50 text-red-800'],pending:['Bekliyor','bg-amber-50 text-amber-800'],processing:['İşleniyor','bg-sky-50 text-sky-800'],done:['Tamamlandı','bg-teal-50 text-teal-800']};
// Bilinen hata kodlarının Türkçe açıklaması; bilinmeyen kod olduğu gibi gösterilir.
const ERRORS={HANDLER_FAILED:'Abone işlenirken beklenmeyen hata',LEASE_EXPIRED:'İşleme süresi doldu (işleyici yanıt vermedi)',SUBSCRIBER_NOT_REGISTERED:'Abone artık tanımlı değil'};
// Boş süzgeç değerleri (varsayılan: başarısız teslimler).
const EMPTY={status:'dead',subscriber:'',event_name:''};
// Tarih/saat gösterimi.
const time=value=>value?new Date(value).toLocaleString('tr-TR'):'—';
// Durum rozeti.
function Status({value}) {
 // Ad ve renk.
 const [label,color]=STATUSES[value]||[value,'bg-stone-100 text-slate-700'];
 // Rozet.
 return <span className={'rounded-full px-2.5 py-1 text-xs font-medium '+color}>{label}</span>;
// Status sonu.
}
// Seçili teslimin ayrıntısı ve yeniden deneme formu.
function Detail({id,canRetry,onSessionExpired,onChanged}) {
 // Ayrıntı verisi, açıklama, durum ve hata.
 const [item,setItem]=useState(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 // Aynı içerik tekrar gönderilirse aynı Idempotency-Key.
 const keys=useRef(commandKeys());
 // Ayrıntıyı getirir; active=false ise (satır kapandı) sonuç yok sayılır.
 async function load(active={current:true}) {
  // Kilitlenir.
  setBusy(true);setError('');
  // Hata olursa mesaj; 401'de giriş ekranı.
  try {const data=await getFailedDelivery(id);if(active.current)setItem(data.item);}
  catch(e){if(!active.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(active.current)setBusy(false);}
 // load sonu.
 }
 // Satır açılınca ayrıntı bir kez yüklenir (kimlik değişmez; satır kapanınca bileşen kaldırılır).
 useEffect(()=>{const active={current:true};load(active);return()=>{active.current=false;};},[id]);
 // Yeniden deneme gönderimi.
 async function submit(event) {
  // Sayfa yenilenmez; açıklama zorunlu.
  event.preventDefault();if(busy)return;
  if(!reason.trim()){setError('Yeniden başlatma gerekçesini yazın.');return;}
  // Gövde ve anahtar.
  const body={version:item.version,reason:reason.trim()};
  setBusy(true);setError('');setNotice('');
  // Komut.
  try {
   // Güncel teslim.
   const result=await retryFailedDelivery(id,body,keys.current.keyFor(body));
   keys.current.reset();setItem(result.item);setReason('');setNotice('Teslim yeniden sıraya alındı. İşleyici kısa süre içinde deneyecek.');onChanged(result.item);
  // Hata: sürüm çakışmasında güncel hâl yeniden okunur.
  } catch(e) {if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT'||e.code==='DELIVERY_NOT_DEAD')load();}}
  // Kilit açılır.
  finally {setBusy(false);}
 // submit sonu.
 }
 // Yüklenene kadar.
 if(!item) return <div className="py-3 text-sm text-slate-500">{error?<p role="alert" className="text-red-800">{error}</p>:'Ayrıntı getiriliyor…'}</div>;
 // Ayrıntı.
 return <div className="space-y-4 py-3">
  {/* Olay bilgileri. */}
  <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
   <div><dt className="text-xs text-slate-500">Olay kimliği</dt><dd className="break-all">{item.event.id}</dd></div>
   <div><dt className="text-xs text-slate-500">İstek kimliği</dt><dd className="break-all">{item.event.correlation_id}</dd></div>
   <div><dt className="text-xs text-slate-500">Olayı üreten</dt><dd>{item.event.actor?(item.event.actor.name||'#'+item.event.actor.id):'Sistem'}</dd></div>
   <div><dt className="text-xs text-slate-500">Olay zamanı</dt><dd>{time(item.event.occurred_at)}</dd></div>
   <div><dt className="text-xs text-slate-500">Son hata zamanı</dt><dd>{time(item.last_error_at)}</dd></div>
   <div><dt className="text-xs text-slate-500">{item.status==='done'?'İşlendiği zaman':'Sonraki deneme'}</dt><dd>{time(item.status==='done'?item.processed_at:item.next_attempt_at)}</dd></div>
  </dl>
  {/* Sıra koruması bilgisi. */}
  {item.blocked_by&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Bu teslim sıra bekliyor: aynı kaydın daha eski bir olayı (teslim #{item.blocked_by}) tamamlanmadan işlenmez.</p>}
  {/* Payload. */}
  <div><p className="text-xs font-semibold text-slate-500">Olay verisi</p><pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-stone-100 p-3 text-xs leading-5">{JSON.stringify(item.event.payload,null,2)}</pre></div>
  {/* Bilgi ve hata. */}
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {/* Yeniden deneme formu: yalnız başarısız teslim ve izinli kullanıcı. */}
  {item.status==='dead'&&canRetry&&<form onSubmit={submit} className="max-w-xl space-y-3">
   <label className="block text-sm"><span className="mb-1 block font-medium">Yeniden başlatma gerekçesi</span>
    <textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={3} required disabled={busy} className="field" placeholder="Ör. abonedeki hata giderildi"/></label>
   <p className="text-xs text-slate-500">Gerekçe denetim kaydına yazılır. Olay bu abone için daha önce işlendiyse etki tekrarlanmaz.</p>
   <button disabled={busy} className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy?'Gönderiliyor…':'Yeniden dene'}</button>
  </form>}
 </div>;
// Detail sonu.
}
// Olay teslimleri ekranı: süzgeç, tablo, ayrıntı, açıklamalı yeniden deneme.
export default function FailedDeliveriesPage({canRetry,onSessionExpired}) {
 // Süzgeçler, uygulanan süzgeç, kayıtlar, imleç, açık satır, durum.
 const [filters,setFilters]=useState(EMPTY),[applied,setApplied]=useState(null),[items,setItems]=useState([]),[next,setNext]=useState(null);
 const [open,setOpen]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 // Sayfa yükler: beforeId yoksa baştan, varsa sona ekler.
 async function load(current,beforeId) {
  // Kilitlenir.
  setBusy(true);setError('');
  // İstek.
  try {
   // Sayfa.
   const page=await listFailedDeliveries(current,beforeId);
   setItems(previous=>beforeId?[...previous,...page.items]:page.items);setNext(page.next_before_id);setApplied(current);
  // Hata.
  } catch(e) {if(e.status===401)onSessionExpired();else setError(e.message);}
  finally {setBusy(false);}
 // load sonu.
 }
 // Süzgeç gönderimi.
 function submit(event) {event.preventDefault();setOpen(null);load(filters);}
 // Yeniden denenen satır listede güncellenir.
 const changed=item=>setItems(previous=>previous.map(row=>row.id===item.id?{...row,...item,event:{...row.event,...item.event}}:row));
 // Metin süzgeç alanı.
 const field=(name,label,props={})=><label className="text-sm"><span className="mb-1 block font-medium">{label}</span>
  <input name={name} value={filters[name]} onChange={e=>setFilters({...filters,[name]:e.target.value})} disabled={busy} className="field" {...props}/></label>;
 // Ekran.
 return <section aria-labelledby="deliveries-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  {/* Başlık ve açıklama. */}
  <h2 id="deliveries-title" className="font-semibold">Teslim hataları</h2>
  <p className="mt-2 text-sm text-slate-500">Sistem olaylarının ilgili işlemlere teslim durumu. Bir teslim 8 denemede başarılamazsa "Başarısız" olur ve gerekçe yazılarak yeniden başlatılabilir. Henüz olay üreten modül bulunmadığından liste boş olabilir.</p>
  {/* Süzgeç formu. */}
  <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span>
    <select value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})} disabled={busy} className="field">
     {Object.entries(STATUSES).map(([value,[label]])=><option key={value} value={value}>{label}</option>)}</select></label>
   {field('subscriber','Abone',{placeholder:'stock.reserve-on-release',maxLength:100})}
   {field('event_name','Olay adı',{placeholder:'production.work_order.released',maxLength:100})}
   {/* Listele ve temizle. */}
   <div className="flex items-end gap-2"><button disabled={busy} className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Listele</button>
    <button type="button" disabled={busy} onClick={()=>setFilters(EMPTY)} className="rounded-lg border border-stone-300 px-4 py-2.5 text-sm">Temizle</button></div>
  </form>
  {/* Hata ve boş durumlar. */}
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {!applied&&!busy&&<p className="mt-6 text-sm text-slate-500">Teslimleri görmek için "Listele" düğmesine basın.</p>}
  {applied&&!items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan teslim bulunamadı.</p>}
  {/* Tablo. */}
  {items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Olay</th><th className="py-2 pr-4">Kayıt</th><th className="py-2 pr-4">Abone</th><th className="py-2 pr-4">Durum</th><th className="py-2 pr-4">Deneme</th><th className="py-2 pr-4">Son hata</th><th className="py-2"><span className="sr-only">Ayrıntı</span></th></tr></thead>
   <tbody>{items.map(item=>[
    // Özet satırı.
    <tr key={item.id} className="border-b border-stone-100 align-top">
     <td className="py-3 pr-4"><span className="font-medium break-all">{item.event.name}</span><span className="block text-xs text-slate-500">{time(item.event.occurred_at)}</span></td>
     <td className="py-3 pr-4 break-all">{item.event.aggregate_type} #{item.event.aggregate_id}<span className="block text-xs text-slate-500">sürüm {item.event.aggregate_version}</span></td>
     <td className="py-3 pr-4 break-all">{item.subscriber}</td>
     <td className="py-3 pr-4"><Status value={item.status}/>{item.blocked_by&&<span className="mt-1 block text-xs text-amber-800">Sıra bekliyor</span>}</td>
     <td className="py-3 pr-4">{item.attempts}</td>
     <td className="py-3 pr-4">{item.last_error_code?<><span className="block">{ERRORS[item.last_error_code]||item.last_error_code}</span><span className="text-xs text-slate-500">{item.last_error_code}</span></>:'—'}</td>
     <td className="py-3"><button type="button" aria-expanded={open===item.id} onClick={()=>setOpen(open===item.id?null:item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">{open===item.id?'Kapat':'Ayrıntı'}</button></td>
    </tr>,
    // Ayrıntı satırı (açıldığında sunucudan okunur).
    open===item.id&&<tr key={item.id+'-detail'} className="border-b border-stone-100"><td colSpan={7}>
     <Detail id={item.id} canRetry={canRetry} onSessionExpired={onSessionExpired} onChanged={changed}/></td></tr>,
   ])}</tbody>
  </table></div>}
  {/* Sonraki sayfa. */}
  {next&&<button disabled={busy} onClick={()=>load(applied,next)} className="mt-5 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Daha eski teslimler</button>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Teslimler getiriliyor…</p>}
 </section>;
// FailedDeliveriesPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — olay teslimleri ("Teslim hataları") ekranı.
 * Durum (varsayılan Başarısız), abone ve olay adıyla süzgeçli liste; "Daha eski teslimler" ile anahtar tabanlı sayfalama.
 * Ayrıntı açılınca teslim sunucudan okunur: olay verisi (payload), istek kimliği, üreten kişi, sıra bekleme bilgisi.
 * Yeniden deneme yalnız "Başarısız" teslimde ve izni olan kullanıcıya gösterilir; gerekçe zorunludur ve Idempotency-Key
 * ile gönderilir (ağ hatası sonrası aynı içerik aynı anahtarla gider). Sürüm çakışmasında ayrıntı yeniden okunur.
 * Asıl yetki ve kural denetimi backend'dedir.
 */
