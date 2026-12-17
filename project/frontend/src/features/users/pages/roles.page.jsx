import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici (tekrar koruması).
import { commandKeys } from '../../../lib/api.js';
// Rol ve izin çağrıları.
import { listRoles, getRole, createRole, updateRole, deleteRole, assignPermissions, listPermissions } from '../api.js';
// İzin kodları, korunan yönetici rolü ve yardımcılar.
import { USERS_PERMISSIONS as P, ADMIN_ROLE, PROTECTED_ADMIN_PERMISSIONS, can } from '../permissions.js';
// Düğme stilleri.
const primary='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60';
const secondary='rounded-lg border border-stone-300 px-4 py-2.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// Alan etiketi + içerik.
const Field=({label,children,hint})=><label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}{hint&&<span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;
// Hata/bilgi kutusu.
const Alert=({kind='error',children})=>children?<p role={kind==='error'?'alert':'status'} className={'rounded-xl border p-3 text-sm '+(kind==='error'?'border-red-200 bg-red-50 text-red-800':'border-teal-200 bg-teal-50 text-teal-900')}>{children}</p>:null;
// Modül kodlarının Türkçe adları (bilinmeyen modül kodu olduğu gibi gösterilir).
const MODULES={audit:'Denetim',system:'Sistem',users:'Kullanıcı ve rol yönetimi',auth:'Kimlik ve oturum'};
// Yeni rol formu.
function CreateRole({onCreated,onCancel,handle}) {
 // Form, durum, hata, anahtar.
 const [form,setForm]=useState({code:'',name:''});const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const keys=useRef(commandKeys()).current;
 // Gönderim.
 async function submit(event) {
  // Çift gönderim engellenir.
  event.preventDefault();if(busy)return;setBusy(true);setError('');
  try {const data=await createRole(form,keys.keyFor(form));keys.reset();onCreated(data.item);}
  catch(e){if(!handle(e,true))setError(e.message);}
  finally{setBusy(false);}
 // submit sonu.
 }
 // Form.
 return <form onSubmit={submit} className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-5">
  <h3 className="font-semibold">Yeni rol</h3>
  <div className="grid gap-4 sm:grid-cols-2">
   <Field label="Rol kodu" hint="Küçük harf, rakam, '.', '_' veya '-' (ör. kalite.kontrol). Sonradan değiştirilemez.">
    <input required minLength={2} maxLength={64} pattern="[a-z][a-z0-9_.\-]{1,63}" disabled={busy} value={form.code} onChange={e=>setForm({...form,code:e.target.value.trim()})} className="field font-mono"/></Field>
   <Field label="Rol adı"><input required maxLength={120} disabled={busy} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className="field"/></Field>
  </div>
  <p className="text-xs text-slate-500">Rol izinsiz oluşturulur; izinleri oluşturduktan sonra seçin.</p>
  <Alert>{error}</Alert>
  <div className="flex gap-2"><button disabled={busy} className={primary}>{busy?'Oluşturuluyor…':'Rolü oluştur'}</button><button type="button" disabled={busy} onClick={onCancel} className={secondary}>Vazgeç</button></div>
 </form>;
// CreateRole sonu.
}
// Seçili rolün ayrıntısı: ad/etkinlik ve izinler.
function EditRole({item,catalog,actor,onChanged,onDeleted,onReload,handle}) {
 // Ad ve seçili izinler.
 const [name,setName]=useState(item.name);const [selected,setSelected]=useState(item.permission_codes);
 // Durum, hata, bilgi.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 // Komut anahtarları.
 const keys=useRef({update:commandKeys(),permissions:commandKeys(),remove:commandKeys()}).current;
 // Rol silme: yalnız kullanıcıya atanmamış rol (sunucu da denetler).
 async function remove() {
  if(busy||!window.confirm(item.name+' rolü silinsin mi? Bu işlem geri alınamaz.'))return;
  setBusy(true);setError('');setNotice('');
  const body={version:item.version};
  try {await deleteRole(item.id,body,keys.remove.keyFor(body));keys.remove.reset();onDeleted(item);}
  catch(e){if(!handle(e,true))setError(e.message);setBusy(false);}
 }
 // Kayıt değişince form yenilenir.
 useEffect(()=>{setName(item.name);setSelected(item.permission_codes);},[item]);
 // Yönetici rolü mü (korumalı).
 const admin=item.code===ADMIN_ROLE;
 // Ortak komut çalıştırıcı; başarıda true.
 async function run(name,call,body,message) {
  // Çift gönderim engellenir.
  if(busy)return false;setBusy(true);setError('');setNotice('');
  try {const data=await call(item.id,body,keys[name].keyFor(body));keys[name].reset();setNotice(message);onChanged(data.item);return true;}
  catch(e){if(!handle(e,true))setError(e.message);return false;}
  finally{setBusy(false);}
 // run sonu.
 }
 // İzinler modüle göre gruplanır (kodun ilk parçası).
 const groups=Object.entries(catalog.reduce((all,permission)=>{const module=permission.code.split('.')[0];(all[module]??=[]).push(permission);return all;},{}));
 // Seçim değişti mi?
 const dirty=[...selected].sort().join()!==[...item.permission_codes].sort().join();
 // Ekran.
 return <div className="space-y-6 rounded-2xl border border-stone-200 bg-white p-5">
  {/* Başlık. */}
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{item.name}</h3><p className="font-mono text-sm text-slate-500">{item.code}</p></div>
   <span className={'rounded-full px-3 py-1 text-xs '+(item.active?'bg-teal-50 text-teal-800':'bg-stone-200 text-slate-700')}>{item.active?'Etkin':'Pasif'} • {item.user_count} kullanıcı</span></div>
  <Alert>{error}</Alert>{error&&<button type="button" onClick={onReload} className="text-sm font-medium text-teal-800 underline underline-offset-4">Güncel hâlini yükle</button>}
  <Alert kind="info">{notice}</Alert>
  {/* Ad ve etkinlik. */}
  {can(actor,P.rolesUpdate)&&<div className="space-y-3">
   <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Rol bilgisi</h4>
   <div className="flex flex-wrap items-end gap-2"><div className="min-w-60 flex-1"><Field label="Rol adı"><input maxLength={120} disabled={busy} value={name} onChange={e=>setName(e.target.value)} className="field"/></Field></div>
    <button type="button" disabled={busy||!name.trim()||name.trim()===item.name} onClick={()=>run('update',updateRole,{version:item.version,name},'Rol adı kaydedildi.')} className={secondary}>Adı kaydet</button></div>
   {admin?<p className="text-sm text-slate-500">Sistem yöneticisi rolü pasife alınamaz ve silinemez.</p>
    :<div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={()=>{if(item.active&&!window.confirm(item.name+' rolü pasife alınsın mı? Bu role sahip '+item.user_count+' kullanıcı rolün izinlerini kaybedecek ve oturumları kapanacak.'))return;
      run('update',updateRole,{version:item.version,active:!item.active},item.active?'Rol pasife alındı.':'Rol etkinleştirildi.');}} className={secondary}>{item.active?'Rolü pasife al':'Rolü etkinleştir'}</button>
     <button type="button" disabled={busy||item.user_count>0} onClick={remove} className={secondary+' !border-red-300 text-red-700'}>Rolü sil</button>
     {item.user_count>0&&<span className="text-xs text-slate-500">Silmek için önce rolü {item.user_count} kullanıcıdan kaldırın.</span>}</div>}
  </div>}
  {/* İzinler. */}
  <div className="space-y-3 border-t border-stone-200 pt-5">
   <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">İzinler ({selected.length})</h4>
   {admin&&<p className="text-sm text-slate-500">Kullanıcı ve rol yönetimi izinleri bu rolden kaldırılamaz (kilitli gösterilir).</p>}
   {!catalog.length&&<p className="text-sm text-slate-500">İzin kataloğunu görmek için izin görüntüleme yetkisi gerekir.</p>}
   {groups.map(([module,permissions])=><fieldset key={module} disabled={busy||!can(actor,P.rolesAssignPermissions)} className="rounded-xl border border-stone-200 p-3">
    <legend className="px-1 text-sm font-medium">{MODULES[module]||module}</legend>
    <div className="mt-2 grid gap-2 md:grid-cols-2">{permissions.map(permission=>{const locked=admin&&PROTECTED_ADMIN_PERMISSIONS.includes(permission.code);return <label key={permission.code} className="flex items-start gap-2 text-sm">
     <input type="checkbox" className="mt-1" disabled={locked} checked={selected.includes(permission.code)} onChange={e=>setSelected(e.target.checked?[...selected,permission.code]:selected.filter(code=>code!==permission.code))}/>
     <span><span>{permission.description}</span><span className="block break-all font-mono text-xs text-slate-500">{permission.code}{locked&&' • kilitli'}</span></span></label>;})}</div>
   </fieldset>)}
   {can(actor,P.rolesAssignPermissions)&&catalog.length>0&&<div className="flex flex-wrap items-center gap-3">
    <button type="button" disabled={busy||!dirty} onClick={()=>run('permissions',assignPermissions,{version:item.version,permission_codes:[...selected].sort()},'İzinler kaydedildi. Bu role sahip kullanıcıların açık oturumları kapandı; yeniden girişte yeni izinler geçerli olur.')} className={primary}>İzinleri kaydet</button>
    {dirty&&<button type="button" disabled={busy} onClick={()=>setSelected(item.permission_codes)} className={secondary}>Seçimi geri al</button>}</div>}
  </div>
 </div>;
// EditRole sonu.
}
// Roller ekranı.
export default function RolesPage({user,onSessionExpired,onSelfChanged}) {
 // Roller, izin kataloğu, seçili rol, yeni rol formu.
 const [roles,setRoles]=useState(null);const [catalog,setCatalog]=useState([]);const [selected,setSelected]=useState(null);const [creating,setCreating]=useState(false);
 // Durum, hata, bilgi, süzgeç.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [q,setQ]=useState('');
 // Ortak hata işleyici: 401 giriş ekranına; local=true ise mesajı çağıran gösterir.
 const handle=(e,local=false)=>{if(e.status===401){onSessionExpired();return true;}if(local)return false;setError(e.message);return true;};
 // Rol listesi.
 async function load(search=q) {
  // Kilit.
  setBusy(true);setError('');
  try {setRoles((await allChoices(listRoles,{q:search})).items);} catch(e){handle(e);} finally{setBusy(false);}
 // load sonu.
 }
 // İlk açılış: roller ve (izin varsa) katalog.
 useEffect(()=>{load('');if(can(user,P.permissionsRead))listPermissions().then(data=>setCatalog(data.items)).catch(e=>handle(e));},[]);// eslint-disable-line react-hooks/exhaustive-deps
 // Rol seçimi: izin kodlarıyla güncel hâli.
 async function open(id) {
  // Kilit.
  setBusy(true);setError('');setNotice('');setCreating(false);
  try {setSelected((await getRole(id)).item);} catch(e){handle(e);} finally{setBusy(false);}
 // open sonu.
 }
 // Komut sonrası: seçili rol ve liste yenilenir; kullanıcının kendi rolü etkilendiyse oturum bilgisi tazelenir.
 function changed(item) {
  // Seçili rol ve liste.
  setSelected(item);load();
  // Kendi rolü ise /me yeniden okunur (izinler değişmiş olabilir).
  if(user.roles.includes(item.code)) onSelfChanged();
 // changed sonu.
 }
 // Ekran.
 return <section aria-labelledby="roles-title" className="space-y-6">
  {/* Başlık. */}
  <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="roles-title" className="text-xl font-semibold">Roller ve izinler</h2>
   <p className="mt-1 text-sm text-slate-500">Rol izinleri değiştiğinde o role sahip kullanıcıların oturumları kapanır; yeniden girişte yeni izinler geçerli olur.</p></div>
   {can(user,P.rolesCreate)&&!creating&&<button type="button" onClick={()=>{setCreating(true);setSelected(null);setNotice('');}} className={primary}>Yeni rol</button>}</div>
  {creating&&<CreateRole handle={handle} onCancel={()=>setCreating(false)} onCreated={item=>{setCreating(false);setNotice(item.name+' rolü oluşturuldu. Şimdi izinlerini seçin.');load();open(item.id);}}/>}
  <Alert kind="info">{notice}</Alert><Alert>{error}</Alert>
  <div className="grid gap-6 xl:grid-cols-5">
   {/* Liste. */}
   <div className="space-y-4 xl:col-span-2">
    <form onSubmit={e=>{e.preventDefault();load();}} className="flex gap-2"><input value={q} maxLength={100} placeholder="Rol kodu veya adı" onChange={e=>setQ(e.target.value)} className="field"/><button disabled={busy} className={secondary}>Ara</button></form>
    {roles&&!roles.length&&!busy&&<p role="status" className="text-sm text-slate-500">Rol bulunamadı.</p>}
    {roles&&roles.length>0&&<ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">{roles.map(role=><li key={role.id}>
     <button type="button" onClick={()=>open(role.id)} aria-current={selected?.id===role.id?'true':undefined} className={'flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-stone-50 '+(selected?.id===role.id?'bg-teal-50/60':'')}>
      <span><span className="font-medium">{role.name}</span><span className="block font-mono text-xs text-slate-500">{role.code}</span></span>
      <span className="text-right text-xs text-slate-500">{role.active?'':'Pasif • '}{role.user_count} kullanıcı<span className="block">{role.permission_count} izin</span></span>
     </button></li>)}</ul>}
    {busy&&<p role="status" className="text-sm text-slate-500">Yükleniyor…</p>}
   </div>
   {/* Ayrıntı. */}
   <div className="xl:col-span-3">{selected?<EditRole key={selected.id} item={selected} catalog={catalog} actor={user} handle={handle} onChanged={changed} onDeleted={item=>{setSelected(null);setNotice(item.name+' rolü silindi.');load();}} onReload={()=>open(selected.id)}/>
    :<p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm text-slate-500">İzinlerini görmek ve düzenlemek için listeden bir rol seçin.</p>}</div>
  </div>
 </section>;
// RolesPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — roller ve izinler ekranı.
 * Rol listesi (arama), yeni rol (kod + ad; izinsiz oluşur), seçili rol için ad/etkinlik düzenleme ve izin kataloğundan
 * modüllere göre gruplanmış izin seçimi (tam liste olarak kaydedilir). Sistem yöneticisi rolünde kullanıcı/rol yönetimi
 * izinleri kilitlidir ve rol pasife alınamaz (backend de reddeder: PROTECTED_PERMISSIONS / PROTECTED_ROLE).
 * Rol değişikliği o role sahip kullanıcıların oturumlarını kapatır (B17); kullanıcının kendi rolü değiştiyse /auth/me tazelenir.
 * Komutlar Idempotency-Key ile gönderilir; sürüm çakışmasında "Güncel hâlini yükle" sunulur.
 */
