// React durum (useState) ve yan etki (useEffect) kancaları.
import { Fragment, useEffect, useState } from 'react';
// Backend'e istek atan yardımcı (çerez, başlık ve hata mesajlarını yönetir).
import { api } from './lib/api.js';
import CapsLock from './shared/components/caps-lock.jsx';
// Giriş ekranı arka planı (uydu, yıldızlar, uçak, CNC; logo görselin içinde) ve dik ekranda ayrıca gösterilen parlayan logo (beyaz yazılı).
import loginBackground from './assets/login-background.jpg';
import loginLogo from './assets/login-logo.png';
// Çalışma alanı arka planları (tasarım: admasol-erp 24 Kasım 2026): koyu lacivert ve açık mavi sürüm.
import workspaceDark from './assets/workspace-bg-dark.jpg';
import workspaceLight from './assets/workspace-bg-light.jpg';
// Firma logosu (kenar menüsü): açık temada koyu mavi yazılı; koyu temada giriş ekranındaki beyaz yazılı sürüm (loginLogo).
import companyLogo from './assets/admasol-logo.png';
// Denetim izi ekranları ve menü görünürlüğü yardımcıları.
import BackupPage from './features/backups/BackupPage.jsx';
import { AuditLogsPage,AccessLogsPage,canReadAuditLogs,canReadAccessLogs } from './features/audit/index.js';
// Kullanıcı ve rol yönetimi ekranları ve sekme görünürlüğü.
import { UsersPage,RolesPage,SkillsPage,canReadUsers,canReadRoles } from './features/users/index.js';
// Olay teslimleri (teslim hataları) ekranı ve sekme görünürlüğü.
import { FailedDeliveriesPage,CompanyProfilePage,DefinitionsPage,canReadFailedDeliveries,canRetryFailedDeliveries,canReadCompanyProfile,canUpdateCompanyProfile,
 definitionSections } from './features/settings/index.js';
// Müşteriler ekranı ve sekme görünürlüğü.
import { CustomersPage,QuotesPage,OrdersPage,ShipmentsPage,ReturnsPage,canReadCustomers,canReadQuotes,canReadOrders,canReadShipments,canReadReturns } from './features/sales/index.js';
// İş emirleri ekranı (Adım 09).
import { PartiesPage } from './features/accounting/index.js';
import { PartsPage,PartEngineeringPage,WorkOrdersPage,ShopFloorPage,TrackingPage,canReadWorkOrders,canUseShopFloor,PlanningPage,canUsePlanning } from './features/production/index.js';
// Tezgâh bakımı (K-106).
import { MaintenancePage,canReadMaintenance } from './features/machines/index.js';
// Uygunsuzluk raporları (Adım 11).
import { DocumentsPage,canReadDocuments,NonconformancesPage,canReadNonconformances,QualityDashboardPage,canReadQualityDashboard,ControlPlansPage,canReadControlPlans,CorrectiveActionsPage,canReadCorrectiveActions,FaiReportsPage,canReadFaiReports,AuditsPage,canReadAudits,CmmProgramsPage,canReadCmmPrograms,ColumnMappingsPage,canReadColumnMappings,HoldsPage,canReadHolds,ManagementReviewsPage,canReadManagementReviews,RisksPage,ObjectivesPage,canReadObjectives,canReadRisks,ScrapPage,canReadScrap,SuspectMaterialPage,canReadSuspectMaterial } from './features/quality/index.js';
// Tedarikçiler (Satın alma) ve dış proses gönderimi / GKK.
import { clearUnsavedDrafts } from './shared/unsaved-drafts.js';
import { SuppliersPage,PurchaseOrdersPage,SupplierEvaluationsPage,canReadSuppliers,canReadPurchaseRequests,canReadPurchaseOrders,canReadEvaluations } from './features/purchasing/index.js';
import { ExternalPage,canReadDispatches } from './features/external/index.js';
// Depo (stok kartları, lotlar / GKK, tahsis ve çıkış).
import { StockPage,canReadStock } from './features/stock/index.js';
// Kendi parolasını değiştirme formu.
import { ChangePasswordForm } from './features/auth/index.js';
// Giriş sonrası ana sayfa (üretim özeti) ve kenar menüsü ikonları.
import { HomePage } from './features/dashboard/index.js';
import { Icon } from './shell/icons.jsx';

