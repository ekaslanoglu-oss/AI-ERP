// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Tedarikçiye giden e-posta istekleri (K-114).
import { listSupplierEmails,previewSupplierEmail,sendSupplierEmail,resolveSupplierEmail } from '../api.js';
const button='rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
export const EMAIL_STATUS={pending:['Gönderiliyor','bg-sky-400/15 text-sky-700'],accepted:['Gönderildi','bg-emerald-400/15 text-emerald-700'],
 failed:['Gönderilemedi','bg-red-400/15 text-red-700'],unknown:['Sonuç belirsiz','bg-amber-400/15 text-amber-700'],
 confirmed_accepted:['Gitti (elle)','bg-emerald-400/15 text-emerald-700'],confirmed_not_sent:['Gitmedi (elle)','bg-slate-400/15 text-slate-600']};
// Belgeden tedarikçiye e-posta: tedarikçi kartındaki ilgili kişiye, fiyatsız içerik; önizleme → gönder; geçmiş ve belirsiz sonucu elle sonuçlandırma.
// documentType: purchase_order | supplier_quote | dispatch.
export default function SupplierEmail({user,documentType,documentId,onSessionExpired,onClose}) {
 const send=user.permissions.includes('external.emails.send'), read=user.permissions.includes('external.emails.read');
 const [history,setHistory]=useState(null),[preview,setPreview]=useState(null),[resolving,setResolving]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired?.();else setError(e.message);};
 const load=()=>read?listSupplierEmails(documentType,documentId).then(d=>setHistory(d)).catch(fail):Promise.resolve();
 useEffect(()=>{load();},[documentType,documentId]);// belge değişince
 async function open(recipient) {
  setBusy(true);setError('');setNotice('');
  try{setPreview((await previewSupplierEmail(documentType,documentId,recipient)).item);}catch(e){fail(e);}finally{setBusy(false);}
 }
 async function submit() {
  const body={document_type:documentType,document_id:documentId,recipient:preview.recipient,preview_hash:preview.preview_hash};
  setBusy(true);setError('');setNotice('');
  try{const {item}=await sendSupplierEmail(body,keys.current.keyFor(body));keys.current.reset();
   setNotice(item.status==='accepted'?`E-posta ${item.recipient} adresine gönderildi.`:item.status==='failed'?'E-posta gönderilemedi ('+(item.error_code??'')+').'
    :'Gönderim sonucu belirsiz; 15 dakika sonra durumu elle sonuçlandırabilirsiniz.');
   setPreview(null);await load();}
  catch(e){fail(e);if(e.code==='EMAIL_PREVIEW_CHANGED')open(preview.recipient);}
  finally{setBusy(false);}
 }
 async function resolve(event) {
  event.preventDefault();
  const body={decision:resolving.decision,reason:resolving.reason.trim(),...(resolving.decision==='accepted'?{provider_message_id:resolving.provider_message_id.trim()}:{})};
  setBusy(true);setError('');
  try{await resolveSupplierEmail(resolving.id,body,keys.current.keyFor({id:resolving.id,...body}));keys.current.reset();setResolving(null);setNotice('Gönderim sonuçlandırıldı.');await load();}
  catch(e){fail(e);}finally{setBusy(false);}
 }
 return <section className="mt-4 rounded-xl border border-stone-200 p-4" aria-label="Tedarikçiye e-posta">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Tedarikçiye e-posta</h4>
   <div className="flex gap-2">{send&&!preview&&<button type="button" className={button} disabled={busy||history?.enabled===false} onClick={()=>open()}>E-posta hazırla</button>}
    {onClose&&<button type="button" className={ghost} onClick={onClose}>Kapat</button>}</div></div>
  {history?.enabled===false&&<p className="mt-2 text-sm text-amber-700">E-posta gönderimi bu sunucuda ayarlanmamış (Brevo).</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {preview&&!preview.recipient&&<p className="mt-3 text-sm text-amber-700">Tedarikçi kartında e-postası olan ilgili kişi yok. Önce cari kartına ilgili kişi e-postası ekleyin.</p>}
  {preview?.recipient&&<div className="mt-3 space-y-3">
   <label className="block text-sm"><span className="mb-1 block font-medium">Alıcı (tedarikçinin ilgili kişileri)</span>
    <select className="field" value={preview.recipient} disabled={busy} onChange={e=>open(e.target.value)}>
     {preview.recipients.map(r=><option key={r.email} value={r.email}>{r.name?r.name+' · ':''}{r.email}</option>)}</select></label>
   <p className="text-sm"><span className="font-medium">Konu:</span> {preview.subject}</p>
   <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-stone-50 p-3 text-xs">{preview.text_content}</pre>
   <p className="text-xs text-slate-500">E-postada fiyat ve müşteri bilgisi yer almaz.{preview.reply_to?' Yanıtlar '+preview.reply_to+' adresine gelir.':''}</p>
   <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={submit}>{busy?'Gönderiliyor…':'Gönder'}</button>
    <button type="button" className={ghost} disabled={busy} onClick={()=>setPreview(null)}>Vazgeç</button></div>
  </div>}
  {read&&history?.items?.length>0&&<table className="mt-3 w-full text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500">
   <tr><th className="py-2 pr-3">Tarih</th><th className="py-2 pr-3">Alıcı</th><th className="py-2 pr-3">Gönderen</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{history.items.map(m=><tr key={m.id} className="border-b border-stone-100 align-top"><td className="py-2 pr-3">{time(m.created_at)}</td><td className="py-2 pr-3">{m.recipient}</td>
    <td className="py-2 pr-3">{m.requested_by}</td><td className="py-2"><span className={'rounded-full px-2 py-0.5 text-xs font-semibold '+EMAIL_STATUS[m.status][1]}>{EMAIL_STATUS[m.status][0]}</span>
     {m.resolution_reason&&<span className="block text-xs text-slate-500">{m.resolved_by}: {m.resolution_reason}</span>}
     {send&&m.resolvable&&<button type="button" className="ml-2 text-xs text-teal-800 underline" onClick={()=>setResolving({id:m.id,decision:'accepted',reason:'',provider_message_id:''})}>Sonuçlandır</button>}</td></tr>)}</tbody></table>}
  {resolving&&<form className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-stone-50 p-3" onSubmit={resolve}>
   <label className="text-sm"><span className="mb-1 block font-medium">Sonuç</span><select className="field !py-2" value={resolving.decision} onChange={e=>setResolving({...resolving,decision:e.target.value})}>
    <option value="accepted">Gitti</option><option value="not_sent">Gitmedi</option></select></label>
   {resolving.decision==='accepted'&&<label className="text-sm"><span className="mb-1 block font-medium">Brevo mesaj no</span><input className="field !py-2" required maxLength={512}
    value={resolving.provider_message_id} onChange={e=>setResolving({...resolving,provider_message_id:e.target.value})}/></label>}
   <label className="text-sm"><span className="mb-1 block font-medium">Gerekçe</span><input className="field !w-72 !py-2" required maxLength={1000} value={resolving.reason}
    onChange={e=>setResolving({...resolving,reason:e.target.value})}/></label>
   <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setResolving(null)}>Vazgeç</button></form>}
 </section>;
}
