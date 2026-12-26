// React durum kancası.
import { useState } from 'react';
// Parola değiştirme isteği.
import { changeOwnPassword } from '../api.js';
import CapsLock from '../../../shared/components/caps-lock.jsx';
// Kendi parolasını değiştirme formu. forced: geçici parolayla girildi; başka işlem yapılamaz.
export default function ChangePasswordForm({forced=false,onChanged,onSessionExpired}) {
 // Form alanları.
 const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [repeat,setRepeat]=useState('');
 // Parolaları göster/gizle.
 const [visible,setVisible]=useState(false);
 // İstek sürüyor mu, hata ve başarı mesajı.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [done,setDone]=useState('');
 // Karakter sayısı (Türkçe karakter/emoji tek sayılır; backend kuralıyla aynı).
 const length=[...next].length;
 // Formu gönderir.
 async function submit(event) {
  // Sayfa yenilenmez; çift gönderim engellenir.
  event.preventDefault(); if(busy) return;
  // İstemci tarafı ön kontroller (asıl kural backend'de).
  if(length<12||length>128) return setError('Yeni parola 12 ile 128 karakter arasında olmalı.');
  // Tekrar alanı eşleşmeli.
  if(next!==repeat) return setError('Yeni parola ve tekrarı aynı olmalı.');
  // Mevcut parolayla aynı olamaz.
  if(next===current) return setError('Yeni parola mevcut paroladan farklı olmalı.');
  // Kilitlenir, mesajlar temizlenir.
  setBusy(true);setError('');setDone('');
  // İstek.
  try {
   // Parola değiştirilir; güncel kullanıcı döner.
   const data=await changeOwnPassword(current,next);
   // Alanlar temizlenir (parola bellekte kalmasın).
   setCurrent('');setNext('');setRepeat('');setDone('Parolanız değiştirildi. Diğer cihazlardaki oturumlarınız kapatıldı.');
   // Üst bileşen bilgilendirilir.
   onChanged?.(data.user);
  // Oturum düşmüşse giriş ekranına; diğer hatalar gösterilir.
  } catch(e) {if(e.status===401)onSessionExpired?.();else setError(e.message);}
  // Kilit açılır.
  finally {setBusy(false);}
 // submit sonu.
 }
 // Parola alanı yardımcısı.
 const field=(id,label,value,set,autoComplete,hint=null)=><div><label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
  <input id={id} type={visible?'text':'password'} autoComplete={autoComplete} required maxLength={128} disabled={busy} value={value} onChange={e=>set(e.target.value)} className="field"/>{hint}</div>;
 // Form.
 return <form onSubmit={submit} className="space-y-5" aria-describedby={forced?'forced-note':undefined}>
  {/* Zorunlu değişiklik açıklaması. */}
  {forced&&<p id="forced-note" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">Hesabınız sistem yöneticisi tarafından geçici parolayla oluşturuldu veya parolanız sıfırlandı. Devam etmeden önce yalnız sizin bildiğiniz yeni bir parola belirleyin.</p>}
  {/* Mevcut ve yeni parola alanları: Hesabım'da geniş ekranda yan yana, zorunlu değişiklikte (dar kutu) alt alta. */}
  <div className={'grid items-start gap-5 '+(forced?'':'md:grid-cols-3')}>
  {field('current-password',forced?'Geçici parola':'Mevcut parola',current,setCurrent,'current-password')}
  {/* Altında uzunluk göstergesi. */}
  {field('new-password','Yeni parola',next,setNext,'new-password',<p className={'mt-2 text-xs '+(next&&(length<12||length>128)?'text-red-700':'text-slate-500')}>En az 12, en çok 128 karakter. Şu an: {length}</p>)}
  {field('repeat-password','Yeni parola (tekrar)',repeat,setRepeat,'new-password')}
  </div>
  {/* Göster/gizle ve Caps Lock durumu (giriş ekranındaki gibi). */}
  <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/> Parolaları göster</label><CapsLock tone={forced?'text-orange-700':undefined}/></div>
  {/* Hata ve başarı mesajları. */}
  {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {done&&<p role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">{done}</p>}
  {/* Gönder. */}
  <button disabled={busy} className="rounded-xl bg-teal-800 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60">{busy?'Değiştiriliyor…':'Parolayı değiştir'}</button>
 {/* Form sonu. */}
 </form>;
// ChangePasswordForm sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / auth özelliği — kendi parolasını değiştirme formu.
 * İki yerde kullanılır: (1) geçici parolayla giriş yapan kullanıcıya tam ekran zorunlu adım (forced), (2) "Hesap & erişim"
 * sekmesinde isteğe bağlı değişiklik. İstemci kontrolleri (12–128 karakter, tekrar eşleşmesi, eskisinden farklı) yalnız
 * kullanıcı deneyimi içindir; asıl kural backend'dedir (PASSWORD_POLICY, PASSWORD_REUSED, CURRENT_PASSWORD_INVALID).
 * Başarıda alanlar temizlenir; parola tarayıcıda saklanmaz.
 */
