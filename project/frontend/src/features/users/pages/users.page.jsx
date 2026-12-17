import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici (tekrar koruması).
import { commandKeys } from '../../../lib/api.js';
// Kullanıcı ve rol çağrıları.
import { listUsers, getUser, createUser, updateUser, deactivateUser, reactivateUser, resetPassword, listRoles, generateTemporaryPassword } from '../api.js';
// İzin kodları ve yardımcıları.
import { USERS_PERMISSIONS as P, can } from '../permissions.js';
// Sayfa başına kullanıcı.
const PAGE=25;
// Boş süzgeç değerleri.
const EMPTY={q:'',active:'',role:''};
// Küçük düğme stilleri.
const primary='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60';
const secondary='rounded-lg border border-stone-300 px-4 py-2.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// Alan etiketi + içerik.
const Field=({label,children,hint})=><label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}{hint&&<span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;
// Hata/bilgi kutusu.
const Alert=({kind='error',children})=>children?<p role={kind==='error'?'alert':'status'} className={'rounded-xl border p-3 text-sm '+(kind==='error'?'border-red-200 bg-red-50 text-red-800':'border-teal-200 bg-teal-50 text-teal-900')}>{children}</p>:null;
// Rol seçimi: etkin roller ve kullanıcıda zaten olan pasif roller.
function RolePicker({roles,value,onChange,disabled,assigned=[]}) {
 // Seçilebilir roller: etkin olanlar + kullanıcıda kalmış pasif olanlar.
 const options=roles.filter(role=>role.active||assigned.includes(role.code));
 // Rol yoksa bilgi.
 if(!options.length) return <p className="text-sm text-slate-500">Tanımlı rol yok. Önce "Roller" sekmesinden rol oluşturun.</p>;
 // Onay kutuları.
 return <fieldset className="grid gap-2 sm:grid-cols-2" disabled={disabled}><legend className="sr-only">Roller</legend>{options.map(role=>
  <label key={role.code} className="flex items-start gap-2 rounded-lg border border-stone-200 p-2 text-sm">
   <input type="checkbox" className="mt-1" checked={value.includes(role.code)} onChange={e=>onChange(e.target.checked?[...value,role.code].sort():value.filter(code=>code!==role.code))}/>
   <span><span className="font-medium">{role.name}</span><span className="block text-xs text-slate-500">{role.code}{!role.active&&' • pasif'}</span></span>
  </label>)}</fieldset>;
// RolePicker sonu.
}
// Geçici parola alanı: üretme düğmesiyle.
function TemporaryPassword({value,onChange,disabled}) {
 // Alan + üret düğmesi.
 return <Field label="Geçici parola" hint="En az 12 karakter. Kullanıcıya güvenli bir kanaldan iletin; ilk girişte değiştirmesi istenir.">
  <div className="flex gap-2"><input type="text" autoComplete="off" spellCheck={false} required minLength={12} maxLength={128} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)} className="field font-mono"/>
   <button type="button" disabled={disabled} onClick={()=>onChange(generateTemporaryPassword())} className={secondary+' whitespace-nowrap'}>Üret</button></div>
 </Field>;
