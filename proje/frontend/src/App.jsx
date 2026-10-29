import { useEffect, useState } from 'react';
import { api } from './lib/api.js';

function Mark() {
 return <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-teal-400 text-slate-950 font-black text-xl">A</span>;
}
function Login({onLogin,initialError}) {
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [visible,setVisible]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(initialError||'');
 async function submit(event) {
  event.preventDefault(); if(busy)return;
  setBusy(true);setError('');
  try {
   await api('/auth/login',{method:'POST',body:{email,password}});
   // Cookie tarayıcıda kabul edildi mi? Yalnız login JSON'una güvenme.
   const data=await api('/auth/me');setPassword('');onLogin(data.user);
  } catch(e) {setError(e.message);}
  finally {setBusy(false);}
 }
 return <main className="min-h-screen bg-stone-50 text-slate-950 lg:grid lg:grid-cols-2">
  <aside className="relative flex flex-col justify-between overflow-hidden bg-slate-950 p-8 text-white sm:p-12 lg:min-h-screen lg:p-16">
   <div className="flex items-center gap-3"><Mark/><div className="font-semibold tracking-wider">ADMASOL <span className="block text-xs font-normal tracking-[.2em] text-slate-400">ERP + MES</span></div></div>
   <div className="py-12 lg:py-20">
    <p className="mb-6 text-xs font-semibold uppercase tracking-[.22em] text-teal-300">Talaşlı imalat yönetimi</p>
    <h1 className="max-w-lg text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">İşin başından<br/>son parçasına.</h1>
    <p className="mt-6 max-w-md leading-7 text-slate-400">Ekibinizin ortak çalışma alanına güvenli giriş yapın.</p>
    <div className="mt-10 flex flex-wrap gap-3 text-xs text-slate-300">
     {['Kimlik doğrulama','Rol tabanlı erişim','Oturum kontrolü'].map(x=><span key={x} className="rounded-full border border-slate-700 px-4 py-2">{x}</span>)}
    </div>
   </div>
   <p className="text-xs text-slate-500">Yetkili personel erişimi • Ofis çalışma alanı</p>
  </aside>
  <section className="flex items-center justify-center px-6 py-12 sm:px-12">
   <div className="w-full max-w-md">
    <p className="text-sm font-medium text-teal-700">Hesabınıza erişin</p>
    <h2 className="mt-3 text-3xl font-semibold tracking-tight">Çalışma alanına giriş</h2>
    <p className="mt-3 text-sm leading-6 text-slate-500">Sistem yöneticinizin oluşturduğu hesabı kullanın.</p>
    <form onSubmit={submit} className="mt-9 space-y-6">
     <div><label htmlFor="email" className="mb-2 block text-sm font-medium">E-posta adresi</label>
      <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} disabled={busy}
       value={email} onChange={e=>setEmail(e.target.value)} placeholder="ad.soyad@sirket.com" className="field"/></div>
     <div><label htmlFor="password" className="mb-2 block text-sm font-medium">Parola</label>
      <div className="relative"><input id="password" name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={128}
       disabled={busy} value={password} onChange={e=>setPassword(e.target.value)} className="field pr-24"/>
       <button type="button" aria-controls="password" aria-pressed={visible} onClick={()=>setVisible(!visible)}
        className="absolute right-3 top-3 rounded px-2 py-1 text-xs font-medium text-slate-600 focus-visible:outline-2">{visible?'Gizle':'Göster'}</button></div>
     </div>
     {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800">{error}</div>}
     <button disabled={busy} className="w-full rounded-xl bg-teal-800 px-5 py-3.5 font-semibold text-white transition hover:bg-teal-900 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700">
      {busy?'Giriş kontrol ediliyor…':'Giriş yap →'}
     </button>
    </form>
    <p className="mt-6 text-xs leading-6 text-slate-500">Hesabınız yoksa veya parolanızı unuttuysanız sistem yöneticinize başvurun.</p>
    <div className="mt-10 border-t border-stone-200 pt-5 text-xs leading-5 text-slate-400">Ortak bilgisayarda işiniz bittiğinde çıkış yapın. Oturum, 30 dakika işlem yapılmadığında sona erer.</div>
   </div>
  </section>
 </main>;
}
function Workspace({user,onLogout,onRefresh}) {
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [catalog,setCatalog]=useState(null);
 const allowed=user.permissions.includes('system.permissions.read');
 async function logout() {
  setBusy(true);setError('');
  try {await api('/auth/logout',{method:'POST'});onLogout();}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 async function permissions() {
  setBusy(true);setError('');
  try {setCatalog((await api('/auth/permissions')).permissions);}
  catch(e){if(e.status===401)onLogout('Oturumunuz sona erdi. Yeniden giriş yapın.');else setError(e.message);}
  finally{setBusy(false);}
 }
 return <div className="min-h-screen bg-stone-50 text-slate-900">
  <header className="border-b border-stone-200 bg-white px-6 py-4 sm:px-10"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
   <div className="flex items-center gap-3"><Mark/><div className="font-bold">ADMASOL <span className="block text-xs font-normal text-slate-500">ERP + MES / Çalışma alanı</span></div></div>
   <button onClick={logout} disabled={busy} className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100 disabled:opacity-50">Güvenli çıkış</button>
  </div></header>
  <main className="mx-auto max-w-6xl px-6 py-12 sm:px-10">
   <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">Hesap & erişim</p>
   <h1 className="mt-3 text-3xl font-semibold">Merhaba, {user.full_name}</h1>
   <p className="mt-3 text-slate-500">Hesabınızın rollerini ve erişim izinlerini bu alandan kontrol edebilirsiniz.</p>
   {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
   <div className="mt-9 grid gap-6 md:grid-cols-3">
    <section className="rounded-2xl border border-stone-200 bg-white p-6 md:col-span-2">
     <h2 className="font-semibold">Hesap bilgileri</h2>
     <dl className="mt-6 space-y-5 text-sm"><div><dt className="text-slate-500">E-posta</dt><dd className="mt-1 break-all font-medium">{user.email}</dd></div>
      <div><dt className="text-slate-500">Kullanıcı numarası</dt><dd className="mt-1">{user.id}</dd></div>
      <div><dt className="text-slate-500">Aktif roller</dt><dd className="mt-2 flex flex-wrap gap-2">{user.roles.length?user.roles.map(x=><span className="rounded-full bg-teal-50 px-3 py-1 text-teal-800" key={x}>{x}</span>):'Henüz bir rol atanmadı.'}</dd></div></dl>
    </section>
    <section className="rounded-2xl bg-slate-950 p-6 text-white">
     <h2 className="text-sm text-slate-400">Tanımlı işlem izniniz</h2><p className="mt-4 text-5xl font-semibold">{user.permissions.length}</p>
     <p className="mt-5 text-sm leading-6 text-slate-400">İzinler sunucuda kontrol edilir. Rol adı tek başına bütün işlemlere erişim sağlamaz.</p>
    </section>
   </div>
   <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="font-semibold">Erişim izinlerim</h2><button disabled={busy} onClick={onRefresh} className="text-sm font-medium text-teal-800 underline underline-offset-4">Bilgileri yenile</button></div>
    <ul className="mt-4 space-y-2 text-sm text-slate-600">{user.permissions.map(x=><li key={x} className="break-all">{x}</li>)}</ul>
    {!user.permissions.length&&<p className="mt-4 text-sm text-slate-500">Hesabınıza henüz işlem izni atanmadı.</p>}
    {allowed&&<button disabled={busy} onClick={permissions} className="mt-6 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Sistem izin kataloğunu getir</button>}
    {catalog&&<div className="mt-5 border-t border-stone-200 pt-5"><h3 className="text-sm font-semibold">Sistem izin kataloğu</h3>{catalog.map(x=><p key={x.code} className="mt-3 text-sm"><span className="font-medium">{x.description}</span><span className="mt-1 block break-all text-xs text-slate-500">{x.code}</span></p>)}</div>}
   </section>
   <p className="mt-8 text-sm leading-6 text-slate-500">Bu sürümde hesap ve erişim altyapısı açıktır. Sipariş, üretim, stok ve sevkiyat ekranları henüz kullanıma açılmadı.</p>
  </main>
 </div>;
}
export default function App() {
 const [user,setUser]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 async function refresh() {
  setError('');
  try{setUser((await api('/auth/me')).user);}
  catch(e){setUser(null);setError(e.status===401?'':e.message);}
  finally{setLoading(false);}
 }
 useEffect(()=>{let active=true;api('/auth/me').then(data=>{if(active)setUser(data.user);}).catch(e=>{if(active&&e.status!==401)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 if(loading)return <main className="grid min-h-screen place-items-center bg-stone-50"><p role="status" className="text-slate-600">Oturum kontrol ediliyor…</p></main>;
 if(!user)return <Login onLogin={setUser} initialError={error}/>;
 return <Workspace user={user} onRefresh={refresh} onLogout={message=>{setUser(null);setError(message||'');}}/>;
}
