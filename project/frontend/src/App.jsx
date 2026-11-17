// React durum (useState) ve yan etki (useEffect) kancaları.
import { useEffect, useState } from 'react';
// Backend'e istek atan yardımcı (çerez, başlık ve hata mesajlarını yönetir).
import { api } from './lib/api.js';
// Firma logosu (çalışma alanı üst çubuğu; şeffaf zemin, açık renk arka plan için).
import logo from './assets/admasol-logo.png';
// Denetim izi ekranları ve menü görünürlüğü yardımcıları.
import { AuditLogsPage,AccessLogsPage,canReadAuditLogs,canReadAccessLogs } from './features/audit/index.js';
// Kullanıcı ve rol yönetimi ekranları ve sekme görünürlüğü.
import { UsersPage,RolesPage,canReadUsers,canReadRoles } from './features/users/index.js';
// Olay teslimleri (teslim hataları) ekranı ve sekme görünürlüğü.
import { FailedDeliveriesPage,CompanyProfilePage,DefinitionsPage,canReadFailedDeliveries,canRetryFailedDeliveries,canReadCompanyProfile,canUpdateCompanyProfile,
 canReadDefinitions } from './features/settings/index.js';
// Müşteriler ekranı ve sekme görünürlüğü.
import { CustomersPage,QuotesPage,OrdersPage,ShipmentsPage,canReadCustomers,canReadQuotes,canReadOrders,canReadShipments } from './features/sales/index.js';
// İş emirleri ve parça kartı ekranları (Adım 09).
import { WorkOrdersPage,PartsPage,ShopFloorPage,canReadWorkOrders,canReadParts,canUseShopFloor } from './features/production/index.js';
// Uygunsuzluk raporları (Adım 11).
import { NonconformancesPage,canReadNonconformances } from './features/quality/index.js';
// Kendi parolasını değiştirme formu.
import { ChangePasswordForm } from './features/auth/index.js';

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
 // Seçilen sekme: hesap, kullanıcılar, roller, denetim kayıtları veya hassas okuma kayıtları.
 const [selectedView,setView]=useState('account');
 // Teklif ekranından açılan sipariş (sekmeler arası geçiş; router yok).
 const [orderFocus,setOrderFocus]=useState(null);
 // Ana başlıklar ve altlarındaki ekranlar; yalnız kullanıcının görebildikleri kalır (yalnız arayüz; asıl denetim sunucuda).
 const groups=[
  ['sales','Satış',[['quotes','Teklifler',canReadQuotes(user)],['orders','Siparişler',canReadOrders(user)],['shipments','Sevkiyat',canReadShipments(user)],['customers','Müşteriler',canReadCustomers(user)]]],
  ['production','Üretim',[['work-orders','İş emirleri',canReadWorkOrders(user)],['shop-floor','Atölye',canUseShopFloor(user)],['parts','Parçalar',canReadParts(user)]]],
  ['quality','Kalite',[['nonconformances','Uygunsuzluklar',canReadNonconformances(user)]]],
  ['definitions','Tanımlar',[['definitions','Tanımlar',canReadDefinitions(user)],['company','Firma bilgileri',canReadCompanyProfile(user)]]],
  ['admin','Yönetim',[['users','Kullanıcılar',canReadUsers(user)],['roles','Roller',canReadRoles(user)],['audit','Denetim kayıtları',canReadAuditLogs(user)],
   ['access','Hassas okumalar',canReadAccessLogs(user)],['deliveries','Teslim hataları',canReadFailedDeliveries(user)]]],
  ['account','Hesabım',[['account','Hesap & erişim',true]]],
 ].map(([key,label,items])=>[key,label,items.filter(([,,visible])=>visible)]).filter(([,,items])=>items.length);
 const tabs=groups.flatMap(([,,items])=>items);
 // İzin kaybedildiyse (ör. rol değişikliği) görünmeyen sekme yerine hesap sekmesi açılır.
 const view=tabs.some(([key])=>key===selectedView)?selectedView:'account';
 // Açık ekranın ana başlığı; her başlıkta en son açılan ekran hatırlanır.
 const group=groups.find(([,,items])=>items.some(([key])=>key===view));
 const [lastViews,setLastViews]=useState({});
 const open=key=>{const owner=groups.find(([,,items])=>items.some(([item])=>item===key));setView(key);setOrderFocus(null);if(owner)setLastViews(last=>({...last,[owner[0]]:key}));};
 const openGroup=([key,,items])=>open(items.some(([item])=>item===lastViews[key])?lastViews[key]:items[0][0]);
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
   <div className="flex items-center gap-4"><img src={logo} alt="ADMASOL" className="h-11 w-auto"/><span className="border-l border-stone-200 pl-4 text-xs text-slate-500">ERP + MES<span className="block">Çalışma alanı</span></span></div>
   {/* Çıkış düğmesi. */}
   <button onClick={logout} disabled={busy} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100 disabled:opacity-50">Güvenli çıkış</button>
  {/* Üst çubuk sonu. */}
  </div></header>
  {/* Ana içerik. */}
  <main className="mx-auto max-w-6xl px-6 py-8 sm:px-10">
   {/* Ana başlıklar (birden çok varsa). */}
   {groups.length>1&&<nav aria-label="Ana başlıklar" className="flex flex-wrap gap-2">{groups.map(item=>
    // Fareyle üstüne gelince (veya klavyeyle odaklanınca) alt ekranlar açılır; dokunmatik ekranda başlığa dokunmak yeterlidir.
    <div key={item[0]} className="group relative">
     <button type="button" aria-current={group?.[0]===item[0]?'true':undefined} aria-haspopup={item[2].length>1?'menu':undefined} onClick={()=>openGroup(item)}
      className={'rounded-full px-4 py-2 text-sm font-medium '+(group?.[0]===item[0]?'bg-slate-950 text-white':'border border-stone-300 text-slate-700 hover:bg-white')}>{item[1]}</button>
     {item[2].length>1&&<div role="menu" aria-label={item[1]} className="absolute left-0 top-full z-20 hidden min-w-48 pt-1 group-hover:block group-focus-within:block">
      <div className="rounded-xl border border-stone-200 bg-white py-1 shadow-lg">{item[2].map(([key,label])=>
       <button key={key} type="button" role="menuitem" onClick={event=>{open(key);event.currentTarget.blur();}}
        className={'block w-full px-4 py-2 text-left text-sm '+(view===key?'font-semibold text-teal-800':'text-slate-700 hover:bg-stone-50')}>{label}</button>)}</div></div>}
    </div>)}</nav>}
   {/* Seçili başlığın ekranları (birden çok varsa). */}
   {group&&group[2].length>1&&<nav aria-label={group[1]+' ekranları'} className="mt-4 flex flex-wrap gap-6 border-b border-stone-200">{group[2].map(([key,label])=>
    <button key={key} type="button" aria-current={view===key?'page':undefined} onClick={()=>open(key)}
     className={'-mb-px border-b-2 px-1 pb-3 text-sm font-medium '+(view===key?'border-teal-700 text-teal-800':'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>)}</nav>}
   <div className="mb-8"/>
   {/* Denetim kayıtları sekmesi. */}
   {view==='audit'&&<AuditLogsPage onSessionExpired={expired}/>}
   {/* Hassas okuma kayıtları sekmesi. */}
   {view==='access'&&<AccessLogsPage onSessionExpired={expired}/>}
   {/* Teslim hataları sekmesi; yeniden deneme formu izne göre. */}
   {/* Müşteriler sekmesi. */}
   {view==='customers'&&<CustomersPage user={user} onSessionExpired={expired}/>}
   {/* Teklifler ve firma bilgileri sekmeleri (Adım 08). */}
   {view==='quotes'&&<QuotesPage user={user} onSessionExpired={expired} onOpenOrder={id=>{open('orders');setOrderFocus(id);}}/>}
   {/* Sipariş, iş emri, parça ve dış proses türü sekmeleri (Adım 09). */}
   {view==='orders'&&<OrdersPage key={orderFocus??'list'} user={user} initialId={orderFocus} onSessionExpired={expired}/>}
   {view==='work-orders'&&<WorkOrdersPage user={user} onSessionExpired={expired}/>}
   {/* Sevkiyat, COC ve denetim (Adım 12). */}
   {view==='shipments'&&<ShipmentsPage user={user} onSessionExpired={expired}/>}
   {/* Atölye ve uygunsuzluklar (Adım 11). */}
   {view==='shop-floor'&&<ShopFloorPage user={user} onSessionExpired={expired}/>}
   {view==='nonconformances'&&<NonconformancesPage onSessionExpired={expired}/>}
   {view==='parts'&&<PartsPage user={user} onSessionExpired={expired}/>}
   {view==='definitions'&&<DefinitionsPage user={user} onSessionExpired={expired}/>}
   {view==='company'&&<CompanyProfilePage canUpdate={canUpdateCompanyProfile(user)} canReadStaff={user.permissions.includes('users.staff.read')} onSessionExpired={expired}/>}
   {view==='deliveries'&&<FailedDeliveriesPage canRetry={canRetryFailedDeliveries(user)} onSessionExpired={expired}/>}
   {/* Kullanıcılar sekmesi; kendi kaydı değişirse oturum bilgisi tazelenir. */}
   {view==='users'&&<UsersPage user={user} onSessionExpired={expired} onSelfChanged={onRefresh}/>}
   {/* Roller sekmesi. */}
   {view==='roles'&&<RolesPage user={user} onSessionExpired={expired} onSelfChanged={onRefresh}/>}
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
   {/* Parola değiştirme bölümü (isteğe bağlı). */}
   <section className="mt-6 max-w-xl rounded-2xl border border-stone-200 bg-white p-6">
    <h2 className="font-semibold">Parolamı değiştir</h2>
    <p className="mt-2 mb-5 text-sm text-slate-500">Parolanız değişince diğer cihazlardaki oturumlarınız kapanır; bu oturum açık kalır.</p>
    <ChangePasswordForm onSessionExpired={expired}/>
   </section>
   {/* Hesap sekmesi sonu. */}
   </>}
  {/* Ana içerik sonu. */}
  </main>
 {/* Sayfa sonu. */}
 </div>;
// Workspace sonu.
}
// Geçici parolayla giriş yapan kullanıcının zorunlu parola değiştirme ekranı (başka işlem yapılamaz).
function ForcedPasswordChange({user,onChanged,onLogout}) {
 // Çıkış isteği sürüyor mu.
 const [busy,setBusy]=useState(false);
 // Çıkış: hata olsa da giriş ekranına dönülür (oturum sunucuda zaten kısıtlı).
 async function logout(){setBusy(true);try{await api('/auth/logout',{method:'POST'});}catch{/* çıkış hatası önemsiz */}finally{setBusy(false);onLogout();}}
 // Ekran.
 return <main className="min-h-screen bg-stone-50 px-6 py-12 text-slate-900"><div className="mx-auto max-w-lg">
  {/* Logo ve çıkış. */}
  <div className="flex items-center justify-between gap-4"><div className="flex items-center gap-3"><Mark/><span className="font-bold">ADMASOL</span></div>
   <button type="button" disabled={busy} onClick={logout} className="rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-100 disabled:opacity-50">Çıkış</button></div>
  {/* Başlık. */}
  <h1 className="mt-10 text-2xl font-semibold">Yeni parola belirleyin</h1>
  <p className="mt-2 text-sm text-slate-500 break-all">{user.email}</p>
  {/* Form. */}
  <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6"><ChangePasswordForm forced onChanged={onChanged} onSessionExpired={()=>onLogout('Oturumunuz sona erdi. Yeniden giriş yapın.')}/></div>
 </div></main>;
// ForcedPasswordChange sonu.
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
 // Çıkış/oturum düşmesi: kullanıcı silinir ve varsa mesaj giriş ekranına aktarılır.
 const logout=message=>{setUser(null);setError(message||'');};
 // Geçici parolayla girildiyse önce parola değiştirilir; başarıda güncel kullanıcıyla çalışma alanına geçilir.
 if(user.must_change_password)return <ForcedPasswordChange user={user} onChanged={setUser} onLogout={logout}/>;
 // Oturum varsa çalışma alanı.
 return <Workspace user={user} onRefresh={refresh} onLogout={logout}/>;
// App sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / kök bileşen ve şimdilik tek ekran dosyası (React 19).
 * Dört durum yönetir: oturum kontrol ediliyor → giriş ekranı (Login) → [geçici parolayla girildiyse zorunlu parola
 * değiştirme (ForcedPasswordChange)] → çalışma alanı (Workspace). Zorunlu adımda backend de izinli uçları 403 ile kapatır.
 * Mimari karar: oturum durumu frontend'de saklanmaz (localStorage/belirteç yok); HttpOnly çerez sunucuda doğrulanır ve
 * sayfa her açıldığında /auth/me ile sorulur. Girişten sonra da /me çağrılarak çerezin gerçekten kabul edildiği doğrulanır.
 * Frontend yetki kararı vermez; düğmeleri izin listesine göre gizlemek yalnız kullanıcı deneyimidir, asıl denetim backend'dedir.
 * Çalışma alanı iki katmanlı gezinir: ana başlıklar (Satış, Üretim, Kalite, Tanımlar, Yönetim, Hesabım) ve seçili başlığın ekranları; izni olmayan
 * ekran ve boş kalan başlık gösterilmez. Ekranlar: hesap (parola değiştirme dahil), kullanıcılar ve roller (features/users),
 * denetim kayıtları ve hassas okumalar (features/audit), teslim hataları (features/settings), müşteriler (features/sales). İzin kaybedilen sekme yerine
 * hesap sekmesi açılır.
 * Henüz router yoktur; hedef mimaride ekranlar frontend/src/features/<modül>/pages altına taşınacak ve bir router
 * (yaklaşık 109 ekran) eklenecektir. Stil Tailwind 4 ile yazılmıştır.
 */
