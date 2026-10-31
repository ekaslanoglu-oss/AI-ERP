// React durum kancası.
import { useState } from 'react';
// Hassas okuma kayıtları sayfa isteği.
import { listAccessLogs } from '../api.js';
// Boş süzgeç değerleri.
const EMPTY={resource_type:'',from:'',to:''};
// Hassas okuma kayıtları ekranı: süzgeç, tablo ve "daha eski" sayfalama.
export default function AccessLogsPage({onSessionExpired}) {
 // Formdaki süzgeç değerleri.
 const [filters,setFilters]=useState(EMPTY);
 // Son uygulanan süzgeçler.
 const [applied,setApplied]=useState(null);
 // Yüklenen kayıtlar.
 const [items,setItems]=useState([]);
 // Sonraki sayfanın imleci.
 const [next,setNext]=useState(null);
 // İstek sürüyor mu.
 const [busy,setBusy]=useState(false);
 // Hata mesajı.
 const [error,setError]=useState('');
 // Sayfa yükler: beforeId yoksa baştan, varsa sona eklenir.
 async function load(current,beforeId) {
  // Kilitlenir, hata temizlenir.
  setBusy(true);setError('');
  // Hata olursa mesaj gösterilir.
  try {
   // Sayfa istenir.
   const page=await listAccessLogs(current,beforeId);
   // İlk sayfada liste yenilenir, sonrakilerde eklenir.
   setItems(previous=>beforeId?[...previous,...page.items]:page.items);setNext(page.next_before_id);setApplied(current);
  // Oturum düşmüşse giriş ekranına; diğer hatalar gösterilir.
  } catch(e) {if(e.status===401)onSessionExpired();else setError(e.message);}
  // Kilit açılır.
  finally {setBusy(false);}
 // load sonu.
 }
 // Form alanı yardımcısı.
 const field=(name,label,props={})=><label className="text-sm"><span className="mb-1 block font-medium">{label}</span>
  <input name={name} value={filters[name]} onChange={e=>setFilters({...filters,[name]:e.target.value})} disabled={busy} className="field" {...props}/></label>;
 // Ekran.
 return <section aria-labelledby="access-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  {/* Başlık ve açıklama. */}
  <h2 id="access-title" className="font-semibold">Hassas okuma kayıtları</h2>
  <p className="mt-2 text-sm text-slate-500">Teknik resim ve kişisel veri gibi hassas kaynakları kimin, ne zaman, hangi amaçla açtığını gösterir. Dosya modülü açıldığında kayıtlar burada görünür.</p>
  {/* Süzgeç formu. */}
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   {field('resource_type','Kaynak tipi',{placeholder:'core.files',maxLength:100})}
   {field('from','Başlangıç',{type:'date'})}
   {field('to','Bitiş',{type:'date'})}
   {/* Getir ve temizle düğmeleri. */}
   <div className="flex items-end gap-2"><button disabled={busy} className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Listele</button>
    <button type="button" disabled={busy} onClick={()=>setFilters(EMPTY)} className="rounded-lg border border-stone-300 px-4 py-2.5 text-sm">Temizle</button></div>
  {/* Form sonu. */}
  </form>
  {/* Hata kutusu. */}
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {/* Henüz listelenmediyse yönlendirme. */}
  {!applied&&!busy&&<p className="mt-6 text-sm text-slate-500">Kayıtları görmek için "Listele" düğmesine basın.</p>}
  {/* Sonuç yoksa bilgi. */}
  {applied&&!items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan kayıt bulunamadı.</p>}
  {/* Kayıt tablosu. */}
  {items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Zaman</th><th className="py-2 pr-4">Kaynak</th><th className="py-2 pr-4">Amaç</th><th className="py-2">Okuyan</th></tr></thead>
   <tbody>{items.map(item=><tr key={item.id} className="border-b border-stone-100 align-top">
    <td className="py-3 pr-4 whitespace-nowrap">{new Date(item.occurred_at).toLocaleString('tr-TR')}</td>
    <td className="py-3 pr-4 break-all">{item.resource_type} #{item.resource_id}</td>
    <td className="py-3 pr-4">{item.purpose||'—'}</td>
    <td className="py-3">{item.user.name||'#'+item.user.id}</td>
   </tr>)}</tbody>
  </table></div>}
  {/* Daha eski kayıtlar düğmesi. */}
  {next&&<button disabled={busy} onClick={()=>load(applied,next)} className="mt-5 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Daha eski kayıtlar</button>}
  {/* Yükleniyor bilgisi. */}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Kayıtlar getiriliyor…</p>}
 {/* Ekran sonu. */}
 </section>;
// AccessLogsPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / audit özelliği — hassas okuma kayıtları ekranı (salt okuma).
 * Kaynak tipi ve tarih aralığıyla süzgeçli liste, en yeni önce, anahtar tabanlı sayfalama. Ayrı izin
 * (audit.access-logs.read) gerektirir. Kayıt değiştirme/silme düğmesi yoktur. Oturum düşerse giriş ekranına dönülür.
 */
