// React durum (useState) ve yan etki (useEffect) kancaları.
import { useEffect, useState } from 'react';
// Backend'e istek atan yardımcı (çerez, başlık ve hata mesajlarını yönetir).
import { api } from './lib/api.js';
// Denetim izi ekranları ve menü görünürlüğü yardımcıları.
import { AuditLogsPage,AccessLogsPage,canReadAuditLogs,canReadAccessLogs } from './features/audit/index.js';

// Logo işareti: turkuaz kare içinde 'A' harfi; ekran okuyucudan gizli.
function Mark() {
 // Süs amaçlı simge döner.
 return <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-teal-400 text-slate-950 font-black text-xl">A</span>;
// Mark sonu.
}
// Giriş ekranı; başarılı girişte onLogin'e kullanıcıyı verir.
function Login({onLogin,initialError}) {
 // E-posta alanının değeri.
 const [email,setEmail]=useState('');
 // Parola alanının değeri.
 const [password,setPassword]=useState('');
 // Parola görünür mü (Göster/Gizle düğmesi).
 const [visible,setVisible]=useState(false);
 // İstek sürüyor mu (form kilitlenir, çift gönderim engellenir).
 const [busy,setBusy]=useState(false);
 // Ekranda gösterilecek hata mesajı (ör. oturum süresi dolduğu için gelinmişse).
 const [error,setError]=useState(initialError||'');
 // Form gönderildiğinde çalışır.
 async function submit(event) {
  // Sayfanın yeniden yüklenmesi engellenir; istek zaten sürüyorsa çıkılır.
  event.preventDefault(); if(busy)return;
  // Form kilitlenir, eski hata temizlenir.
  setBusy(true);setError('');
  // Hata olursa mesaj gösterilir.
  try {
   // Giriş isteği gönderilir; başarılıysa sunucu oturum çerezini yazar.
   await api('/auth/login',{method:'POST',body:{email,password}});
   // Cookie tarayıcıda kabul edildi mi? Yalnız login JSON'una güvenme.
   // /me ile oturum doğrulanır, parola bellekten silinir, kullanıcı üst bileşene verilir.
   const data=await api('/auth/me');setPassword('');onLogin(data.user);
  // Hata mesajı ekrana yazılır.
  } catch(e) {setError(e.message);}
  // Her durumda form kilidi açılır.
  finally {setBusy(false);}
 // submit sonu.
 }
 // Sayfa: geniş ekranda iki sütun (solda tanıtım, sağda form).
 return <main className="min-h-screen bg-stone-50 text-slate-950 lg:grid lg:grid-cols-2">
  {/* Sol koyu tanıtım paneli. */}
  <aside className="relative flex flex-col justify-between overflow-hidden bg-slate-950 p-8 text-white sm:p-12 lg:min-h-screen lg:p-16">
   {/* Logo ve ürün adı. */}
   <div className="flex items-center gap-3"><Mark/><div className="font-semibold tracking-wider">ADMASOL <span className="block text-xs font-normal tracking-[.2em] text-slate-400">ERP + MES</span></div></div>
   {/* Tanıtım metinleri bloğu. */}
   <div className="py-12 lg:py-20">
    {/* Üst başlık etiketi. */}
    <p className="mb-6 text-xs font-semibold uppercase tracking-[.22em] text-teal-300">Talaşlı imalat yönetimi</p>
    {/* Ana slogan. */}
    <h1 className="max-w-lg text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">İşin başından<br/>son parçasına.</h1>
    {/* Açıklama cümlesi. */}
    <p className="mt-6 max-w-md leading-7 text-slate-400">Ekibinizin ortak çalışma alanına güvenli giriş yapın.</p>
    {/* Özellik rozetleri kapsayıcısı. */}
    <div className="mt-10 flex flex-wrap gap-3 text-xs text-slate-300">
     {/* Her özellik için bir yuvarlak rozet. */}
     {['Kimlik doğrulama','Rol tabanlı erişim','Oturum kontrolü'].map(x=><span key={x} className="rounded-full border border-slate-700 px-4 py-2">{x}</span>)}
    {/* Rozetler sonu. */}
    </div>
   {/* Tanıtım metinleri sonu. */}
   </div>
   {/* Alt bilgi satırı. */}
   <p className="text-xs text-slate-500">Yetkili personel erişimi • Ofis çalışma alanı</p>
  {/* Sol panel sonu. */}
  </aside>
  {/* Sağ form bölümü. */}
  <section className="flex items-center justify-center px-6 py-12 sm:px-12">
   {/* Form genişliğini sınırlayan kapsayıcı. */}
   <div className="w-full max-w-md">
    {/* Küçük üst başlık. */}
    <p className="text-sm font-medium text-teal-700">Hesabınıza erişin</p>
    {/* Form başlığı. */}
    <h2 className="mt-3 text-3xl font-semibold tracking-tight">Çalışma alanına giriş</h2>
    {/* Yönlendirme metni. */}
    <p className="mt-3 text-sm leading-6 text-slate-500">Sistem yöneticinizin oluşturduğu hesabı kullanın.</p>
    {/* Giriş formu; gönderimde submit çalışır. */}
    <form onSubmit={submit} className="mt-9 space-y-6">
     {/* E-posta etiketi ve alanı (bu ve sonraki satır): tarayıcı otomatik doldurma için 'username', en çok 254 karakter, istek sürerken kilitli. */}
     <div><label htmlFor="email" className="mb-2 block text-sm font-medium">E-posta adresi</label>
      <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy}
       value={email} onChange={e=>setEmail(e.target.value)} placeholder="ad.soyad@sirket.com" className="field"/></div>
     {/* Parola etiketi ve alanı (bu ve sonraki iki satır): görünürlüğe göre text/password, en çok 128 karakter. */}
     <div><label htmlFor="password" className="mb-2 block text-sm font-medium">Parola</label>
      <div className="relative"><input id="password" name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={128}
       disabled={busy} value={password} onChange={e=>setPassword(e.target.value)} className="field pr-24"/>
       {/* Parolayı göster/gizle düğmesi (bu ve sonraki satır); ekran okuyucuya durumunu bildirir. */}
       <button type="button" aria-controls="password" aria-pressed={visible} onClick={()=>setVisible(!visible)}
        className="absolute right-3 top-3 rounded px-2 py-1 text-xs font-medium text-slate-600 focus-visible:outline-2">{visible?'Gizle':'Göster'}</button></div>
     {/* Parola bloğu sonu. */}
     </div>
     {/* Hata varsa kırmızı uyarı kutusu (ekran okuyucu hemen okur). */}
     {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">{error}</div>}
     {/* Gönder düğmesi; istek sürerken devre dışı. */}
     <button disabled={busy} className="w-full rounded-xl bg-teal-800 px-5 py-3.5 font-semibold text-white transition hover:bg-teal-900 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
      {/* Duruma göre düğme yazısı. */}
      {busy?'Giriş kontrol ediliyor…':'Giriş yap →'}
     {/* Düğme sonu. */}
     </button>
    {/* Form sonu. */}
    </form>
    {/* Hesap/parola yardım notu. */}
    <p className="mt-6 text-xs leading-6 text-slate-500">Hesabınız yoksa veya parolanızı unuttuysanız sistem yöneticinize başvurun.</p>
    {/* Güvenlik hatırlatması (30 dk boşta kalma süresi backend ile aynı). */}
    <div className="mt-10 border-t border-stone-200 pt-5 text-xs leading-5 text-slate-400">Ortak bilgisayarda işiniz bittiğinde çıkış yapın. Oturum, 30 dakika işlem yapılmadığında sona erer.</div>
   {/* Form kapsayıcısı sonu. */}
   </div>
  {/* Sağ bölüm sonu. */}
  </section>
 {/* Sayfa sonu. */}
 </main>;
// Login sonu.
}
// Giriş sonrası çalışma alanı: hesap bilgileri, roller, izinler, çıkış.
function Workspace({user,onLogout,onRefresh}) {
 // İstek sürüyor mu.
 const [busy,setBusy]=useState(false);
 // Hata mesajı.
 const [error,setError]=useState('');
 // Sunucudan getirilen izin kataloğu (henüz getirilmediyse null).
 const [catalog,setCatalog]=useState(null);
 // Açık sekme: hesap, denetim kayıtları veya hassas okuma kayıtları.
 const [view,setView]=useState('account');
 // Kullanıcının görebileceği sekmeler (yalnız arayüz; asıl denetim sunucuda).
 const tabs=[['account','Hesap & erişim'],...(canReadAuditLogs(user)?[['audit','Denetim kayıtları']]:[]),...(canReadAccessLogs(user)?[['access','Hassas okumalar']]:[])];
 // Denetim ekranlarında oturum düşerse giriş ekranına mesajla dönülür.
 const expired=()=>onLogout('Oturumunuz sona erdi. Yeniden giriş yapın.');
 // Katalog düğmesi yalnız bu izni olan kullanıcıya gösterilir (asıl denetim sunucuda).
 const allowed=user.permissions.includes('system.permissions.read');
 // Çıkış işlemi.
 async function logout() {
  // Kilitlenir, hata temizlenir.
  setBusy(true);setError('');
  // Sunucuda oturum iptal edilir, sonra giriş ekranına dönülür.
  try {await api('/auth/logout',{method:'POST'});onLogout();}
  // Hata mesajı gösterilir.
  catch(e){setError(e.message);}
  // Kilit açılır.
  finally{setBusy(false);}
 // logout sonu.
 }
 // İzin kataloğunu getirir.
 async function permissions() {
  // Kilitlenir, hata temizlenir.
  setBusy(true);setError('');
  // Katalog alınıp duruma yazılır.
  try {setCatalog((await api('/auth/permissions')).permissions);}
  // Oturum düşmüşse giriş ekranına mesajla dönülür; diğer hatalar gösterilir.
  catch(e){if(e.status===401)onLogout('Oturumunuz sona erdi. Yeniden giriş yapın.');else setError(e.message);}
  // Kilit açılır.
  finally{setBusy(false);}
 // permissions sonu.
 }
 // Sayfa kapsayıcısı.
 return <div className="min-h-screen bg-stone-50 text-slate-900">
  {/* Üst çubuk ve ortalanmış iç kapsayıcı. */}
  <header className="border-b border-stone-200 bg-white px-6 py-4 sm:px-10"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
   {/* Logo ve ürün adı. */}
   <div className="flex items-center gap-3"><Mark/><div className="font-bold">ADMASOL <span className="block text-xs font-normal text-slate-500">ERP + MES / Çalışma alanı</span></div></div>
   {/* Çıkış düğmesi. */}
   <button onClick={logout} disabled={busy} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100 disabled:opacity-50">Güvenli çıkış</button>
  {/* Üst çubuk sonu. */}
  </div></header>
  {/* Ana içerik. */}
  <main className="mx-auto max-w-6xl px-6 py-12 sm:px-10">
   {/* Sekme çubuğu (birden çok sekme varsa). */}
   {tabs.length>1&&<nav aria-label="Çalışma alanı bölümleri" className="mb-10 flex flex-wrap gap-2">{tabs.map(([key,label])=>
    <button key={key} type="button" aria-current={view===key?'page':undefined} onClick={()=>setView(key)}
     className={'rounded-full px-4 py-2 text-sm font-medium '+(view===key?'bg-slate-950 text-white':'border border-stone-300 text-slate-700 hover:bg-white')}>{label}</button>)}</nav>}
   {/* Denetim kayıtları sekmesi. */}
   {view==='audit'&&<AuditLogsPage onSessionExpired={expired}/>}
   {/* Hassas okuma kayıtları sekmesi. */}
   {view==='access'&&<AccessLogsPage onSessionExpired={expired}/>}
   {/* Hesap sekmesi. */}
   {view==='account'&&<>
   {/* Bölüm etiketi. */}
   <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">Hesap & erişim</p>
   {/* Kullanıcıya selam. */}
   <h1 className="mt-3 text-3xl font-semibold">Merhaba, {user.full_name}</h1>
   {/* Açıklama. */}
   <p className="mt-3 text-slate-500">Hesabınızın rollerini ve erişim izinlerini bu alandan kontrol edebilirsiniz.</p>
   {/* Hata varsa uyarı kutusu. */}
   {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
   {/* Kart ızgarası (geniş ekranda 3 sütun). */}
   <div className="mt-9 grid gap-6 md:grid-cols-3">
    {/* Hesap bilgileri kartı (2 sütun genişliğinde). */}
    <section className="rounded-2xl border border-stone-200 bg-white p-6 md:col-span-2">
     {/* Kart başlığı. */}
     <h2 className="font-semibold">Hesap bilgileri</h2>
     {/* Tanım listesi: e-posta. */}
     <dl className="mt-6 space-y-5 text-sm"><div><dt className="text-slate-500">E-posta</dt><dd className="mt-1 break-all font-medium">{user.email}</dd></div>
      {/* Kullanıcı numarası (ID). */}
      <div><dt className="text-slate-500">Kullanıcı numarası</dt><dd className="mt-1">{user.id}</dd></div>
      {/* Roller rozet olarak; hiç yoksa bilgi metni. */}
      <div><dt className="text-slate-500">Aktif roller</dt><dd className="mt-2 flex flex-wrap gap-2">{user.roles.length?user.roles.map(x=><span className="rounded-full bg-teal-50 px-3 py-1 text-teal-800" key={x}>{x}</span>):'Henüz bir rol atanmadı.'}</dd></div></dl>
    {/* Hesap kartı sonu. */}
    </section>
    {/* İzin sayısı kartı (koyu). */}
    <section className="rounded-2xl bg-slate-950 p-6 text-white">
     {/* Başlık ve izin sayısı. */}
     <h2 className="text-sm text-slate-400">Tanımlı işlem izniniz</h2><p className="mt-4 text-5xl font-semibold">{user.permissions.length}</p>
     {/* Bilgilendirme: yetki sunucuda denetlenir. */}
     <p className="mt-5 text-sm leading-6 text-slate-400">İzinler sunucuda kontrol edilir. Rol adı tek başına bütün işlemlere erişim sağlamaz.</p>
    {/* İzin sayısı kartı sonu. */}
    </section>
   {/* Kart ızgarası sonu. */}
   </div>
   {/* İzin listesi bölümü. */}
   <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
    {/* Başlık ve 'Bilgileri yenile' düğmesi (/me tekrar okunur). */}
    <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="font-semibold">Erişim izinlerim</h2><button disabled={busy} onClick={onRefresh} className="text-sm font-medium text-teal-800 underline underline-offset-4">Bilgileri yenile</button></div>
    {/* Kullanıcının izin kodları listesi. */}
    <ul className="mt-4 space-y-2 text-sm text-slate-600">{user.permissions.map(x=><li key={x} className="break-all">{x}</li>)}</ul>
    {/* Hiç izin yoksa bilgi metni. */}
    {!user.permissions.length&&<p className="mt-4 text-sm text-slate-500">Hesabınıza henüz işlem izni atanmadı.</p>}
    {/* İzni olana katalog getirme düğmesi. */}
    {allowed&&<button disabled={busy} onClick={permissions} className="mt-6 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Sistem izin kataloğunu getir</button>}
    {/* Katalog getirildiyse her izin için açıklama ve kod. */}
    {catalog&&<div className="mt-5 border-t border-stone-200 pt-5"><h3 className="text-sm font-semibold">Sistem izin kataloğu</h3>{catalog.map(x=><p key={x.code} className="mt-3 text-sm"><span className="font-medium">{x.description}</span><span className="mt-1 block break-all text-xs text-slate-500">{x.code}</span></p>)}</div>}
   {/* İzin listesi bölümü sonu. */}
   </section>
   {/* Hesap sekmesi sonu. */}
   </>}
   {/* Sürüm kapsamı bilgisi. */}
   <p className="mt-8 text-sm leading-6 text-slate-500">Bu sürümde hesap, erişim ve denetim kaydı altyapısı açıktır. Sipariş, üretim, stok ve sevkiyat ekranları henüz kullanıma açılmadı.</p>
  {/* Ana içerik sonu. */}
  </main>
 {/* Sayfa sonu. */}
 </div>;
// Workspace sonu.
}
// Kök bileşen: oturum durumuna göre yükleniyor / giriş / çalışma alanı ekranını gösterir.
export default function App() {
 // Oturumdaki kullanıcı (yoksa null).
 const [user,setUser]=useState(null);
 // İlk oturum kontrolü sürüyor mu.
 const [loading,setLoading]=useState(true);
 // Giriş ekranına aktarılacak mesaj.
 const [error,setError]=useState('');
 // Kullanıcı bilgisini sunucudan yeniden okur.
 async function refresh() {
  // Eski hata temizlenir.
  setError('');
  // /me başarılıysa kullanıcı güncellenir.
  try{setUser((await api('/auth/me')).user);}
  // Hata: kullanıcı düşürülür; 401 sessizce giriş ekranına, diğerleri mesajla.
  catch(e){setUser(null);setError(e.status===401?'':e.message);}
  // Yükleniyor durumu kapanır.
  finally{setLoading(false);}
 // refresh sonu.
 }
 // Sayfa ilk açıldığında oturum kontrolü; bileşen kapanırsa sonuç yok sayılır (active bayrağı).
 useEffect(()=>{let active=true;api('/auth/me').then(data=>{if(active)setUser(data.user);}).catch(e=>{if(active&&e.status!==401)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 // Kontrol sürerken bekleme ekranı.
 if(loading)return <main className="grid min-h-screen place-items-center bg-stone-50"><p role="status" className="text-slate-600">Oturum kontrol ediliyor…</p></main>;
 // Oturum yoksa giriş ekranı.
 if(!user)return <Login onLogin={setUser} initialError={error}/>;
 // Oturum varsa çalışma alanı; çıkışta kullanıcı silinir ve varsa mesaj aktarılır.
 return <Workspace user={user} onRefresh={refresh} onLogout={message=>{setUser(null);setError(message||'');}}/>;
// App sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / kök bileşen ve şimdilik tek ekran dosyası (React 19).
 * Üç durum yönetir: oturum kontrol ediliyor → giriş ekranı (Login) → çalışma alanı (Workspace).
 * Mimari karar: oturum durumu frontend'de saklanmaz (localStorage/belirteç yok); HttpOnly çerez sunucuda doğrulanır ve
 * sayfa her açıldığında /auth/me ile sorulur. Girişten sonra da /me çağrılarak çerezin gerçekten kabul edildiği doğrulanır.
 * Frontend yetki kararı vermez; düğmeleri izin listesine göre gizlemek yalnız kullanıcı deneyimidir, asıl denetim backend'dedir.
 * Çalışma alanında izne göre sekmeler vardır: hesap, denetim kayıtları, hassas okumalar (features/audit).
 * Henüz router yoktur; hedef mimaride ekranlar frontend/src/features/<modül>/pages altına taşınacak ve bir router
 * (yaklaşık 109 ekran) eklenecektir. Stil Tailwind 4 ile yazılmıştır.
 */