// Logo işareti: turkuaz kare içinde 'A' harfi; ekran okuyucudan gizli.
function Mark() {
 // Süs amaçlı simge döner.
 return <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-teal-400 text-slate-950 font-black text-xl">A</span>;
// Mark sonu.
}
// Giriş ekranı; başarılı girişte onLogin'e kullanıcıyı verir.
function Login({onLogin,initialError}) {
 // "Beni hatırla": yalnız e-posta bu tarayıcıda saklanır (parola asla saklanmaz). Depolama kapalıysa sessizce atlanır.
 const REMEMBER_KEY='admasol_login_email';
 const stored=(()=>{try{return localStorage.getItem(REMEMBER_KEY)||'';}catch{return '';}})();
 // E-posta alanının değeri (hatırlanan e-posta varsa o).
 const [email,setEmail]=useState(stored);
 // Parola alanının değeri.
 const [password,setPassword]=useState('');
 // Parola görünür mü (göz düğmesi).
 const [visible,setVisible]=useState(false);
 // E-posta hatırlansın mı.
 const [remember,setRemember]=useState(Boolean(stored));
 // "Şifremi unuttum" bilgisi açık mı (parola sıfırlama yönetici üzerinden; ekranda sahte sıfırlama yok).
 const [forgot,setForgot]=useState(false);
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
   // E-posta tercihe göre hatırlanır veya silinir.
   try{if(remember)localStorage.setItem(REMEMBER_KEY,email.trim());else localStorage.removeItem(REMEMBER_KEY);}catch{/* depolama kapalı */}
   // /me ile oturum doğrulanır, parola bellekten silinir, kullanıcı üst bileşene verilir.
   const data=await api('/auth/me');setPassword('');onLogin(data.user);
  // Hata mesajı ekrana yazılır.
  } catch(e) {setError(e.message);}
  // Her durumda form kilidi açılır.
  finally {setBusy(false);}
 // submit sonu.
 }
 // Alçak ekran (yatay telefon, [@media(max-height:560px)]): kart sıkışır, simge gizlenir, logo küçülür. Sınıflar Tailwind'in görmesi için tam yazılır.
 // Şeffaf giriş kutusu (buzlu cam kartın içinde).
 // login-input: tarayıcının otomatik doldurduğu alan (kayıtlı parola / e-posta) da aynı saydam görünümde kalır (index.css).
 const input='login-input w-full rounded-lg border border-white/20 bg-white/10 py-2.5 pl-10 text-sm text-white placeholder-sky-100/60 outline-none transition focus:border-sky-300 focus:bg-white/15 focus:ring-2 focus:ring-sky-400/50 disabled:opacity-60';
 const icon='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-200/70';
 // Sayfa: önceki tam ekran görsel (uydu, yıldızlar, uçak, CNC; logo görselin içinde) + HTML tasarımındaki mavi buzlu cam kart.
 // Yatay ekran (bilgisayar, TV, yatay telefon): görsel ortalanır, logo görselde görünür, kart sağda.
 // Dik ekran (telefon, dik tablet): görsel uçak/uydu tarafına kaydırılır (görseldeki logo kesik görünmesin), logo kartın üstünde ayrıca gösterilir.
 // Televizyon: index.css kök yazı boyutunu büyütür (her şey orantılı).
 return <main className="relative flex min-h-dvh items-center justify-center overflow-x-hidden bg-[#020a1f] p-5 text-white antialiased lg:p-12 [@media(orientation:landscape)]:justify-end [@media(orientation:landscape)]:pr-[6vw] [@media(max-height:560px)]:py-3">
  {/* Arka plan görseli (süs) ve okunurluk için koyu geçiş: dik ekranda tamamı, yatay ekranda yalnız kartın olduğu sağ taraf koyulaşır. */}
  <img src={loginBackground} alt="" aria-hidden="true" className="fixed inset-0 h-full w-full object-cover object-[80%_center] [@media(orientation:landscape)]:object-center"/>
  <div aria-hidden="true" className="fixed inset-0 bg-[#020a1f]/50 [@media(orientation:landscape)]:bg-transparent [@media(orientation:landscape)]:bg-gradient-to-r [@media(orientation:landscape)]:from-transparent [@media(orientation:landscape)]:via-[#020a1f]/10 [@media(orientation:landscape)]:to-[#020a1f]/60"/>
  <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-8 [@media(orientation:landscape)]:max-w-[26rem] [@media(max-height:560px)]:max-w-[22rem]">
   {/* Marka (sayfa başlığı): dik ekranda parlayan logo; yatay ekranda logo arka plandadır, başlık yalnız ekran okuyucu içindir. */}
   <h1 className="w-full [@media(orientation:landscape)]:sr-only"><img src={loginLogo} alt="ADMASOL – Advanced Machining Solutions" draggable="false"
    className="mx-auto h-auto w-72 max-w-full select-none drop-shadow-[0_0_14px_rgba(96,165,250,.55)] sm:w-96"/></h1>
   {/* Mavi buzlu cam kart. */}
   <section aria-labelledby="login-title" className={'w-full rounded-2xl border border-[rgba(147,197,253,.28)] bg-[rgba(30,64,175,.22)] p-7 shadow-[0_25px_60px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.12)] backdrop-blur-[18px] sm:p-9 [@media(max-height:560px)]:p-5'}>
    {/* Kullanıcı simgesi. */}
    <div aria-hidden="true" className={'mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-sky-300/40 to-blue-600/40 ring-1 ring-white/30 [@media(max-height:560px)]:hidden'}>
     <svg className="h-10 w-10 text-white/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>
    </div>
    <h2 id="login-title" className={'mt-4 text-center text-lg font-medium [@media(max-height:560px)]:mt-0'}>Hoş Geldiniz</h2>
    {/* Giriş formu; gönderimde submit çalışır. */}
    <form onSubmit={submit} className={'mt-6 space-y-4 [@media(max-height:560px)]:mt-3 [@media(max-height:560px)]:space-y-3'}>
     {/* E-posta: tarayıcı otomatik doldurma için 'username', en çok 254 karakter, istek sürerken kilitli. */}
     <div className="relative"><label htmlFor="email" className="sr-only">E-posta adresi</label>
      <svg aria-hidden="true" className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>
      <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy}
       value={email} onChange={e=>setEmail(e.target.value)} placeholder="E-posta adresi" className={input+' pr-3'}/></div>
     {/* Parola: görünürlüğe göre text/password, en çok 128 karakter. */}
     <div className="relative"><label htmlFor="password" className="sr-only">Parola</label>
      <svg aria-hidden="true" className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
      <input id="password" name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={128}
       disabled={busy} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Parola" className={input+' pr-10'}/>
      {/* Parolayı göster/gizle (göz); ekran okuyucuya durumunu bildirir. */}
      <button type="button" aria-controls="password" aria-pressed={visible} aria-label={visible?'Parolayı gizle':'Parolayı göster'} onClick={()=>setVisible(!visible)}
       className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-200/70 hover:text-white focus-visible:outline-2">
       <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>{visible&&<path d="M4 4l16 16"/>}</svg>
      </button></div>
     <CapsLock/>
     {/* Beni hatırla (yalnız e-posta) ve şifremi unuttum (yönetici bilgisi). */}
     <div className="flex items-center justify-between text-xs text-sky-100/80">
      <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={remember} disabled={busy} onChange={e=>setRemember(e.target.checked)}
       className="h-3.5 w-3.5 rounded border-white/30 bg-white/10 accent-sky-400"/>Beni Hatırla</label>
      <button type="button" aria-expanded={forgot} onClick={()=>setForgot(!forgot)} className="hover:text-white hover:underline">Şifremi Unuttum</button>
     </div>
     {forgot&&<p role="status" className="rounded-lg bg-white/10 px-3 py-2 text-center text-xs leading-5 text-sky-50">Parolanızı sistem yöneticiniz sıfırlar. Yöneticinize başvurun; size geçici parola verilir ve ilk girişte değiştirmeniz istenir.</p>}
     {/* Hata varsa uyarı kutusu (ekran okuyucu hemen okur). */}
     {error&&<div role="alert" className="rounded-lg border border-red-300/40 bg-red-950/50 px-3 py-2 text-center text-xs leading-5 text-red-100">{error}</div>}
     {/* Gönder düğmesi; istek sürerken devre dışı. */}
     <button disabled={busy} className="w-full rounded-lg bg-gradient-to-b from-blue-500 to-blue-700 py-2.5 text-sm font-semibold shadow-lg shadow-blue-900/50 transition hover:from-sky-400 hover:to-blue-600 hover:shadow-sky-500/30 active:scale-[.98] focus:outline-none focus:ring-2 focus:ring-sky-300/70 disabled:opacity-60">
      {busy?'Giriş yapılıyor…':'Giriş Yap'}
     </button>
    </form>
    <p className={'mt-6 text-center text-[0.6875rem] text-sky-100/60 [@media(max-height:560px)]:mt-3'}>© {new Date().getFullYear()} Admasol Mühendislik</p>
   </section>
  </div>
 {/* Sayfa sonu. */}
 </main>;
