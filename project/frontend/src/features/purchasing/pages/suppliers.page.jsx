import {useListState} from '../../../app/router.jsx';
import {taxProps} from '../../../lib/tax-input.js';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici ve istek yardımcısı.
import { api,commandKeys } from '../../../lib/api.js';
// Tedarikçi istekleri.
import { listSuppliers,supplierCodePreview,getSupplier,createSupplier,supplierAction,addCertificate,certificateAction } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// Onay durumu (K-075): rozet renkleri koyu ve açık temada okunur.
export const APPROVAL={approved:['Onaylı','bg-emerald-400/15 text-emerald-300'],conditional:['Şartlı onaylı','bg-amber-400/15 text-amber-300'],
 expired:['Onay süresi geçti','bg-orange-400/15 text-orange-300'],not_approved:['Onaysız','bg-slate-400/15 text-slate-300']};
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const text=value=>value.trim()||null;
// Onay kanıtı belgeleri (K-100).
const CERTIFICATE_KINDS=[['as9100','AS9100'],['iso9001','ISO 9001'],['nadcap','NADCAP'],['iso14001','ISO 14001'],['other','Diğer']];
const kindLabel=c=>c.kind==='other'?c.name:CERTIFICATE_KINDS.find(([k])=>k===c.kind)?.[1]??c.kind;
const CERT_STATE={valid:['Geçerli','bg-emerald-400/15 text-emerald-300'],expiring:['30 gün içinde bitiyor','bg-amber-400/15 text-amber-300'],
 expired:['Süresi geçti','bg-red-400/15 text-red-300'],no_expiry:['Süresiz','bg-slate-400/15 text-slate-300']};
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
export const ApprovalBadge=({approval})=>{const [label,tone]=APPROVAL[approval.effective]??APPROVAL.not_approved;
 return <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{label}</span>;};
