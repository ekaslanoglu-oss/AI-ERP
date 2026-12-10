// React durum kancası.
import { useState } from 'react';
// Denetim kayıtları sayfa isteği.
import { listAuditLogs } from '../api.js';
// Bilinen eylem kodlarının Türkçe karşılıkları; bilinmeyen kod olduğu gibi gösterilir.
const ACTIONS={
 'auth.session.created':'Oturum açıldı','auth.session.revoked':'Oturum kapatıldı','auth.user.created':'Kullanıcı oluşturuldu',
 'system.role.created':'Rol oluşturuldu','system.permission.created':'İzin oluşturuldu','system.role-permission.granted':'Role izin verildi',
 'system.user-role.assigned':'Kullanıcıya rol atandı',
// Eylem sözlüğü sonu.
};
// Boş süzgeç değerleri.
const EMPTY={entity_type:'',action:'',from:'',to:''};
// Değişiklik içeriğini okunabilir JSON olarak gösterir.
function Json({label,value}) {
 // Boş değer gösterilmez.
 if(value===null||value===undefined) return null;
 // Başlık ve girintili JSON.
 return <div><p className="text-xs font-semibold text-slate-500">{label}</p><pre className="mt-1 overflow-x-auto rounded-lg bg-stone-100 p-3 text-xs leading-5">{JSON.stringify(value,null,2)}</pre></div>;
// Json sonu.
}
// Denetim kayıtları ekranı: süzgeç, tablo, ayrıntı ve "daha eski" sayfalama.
export default function AuditLogsPage({onSessionExpired}) {
 // Formdaki süzgeç değerleri.
 const [filters,setFilters]=useState(EMPTY);
 // Son uygulanan süzgeçler (sayfalama aynı süzgeçle devam eder).
 const [applied,setApplied]=useState(null);
 // Yüklenen kayıtlar.
 const [items,setItems]=useState([]);
 // Sonraki sayfanın imleci (yoksa null).
 const [next,setNext]=useState(null);
 // Ayrıntısı açık kayıt.
 const [open,setOpen]=useState(null);
 // İstek sürüyor mu.
 const [busy,setBusy]=useState(false);
 // Hata mesajı.
 const [error,setError]=useState('');
 // Sayfa yükler: beforeId yoksa liste baştan, varsa sona eklenir.
 async function load(current,beforeId) {
  // Kilitlenir, hata temizlenir.
  setBusy(true);setError('');
  // Hata olursa mesaj gösterilir.
  try {
   // Sayfa istenir.
   const page=await listAuditLogs(current,beforeId);
   // İlk sayfada liste yenilenir, sonrakilerde eklenir.
   setItems(previous=>beforeId?[...previous,...page.items]:page.items);setNext(page.next_before_id);setApplied(current);
  // Oturum düşmüşse giriş ekranına; diğer hatalar gösterilir.
  } catch(e) {if(e.status===401)onSessionExpired();else setError(e.message);}
  // Kilit açılır.
  finally {setBusy(false);}
 // load sonu.
 }
 // Süzgeç formu gönderimi: ilk sayfa.
 function submit(event) {event.preventDefault();setOpen(null);load(filters);}
 // Form alanı yardımcısı.
 const field=(name,label,props={})=><label className="text-sm"><span className="mb-1 block font-medium">{label}</span>
  <input name={name} value={filters[name]} onChange={e=>setFilters({...filters,[name]:e.target.value})} disabled={busy} className="field" {...props}/></label>;
 // Ekran.
 return <section aria-labelledby="audit-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  {/* Başlık ve açıklama. */}
  <h2 id="audit-title" className="font-semibold">Denetim kayıtları</h2>
  <p className="mt-2 text-sm text-slate-500">Sistemdeki her değişiklik kim, ne zaman ve hangi kayıtta yapıldığıyla birlikte değiştirilemez olarak tutulur. Parola ve belirteç gibi alanlar maskelenir.</p>
  {/* Süzgeç formu. */}
  <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
   {field('entity_type','Kayıt tipi',{placeholder:'system.sessions',maxLength:100})}
   {field('action','Eylem kodu',{placeholder:'auth.session.created',maxLength:100})}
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
  {items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Zaman</th><th className="py-2 pr-4">Eylem</th><th className="py-2 pr-4">Kayıt</th><th className="py-2 pr-4">Yapan</th><th className="py-2"><span className="sr-only">Ayrıntı</span></th></tr></thead>
   <tbody>{items.map(item=>[
    // Özet satırı.
    <tr key={item.id} className="border-b border-stone-100 align-top">
     <td className="py-3 pr-4 whitespace-nowrap">{new Date(item.occurred_at).toLocaleString('tr-TR')}</td>
     <td className="py-3 pr-4"><span className="font-medium">{ACTIONS[item.action]||item.action}</span><span className="block text-xs text-slate-500">{item.action}</span></td>
     <td className="py-3 pr-4 break-all">{item.entity_type} #{item.entity_id}</td>
     <td className="py-3 pr-4">{item.actor.kind==='system'?'Sistem':(item.actor.name||'#'+item.actor.id)}</td>
     <td className="py-3"><button type="button" aria-expanded={open===item.id} onClick={()=>setOpen(open===item.id?null:item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">{open===item.id?'Kapat':'Ayrıntı'}</button></td>
    </tr>,
    // Açılan ayrıntı satırı: neden, istek kimliği, önce/sonra.
    open===item.id&&<tr key={item.id+'-detail'} className="border-b border-stone-100"><td colSpan={5} className="space-y-3 pb-4">
     {item.reason&&<p className="text-sm"><span className="font-medium">Neden:</span> {item.reason}</p>}
     <p className="break-all text-xs text-slate-500">İstek kimliği: {item.request_id}</p>
     <div className="grid gap-3 md:grid-cols-2"><Json label="Önce" value={item.before}/><Json label="Sonra" value={item.after}/></div>
    </td></tr>,
   ])}</tbody>
  </table></div>}
  {/* Daha eski kayıtlar düğmesi (sonraki sayfa varsa). */}
  {next&&<button disabled={busy} onClick={()=>load(applied,next)} className="mt-5 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Daha eski kayıtlar</button>}
  {/* Yükleniyor bilgisi. */}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Kayıtlar getiriliyor…</p>}
 {/* Ekran sonu. */}
 </section>;
// AuditLogsPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / audit özelliği — denetim kayıtları ekranı (salt okuma).
 * Kayıt tipi, eylem kodu ve tarih aralığıyla süzgeçli liste; en yeni kayıt önce; "Daha eski kayıtlar" ile anahtar tabanlı
 * sayfalama; satır ayrıntısında neden, istek kimliği ve maskelenmiş önce/sonra içeriği. Kayıt değiştirme veya silme
 * düğmesi yoktur (backend'de de böyle bir uç yoktur). Oturum düşerse onSessionExpired ile giriş ekranına dönülür.
 */
