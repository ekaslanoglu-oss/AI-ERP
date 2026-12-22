import {useListState,useDirtyGuard} from '../../../app/router.jsx';
import {taxProps} from '../../../lib/tax-input.js';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Müşteri istekleri.
import { listCustomers,getCustomer,previewCustomerCode,createCustomer,updateCustomer,createRequirement,updateRequirement } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// İzinler.
import { SALES_PERMISSIONS as P,can } from '../permissions.js';
// Seçenek adları.
const KINDS={company:'Şirket',individual:'Şahıs'}, ADDRESS_KINDS={billing:'Fatura',shipping:'Sevk',other:'Diğer'};
// Boş form değerleri.
const EMPTY_PARTY={kind:'company',legal_name:'',country_code:'TR',tax_id:'',tax_office:'',addresses:[],contacts:[]};
// Ortak sınıflar.
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Etiketli alan.
function Field({label,children,className=''}) {
 // Etiket + giriş.
 return <label className={'text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
// Field sonu.
}
// Formdaki taraf değerlerini API gövdesine çevirir (boş vergi no → null; satır kimlikleri korunur).
const partyBody=party=>({kind:party.kind,legal_name:party.legal_name,country_code:party.country_code,tax_id:party.tax_id||null,tax_office:party.tax_office||null,
 addresses:party.addresses.map(({id,kind,address,city,country_code})=>({...(id?{id}:{}),kind,address,city,country_code})),
 contacts:party.contacts.map(({id,name,email,phone})=>({...(id?{id}:{}),name,...(email?{email}:{}),...(phone?{phone}:{})}))});
// Taraf alanları, adresler ve yetkililer (oluşturma ve düzenleme ortak).
function PartyFields({party,onChange,disabled}) {
 // Alan güncelleme yardımcıları.
 const set=(key,value)=>onChange({...party,[key]:value});
 const setRow=(list,index,key,value)=>set(list,party[list].map((row,i)=>i===index?{...row,[key]:value}:row));
 const removeRow=(list,index)=>set(list,party[list].filter((_,i)=>i!==index));
 // Form parçası.
 return <div className="space-y-5">
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <Field label="Unvan / ad soyad" className="lg:col-span-2"><input className="field" value={party.legal_name} maxLength={200} required disabled={disabled} onChange={e=>set('legal_name',e.target.value)}/></Field>
   <Field label="Tür"><select className="field" value={party.kind} disabled={disabled} onChange={e=>set('kind',e.target.value)}>{Object.entries(KINDS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
   <Field label="Ülke (ISO kodu)"><input className="field" value={party.country_code} maxLength={2} required disabled={disabled} onChange={e=>set('country_code',e.target.value.toUpperCase())}/></Field>
   <Field label={party.country_code==='TR'?(party.kind==='company'?'Vergi no (10 hane)':'T.C. kimlik no (11 hane)'):'Vergi no'}><input className="field" disabled={disabled} {...taxProps(party,{value:party.tax_id,onChange:e=>set('tax_id',e.target.value)},40)}/></Field>
   <Field label="Vergi dairesi"><input className="field" value={party.tax_office||''} maxLength={100} disabled={disabled} onChange={e=>set('tax_office',e.target.value)}/></Field>
  </div>
  {/* Adresler. */}
  <fieldset className="space-y-3"><legend className="text-sm font-semibold">Adresler</legend>
   {party.addresses.map((row,index)=><div key={row.id||'new-'+index} className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-6">
    <Field label="Tür"><select className="field" value={row.kind} disabled={disabled} onChange={e=>setRow('addresses',index,'kind',e.target.value)}>{Object.entries(ADDRESS_KINDS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
    <Field label="Adres" className="sm:col-span-3"><input className="field" value={row.address} maxLength={500} required disabled={disabled} onChange={e=>setRow('addresses',index,'address',e.target.value)}/></Field>
    <Field label="Şehir"><input className="field" value={row.city} maxLength={100} required disabled={disabled} onChange={e=>setRow('addresses',index,'city',e.target.value)}/></Field>
    <div className="flex items-end"><button type="button" className={ghost} disabled={disabled} onClick={()=>removeRow('addresses',index)}>Kaldır</button></div>
   </div>)}
   {party.addresses.length<20&&<button type="button" className={ghost} disabled={disabled} onClick={()=>set('addresses',[...party.addresses,{kind:'billing',address:'',city:'',country_code:party.country_code}])}>+ Adres ekle</button>}
  </fieldset>
  {/* Yetkililer (kişisel veri). */}
  <fieldset className="space-y-3"><legend className="text-sm font-semibold">Yetkililer</legend>
   {party.contacts.map((row,index)=><div key={row.id||'new-'+index} className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-4">
    <Field label="Ad soyad"><input className="field" value={row.name} maxLength={120} required disabled={disabled} onChange={e=>setRow('contacts',index,'name',e.target.value)}/></Field>
    <Field label="E-posta"><input className="field" type="email" value={row.email||''} maxLength={254} disabled={disabled} onChange={e=>setRow('contacts',index,'email',e.target.value)}/></Field>
    <Field label="Telefon"><input className="field" value={row.phone||''} maxLength={30} disabled={disabled} onChange={e=>setRow('contacts',index,'phone',e.target.value)}/></Field>
    <div className="flex items-end"><button type="button" className={ghost} disabled={disabled} onClick={()=>removeRow('contacts',index)}>Kaldır</button></div>
   </div>)}
   {party.contacts.length<20&&<button type="button" className={ghost} disabled={disabled} onClick={()=>set('contacts',[...party.contacts,{name:'',email:'',phone:''}])}>+ Yetkili ekle</button>}
  </fieldset>
 </div>;
// PartyFields sonu.
}
// Yeni müşteri formu: unvan yazılınca kod ön eki önerilir ve sıradaki kod gösterilir.
function CreateCustomer({onCreated,onCancel,onSessionExpired}) {
 // Taraf, ön ek (kullanıcı değiştirdiyse sabit), vade, ön izleme, durum.
 const [party,setParty]=useState(EMPTY_PARTY),[prefix,setPrefix]=useState(''),[prefixTouched,setPrefixTouched]=useState(false),[term,setTerm]=useState(30);
 const [preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 // Ön izleme: unvan veya ön ek değişince (kısa gecikmeyle).
 useEffect(()=>{
  // Sorgu: kullanıcının yazdığı kod (varsa) ve unvan (dolu kodda öneri için).
  const query={prefix:prefixTouched?prefix:'',legalName:party.legal_name};
  if(!(query.prefix||query.legalName||'').trim()){setPreview(null);return undefined;}
  // Gecikmeli istek; bileşen değişirse sonuç yok sayılır.
  let active=true;const timer=setTimeout(()=>previewCustomerCode(query).then(data=>{if(!active)return;setPreview(data);if(!prefixTouched)setPrefix(data.prefix||'');}).catch(e=>{if(active&&e.status===401)onSessionExpired();else if(active)setPreview(null);}),350);
  return()=>{active=false;clearTimeout(timer);};
 },[party.legal_name,prefix,prefixTouched,onSessionExpired]);
 // Gönderim.
 async function submit(event) {
  // Sayfa yenilenmez.
  event.preventDefault();if(busy)return;
  // Gövde.
  const body={party:partyBody(party),payment_term_days:Number(term),...(prefix?{code_prefix:prefix}:{})};
  setBusy(true);setError('');
  // Komut.
  try {const result=await createCustomer(body,keys.current.keyFor(body));keys.current.reset();onCreated(result.item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 // submit sonu.
 }
 // Form.
 return <form onSubmit={submit} className="mt-6 space-y-5 rounded-xl border border-teal-200 bg-teal-50/40 p-5">
  <h3 className="font-semibold">Yeni müşteri</h3>
  <PartyFields party={party} onChange={setParty} disabled={busy}/>
  <div className="grid gap-4 sm:grid-cols-3">
   <Field label="Müşteri kodu ön eki (3 harf)"><input className="field uppercase" value={prefix} maxLength={3} disabled={busy} onChange={e=>{setPrefixTouched(true);setPrefix(e.target.value.toUpperCase());}}/></Field>
   <div className="text-sm"><span className="mb-1 block font-medium">Müşteri kodu</span><p className="py-2.5 font-mono">{preview?.taken&&prefixTouched?'—':preview?.code||'—'}</p>
    {preview?.taken?<p role="status" className="text-xs text-amber-700">{preview.requested} başka müşteride kullanılıyor.{preview.code?(prefixTouched?<> Öneri: <button type="button" className="font-mono underline" disabled={busy} onClick={()=>setPrefix(preview.code)}>{preview.code}</button></>:` Yerine ${preview.code} önerildi.`):' Başka üç harf girin.'}</p>
    :<p className="text-xs text-slate-500">Teklifler bu kodla numaralanır (ör. {preview?.code||'ASE'}-001).</p>}</div>
   <Field label="Ödeme vadesi (gün)"><input className="field" type="number" min={0} max={365} value={term} required disabled={busy} onChange={e=>setTerm(e.target.value)}/></Field>
  </div>
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  <div className="flex gap-2"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Müşteriyi kaydet'}</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button></div>
 </form>;
// CreateCustomer sonu.
}
// Müşteri şartları bölümü.
function Requirements({customer,user,onChanged,onSessionExpired}) {
 // Yeni şart formu ve durum.
 const [form,setForm]=useState({code:'',description:'',required:true}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 // Komut çalıştırıcı.
 async function run(work) {
  // Kilit ve hata.
  setBusy(true);setError('');
  try {await work();onChanged();}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 // run sonu.
 }
 // Yeni şart.
 const add=event=>{event.preventDefault();const body={customer_id:customer.id,...form};run(async()=>{await createRequirement(body,keys.current.keyFor(body));keys.current.reset();setForm({code:'',description:'',required:true});});};
 // Etkinlik değiştirme.
 const toggle=item=>run(()=>updateRequirement(item.id,{version:item.version,active:!item.active},crypto.randomUUID()));
 // Bölüm.
 return <section className="space-y-3"><h4 className="text-sm font-semibold">Kalite ve belge şartları</h4>
  {!customer.requirements.length&&<p className="text-sm text-slate-500">Tanımlı şart yok.</p>}
  <ul className="space-y-2">{customer.requirements.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 p-3 text-sm">
   <span><span className="font-mono font-medium">{item.code}</span> — {item.description} <span className="text-xs text-slate-500">({item.required?'zorunlu':'isteğe bağlı'}{item.active?'':', pasif'})</span></span>
   {can(user,P.requirementsUpdate)&&<button type="button" className={ghost} disabled={busy} onClick={()=>toggle(item)}>{item.active?'Pasife al':'Etkinleştir'}</button>}
  </li>)}</ul>
  {can(user,P.requirementsCreate)&&<form onSubmit={add} className="grid gap-3 sm:grid-cols-6">
   <Field label="Kod"><input className="field uppercase" value={form.code} maxLength={40} required disabled={busy} placeholder="COC" onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></Field>
   <Field label="Açıklama" className="sm:col-span-3"><input className="field" value={form.description} maxLength={1000} required disabled={busy} onChange={e=>setForm({...form,description:e.target.value})}/></Field>
   <label className="flex items-end gap-2 pb-2.5 text-sm"><input type="checkbox" checked={form.required} disabled={busy} onChange={e=>setForm({...form,required:e.target.checked})}/>Zorunlu</label>
   <div className="flex items-end"><button className={button} disabled={busy}>Şart ekle</button></div>
  </form>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 </section>;
// Requirements sonu.
}
// Müşteri ayrıntısı ve düzenleme.
function CustomerDetail({id,user,onChanged,onSessionExpired}) {
 // Kayıt, düzenleme taslağı, durum.
 const [item,setItem]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 useDirtyGuard(Boolean(item&&draft&&(
  JSON.stringify(draft.party)!==JSON.stringify({...item.party,tax_id:item.party.tax_id||''}) ||
  String(draft.term)!==String(item.payment_term_days))));
 // Ayrıntıyı yükler ve taslağı sıfırlar.
 async function load(active={current:true}) {
  // İstek.
  try {
   // Kayıt.
   const data=(await getCustomer(id)).item;if(!active.current)return;
   // Taslak: form alanları.
   setItem(data);setDraft({party:{...data.party,tax_id:data.party.tax_id||''},term:data.payment_term_days});
  // Hata.
  } catch(e){if(!active.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
 // load sonu.
 }
 // Açılınca yükle.
 useEffect(()=>{const active={current:true};load(active);return()=>{active.current=false;};},[id]);// eslint yok; id değişmez.
 // Güncelleme komutu.
 async function save(body,message) {
  // Kilit.
  setBusy(true);setError('');setNotice('');
  // Komut; sürüm çakışmasında güncel hâl yüklenir.
  try {const result=await updateCustomer(id,body,keys.current.keyFor(body));keys.current.reset();setItem(result.item);setDraft({party:{...result.item.party,tax_id:result.item.party.tax_id||''},term:result.item.payment_term_days});setNotice(message);onChanged(result.item);}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 // save sonu.
 }
 // Yüklenene kadar.
 if(!item||!draft) return <p className="py-3 text-sm text-slate-500">{error||'Ayrıntı getiriliyor…'}</p>;
 // Düzenleme izni.
 const editable=can(user,P.customersUpdate);
 // Kaydet: taraf (kendi sürümüyle) ve vade.
 const submit=event=>{event.preventDefault();save({version:item.version,payment_term_days:Number(draft.term),party:{version:item.party.version,...partyBody(draft.party)}},'Müşteri bilgileri kaydedildi.');};
 // Pasife alma / etkinleştirme.
 const toggleActive=()=>save({version:item.version,party:{version:item.party.version,active:!item.party.active}},item.party.active?'Müşteri pasife alındı.':'Müşteri etkinleştirildi.');
 // Ayrıntı.
 return <div className="space-y-6 py-4">
  <div className="flex flex-wrap items-center gap-3 text-sm"><span className="font-mono text-base font-semibold">{item.code}</span>
   <span className={'rounded-full px-2.5 py-1 text-xs font-medium '+(item.party.active?'bg-teal-50 text-teal-800':'bg-stone-100 text-slate-600')}>{item.party.active?'Etkin':'Pasif'}</span>
   {editable&&<button type="button" className={ghost} disabled={busy} onClick={toggleActive}>{item.party.active?'Pasife al':'Etkinleştir'}</button>}</div>
  <form onSubmit={submit} className="space-y-5">
   <PartyFields party={draft.party} onChange={party=>setDraft({...draft,party})} disabled={busy||!editable}/>
   <Field label="Ödeme vadesi (gün)" className="block max-w-xs"><input className="field" type="number" min={0} max={365} value={draft.term} required disabled={busy||!editable} onChange={e=>setDraft({...draft,term:e.target.value})}/></Field>
   {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   {editable&&<button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Değişiklikleri kaydet'}</button>}
  </form>
  {can(user,P.requirementsRead)&&<Requirements customer={item} user={user} onChanged={()=>load()} onSessionExpired={onSessionExpired}/>}
 </div>;
// CustomerDetail sonu.
}
// Müşteriler ekranı: arama, liste, yeni müşteri, ayrıntı.
export default function CustomersPage({user,onSessionExpired,openId:open,selectId:setOpen}) {
 // Süzgeç, sayfa, açık satır, form, durum.
 const [filters,setFilters,initialOffset,rememberList]=useListState({q:'',active:'true'}),[page,setPage]=useState(null),[creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 // Liste yükler (offset ile).
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  // Kilit.
  setBusy(true);setError('');
  // İstek.
  try {const response=await listCustomers({...current,offset});if(ticket!==pageTicket.current)return;rememberList({...response,applied:current});setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 // load sonu.
 }
 // İlk açılışta liste.
 useEffect(()=>{load(filters,initialOffset);},[]);// ilk yükleme
 // Liste satırını günceller.
 const changed=item=>setPage(previous=>previous&&{...previous,items:previous.items.map(row=>row.id===item.id?{...row,...item}:row)});
 // Ekran.
 return <section aria-labelledby="customers-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="customers-title" className="font-semibold">Müşteriler</h2>
   {can(user,P.customersCreate)&&!creating&&<button type="button" className={button} onClick={()=>setCreating(true)}>+ Yeni müşteri</button>}</div>
  <p className="mt-2 text-sm text-slate-500">Müşteri kodu üç harftir (ör. ASE), her müşteride farklıdır ve sonradan değişmez. Unvanın ilk üç harfi doluysa başka üç harf önerilir. Müşteriler silinmez, pasife alınır.</p>
  {creating&&<CreateCustomer onSessionExpired={onSessionExpired} onCancel={()=>setCreating(false)} onCreated={item=>{setCreating(false);setOpen(item.id);load();}}/>}
  {open&&page&&!page.items.some(item=>String(item.id)===open)&&<div>
   <button type="button" className={ghost} onClick={()=>setOpen(null)}>Ayrıntıyı kapat</button>
   <CustomerDetail key={open} id={open} user={user} onChanged={changed} onSessionExpired={onSessionExpired}/>
  </div>}
  {/* Süzgeç. */}
  <form onSubmit={event=>{event.preventDefault();setOpen(null);load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <Field label="Ara (kod, unvan, vergi no)" className="sm:col-span-2"><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
   <Field label="Durum"><select className="field" value={filters.active} disabled={busy} onChange={e=>setFilters({...filters,active:e.target.value})}><option value="true">Etkin</option><option value="false">Pasif</option><option value="">Tümü</option></select></Field>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan müşteri bulunamadı.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">Kod</th><th className="py-2 pr-4">Unvan</th><th className="py-2 pr-4">Vergi no</th><th className="py-2 pr-4">Vade</th><th className="py-2 pr-4">Şart</th><th className="py-2"><span className="sr-only">Ayrıntı</span></th></tr></thead>
   <tbody>{page.items.map(item=>[
    <tr key={item.id} className="border-b border-stone-100 align-top">
     <td className="py-3 pr-4 font-mono">{item.code}</td>
     <td className="py-3 pr-4">{item.party.legal_name}{!item.party.active&&<span className="ml-2 text-xs text-slate-500">(pasif)</span>}<span className="block text-xs text-slate-500">{KINDS[item.party.kind]} · {item.party.country_code}</span></td>
     <td className="py-3 pr-4">{item.party.tax_id||'—'}</td>
     <td className="py-3 pr-4">{item.payment_term_days} gün</td>
     <td className="py-3 pr-4">{item.requirement_count}</td>
     <td className="py-3"><button type="button" aria-expanded={open===String(item.id)} onClick={()=>setOpen(open===String(item.id)?null:item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">{open===String(item.id)?'Kapat':'Ayrıntı'}</button></td>
    </tr>,
    open===String(item.id)&&<tr key={item.id+'-detail'} className="border-b border-stone-100"><td colSpan={6}><CustomerDetail id={item.id} user={user} onChanged={changed} onSessionExpired={onSessionExpired}/></td></tr>,
   ])}</tbody>
  </table></div>}
  {/* Sayfalama. */}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Müşteriler getiriliyor…</p>}
 </section>;
// CustomersPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — "Müşteriler" ekranı (Adım 07).
 * Liste: kod/unvan/vergi no araması, etkin/pasif süzgeci, sayfalama. Listede yetkili ve şahıs kimlik no yoktur (backend vermez).
 * Yeni müşteri: firma, vergi, adres ve yetkililer tek formda; unvan yazılınca 3 harfli kod ön eki önerilir, kullanıcı
 * değiştirebilir, sıradaki kod ön izlenir (kesin kod kayıtta verilir). Ayrıntı: aynı alanlarla düzenleme (müşteri ve taraf
 * sürümü birlikte gönderilir; çakışmada güncel hâl yüklenir), pasife alma ve kalite/belge şartları.
 * Komutlar Idempotency-Key ile gider; aynı içerik tekrar gönderilirse aynı anahtar kullanılır. Asıl yetki backend'dedir.
 */