// Dış proses türü seçimi (çoklu, çip görünümünde).
function ProcessTypePicker({types,value,onChange,disabled}) {
 if(!types) return <p className="text-sm text-slate-500">Dış proses türleri okunamadı (Tanımlar → Dış proses türleri izni gerekir).</p>;
 return <div className="flex flex-wrap gap-2">{types.map(type=>{const on=value.includes(type.id);
  return <button key={type.id} type="button" disabled={disabled} aria-pressed={on} onClick={()=>onChange(on?value.filter(id=>id!==type.id):[...value,type.id])}
   className={'rounded-full border px-3 py-1.5 text-sm transition '+(on?'border-teal-700 bg-teal-50 font-semibold text-teal-800':'border-stone-300 text-slate-600 hover:bg-stone-50')}>
   {on?'✓ ':''}{type.name}</button>;})}</div>;
}
// Tedarikçiler (Satın alma): onaylı tedarikçi listesi, yapabildiği dış prosesler ve fason; onay durumu ayrı yetkiyle.
export default function SuppliersPage({openId,selectId,user,onSessionExpired}) {
 const can=code=>user.permissions.includes(code);
 const [filters,setFilters,initialOffset,rememberList]=useListState({q:'',active:'true'}),[page,setPage]=useState(null),[item,setItem]=useState(null),[creating,setCreating]=useState(false),[types,setTypes]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await listSuppliers({...current,offset,limit:50});if(ticket!==pageTicket.current)return;rememberList({...response,applied:current});setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;fail(e);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{load(filters,initialOffset);api('/settings/process-types').then(d=>setTypes(d.items.filter(x=>x.active))).catch(()=>setTypes(null));},[]);// ilk yükleme
 const open=id=>getSupplier(id).then(d=>{setItem(d.item);setCreating(false);setError('');setNotice('');}).catch(fail);
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);if(data?.item){setItem(data.item);setCreating(false);if(!openId)selectId(data.item.id);}await load();return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 useEffect(()=>{
  setItem(null);
  if(!openId)return;
  let current=true;
  setCreating(false);setError('');
  getSupplier(openId).then(d=>{if(current)setItem(d.item);}).catch(e=>{if(current)fail(e);});
  return ()=>{current=false;};
 },[openId]);
 if(openId&&String(item?.id)!==openId)return <div role="status">{error||'Kayıt yükleniyor…'} <button type="button" onClick={()=>selectId(null)}>Listeye dön</button></div>;
 return <section aria-labelledby="suppliers-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="suppliers-title" className="font-semibold">Tedarikçiler</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Dış proses ve fason firmaları. Onaysız veya onay süresi geçmiş firmaya dış proses gönderilemez; onay durumunu
     yetkili kişi (kalite) belirler. Firmanın yapabildiği dış prosesler gönderimde süzgeç olarak kullanılır.</p></div>
   {!item&&!creating&&can('purchasing.suppliers.create')&&<button type="button" className={button} onClick={()=>{setCreating(true);setNotice('');}}>+ Yeni tedarikçi</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {creating?<CreateSupplier types={types} busy={busy} keys={keys} run={run} onCancel={()=>setCreating(false)}/>
  :item?<SupplierDetail item={item} types={types} busy={busy} keys={keys} run={run} can={can} onReload={()=>open(item.id)} onBack={()=>{selectId(null);setNotice('');}}/>:<>
   <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
    <Field label="Ara (kod, unvan)" className="sm:col-span-2"><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
    <Field label="Durum"><select className="field" value={filters.active} disabled={busy} onChange={e=>setFilters({...filters,active:e.target.value})}>
     <option value="true">Etkin</option><option value="false">Pasif</option><option value="all">Tümü</option></select></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
   </form>
   {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan tedarikçi yok.</p>}
   {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Kod</th><th className="py-2 pr-3">Unvan</th>
     <th className="py-2 pr-3">Yapabildiği işler</th><th className="py-2 pr-3">Onay</th><th className="py-2 pr-3">Geçerlilik</th><th className="py-2">Belgeler</th></tr></thead>
    <tbody>{page.items.map(s=><tr key={s.id} className={'border-b border-stone-100 align-top'+(s.active?'':' opacity-60')}>
     <td className="py-2.5 pr-3"><button type="button" className="font-mono font-semibold text-teal-800 underline underline-offset-4" onClick={()=>selectId(s.id)}>{s.code}</button></td>
     <td className="py-2.5 pr-3">{s.legal_name}{!s.active&&<span className="ml-2 text-xs text-slate-500">(pasif)</span>}</td>
     <td className="py-2.5 pr-3"><div className="flex flex-wrap gap-1">{s.process_types.map(x=><span key={x.id} className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{x.name}</span>)}
      {s.performs_subcontract&&<span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-800">Fason talaşlı</span>}
      {!s.process_types.length&&!s.performs_subcontract&&<span className="text-xs text-slate-400">—</span>}</div></td>
     <td className="py-2.5 pr-3"><ApprovalBadge approval={s.approval}/></td><td className="py-2.5 pr-3">{s.approval.valid_until?day(s.approval.valid_until):'Süresiz'}</td>
     <td className="py-2.5 text-xs">{!s.certificate_summary.count?<span className="text-slate-400">—</span>:<span className="flex flex-wrap gap-1">{s.certificate_summary.count} belge
      {s.certificate_summary.expired>0&&<span className="rounded-full bg-red-400/15 px-2 py-0.5 font-semibold text-red-300">{s.certificate_summary.expired} süresi geçti</span>}
      {s.certificate_summary.expiring>0&&<span className="rounded-full bg-amber-400/15 px-2 py-0.5 font-semibold text-amber-300">{s.certificate_summary.expiring} bitiyor</span>}</span>}</td></tr>)}</tbody></table></div>}
   {page&&(page.offset>0||page.total>page.limit)&&<div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button type="button" className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(0,page.offset-page.limit))}>Önceki</button>
    <span>{page.items.length?page.offset+1:0}–{page.items.length?page.offset+page.items.length:0} / {page.total}</span>
    <button type="button" className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button>
   </div>}
  </>}
 </section>;
}
// Yeni tedarikçi: cari bilgileri + kod (unvandan önerilir) + yapabildiği işler.
function CreateSupplier({types,busy,keys,run,onCancel}) {
 const [form,setForm]=useState({legal_name:'',tax_id:'',tax_office:'',address:'',city:'',contact_name:'',contact_email:'',contact_phone:'',code:'',process_type_ids:[],performs_subcontract:false,notes:''});
 const [preview,setPreview]=useState(null);
 const set=(key,value)=>setForm(current=>({...current,[key]:value}));
 // Unvan yazıldıkça önerilen kod (müşteri koduyla aynı kural).
 useEffect(()=>{if(form.legal_name.trim().length<3){setPreview(null);return;}
  const timer=setTimeout(()=>supplierCodePreview(form.legal_name).then(setPreview).catch(()=>setPreview(null)),350);return()=>clearTimeout(timer);},[form.legal_name]);
 function submit(e) {
  e.preventDefault();
  const party={kind:'company',legal_name:form.legal_name.trim(),country_code:'TR',tax_id:text(form.tax_id),tax_office:text(form.tax_office),
   addresses:form.address.trim()?[{kind:'billing',address:form.address.trim(),city:form.city.trim()||'—'}]:[],
   contacts:form.contact_name.trim()?[{name:form.contact_name.trim(),email:text(form.contact_email),phone:text(form.contact_phone)}]:[]};
  const body={party,code:text(form.code.toLocaleUpperCase('tr-TR')),process_type_ids:form.process_type_ids,performs_subcontract:form.performs_subcontract,notes:text(form.notes)};
  run(()=>createSupplier(body,keys.current.keyFor({create:body})),'Tedarikçi kartı açıldı. Gönderim yapılabilmesi için onay durumunu belirleyin.');
 }
 return <form onSubmit={submit} className="mt-6 space-y-5">
  <h3 className="text-lg font-semibold">Yeni tedarikçi</h3>
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <Field label="Unvan" className="sm:col-span-2"><input className="field" required maxLength={200} value={form.legal_name} onChange={e=>set('legal_name',e.target.value)}/></Field>
   <Field label={'Kod (3 harf)'+(preview?.code?` · öneri ${preview.code}`:'')}><input className="field uppercase" maxLength={3} placeholder={preview?.code??'Otomatik'} value={form.code} onChange={e=>set('code',e.target.value)}/></Field>
   <Field label="Vergi no"><input className="field" {...taxProps({kind:'company',country_code:'TR'},{value:form.tax_id,onChange:e=>set('tax_id',e.target.value)})}/></Field>
   <Field label="Vergi dairesi"><input className="field" maxLength={100} value={form.tax_office} onChange={e=>set('tax_office',e.target.value)}/></Field>
   <Field label="Adres" className="sm:col-span-2"><input className="field" maxLength={500} value={form.address} onChange={e=>set('address',e.target.value)}/></Field>
   <Field label="Şehir"><input className="field" maxLength={100} value={form.city} onChange={e=>set('city',e.target.value)}/></Field>
   <Field label="Yetkili"><input className="field" maxLength={120} value={form.contact_name} onChange={e=>set('contact_name',e.target.value)}/></Field>
   <Field label="Yetkili e-posta"><input type="email" className="field" maxLength={254} value={form.contact_email} onChange={e=>set('contact_email',e.target.value)}/></Field>
   <Field label="Yetkili telefon"><input className="field" maxLength={30} value={form.contact_phone} onChange={e=>set('contact_phone',e.target.value)}/></Field>
  </div>
  <div><p className="mb-2 text-sm font-medium">Yapabildiği dış prosesler</p><ProcessTypePicker types={types} value={form.process_type_ids} onChange={v=>set('process_type_ids',v)} disabled={busy}/></div>
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.performs_subcontract} onChange={e=>set('performs_subcontract',e.target.checked)}/>Fason talaşlı işleme yapar</label>
  <Field label="Not"><textarea className="field" rows={2} maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
  <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Ayrıntı: bilgiler, yapabildiği işler (düzenlenebilir), onay durumu (ayrı yetki).
