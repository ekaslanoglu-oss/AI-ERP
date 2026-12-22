import {useDirtyGuard,useListState} from '../app/router.jsx';
import {useEffect,useState,useRef} from 'react';
import {api,commandKeys} from '../lib/api.js';
import {cardQuery} from './card-data.js';

export const secondary='rounded-xl border border-[var(--line-2)] px-4 py-2 text-sm font-medium hover:underline disabled:opacity-50';
const primary='rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50';
export function Field({label,children,...props}){
 return <label className="block min-w-0 text-sm font-medium"><span className="mb-1 block">{label}</span>
  {children??<input className="field" {...props}/>}</label>;
}
export const bind=(row,change,key)=>({value:row[key]??'',onChange:e=>change({...row,[key]:e.target.value})});

function Editor({source,save,close,canEdit,Form,label,busy,error,History,onSessionExpired}){
 const dialog=useRef(null);
 const [row,setRow]=useState(source);
 const dirty=JSON.stringify(row)!==JSON.stringify(source);
 useDirtyGuard(dirty);
 useEffect(()=>{
  const el=dialog.current;el.showModal();
  return ()=>el.close();
 },[]);
 useEffect(()=>{
  if(!dirty)return;
  const before=e=>{e.preventDefault();e.returnValue='';};
  window.addEventListener('beforeunload',before);
  return ()=>window.removeEventListener('beforeunload',before);
 },[dirty]);
 function cancel(){
  if(!busy&&(!dirty||window.confirm('Kaydedilmemiş değişiklikler silinsin mi?')))close();
 }
 return <dialog ref={dialog} aria-labelledby="card-heading" onCancel={e=>{e.preventDefault();cancel();}}
  className="m-auto max-h-[90dvh] w-[min(94vw,56rem)] overflow-y-auto rounded-2xl bg-[var(--app-bg)] text-[var(--text)] shadow-2xl backdrop:bg-black/60">
  <form onSubmit={e=>{e.preventDefault();if(canEdit&&!busy&&dirty)save(row);}} className="bg-[var(--surface-2)]">
   <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] p-5">
    <h2 id="card-heading" className="text-xl font-bold">{!source.id?'Yeni ':''}{label}</h2>
    <button type="button" className={secondary} disabled={busy} onClick={cancel}>Kapat</button>
   </div>
   <fieldset disabled={busy||!canEdit} className="min-w-0 space-y-5 p-5">
    <Form row={row} change={setRow} editable={canEdit}/>
    {source.id&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.active} onChange={e=>setRow({...row,active:e.target.checked})}/>Kart etkin</label>}
   </fieldset>
   {History&&source.id&&<History row={source} onSessionExpired={onSessionExpired}/>}
   <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--line)] p-5">
    {error&&<p role="alert" className="mr-auto text-sm font-semibold text-red-600">{error}</p>}
    {!canEdit?<span>Salt okunur</span>:<button className={primary} disabled={busy||!dirty}>{busy?'Kaydediliyor…':'Kaydet'}</button>}
   </div>
  </form>
 </dialog>;
}

