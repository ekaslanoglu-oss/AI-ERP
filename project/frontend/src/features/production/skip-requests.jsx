import { useEffect,useRef,useState } from 'react';
import { commandKeys } from '../../lib/api.js';
import { decideSkipRequest,listSkipRequests } from './api.js';
const button='rounded-lg bg-teal-800 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-stone-50 disabled:opacity-50';
// Karar bekleyen adım atlama istekleri (K-136). workOrderId verilirse yalnız o iş emrininkiler. İstek yoksa hiçbir şey göstermez.
export default function SkipRequests({workOrderId=null,onOpen=null,onDecided=null,onSessionExpired}) {
 const [data,setData]=useState(null),[rejecting,setRejecting]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const load=()=>listSkipRequests({work_order_id:workOrderId}).then(setData).catch(fail);
 useEffect(()=>{load();},[workOrderId]);
 async function decide(item,decision,note=null) {
  const body={version:item.version,decision,note};
  setBusy(true);setError('');setNotice('');
  try {
   await decideSkipRequest(item.id,body,keys.current.keyFor({id:item.id,body}));keys.current.reset();setRejecting(null);
   setNotice(`${item.work_order_number} · ${item.step_no}. ${item.step_name}: ${decision==='approved'?'adım atlandı.':'istek reddedildi, adım yapılacak.'}`);
   await load();onDecided?.();
  } catch(e){fail(e);if(e.status===409)load();}
  finally{setBusy(false);}
 }
 if(!data?.items.length&&!error&&!notice) return null;
 return <section aria-label="Adım atlama istekleri" className="my-4 space-y-3 rounded-xl border border-amber-500 p-4 text-sm">
  <h3 className="font-semibold">Adım atlama istekleri</h3>
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
  {data?.items.map(item=><div key={item.id} className="border-t border-stone-200 pt-3">
   <p>{onOpen?<button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>onOpen(item.work_order_id)}>{item.work_order_number}</button>:<span className="font-mono">{item.work_order_number}</span>}
    {' · '}{item.part_no} · <strong>{item.step_no}. {item.step_name}</strong></p>
   <p className="mt-1 whitespace-pre-line">Neden: {item.reason}</p>
   <p className="mt-1 text-xs text-slate-500">İsteyen: {item.requested_by_name}, {new Date(item.requested_at).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})}</p>
   {!item.may_decide?<p className="mt-2 text-amber-800">{item.project_manager_name?`Proje yöneticisi ${item.project_manager_name} onaylayacak.`:'Bu iş emrinde proje yöneticisi seçilmemiş; adım atlama onayı yetkisi olan kişi karar verecek.'}{item.project_manager_name&&!item.project_manager_has_account&&' Ancak kendisinin programda kullanıcı hesabı yok (Tanımlar → Personel).'}</p>
    :rejecting?.id===item.id?<form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();decide(item,'rejected',rejecting.note.trim());}}>
     <label className="w-full min-w-0 sm:w-auto sm:flex-1"><span className="mb-1 block font-medium">Neden reddediyorsunuz?</span><input autoFocus className="field" required maxLength={1000} value={rejecting.note} disabled={busy} onChange={e=>setRejecting({id:item.id,note:e.target.value})}/></label>
     <button className={button} disabled={busy||!rejecting.note.trim()}>Reddet</button><button type="button" className={ghost} disabled={busy} onClick={()=>setRejecting(null)}>Vazgeç</button></form>
    :<div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>window.confirm(`${item.step_no}. ${item.step_name} adımı yapılmadan geçilecek. Bu geri alınamaz. Onaylıyor musunuz?`)&&decide(item,'approved')}>Onayla</button>
     <button type="button" className={ghost} disabled={busy} onClick={()=>setRejecting({id:item.id,note:''})}>Reddet</button></div>}
  </div>)}
  {data?.next_offset&&<p className="text-xs text-slate-500">İlk 100 istek gösteriliyor.</p>}
 </section>;
}