function SupplierDetail({item,types,busy,keys,run,can,onReload,onBack}) {
 const s=item, [edit,setEdit]=useState(null), [approval,setApproval]=useState(null);
 const address=s.party.addresses?.[0], contact=s.party.contacts?.[0];
 const act=(action,body,message)=>run(()=>supplierAction(s.id,action,body,keys.current.keyFor({id:s.id,action,body})),message).then(done=>{if(done){setEdit(null);setApproval(null);}});
 const row=(label,value)=><div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5">{value||'—'}</dd></div>;
 return <div className="mt-6 space-y-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Tedarikçiler</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{s.code}</span><span>{s.legal_name}</span><ApprovalBadge approval={s.approval}/>
    {!s.active&&<span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs">Pasif</span>}</h3></div>
  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
   {row('Vergi no / dairesi',[s.party.tax_id,s.party.tax_office].filter(Boolean).join(' · '))}{row('Adres',address&&[address.address,address.city].filter(Boolean).join(', '))}
   {row('Yetkili',contact&&[contact.name,contact.phone,contact.email].filter(Boolean).join(' · '))}{row('Fason talaşlı',s.performs_subcontract?'Evet':'Hayır')}
   {row('Onay geçerliliği',s.approval.valid_until?day(s.approval.valid_until):s.approval.status==='not_approved'?'—':'Süresiz')}
   {row('Onayı değiştiren',s.approval.changed_by&&s.approval.changed_by+' · '+time(s.approval.changed_at))}{row('Onay notu',s.approval.note)}{row('Not',s.notes)}
  </dl>
  <div><p className="text-sm font-medium">Yapabildiği dış prosesler</p>
   {edit?<div className="mt-2 space-y-3 rounded-2xl border-2 border-teal-700 p-4">
     <ProcessTypePicker types={types} value={edit.process_type_ids} onChange={v=>setEdit({...edit,process_type_ids:v})} disabled={busy}/>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.performs_subcontract} onChange={e=>setEdit({...edit,performs_subcontract:e.target.checked})}/>Fason talaşlı işleme yapar</label>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={e=>setEdit({...edit,active:e.target.checked})}/>Etkin</label>
     <Field label="Not"><textarea className="field" rows={2} maxLength={1000} value={edit.notes} onChange={e=>setEdit({...edit,notes:e.target.value})}/></Field>
     <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>act('update',{version:s.version,process_type_ids:edit.process_type_ids,
      performs_subcontract:edit.performs_subcontract,active:edit.active,notes:text(edit.notes)},'Tedarikçi güncellendi.')}>Kaydet</button>
      <button type="button" className={ghost} onClick={()=>setEdit(null)}>Vazgeç</button></div></div>
   :<div className="mt-2 flex flex-wrap items-center gap-2">{s.process_types.map(x=><span key={x.id} className="rounded-full bg-stone-100 px-3 py-1 text-sm">{x.name}</span>)}
     {!s.process_types.length&&<span className="text-sm text-slate-500">Seçilmedi.</span>}
     {can('purchasing.suppliers.update')&&<button type="button" className={ghost} onClick={()=>setEdit({process_type_ids:s.process_types.map(x=>x.id),performs_subcontract:s.performs_subcontract,active:s.active,notes:s.notes??''})}>Düzenle</button>}</div>}
  </div>
  <Certificates supplier={s} busy={busy} keys={keys} run={run} canManage={can('purchasing.suppliers.update')} onReload={onReload}/>
  {can('purchasing.supplier-approvals.approve')&&(approval?<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    act('set-approval',{version:s.version,status:approval.status,valid_until:approval.status==='not_approved'?null:approval.valid_until||null,note:text(approval.note)},'Onay durumu kaydedildi.');}}>
    <h4 className="font-semibold">Onay durumu</h4>
    <div className="grid gap-4 sm:grid-cols-3">
     <Field label="Durum"><select className="field" value={approval.status} onChange={e=>setApproval({...approval,status:e.target.value})}>
      <option value="approved">Onaylı</option><option value="conditional">Şartlı onaylı</option><option value="not_approved">Onaysız</option></select></Field>
     {approval.status!=='not_approved'&&<Field label="Geçerlilik tarihi (boş = süresiz)"><input type="date" className="field" value={approval.valid_until} onChange={e=>setApproval({...approval,valid_until:e.target.value})}/></Field>}
     <Field label={approval.status==='approved'?'Not (isteğe bağlı)':'Gerekçe (zorunlu)'}><input className="field" maxLength={1000} required={approval.status!=='approved'} value={approval.note}
      onChange={e=>setApproval({...approval,note:e.target.value})}/></Field></div>
    <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setApproval(null)}>Vazgeç</button></div></form>
   :<button type="button" className={ghost} onClick={()=>setApproval({status:s.approval.status,valid_until:s.approval.valid_until??'',note:''})}>Onay durumunu değiştir</button>)}
 </div>;
}
// Onay kanıtı belgeleri (K-100): tür, belge no, veren kuruluş, geçerlilik. Süresi geçen / 30 gün içinde biten uyarıyla görünür; onay durumunu değiştirmez.
function Certificates({supplier,busy,keys,run,canManage,onReload}) {
 const empty={kind:'as9100',name:'',document_no:'',issuer:'',valid_until:'',notes:''};
 const [form,setForm]=useState(null);
 const body=f=>({kind:f.kind,name:f.kind==='other'?text(f.name):null,document_no:f.document_no.trim(),issuer:text(f.issuer),valid_until:f.valid_until||null,notes:text(f.notes)});
 const done=ok=>{if(ok){setForm(null);onReload();}};
 function submit(e) {
  e.preventDefault();
  const payload=form.id?{version:form.version,...body(form)}:body(form);
  const work=form.id?()=>certificateAction(supplier.id,form.id,'update',payload,keys.current.keyFor({id:form.id,update:payload}))
   :()=>addCertificate(supplier.id,payload,keys.current.keyFor({supplier:supplier.id,add:payload}));
  run(work,form.id?'Belge güncellendi.':'Belge eklendi.').then(done);
 }
 const remove=c=>{if(!window.confirm(kindLabel(c)+' '+c.document_no+' kaldırılsın mı? Kayıt geçmişte kalır.'))return;
  const payload={version:c.version,reason:null};
  run(()=>certificateAction(supplier.id,c.id,'remove',payload,keys.current.keyFor({id:c.id,remove:payload})),'Belge kaldırıldı.').then(done);};
 return <div><div className="flex flex-wrap items-center gap-3"><p className="text-sm font-medium">Sertifikalar ve onay belgeleri</p>
   {canManage&&!form&&<button type="button" className={ghost} onClick={()=>setForm(empty)}>+ Belge ekle</button>}</div>
  {form&&<form onSubmit={submit} className="mt-2 space-y-4 rounded-2xl border-2 border-teal-700 p-4">
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Tür"><select className="field" value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}>{CERTIFICATE_KINDS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
    {form.kind==='other'&&<Field label="Belge adı"><input className="field" required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field>}
    <Field label="Belge no"><input className="field" required maxLength={100} value={form.document_no} onChange={e=>setForm({...form,document_no:e.target.value})}/></Field>
    <Field label="Veren kuruluş"><input className="field" maxLength={120} value={form.issuer} onChange={e=>setForm({...form,issuer:e.target.value})}/></Field>
    <Field label="Geçerlilik (boş = süresiz)"><input type="date" className="field" value={form.valid_until} onChange={e=>setForm({...form,valid_until:e.target.value})}/></Field>
   </div>
   <Field label="Not"><input className="field" maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {!supplier.certificates.length?<p className="mt-2 text-sm text-slate-500">Kayıtlı belge yok.</p>
  :<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Tür</th><th className="py-2 pr-3">Belge no</th>
    <th className="py-2 pr-3">Veren</th><th className="py-2 pr-3">Geçerlilik</th><th className="py-2 pr-3">Durum</th><th className="py-2"></th></tr></thead>
   <tbody>{supplier.certificates.map(c=>{const [label,tone]=CERT_STATE[c.state];
    return <tr key={c.id} className="border-b border-stone-100 align-top"><td className="py-2 pr-3 font-medium">{kindLabel(c)}</td><td className="py-2 pr-3 font-mono">{c.document_no}</td>
     <td className="py-2 pr-3">{c.issuer||'—'}</td><td className="py-2 pr-3">{c.valid_until?day(c.valid_until):'—'}</td>
     <td className="py-2 pr-3"><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{label}</span></td>
     <td className="py-2 text-right">{canManage&&!form&&<span className="flex justify-end gap-2">
      <button type="button" className={ghost} onClick={()=>setForm({id:c.id,version:c.version,kind:c.kind,name:c.name??'',document_no:c.document_no,issuer:c.issuer??'',valid_until:c.valid_until??'',notes:c.notes??''})}>Düzenle</button>
      <button type="button" className={ghost} disabled={busy} onClick={()=>remove(c)}>Kaldır</button></span>}</td></tr>;})}</tbody></table></div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — "Tedarikçiler" ekranı (K-038, K-075). Liste, yeni kart (cari + kod + yapabildiği işler), ayrıntı ve
 * düzenleme; onay durumu (onaylı / şartlı / onaysız + geçerlilik) purchasing.supplier-approvals.approve izniyle. Onaysız veya süresi geçmiş
 * tedarikçiye dış proses gönderilemez (backend denetler). Sertifikalar (K-100) purchasing.suppliers.update izniyle eklenir / güncellenir / kaldırılır;
 * süresi geçen veya 30 gün içinde biten belge listede ve ayrıntıda uyarı olarak görünür. Düğmeler izne göre görünür; asıl yetki backend'dedir.
 */
