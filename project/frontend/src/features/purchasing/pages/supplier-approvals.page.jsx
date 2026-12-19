import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useState } from 'react';
// Proses onay kaydı istekleri.
import { listSupplierApprovals,createSupplierApproval,supplierApprovalAction } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const text=value=>String(value??'').trim()||null;
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
// Kaydın durumu (onaylıysa bugüne göre).
const STATE={pending:['Onay bekliyor','bg-amber-400/15 text-amber-300'],valid:['Geçerli','bg-emerald-400/15 text-emerald-300'],expiring:['30 gün içinde bitiyor','bg-amber-400/15 text-amber-300'],
 expired:['Süresi geçti','bg-red-400/15 text-red-300'],not_started:['Henüz başlamadı','bg-sky-400/15 text-sky-300'],rejected:['Reddedildi','bg-slate-400/15 text-slate-300'],
 revoked:['Geri alındı','bg-red-400/15 text-red-300']};
// Tedarikçi kartındaki proses türü uyarısı (K-113; gönderimi engellemez).
export const PROCESS_APPROVAL={approved:['onaylı','text-emerald-600'],expiring:['onay bitiyor','text-amber-700'],missing:['proses onayı yok','text-slate-500']};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Tedarikçi proses onay kayıtları (K-113): tedarikçinin yapabildiği dış proses türü için belge no, veren kurum ve geçerlilik; talep → onay / ret → geri alma.
// run / keys tedarikçi ekranından gelir (ortak bildirim, hata ve komut anahtarı); onReload kartı yeniler (proses türü uyarısı).
export function ProcessApprovals({supplier,user,busy,keys,run,onReload}) {
 const can=code=>user.permissions.includes(code);
 const canRead=can('purchasing.supplier-approvals.read'), canCreate=can('purchasing.supplier-approvals.create'), canApprove=can('purchasing.supplier-approvals.approve'), canRevoke=can('purchasing.supplier-approvals.revoke');
 const [items,setItems]=useState(null),[form,setForm]=useState(null),[action,setAction]=useState(null),[error,setError]=useState('');
 async function load() {
  if(!canRead) return;
  setError('');
  try {setItems((await allChoices(listSupplierApprovals,{supplier_id:supplier.id,status:'all'})).items);}
  catch(e){setError(e.message);}
 }
 useEffect(()=>{load();},[supplier.id,supplier.version]);
 const done=ok=>{if(ok){setForm(null);setAction(null);load();onReload();}};
 function submit(e) {
  e.preventDefault();
  const body={supplier_id:supplier.id,process_type_id:form.process_type_id,document_no:form.document_no.trim(),issuer:text(form.issuer),valid_from:form.valid_from,valid_until:form.valid_until,notes:text(form.notes)};
  run(()=>createSupplierApproval(body,keys.current.keyFor({approval:body})),'Proses onay talebi açıldı.').then(done);
 }
 function decide(e) {
  e.preventDefault();
  const a=action.item, body=action.name==='approve'?{version:a.version,note:text(action.text)}:{version:a.version,reason:action.text.trim()};
  const message={approve:'Proses onayı verildi.',reject:'Talep reddedildi.',revoke:'Proses onayı geri alındı.'}[action.name];
  run(()=>supplierApprovalAction(a.id,action.name,body,keys.current.keyFor({id:a.id,name:action.name,body})),message).then(done);
 }
 if(!canRead) return null;
 const types=supplier.process_types.filter(x=>x.active!==false);
 return <div><div className="flex flex-wrap items-center gap-3"><p className="text-sm font-medium">Proses onayları</p>
   {canCreate&&!form&&types.length>0&&<button type="button" className={ghost} onClick={()=>setForm({process_type_id:types[0].id,document_no:'',issuer:'',valid_from:today(),valid_until:'',notes:''})}>+ Proses onayı talebi</button>}</div>
  <p className="mt-1 text-xs text-slate-500">Özel proses (ör. NADCAP kaplama, ısıl işlem) için tedarikçinin onay kaydı. Talep açılır, yetkili onaylar; onaylı kayıt gerekçeyle geri alınır.
   Dış proses gönderimini engellemez, yalnız uyarı verir (gönderim tedarikçinin genel onayına bakar).</p>
  {error&&<p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {form&&<form onSubmit={submit} className="mt-2 space-y-4 rounded-2xl border-2 border-teal-700 p-4">
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
    <Field label="Proses türü"><select className="field" required value={form.process_type_id} onChange={e=>setForm({...form,process_type_id:e.target.value})}>
     {types.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
    <Field label="Belge no"><input className="field" required maxLength={100} value={form.document_no} onChange={e=>setForm({...form,document_no:e.target.value})}/></Field>
    <Field label="Veren kurum"><input className="field" maxLength={120} placeholder="ör. PRI (NADCAP)" value={form.issuer} onChange={e=>setForm({...form,issuer:e.target.value})}/></Field>
    <Field label="Geçerlilik başlangıcı"><input type="date" className="field" required value={form.valid_from} onChange={e=>setForm({...form,valid_from:e.target.value})}/></Field>
    <Field label="Geçerlilik bitişi"><input type="date" className="field" required min={form.valid_from} value={form.valid_until} onChange={e=>setForm({...form,valid_until:e.target.value})}/></Field>
   </div>
   <Field label="Not"><input className="field" maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy}>Talep aç</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {action&&<form onSubmit={decide} className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3">
   <span className="w-full text-sm font-semibold">{action.item.process_type.name} · {action.item.document_no}</span>
   <Field label={action.name==='approve'?'Not (isteğe bağlı)':action.name==='reject'?'Ret gerekçesi':'Geri alma gerekçesi'}>
    <input className="field !w-80 !py-2" maxLength={1000} required={action.name!=='approve'} value={action.text} onChange={e=>setAction({...action,text:e.target.value})}/></Field>
   <button className={button} disabled={busy}>{action.name==='approve'?'Onayla':action.name==='reject'?'Reddet':'Geri al'}</button>
   <button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>}
  {!items?<p className="mt-2 text-sm text-slate-500">Yükleniyor…</p>:!items.length?<p className="mt-2 text-sm text-slate-500">Proses onay kaydı yok.</p>
  :<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Proses</th><th className="py-2 pr-3">Belge no / veren</th>
    <th className="py-2 pr-3">Geçerlilik</th><th className="py-2 pr-3">Durum</th><th className="py-2"></th></tr></thead>
   <tbody>{items.map(a=>{const [label,tone]=STATE[a.state]??STATE[a.status];
    return <tr key={a.id} className="border-b border-stone-100 align-top"><td className="py-2 pr-3 font-medium">{a.process_type.name}</td>
     <td className="py-2 pr-3"><span className="font-mono">{a.document_no}</span>{a.issuer&&<span className="block text-xs text-slate-500">{a.issuer}</span>}</td>
     <td className="py-2 pr-3">{day(a.valid_from)} – {day(a.valid_until)}</td>
     <td className="py-2 pr-3"><Chip tone={tone}>{label}</Chip>
      <span className="block text-xs text-slate-500">{[a.created_by&&'Talep '+a.created_by+' '+time(a.created_at),a.decided_by&&(a.status==='rejected'?'Ret ':'Onay ')+a.decided_by+' '+time(a.decided_at),
       a.revoked_by&&'Geri alma '+a.revoked_by+' '+time(a.revoked_at)].filter(Boolean).join(' · ')}</span>
      {(a.revoke_reason||a.decision_note||a.notes)&&<span className="block text-xs text-slate-500">{a.revoke_reason??a.decision_note??a.notes}</span>}</td>
     <td className="py-2 text-right">{!action&&!form&&<span className="flex justify-end gap-2">
      {canApprove&&a.status==='pending'&&<><button type="button" className={ghost} onClick={()=>setAction({name:'approve',item:a,text:''})}>Onayla</button>
       <button type="button" className={ghost} onClick={()=>setAction({name:'reject',item:a,text:''})}>Reddet</button></>}
      {canRevoke&&a.status==='approved'&&<button type="button" className={ghost} onClick={()=>setAction({name:'revoke',item:a,text:''})}>Geri al</button>}</span>}</td></tr>;})}</tbody></table></div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — tedarikçi proses onay kayıtları (K-113). Ayrı menü yok: tedarikçi ayrıntısında "Proses onayları" bölümü.
 * Talep (supplier-approvals.create), onay / ret (supplier-approvals.approve), geri alma (supplier-approvals.revoke). Düğmeler izne göre; asıl yetki backend'dedir.
 */
