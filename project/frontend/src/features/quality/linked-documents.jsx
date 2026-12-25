// Başka ekranlarda bağlı dokümanlar (K-130): parça revizyonu, iş emri, atölye ve müşteri. Yalnız geçerli revizyon gösterilir; izni olmayana hiç görünmez.
import { useEffect,useState } from 'react';
import { api } from '../../lib/api.js';
import { canView,viewFile,downloadFile } from './document-files.js';
import { DOCUMENT_CATEGORIES } from './document-labels.js';
const link='text-teal-800 underline underline-offset-4 disabled:opacity-50';
// link: {part_revision_id} | {work_order_id} | {customer_id}
export default function LinkedDocuments({user,by,onSessionExpired,title='Dokümanlar',empty='Bağlı geçerli doküman yok. Kalite → Dokümanlar ekranından eklenir.'}) {
 const allowed=user.permissions.includes('quality.documents.read'), [[key,id]]=Object.entries(by);
 const [items,setItems]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const fail=e=>{if(e.status===401)onSessionExpired?.();else setError(e.message);};
 useEffect(()=>{
  if(!allowed||!id) return;
  let live=true;setItems(null);setError('');
  api(`/quality/documents/linked?${key}=${encodeURIComponent(id)}`).then(d=>{if(live)setItems(d.items);}).catch(e=>{if(live)fail(e);});
  return ()=>{live=false;};
 },[allowed,key,id]);
 if(!allowed||!id) return null;
 const run=async work=>{setBusy(true);setError('');try{await work();}catch(e){fail(e);}finally{setBusy(false);}};
 return <section aria-label={title} className="rounded-xl border border-stone-200 p-4 text-sm">
  <h3 className="font-semibold">{title}</h3>
  {error&&<p role="alert" className="mt-2 text-red-800">{error}</p>}
  {!items&&!error&&<p className="mt-2 text-slate-500">Yükleniyor…</p>}
  {items&&!items.length&&<p className="mt-2 text-slate-500">{empty}</p>}
  {items?.length>0&&<ul className="mt-2 space-y-2">{items.map(d=><li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
   <span><span className="font-mono">{d.code}</span> · {d.title} <span className="text-slate-500">({DOCUMENT_CATEGORIES[d.category]??d.category}, rev. {d.current.revision})</span></span>
   {d.review.overdue&&<span className="text-xs text-amber-700">Gözden geçirme süresi geçti</span>}
   {canView(d.current.file)&&<button type="button" className={link} disabled={busy} onClick={()=>run(()=>viewFile(d.current))}>Aç</button>}
   {d.current.file?<button type="button" className={link} disabled={busy} onClick={()=>run(()=>downloadFile(d.current))}>İndir</button>
    :<span className="break-all text-xs text-slate-500">Yeri: {d.current.location}</span>}</li>)}</ul>}
 </section>;
}
