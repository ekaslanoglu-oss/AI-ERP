// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Dış proses türü istekleri.
import { listProcessTypes,createProcessType,updateProcessType,deleteProcessType } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
const STAGES={pre:'Talaşlı imalat öncesi',post:'Talaşlı imalat sonrası'};
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
// Dış proses türleri: liste, ekleme, ad/aşama düzeltme, pasife alma / etkinleştirme, silme (yalnız kullanılmamış tür).
export default function ProcessTypesPage({canUpdate,onSessionExpired}) {
 const [items,setItems]=useState(null),[edits,setEdits]=useState({}),[draft,setDraft]=useState({name:'',default_stage:'post'});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 async function load() {
  try {const data=await listProcessTypes();setItems(data.items);setEdits(Object.fromEntries(data.items.map(i=>[i.id,{name:i.name,default_stage:i.default_stage,active:i.active}])));}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setNotice(message);await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')load();}}
  finally{setBusy(false);}
 }
 const add=event=>{event.preventDefault();const body={name:draft.name.trim(),default_stage:draft.default_stage};
  run(()=>createProcessType(body,keys.current.keyFor({add:body})),'Dış proses türü eklendi.').then(()=>setDraft({name:'',default_stage:'post'}));};
 const save=item=>{const body={version:item.version,...edits[item.id],name:edits[item.id].name.trim()};run(()=>updateProcessType(item.id,body,keys.current.keyFor({id:item.id,body})),'Kaydedildi.');};
 // Pasife al / etkinleştir: kayıtlı değerlerle, yalnız durum değişir.
 const toggle=item=>{const body={version:item.version,name:item.name,default_stage:item.default_stage,active:!item.active};
  run(()=>updateProcessType(item.id,body,keys.current.keyFor({id:item.id,body})),item.active?'Pasife alındı; yeni kaleme seçilemez.':'Etkinleştirildi.');};
 const remove=item=>{if(!window.confirm('"'+item.name+'" silinsin mi? Bu işlem geri alınamaz. Kullanılmış tür silinemez; pasife alınır.')) return;
  const body={version:item.version};run(()=>deleteProcessType(item.id,body,keys.current.keyFor({remove:item.id,body})),'Silindi.');};
 const changed=item=>{const e=edits[item.id];return e&&(e.name!==item.name||e.default_stage!==item.default_stage||e.active!==item.active);};
 return <section aria-labelledby="process-types-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="process-types-title" className="font-semibold">Dış proses türleri</h2>
  <p className="mt-2 text-sm text-slate-500">Sipariş kalemine eklenen fason işlemler (ısıl işlem, kaplama, NDT…). Aşama, sipariş ekranındaki varsayılandır. Pasife alınan tür yeni kaleme seçilemez; yalnız hiç kullanılmamış tür silinebilir.</p>
  {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {!items?<p className="mt-6 text-sm text-slate-500">Getiriliyor…</p>:<table className="mt-6 w-full text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Ad</th><th className="py-2 pr-3">Varsayılan aşama</th><th className="py-2 pr-3">Durum</th><th className="py-2"><span className="sr-only">Kaydet</span></th></tr></thead>
   <tbody>{items.map(item=>{const e=edits[item.id];return <tr key={item.id} className={'border-b border-stone-100 '+(item.active?'':'text-slate-400')}>
    <td className="py-2 pr-3"><input className="field !py-2" value={e.name} maxLength={100} disabled={busy||!canUpdate} onChange={x=>setEdits({...edits,[item.id]:{...e,name:x.target.value}})} aria-label="Ad"/></td>
    <td className="py-2 pr-3"><select className="field !py-2" value={e.default_stage} disabled={busy||!canUpdate} onChange={x=>setEdits({...edits,[item.id]:{...e,default_stage:x.target.value}})} aria-label="Aşama">
     {Object.entries(STAGES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td>
    <td className="py-2 pr-3">{item.active?'Etkin':'Pasif'}</td>
    {/* Düğmeler pasif satırın gri yazısını miras almaz; pasif kayıtta "Etkinleştir" belirgin gösterilir. */}
    <td className="py-2 text-slate-900">{canUpdate&&<div className="flex flex-nowrap gap-2"><button type="button" className={ghost} disabled={busy||!changed(item)||!e.name.trim()} onClick={()=>save(item)}>Kaydet</button>
     <button type="button" className={item.active?ghost+' whitespace-nowrap':'whitespace-nowrap rounded-lg border border-teal-700 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50'}
      disabled={busy} onClick={()=>toggle(item)}>{item.active?'Pasife al':'Etkinleştir'}</button>
     <button type="button" className={ghost+' !border-red-300 text-red-700'} disabled={busy} onClick={()=>remove(item)}>Sil</button></div>}</td></tr>;})}</tbody>
  </table>}
  {canUpdate&&<form onSubmit={add} className="mt-6 flex flex-wrap items-end gap-3">
   <label className="text-sm"><span className="mb-1 block font-medium">Yeni tür</span><input className="field" value={draft.name} maxLength={100} required disabled={busy} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Aşama</span><select className="field" value={draft.default_stage} disabled={busy} onChange={e=>setDraft({...draft,default_stage:e.target.value})}>
    {Object.entries(STAGES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <button className={button} disabled={busy||!draft.name.trim()}>Ekle</button></form>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — "Dış proses türleri" ekranı (Adım 09). Komutlar Idempotency-Key ve sürümle gider.
 */