export function CardDirectory({title,label,base,canUpdate,create,columns,Form,serialize,placeholder,extraFilter,description,History,onSessionExpired}){
 const [filters,setFilters,initialOffset,rememberList]=useListState({q:'',active:''});
 const [page,setPage]=useState(null),[source,setSource]=useState(null);
 const [error,setError]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const keys=useRef(commandKeys()),seq=useRef(0);
 function fail(e){if(e.status===401)onSessionExpired();else setError(e.message||'İşlem tamamlanamadı.');}
 async function load(applied,offset=0){
  const token=++seq.current;
  setBusy(true);setError('');
  try{
   const data=await api(base+cardQuery(applied,offset));
   if(token!==seq.current)return;
   if(offset>0&&data.total<=offset)return await load(applied,Math.max(0,offset-data.limit));
   rememberList({...data,applied});setPage({...data,applied});
  }catch(e){if(token===seq.current){setPage(null);fail(e);}}
  finally{if(token===seq.current)setBusy(false);}
 }
 useEffect(()=>{load(filters,initialOffset);return ()=>{seq.current++;};},[]);
 async function open(id){
  setBusy(true);setError('');setNote('');keys.current.reset();
  try{setSource(id?(await api(base+'/'+encodeURIComponent(id)+(History?'?history=separate':''))).item:create());}
  catch(e){fail(e);}finally{setBusy(false);}
 }
 async function save(row){
  if(busy||!(row.id?canUpdate:create))return;
  setBusy(true);setError('');
  try{
   const path=row.id?base+'/'+encodeURIComponent(row.id)+'/actions/update':base;
   const body=serialize(row);
   await api(path,{method:'POST',body,idempotencyKey:keys.current.keyFor({path,body})});
   keys.current.reset();setSource(null);setNote('Kart kaydedildi.');
   await load(page?.applied??filters,row.id?page?.offset??0:0);
  }catch(e){fail(e);}finally{setBusy(false);}
 }
 const changed=page&&JSON.stringify(filters)!==JSON.stringify(page.applied);
 return <section className="space-y-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-5 text-[var(--text)]">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><h2 className="sr-only">{title}</h2><p className="mt-1 text-sm text-[var(--muted)]">{description}</p></div>
   {create&&<button className={primary} disabled={busy} onClick={()=>open(null)}>+ Yeni cari</button>}
  </div>
  <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();if(!busy){setNote('');load(filters);}}}>
   <div className="min-w-0 flex-1 basis-64"><Field label="Ara" placeholder={placeholder} maxLength={100} {...bind(filters,setFilters,'q')}/></div>
   {extraFilter?.(filters,setFilters)}
   <Field label="Durum"><select className="field" {...bind(filters,setFilters,'active')}><option value="">Tümü</option><option value="true">Etkin</option><option value="false">Pasif</option></select></Field>
   <button className={primary} disabled={busy}>Listele</button>
  </form>
  {note&&<p role="status">{note}</p>}
  {error&&!source&&<p role="alert">{error}</p>}
  {busy&&!source&&<p role="status">Yükleniyor…</p>}
  {changed&&<p className="text-sm">Filtre değişti. Sonuçları yenilemek için Listele’ye basın.</p>}
  {page&&<><div className="overflow-x-auto"><table className="w-full text-left text-sm">
   <thead><tr>{[...columns.map(c=>c[0]),'Durum','İşlem'].map(h=><th key={h} className="whitespace-nowrap p-3 text-[var(--muted)]">{h}</th>)}</tr></thead>
   <tbody>{page.items.map(row=><tr className="border-t border-[var(--line)]" key={row.id}>
    {columns.map(([name,read])=><td key={name} className="max-w-sm break-words p-3">{read(row)||'—'}</td>)}
    <td className="p-3"><span className={'rounded-full px-3 py-1 text-xs font-semibold '+(row.active?'bg-emerald-100 text-emerald-900':'bg-slate-200 text-slate-800')}>{row.active?'Etkin':'Pasif'}</span></td>
    <td className="p-3"><button className={secondary} disabled={busy} onClick={()=>open(row.id)}>Ayrıntı</button></td>
   </tr>)}</tbody></table></div>
   {!page.total&&<p>Kayıt bulunamadı.</p>}
   <div className="flex flex-wrap items-center gap-3 text-sm"><span className="mr-auto">{page.total? (page.offset+1)+'–'+(page.offset+page.items.length)+' / ':''}{page.total} kayıt</span>
    <button className={secondary} disabled={busy||changed||!page.offset} onClick={()=>load(page.applied,Math.max(0,page.offset-page.limit))}>Önceki</button>
    <button className={secondary} disabled={busy||changed||page.offset+page.limit>=page.total} onClick={()=>load(page.applied,page.offset+page.limit)}>Sonraki</button>
   </div></>}
  {source&&<Editor {...{source,save,busy,error,label,Form,History,onSessionExpired}} canEdit={source.id?canUpdate:Boolean(create)} close={()=>{keys.current.reset();setSource(null);setError('');}}/>}
 </section>;
}