// TemporaryPassword sonu.
}
// Yeni kullanıcı formu.
function CreateUser({roles,onCreated,onCancel,handle}) {
 // Form değerleri.
 const [form,setForm]=useState({email:'',full_name:'',employee_no:'',temporary_password:'',role_codes:[]});
 // İstek durumu ve hata.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 // Tekrar koruması anahtarı.
 const keys=useRef(commandKeys()).current;
 // Gönderim.
 async function submit(event) {
  // Sayfa yenilenmez; çift gönderim engellenir.
  event.preventDefault();if(busy)return;
  // Gövde: boş sicil null.
  const body={...form,employee_no:form.employee_no.trim()||null};
  // İstek.
  setBusy(true);setError('');
  try {const data=await createUser(body,keys.keyFor(body));keys.reset();onCreated(data.item,form.temporary_password);}
  // Hata: oturum düştüyse üst bileşen; diğerleri burada.
  catch(e){if(!handle(e,true))setError(e.message);}
  // Kilit açılır.
  finally{setBusy(false);}
 // submit sonu.
 }
 // Alan güncelleyici.
 const set=name=>value=>setForm(previous=>({...previous,[name]:value}));
 // Form.
 return <form onSubmit={submit} className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-5">
  <h3 className="font-semibold">Yeni kullanıcı</h3>
  <div className="grid gap-4 sm:grid-cols-2">
   <Field label="E-posta"><input type="email" required maxLength={254} disabled={busy} value={form.email} onChange={e=>set('email')(e.target.value)} className="field"/></Field>
   <Field label="Ad soyad"><input required maxLength={120} disabled={busy} value={form.full_name} onChange={e=>set('full_name')(e.target.value)} className="field"/></Field>
   <Field label="Sicil no (isteğe bağlı)"><input maxLength={50} disabled={busy} value={form.employee_no} onChange={e=>set('employee_no')(e.target.value)} className="field"/></Field>
   <TemporaryPassword value={form.temporary_password} onChange={set('temporary_password')} disabled={busy}/>
  </div>
  <div><p className="mb-2 text-sm font-medium">Roller</p><RolePicker roles={roles} value={form.role_codes} onChange={set('role_codes')} disabled={busy}/></div>
  <Alert>{error}</Alert>
  <div className="flex gap-2"><button disabled={busy} className={primary}>{busy?'Oluşturuluyor…':'Kullanıcıyı oluştur'}</button><button type="button" disabled={busy} onClick={onCancel} className={secondary}>Vazgeç</button></div>
 </form>;
// CreateUser sonu.
}
// Seçili kullanıcının ayrıntı ve işlemleri.
function EditUser({item,roles,actor,onChanged,onReload,handle}) {
 // Düzenleme alanları (kayıttan).
 const [form,setForm]=useState({full_name:item.full_name,employee_no:item.employee_no??'',role_codes:item.roles.map(role=>role.code).sort()});
 // Pasife alma nedeni ve yeni geçici parola.
 const [reason,setReason]=useState('');const [temporary,setTemporary]=useState('');
 // İstek durumu, hata, bilgi.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 // Her işlem için ayrı tekrar koruması anahtarı.
 const keys=useRef({update:commandKeys(),active:commandKeys(),reset:commandKeys()}).current;
 // Kayıt değişince form yenilenir.
 useEffect(()=>{setForm({full_name:item.full_name,employee_no:item.employee_no??'',role_codes:item.roles.map(role=>role.code).sort()});},[item]);
 // Kendisi mi?
 const self=item.id===actor.id;
 // Ortak komut çalıştırıcı; başarıda true döner.
 async function run(name,call,body,message) {
  // Çift gönderim engellenir.
  if(busy)return false;setBusy(true);setError('');setNotice('');
  try {const data=await call(item.id,body,keys[name].keyFor(body));keys[name].reset();setNotice(message);onChanged(data.item);return true;}
  // Sürüm çakışmasında güncel kayıt için düğme gösterilir.
  catch(e){if(!handle(e,true))setError(e.message);return false;}
  // Kilit açılır.
  finally{setBusy(false);}
 // run sonu.
 }
 // Bilgi/rol kaydetme: yalnız değişen alanlar gönderilir.
 function save(event) {
  // Sayfa yenilenmez.
  event.preventDefault();
  // Değişiklikler.
  const body={version:item.version};
  if(form.full_name.trim()!==item.full_name) body.full_name=form.full_name;
  if((form.employee_no.trim()||null)!==(item.employee_no??null)) body.employee_no=form.employee_no.trim()||null;
  if(can(actor,P.rolesRead)&&form.role_codes.join()!==item.roles.map(role=>role.code).sort().join()) body.role_codes=form.role_codes;
  // Değişiklik yoksa istek atılmaz.
  if(Object.keys(body).length===1) return setNotice('Değişiklik yok.');
  // Komut.
  run('update',updateUser,body,'Kullanıcı bilgileri kaydedildi.'+(body.role_codes?' Kullanıcının açık oturumları rol değişikliği nedeniyle kapandı.':''));
 // save sonu.
 }
 // Ayrıntı ve formlar.
 return <div className="space-y-6 rounded-2xl border border-stone-200 bg-white p-5">
  {/* Başlık ve durum. */}
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{item.full_name}</h3><p className="break-all text-sm text-slate-500">{item.email}</p></div>
   <div className="flex flex-wrap gap-2 text-xs"><span className={'rounded-full px-3 py-1 '+(item.active?'bg-teal-50 text-teal-800':'bg-stone-200 text-slate-700')}>{item.active?'Etkin':'Pasif'}</span>
    {item.must_change_password&&<span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">Parola değişikliği bekliyor</span>}</div></div>
  <Alert>{error}</Alert>{error&&<button type="button" onClick={onReload} className="text-sm font-medium text-teal-800 underline underline-offset-4">Güncel hâlini yükle</button>}
  <Alert kind="info">{notice}</Alert>
  {/* Bilgi ve roller. */}
  {can(actor,P.usersUpdate)&&<form onSubmit={save} className="space-y-4">
   <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Bilgiler ve roller</h4>
   <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Ad soyad"><input required maxLength={120} disabled={busy} value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})} className="field"/></Field>
    <Field label="Sicil no"><input maxLength={50} disabled={busy} value={form.employee_no} onChange={e=>setForm({...form,employee_no:e.target.value})} className="field"/></Field>
   </div>
   {can(actor,P.rolesRead)?<RolePicker roles={roles} value={form.role_codes} assigned={item.roles.map(role=>role.code)} onChange={role_codes=>setForm({...form,role_codes})} disabled={busy}/>
    :<p className="text-sm text-slate-500">Rolleri değiştirmek için rol görüntüleme izni gerekir. Mevcut roller: {item.roles.map(role=>role.name).join(', ')||'yok'}</p>}
   <button disabled={busy} className={primary}>Kaydet</button>
  </form>}
  {/* Etkinlik. */}
  {can(actor,P.usersDeactivate)&&!self&&<div className="space-y-3 border-t border-stone-200 pt-5">
   <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{item.active?'Pasife al':'Yeniden etkinleştir'}</h4>
   <p className="text-sm text-slate-500">{item.active?'Pasif kullanıcı giriş yapamaz; açık oturumları hemen kapanır. Kayıt ve geçmişi silinmez.':'Kullanıcı yeniden giriş yapabilir.'}</p>
   <Field label="Açıklama (isteğe bağlı, denetim kaydına yazılır)"><input maxLength={500} disabled={busy} value={reason} onChange={e=>setReason(e.target.value)} className="field"/></Field>
   <button type="button" disabled={busy} className={item.active?'rounded-lg border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50':primary}
    onClick={()=>{if(item.active&&!window.confirm(item.full_name+' pasife alınsın mı? Açık oturumları kapanacak.'))return;
     run('active',item.active?deactivateUser:reactivateUser,{version:item.version,reason:reason||null},item.active?'Kullanıcı pasife alındı.':'Kullanıcı yeniden etkinleştirildi.').then(ok=>{if(ok)setReason('');});}}>
    {item.active?'Pasife al':'Yeniden etkinleştir'}</button>
  </div>}
  {/* Geçici parola. */}
  {can(actor,P.usersResetPassword)&&!self&&<div className="space-y-3 border-t border-stone-200 pt-5">
   <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Geçici parola ver</h4>
   <p className="text-sm text-slate-500">Kullanıcının açık oturumları kapanır ve bir sonraki girişte parolasını değiştirmesi istenir.</p>
   <TemporaryPassword value={temporary} onChange={setTemporary} disabled={busy}/>
   <button type="button" disabled={busy||[...temporary].length<12} className={secondary}
    onClick={()=>run('reset',resetPassword,{version:item.version,temporary_password:temporary},'Geçici parola verildi: '+temporary+' — kullanıcıya güvenli bir kanaldan iletin.').then(ok=>{if(ok)setTemporary('');})}>Geçici parolayı kaydet</button>
  </div>}
  {self&&<p className="border-t border-stone-200 pt-5 text-sm text-slate-500">Kendi hesabınızı pasife alamaz veya kendinize geçici parola veremezsiniz. Parolanızı "Hesap & erişim" sekmesinden değiştirin.</p>}
 </div>;
// EditUser sonu.
}
// Kullanıcılar ekranı.
export default function UsersPage({user,onSessionExpired,onSelfChanged}) {
 // Süzgeç formu ve uygulanan süzgeç (sayfa dahil).
 const [filters,setFilters]=useState(EMPTY);const [applied,setApplied]=useState({...EMPTY,offset:0});
 // Liste sayfası, roller, seçili kayıt ve panel.
 const [page,setPage]=useState(null);const [roles,setRoles]=useState([]);const [selected,setSelected]=useState(null);const [creating,setCreating]=useState(false);
 // İstek durumu, hata ve bilgi.
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 // Ortak hata işleyici: 401 giriş ekranına; local=true ise mesajı çağıran gösterir.
 const handle=(e,local=false)=>{if(e.status===401){onSessionExpired();return true;}if(local)return false;setError(e.message);return true;};
 // Liste yükleme.
 async function load(next=applied) {
  // Kilit ve hata temizliği.
  setBusy(true);setError('');
  // Sayfa istenir.
  try {setPage(await listUsers({...next,limit:PAGE}));setApplied(next);}
  // Hata.
  catch(e){handle(e);}
  // Kilit açılır.
  finally{setBusy(false);}
 // load sonu.
 }
 // Rol listesi (seçim kutuları ve süzgeç için).
 async function loadRoles() {
  // Rol görme izni yoksa istenmez.
  if(!can(user,P.rolesRead)) return;
  // En çok 100 rol (rol sayısı küçüktür).
  try {setRoles((await allChoices(listRoles)).items);} catch(e){handle(e);}
 // loadRoles sonu.
 }
 // İlk açılışta liste ve roller.
 useEffect(()=>{load();loadRoles();},[]);// eslint-disable-line react-hooks/exhaustive-deps
 // Kayıt seçimi: güncel hâli okunur.
 async function open(id) {
  // Kilit.
  setBusy(true);setError('');setNotice('');setCreating(false);
  try {setSelected((await getUser(id)).item);} catch(e){handle(e);} finally{setBusy(false);}
 // open sonu.
 }
 // Komut sonrası: seçili kayıt güncellenir, liste yenilenir, kendisiyse oturum bilgisi tazelenir.
 function changed(item) {
  // Seçili kayıt.
  setSelected(item);load(applied);
  // Kendi kaydı değiştiyse (ör. roller) /me tekrar okunur.
  if(item.id===user.id) onSelfChanged();
 // changed sonu.
 }
 // Süzgeç gönderimi: ilk sayfa.
 function submit(event){event.preventDefault();load({...filters,offset:0});}
 // Sayfa bilgisi.
 const from=page?page.offset+1:0,to=page?page.offset+page.items.length:0;
 // Ekran.
 return <section aria-labelledby="users-title" className="space-y-6">
  {/* Başlık ve yeni kullanıcı düğmesi. */}
  <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="users-title" className="text-xl font-semibold">Kullanıcılar</h2>
   <p className="mt-1 text-sm text-slate-500">Hesap oluşturma, rol atama, pasife alma ve geçici parola işlemleri denetim kaydına yazılır.</p></div>
   {can(user,P.usersCreate)&&!creating&&<button type="button" onClick={()=>{setCreating(true);setSelected(null);setNotice('');}} className={primary}>Yeni kullanıcı</button>}</div>
  {/* Yeni kullanıcı formu (bilgi mesajı yeni işlemde temizlenir). */}
  {creating&&<CreateUser roles={roles} handle={handle} onCancel={()=>setCreating(false)}
   onCreated={(item,password)=>{setCreating(false);setSelected(item);setNotice(item.full_name+' oluşturuldu. Geçici parola: '+password+' — kullanıcıya güvenli bir kanaldan iletin; ilk girişte değiştirmesi istenecek. Bu bilgi sayfadan ayrılınca bir daha gösterilmez.');load(applied);}}/>}
  <Alert kind="info">{notice}</Alert>
  {/* Süzgeçler. */}
  <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
   <Field label="Ara"><input value={filters.q} maxLength={100} placeholder="Ad, e-posta veya sicil" onChange={e=>setFilters({...filters,q:e.target.value})} className="field"/></Field>
   <Field label="Durum"><select value={filters.active} onChange={e=>setFilters({...filters,active:e.target.value})} className="field"><option value="">Tümü</option><option value="true">Etkin</option><option value="false">Pasif</option></select></Field>
   <Field label="Rol"><select value={filters.role} disabled={!roles.length} onChange={e=>setFilters({...filters,role:e.target.value})} className="field"><option value="">Tümü</option>{roles.map(role=><option key={role.code} value={role.code}>{role.name}</option>)}</select></Field>
   <div className="flex items-end gap-2"><button disabled={busy} className={primary}>Listele</button><button type="button" disabled={busy} onClick={()=>{setFilters(EMPTY);load({...EMPTY,offset:0});}} className={secondary}>Temizle</button></div>
  </form>
  <Alert>{error}</Alert>
  {/* Liste ve ayrıntı. */}
  <div className="grid gap-6 xl:grid-cols-5">
   <div className="xl:col-span-3">
    {page&&!page.items.length&&!busy&&<p role="status" className="text-sm text-slate-500">Süzgeçlere uyan kullanıcı bulunamadı.</p>}
    {page&&page.items.length>0&&<div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white"><table className="w-full min-w-[640px] text-left text-sm">
     <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Ad soyad</th><th className="px-4 py-3">Roller</th><th className="px-4 py-3">Durum</th><th className="px-4 py-3"><span className="sr-only">Aç</span></th></tr></thead>
     <tbody>{page.items.map(item=><tr key={item.id} className={'border-b border-stone-100 align-top '+(selected?.id===item.id?'bg-teal-50/50':'')}>
      <td className="px-4 py-3"><span className="font-medium">{item.full_name}</span><span className="block break-all text-xs text-slate-500">{item.email}{item.employee_no&&' • '+item.employee_no}</span></td>
      <td className="px-4 py-3">{item.roles.length?item.roles.map(role=>role.name).join(', '):<span className="text-slate-400">—</span>}</td>
      <td className="px-4 py-3 whitespace-nowrap">{item.active?'Etkin':'Pasif'}{item.must_change_password&&<span className="block text-xs text-amber-800">Parola bekliyor</span>}</td>
      <td className="px-4 py-3"><button type="button" onClick={()=>open(item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">Aç</button></td>
     </tr>)}</tbody></table></div>}
    {/* Sayfalama. */}
    {page&&page.total>0&&<div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><span className="text-slate-500">{from}–{to} / {page.total}</span>
     <button type="button" disabled={busy||page.offset===0} onClick={()=>load({...applied,offset:Math.max(0,page.offset-PAGE)})} className={secondary}>Önceki</button>
     <button type="button" disabled={busy||to>=page.total} onClick={()=>load({...applied,offset:page.offset+PAGE})} className={secondary}>Sonraki</button></div>}
    {busy&&<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}
   </div>
   {/* Seçili kullanıcı. */}
   <div className="xl:col-span-2">{selected?<EditUser key={selected.id} item={selected} roles={roles} actor={user} handle={handle} onChanged={changed} onReload={()=>open(selected.id)}/>
    :<p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm text-slate-500">Ayrıntı ve işlemler için listeden bir kullanıcı açın.</p>}</div>
  </div>
 </section>;
// UsersPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — kullanıcılar ekranı.
 * Liste (arama, durum ve rol süzgeci, 25'lik sayfalar), yeni kullanıcı (geçici parola + roller), seçili kullanıcı için
 * bilgi/rol düzenleme, pasife alma/yeniden etkinleştirme (açıklamalı) ve geçici parola verme. Düğmeler izne göre görünür;
 * asıl yetki ve kurallar backend'dedir (son yönetici, kendi hesabı, sürüm çakışması). Her komut kendi Idempotency-Key'iyle
 * gönderilir; aynı içerik tekrar gönderilirse aynı anahtar kullanılır. Sürüm çakışmasında "Güncel hâlini yükle" sunulur.
 * Kendi kaydı değişirse (ör. rolleri) onSelfChanged ile oturum bilgisi (/auth/me) tazelenir.
 */