// Login sonu.
}
// Üst çubuktaki ekran arama kutusu: kullanıcının açabildiği ekranları adına göre bulur (Ctrl+K ile odaklanır, Enter ilk sonucu açar).
// Kayıt araması (iş emri, parça, müşteri) için backend yok; kutu yalnız ekran bulur, sahte sonuç göstermez.
function ScreenSearch({screens,onOpen}) {
 const [text,setText]=useState('');
 const [open,setOpen]=useState(false);
 const [active,setActive]=useState(0);
 const fold=value=>value.toLocaleLowerCase('tr-TR');
 const results=text.trim()?screens.filter(([, label,group])=>fold(label+' '+group).includes(fold(text.trim()))).slice(0,8):[];
 // Ctrl+K / Cmd+K: kutuya odaklan.
 useEffect(()=>{const onKey=event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();document.getElementById('screen-search')?.focus();}};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[]);
 const choose=key=>{onOpen(key);setText('');setOpen(false);document.getElementById('screen-search')?.blur();};
 const onKeyDown=event=>{
  if(event.key==='ArrowDown'){event.preventDefault();setActive(i=>Math.min(i+1,results.length-1));}
  else if(event.key==='ArrowUp'){event.preventDefault();setActive(i=>Math.max(i-1,0));}
  else if(event.key==='Enter'&&results[active]){event.preventDefault();choose(results[active][0]);}
  else if(event.key==='Escape'){setText('');setOpen(false);event.currentTarget.blur();}
 };
 return <div className="relative hidden min-w-[12rem] flex-[0_1_21rem] md:block">
  <label className="glass-control flex h-11 items-center gap-2.5 rounded-xl px-3.5 text-[var(--muted-2)]">
   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
   <span className="sr-only">Ekran ara</span>
   <input id="screen-search" type="search" role="combobox" aria-expanded={open&&results.length>0} aria-controls="screen-search-list" autoComplete="off"
    value={text} placeholder="Ekran ara…" onChange={e=>{setText(e.target.value);setActive(0);setOpen(true);}}
    onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} onKeyDown={onKeyDown}
    className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--muted-2)]"/>
   <kbd className="hidden rounded-md border border-[var(--line-2)] px-1.5 py-0.5 text-[11px] lg:inline">Ctrl K</kbd>
  </label>
  {open&&text.trim()&&<ul id="screen-search-list" role="listbox" className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-xl border border-[var(--line-2)] bg-[var(--surface-solid)] py-1 shadow-[var(--shadow)]">
   {results.length?results.map(([key,label,group],i)=><li key={key} role="option" aria-selected={i===active}>
    <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>choose(key)} onMouseEnter={()=>setActive(i)}
     className={'flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm '+(i===active?'bg-[var(--accent)]/15 text-[var(--text)]':'text-[var(--text-2)]')}>
     <span>{label}</span><span className="text-[11px] text-[var(--muted)]">{group}</span></button></li>)
   :<li className="px-3.5 py-2 text-sm text-[var(--muted)]">Eşleşen ekran yok.</li>}
  </ul>}
 </div>;
}
// Giriş sonrası çalışma alanı: hesap bilgileri, roller, izinler, çıkış.
function Workspace({user,onLogout,onRefresh}) {
 // İstek sürüyor mu.
 const [busy,setBusy]=useState(false);
 // Hata mesajı.
 const [error,setError]=useState('');
 // Sunucudan getirilen izin kataloğu (henüz getirilmediyse null).
 const [catalog,setCatalog]=useState(null);
 // Seçilen ekran; girişte Ana Sayfa açılır.
 const [selectedView,setView]=useState('home');
 // Telefonda kenar menüsü (çekmece) açık mı.
 const [drawer,setDrawer]=useState(false);
 // Teklif ekranından açılan sipariş (sekmeler arası geçiş; router yok).
 const [orderFocus,setOrderFocus]=useState(null);
 // DÖF ekranında açılacak kayıt (UYG raporundan geçiş).
 const [capaFocus,setCapaFocus]=useState(null);
 // Kenar menüsü: ana başlıklar ve altlarındaki ekranlar; yalnız kullanıcının görebildikleri kalır (yalnız arayüz; asıl denetim sunucuda).
 const groups=[
  ['home','Ana Sayfa',[['home','Ana Sayfa',true]]],
  ['sales','Satış',[['quotes','Teklifler',canReadQuotes(user)],['orders','Siparişler',canReadOrders(user)],['shipments','Sevkiyat',canReadShipments(user)]]],
  ['production','Üretim',[['work-orders','İş emirleri',canReadWorkOrders(user)],['tracking','Takip tablosu',canReadWorkOrders(user)],['planning','Planlama',canUsePlanning(user)],['external','Dış proses',canReadDispatches(user)],['shop-floor','Atölye',canUseShopFloor(user)],['maintenance','Bakım',canReadMaintenance(user)]]],
  ['quality','Kalite',[['quality-home','Kalite ana ekranı',canReadQualityDashboard(user)],['nonconformances','Uygunsuzluklar',canReadNonconformances(user)],['returns','Müşteri iadeleri',canReadReturns(user)],['control-plans','Balon listeleri',canReadControlPlans(user)],['corrective-actions','DÖF (CAPA)',canReadCorrectiveActions(user)],['fai-reports','FAI raporları',canReadFaiReports(user)],['audits','Denetimler',canReadAudits(user)],['documents','Dokümanlar',canReadDocuments(user)],['cmm-programs','CMM programları',canReadCmmPrograms(user)],['holds','Kalite blokajları',canReadHolds(user)],['management-reviews','Yönetim gözden geçirmesi',canReadManagementReviews(user)],['objectives','Kalite hedefleri',canReadObjectives(user)],['risks','Risk ve fırsatlar',canReadRisks(user)],['scrap','Hurda',canReadScrap(user)],['suspect-material','Şüpheli malzeme',canReadSuspectMaterial(user)]]],
  ['purchasing','Satın alma',[['purchase-orders','Talepler ve siparişler',canReadPurchaseOrders(user)||canReadPurchaseRequests(user)],['supplier-evaluations','Tedarikçi değerlendirme',canReadEvaluations(user)]]],
  ['stock','Depo',[['stock','Depo',canReadStock(user)]]],
  // Tanım listeleri doğrudan alt ekranlardır (ara "Tanımlar" sekmesi yok); anahtar 'def:<liste>'.
  // Müşteriler ve tedarikçiler de Tanımlar altında (ekran anahtarları değişmedi).
  ['definitions','Tanımlar',[
   ['parties','Cari kartlar',user.permissions.includes('accounting.parties.read')],
   ['parts','Parça kartları',user.permissions.includes('production.parts.read')],
   ['part-revisions','Revizyon, rota, reçete',user.permissions.includes('production.parts.read')],
   ['skills','Personel yetkinlikleri',user.permissions.includes('users.skills.read')],
   ['customers','Müşteriler',canReadCustomers(user)],['suppliers','Tedarikçiler',canReadSuppliers(user)],...definitionSections(user).map(([key,label])=>['def:'+key,label,true]),['column-mappings','CMM rapor ayarı',canReadColumnMappings(user)],['company','Firma bilgileri',canReadCompanyProfile(user)]]],
  ['admin','Yönetim',[['backups','Yedekleme ve geri yükleme',user.roles.includes('system_admin')&&canReadAuditLogs(user)],['users','Kullanıcılar',canReadUsers(user)],['roles','Roller',canReadRoles(user)],['audit','Denetim kayıtları',canReadAuditLogs(user)],
   ['access','Hassas okumalar',canReadAccessLogs(user)],['deliveries','Teslim hataları',canReadFailedDeliveries(user)]]],
  ['account','Hesabım',[['account','Hesap & erişim',true]]],
 ].map(([key,label,items])=>[key,label,items.filter(([,,visible])=>visible)]).filter(([,,items])=>items.length);
 const tabs=groups.flatMap(([,,items])=>items);
 // İzin kaybedildiyse (ör. rol değişikliği) görünmeyen ekran yerine Ana Sayfa açılır.
 const view=tabs.some(([key])=>key===selectedView)?selectedView:'home';
 // Açık ekranın ana başlığı ve adı (üst çubuk).
 const group=groups.find(([,,items])=>items.some(([key])=>key===view));
 const currentLabel=tabs.find(([key])=>key===view)?.[1]??'Ana Sayfa';
 // Kenar menüsünde açık (genişletilmiş) başlıklar; açık ekranın başlığı her zaman açıktır.
 const [expanded,setExpanded]=useState(()=>new Set());
 const isOpen=key=>expanded.size?expanded.has(key):group?.[0]===key;
 // Akordeon: bir başlık açılınca diğerleri kapanır (açık ekranın başlığı yine görünür).
 const toggle=key=>setExpanded(set=>set.has(key)?new Set():new Set([key]));
 // Ekran açar; telefonda çekmece kapanır.
 // visit: her açılışta artar; ekran anahtarı değiştiği için açık ekran (ör. Atölye'de bir iş) kapanıp ana görünümüne döner.
 const [visit,setVisit]=useState(0);
 const open=key=>{setView(key);setVisit(n=>n+1);setOrderFocus(null);setCapaFocus(null);setDrawer(false);setExpanded(new Set());};
 // Kenar menüsü bölümleri ve başlık ikonları (tasarım: GENEL / YÖNETİM).
 const SECTIONS=[['GENEL',['home','sales','production','quality','stock','purchasing']],['YÖNETİM',['definitions','admin','account']]];
 const GROUP_ICONS={home:'home',sales:'sales',production:'orders',quality:'quality',purchasing:'purchase',stock:'stock',definitions:'settings',admin:'users',account:'user'};
 // Kullanıcı baş harfleri (üst çubuk rozeti).
 const initials=(user.full_name||user.email||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toLocaleUpperCase('tr-TR')).join('');
 const dark=view==='home'||view==='tracking'||view==='external'||view==='stock';
 // Görünüm teması (koyu / açık): kişisel tercih, yalnız bu tarayıcıda saklanır; varsayılan koyu.
 const [theme,setTheme]=useState(()=>{try{return localStorage.getItem('erp-theme')==='light'?'light':'dark';}catch{return 'dark';}});
 const switchTheme=()=>{const next=theme==='light'?'dark':'light';setTheme(next);try{localStorage.setItem('erp-theme',next);}catch{/* tarayıcı saklamayı engelliyorsa yalnız bu oturumda */}};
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
 // Kenar menüsü öğesi (ikonlu satır; renkler index.css .nav-item, seçili ekran aria-current ile).
 const navItem=()=>'nav-item flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm';
 // Ekran araması için liste: [anahtar, ekran adı, ana başlık].
 const searchable=groups.flatMap(([,groupLabel,items])=>items.map(([key,label])=>[key,label,groupLabel]));
 // Üst çubuk başlığı: Ana Sayfada selamlama ve tarih (tasarım), diğer ekranlarda ana başlık + ekran adı.
 const hour=Number(new Date().toLocaleString('en-GB',{hour:'2-digit',hour12:false,timeZone:'Europe/Istanbul'}));
 const hello=hour<12?'Günaydın':hour<18?'İyi günler':'İyi akşamlar';
 const firstName=(user.full_name||'').trim().split(/\s+/)[0];
 const today=new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long',timeZone:'Europe/Istanbul'});
 // Sayfa kapsayıcısı: tasarımdaki arka plan görseli (koyu / açık), solda cam kenar menüsü (telefonda çekmece), üstte başlık + arama + kullanıcı, içerik.
 // Tema .theme-dark / .theme-light (index.css); ekranların açık renk sınıfları orada iki temaya çevrilir.
 return <div className={(theme==='light'?'theme-light':'theme-dark')+' min-h-dvh text-slate-900'}
  style={{backgroundColor:'var(--app-bg)',backgroundImage:`url(${theme==='light'?workspaceLight:workspaceDark})`,backgroundSize:'cover',backgroundPosition:'center',backgroundAttachment:'fixed'}}>
  {/* Telefonda çekmece açıkken arka plan (dokununca kapanır). */}
  {drawer&&<div aria-hidden="true" onClick={()=>setDrawer(false)} className="fixed inset-0 z-30 bg-black/50 lg:hidden"/>}
  {/* Kenar menüsü. */}
  <aside className={'app-side fixed inset-y-0 left-0 z-40 flex w-64 flex-col transition-transform lg:translate-x-0 '+(drawer?'translate-x-0':'-translate-x-full')}>
   {/* Marka. */}
   <div className="flex items-center gap-2 px-5 pb-6 pt-5">
    <img src={theme==='light'?companyLogo:loginLogo} alt="ADMASOL – Advanced Machining Solutions" draggable="false"
     className={'h-auto max-h-[4.75rem] w-full min-w-0 select-none object-contain object-left'+(theme==='light'?'':' drop-shadow-[0_0_10px_rgba(96,165,250,.35)]')}/>
    <button type="button" aria-label="Menüyü kapat" onClick={()=>setDrawer(false)} className="ml-auto rounded-lg p-1.5 text-[var(--side-text)] hover:bg-[var(--side-hover)] lg:hidden"><Icon name="close"/></button>
   </div>
   {/* Bölümler (GENEL / YÖNETİM); tek ekranlı başlık doğrudan açılır, çok ekranlı başlık genişler. */}
   <nav aria-label="Ana menü" className="flex-1 overflow-y-auto px-3 pb-6 [scrollbar-color:var(--side-line)_transparent] [scrollbar-width:thin]">{SECTIONS.map(([title,keys])=>{
    const items=keys.map(key=>groups.find(g=>g[0]===key)).filter(Boolean);
    if(!items.length) return null;
    return <div key={title} className="mb-6">
     <p className="px-3 pb-2 text-[11px] font-semibold tracking-[1.2px] text-[var(--side-label)]">{title}</p>
     <ul className="space-y-1">{items.map(([key,label,screens])=>screens.length===1
      ?<li key={key}><button type="button" aria-current={view===screens[0][0]?'page':undefined} onClick={()=>open(screens[0][0])} className={navItem()}>
        <Icon name={GROUP_ICONS[key]}/><span>{key==='account'?'Hesabım':screens[0][1]}</span></button></li>
      :<li key={key}>
        <button type="button" aria-expanded={isOpen(key)} onClick={()=>toggle(key)} className={navItem()+(group?.[0]===key?' !text-[var(--side-strong)]':'')}>
         <Icon name={GROUP_ICONS[key]}/><span className="flex-1">{label}</span>
         <Icon name="chevron" size={14} className={'transition-transform '+(isOpen(key)?'rotate-90':'')}/></button>
        {isOpen(key)&&<ul className="mt-1 ml-5 space-y-0.5 border-l border-[var(--side-line)] pl-3">{screens.map(([screen,screenLabel])=><li key={screen}>
         <button type="button" aria-current={view===screen?'page':undefined} onClick={()=>open(screen)}
          className="nav-item w-full rounded-lg px-3 py-2 text-left text-[13px]">{screenLabel}</button></li>)}</ul>}
       </li>)}</ul>
    </div>;})}</nav>
  </aside>
  {/* Sağ taraf: üst çubuk + içerik. */}
  <div className="lg:pl-64">
   <header className={'mx-auto flex flex-wrap items-center gap-3 px-4 pt-6 sm:gap-4 sm:px-8 '+(dark?'max-w-[90rem]':'max-w-6xl')}>
    <button type="button" aria-label="Menüyü aç" onClick={()=>setDrawer(true)} className="glass-control grid h-11 w-11 place-items-center rounded-xl lg:hidden"><Icon name="menu" size={20}/></button>
    {/* Başlık: Ana Sayfada selamlama + tarih; diğer ekranlarda ana başlık + ekran adı. */}
    <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1 text-[var(--text)]">
     {view==='home'
      ?<><h1 className="font-display truncate text-[28px] font-semibold leading-tight">{hello}{firstName?`, ${firstName}`:''}</h1>
        <p className="text-sm text-[var(--muted)]">{today} · Üretim genel görünümü</p></>
      :<><p className="text-[11px] font-semibold uppercase tracking-[1.2px] text-[var(--muted-2)]">{group&&group[1]!==currentLabel?group[1]:'ADMASOL · ERP + MES'}</p>
        <p className="font-display truncate text-2xl font-semibold leading-tight">{currentLabel}</p></>}
    </div>
    <ScreenSearch screens={searchable} onOpen={open}/>
    {/* Tema değiştir (koyu / açık). */}
    <button type="button" onClick={switchTheme} aria-label={theme==='light'?'Koyu temaya geç':'Açık temaya geç'} title={theme==='light'?'Koyu tema':'Açık tema'}
     className="glass-control grid h-11 w-11 place-items-center rounded-xl hover:text-[var(--text)]"><Icon name={theme==='light'?'moon':'sun'} size={20}/></button>
    {/* Kullanıcı (Hesabım açar) ve güvenli çıkış. */}
    <button type="button" onClick={()=>open('account')} className="glass-control flex h-11 items-center gap-2.5 rounded-xl pl-1.5 pr-3 hover:text-[var(--text)]" title="Hesabım">
     <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--accent)] text-[13px] font-semibold text-white">{initials}</span>
     <span className="hidden text-left sm:block"><span className="block text-[13px] font-semibold leading-4 text-[var(--text)]">{user.full_name}</span><span className="block text-[11px] text-[var(--muted)]">{user.roles[0]??user.email}</span></span>
    </button>
    <button type="button" onClick={logout} disabled={busy} title="Güvenli çıkış" aria-label="Güvenli çıkış" className="glass-control grid h-11 w-11 place-items-center rounded-xl hover:text-[var(--text)] disabled:opacity-50">
     <Icon name="logout" size={20}/></button>
   </header>
  {/* Ana içerik. */}
  <main className={'mx-auto px-4 pb-10 pt-6 sm:px-8 '+(dark?'max-w-[90rem]':'max-w-6xl')}>
   {/* Menüden bir ekran her açıldığında (aynı ekrana tekrar basınca da) ekran baştan kurulur: ana sayfasına döner. */}
   <Fragment key={view+':'+visit}>
   {/* Ana Sayfa: giriş sonrası varsayılan ekran; kartlar ilgili ekranlara yönlendirir. */}
   {view==='home'&&<HomePage user={user} onSessionExpired={expired} onNavigate={key=>{if(tabs.some(([k])=>k===key))open(key);}}/>}
   {view==='home'&&error&&<p role="alert" className="mt-4 rounded-xl bg-red-950/60 p-4 text-sm text-red-100">{error}</p>}
   {/* Denetim kayıtları sekmesi. */}
   {view==='backups'&&<BackupPage user={user} onSessionExpired={expired}/>}
   {view==='audit'&&<AuditLogsPage onSessionExpired={expired}/>}
   {/* Hassas okuma kayıtları sekmesi. */}
   {view==='access'&&<AccessLogsPage onSessionExpired={expired}/>}
   {/* Teslim hataları sekmesi; yeniden deneme formu izne göre. */}
   {/* Müşteriler sekmesi. */}
   {view==='parties'&&<PartiesPage user={user} onSessionExpired={expired}/>}
   {view==='parts'&&<PartsPage user={user} onSessionExpired={expired}/>}
   {view==='part-revisions'&&<PartEngineeringPage user={user} onSessionExpired={expired}/>}
   {view==='skills'&&<SkillsPage user={user} onSessionExpired={expired}/>}
   {view==='customers'&&<CustomersPage user={user} onSessionExpired={expired}/>}
   {/* Teklifler ve firma bilgileri sekmeleri (Adım 08). */}
   {view==='quotes'&&<QuotesPage user={user} onSessionExpired={expired} onOpenOrder={id=>{open('orders');setOrderFocus(id);}}/>}
   {/* Sipariş, iş emri, parça ve dış proses türü sekmeleri (Adım 09). */}
   {view==='orders'&&<OrdersPage key={orderFocus??'list'} user={user} initialId={orderFocus} onSessionExpired={expired}/>}
   {view==='work-orders'&&<WorkOrdersPage user={user} onSessionExpired={expired}/>}
   {/* Üretim / Parça Takip Tablosu. */}
   {view==='tracking'&&<TrackingPage onSessionExpired={expired}/>}
   {/* Sevkiyat, COC ve denetim (Adım 12). */}
   {view==='shipments'&&<ShipmentsPage user={user} onSessionExpired={expired}/>}
   {/* Atölye ve uygunsuzluklar (Adım 11). */}
   {view==='shop-floor'&&<ShopFloorPage user={user} onSessionExpired={expired}/>}
   {view==='planning'&&<PlanningPage user={user} onSessionExpired={expired}/>}
   {view==='maintenance'&&<MaintenancePage user={user} onSessionExpired={expired}/>}
   {view==='fai-reports'&&<FaiReportsPage user={user} onSessionExpired={expired}/>}
   {view==='cmm-programs'&&<CmmProgramsPage user={user} onSessionExpired={expired}/>}
   {view==='column-mappings'&&<ColumnMappingsPage user={user} onSessionExpired={expired}/>}
   {view==='holds'&&<HoldsPage user={user} onSessionExpired={expired}/>}
   {view==='audits'&&<AuditsPage user={user} onSessionExpired={expired} onOpenCapa={id=>{open('corrective-actions');setCapaFocus(id);}}/>}
   {view==='management-reviews'&&<ManagementReviewsPage user={user} onSessionExpired={expired} onOpenCapa={id=>{open('corrective-actions');setCapaFocus(id);}}/>}
   {view==='scrap'&&<ScrapPage user={user} onSessionExpired={expired}/>}
   {view==='documents'&&<DocumentsPage user={user} onSessionExpired={expired}/>}
   {view==='suspect-material'&&<SuspectMaterialPage user={user} onSessionExpired={expired}/>}
   {view==='objectives'&&<ObjectivesPage user={user} onSessionExpired={expired} onOpenCapa={id=>{open('corrective-actions');setCapaFocus(id);}}/>}
   {view==='risks'&&<RisksPage user={user} onSessionExpired={expired} onOpenCapa={id=>{open('corrective-actions');setCapaFocus(id);}}/>}
   {view==='quality-home'&&<QualityDashboardPage user={user} onSessionExpired={expired} onOpen={open}/>}
   {view==='returns'&&<ReturnsPage user={user} onSessionExpired={expired} onOpenNonconformances={canReadNonconformances(user)?()=>open('nonconformances'):null}/>}
   {view==='nonconformances'&&<NonconformancesPage user={user} onSessionExpired={expired} onOpenCapa={id=>{open('corrective-actions');setCapaFocus(id);}}/>}
   {view==='corrective-actions'&&<CorrectiveActionsPage key={(capaFocus??'list')+':'+visit} user={user} initialId={capaFocus} onSessionExpired={expired}/>}
   {view==='control-plans'&&<ControlPlansPage user={user} onSessionExpired={expired}/>}
   {/* Dış proses gönderimi, dönüş, GKK ve tedarikçiler. */}
   {view==='external'&&<ExternalPage user={user} onSessionExpired={expired}/>}
   {view==='suppliers'&&<SuppliersPage user={user} onSessionExpired={expired}/>}
   {view==='purchase-orders'&&<PurchaseOrdersPage user={user} onSessionExpired={expired}/>}
   {view==='supplier-evaluations'&&<SupplierEvaluationsPage user={user} onSessionExpired={expired}/>}
   {view==='stock'&&<StockPage user={user} onSessionExpired={expired}/>}
   {view.startsWith('def:')&&<DefinitionsPage key={view} user={user} section={view.slice(4)} onSessionExpired={expired}/>}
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
    <ul className="mt-4 space-y-4 text-sm text-slate-600">{user.permissions.map(x=><li key={x} className="break-all">{x}</li>)}</ul>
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
   </Fragment></main>
  </div>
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
 // Kaydedilmemiş teklif / sipariş değişiklikleri bellekten silinir (aynı tarayıcıda başka kullanıcı görmesin).
 const logout=message=>{clearUnsavedDrafts();setUser(null);setError(message||'');};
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
