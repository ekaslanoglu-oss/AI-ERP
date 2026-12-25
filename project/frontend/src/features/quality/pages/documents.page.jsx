import { useEffect,useRef,useState } from 'react';
import { filtersPending } from '../../../lib/page-data.js';
import { api,commandKeys } from '../../../lib/api.js';
import { fileSize,uploadFile,downloadFile,viewFile,canView } from '../document-files.js';
import { FilePicker } from '../file-picker.jsx';
import { DOCUMENT_CATEGORIES as CATEGORIES,REVISION_STATUS } from '../document-labels.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
const card='rounded-2xl border border-stone-200 bg-white p-6';
const VIEWS={active:'Yürürlükte',attention:'İşlem bekleyen',obsolete:'Yürürlükten kalkan',all:'Tümü'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const query=filters=>'?'+new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));
const has=(user,code)=>user.permissions.includes('quality.documents.'+code);
const partText=p=>`${p.part_no}${p.revision?' rev. '+p.revision:''}`;
const Alert=({children})=>children?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{children}</p>:null;
function Field({label,children,className=''}) {return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;}

// Kalite → Dokümanlar (K-130): belge kartı ve revizyonları. Revizyonu ekleyenden başkası onaylar; onaylanınca eskisi geçersiz olur.
export default function DocumentsPage({user,initialId=null,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',view:'active',category:''}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [open,setOpen]=useState(initialId),[creating,setCreating]=useState(false);
 const ticket=useRef(0), waiting=filtersPending(page,filters);
 useEffect(()=>()=>{ticket.current++;},[]);
 async function load(current=filters,offset=0) {
  const mine=++ticket.current;setBusy(true);setError('');
  try {const data=await api('/quality/documents'+query({...current,offset}));if(mine===ticket.current)setPage({...data,applied:current});}
  catch(e){if(mine!==ticket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(mine===ticket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className={card}><button type="button" className={ghost} onClick={()=>setCreating(false)}>← Dokümanlar</button>
  <h2 className="mt-4 font-semibold">Yeni doküman</h2>
  <DocumentForm onSessionExpired={onSessionExpired} onCancel={()=>setCreating(false)} onDone={id=>{setCreating(false);setOpen(id);}}/></section>;
 return <section aria-labelledby="documents-title" className={card}>
  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="documents-title" className="font-semibold">Dokümanlar</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Prosedür, talimat, form, müşteri şartnamesi, standart ve teknik resimler. Yeni revizyonu ekleyenden başka biri onaylar; onaylanınca eskisi
     kendiliğinden geçersiz olur. Parçaya veya müşteriye bağlanan belge parça, iş emri, atölye ve müşteri ekranlarında da görünür.</p></div>
   {has(user,'create')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni doküman</button>}</div>
  <form className="mt-6 grid gap-4 sm:grid-cols-5" onSubmit={e=>{e.preventDefault();load();}}>
   <Field label="Ara (kod, ad, parça, müşteri)" className="sm:col-span-2"><input className="field" maxLength={100} value={filters.q} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
   <Field label="Tür"><select className="field" value={filters.category} onChange={e=>setFilters({...filters,category:e.target.value})}><option value="">Hepsi</option>{Object.entries(CATEGORIES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <Field label="Durum"><select className="field" value={filters.view} onChange={e=>setFilters({...filters,view:e.target.value})}>{Object.entries(VIEWS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div></form>
  <Alert>{error}</Alert>
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan doküman yok.</p>}
  {page?.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>{['Kod','Ad','Tür','Bağlı olduğu','Geçerli revizyon','Gözden geçirme'].map(h=><th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
   <tbody>{page.items.map(d=><tr key={d.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(d.id)}>{d.code}</button></td>
    <td className="py-2 pr-3">{d.title}{d.issuer&&<span className="block text-xs text-slate-500">{d.issuer}</span>}</td><td className="py-2 pr-3">{CATEGORIES[d.category]??d.category}</td>
    <td className="py-2 pr-3">{[d.part_revision&&partText(d.part_revision),d.customer?.code].filter(Boolean).join(' · ')||'—'}</td>
    <td className="py-2 pr-3">{d.status==='obsolete'?'Yürürlükten kalktı':d.current?'rev. '+d.current.revision:'Yok'}{d.pending&&<span className="block text-xs text-amber-700">rev. {d.pending.revision} onay bekliyor</span>}</td>
    <td className="py-2">{d.review.due?day(d.review.due):'—'}{d.review.overdue&&<span className="block text-xs text-red-700">Süresi geçti</span>}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">{waiting&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||waiting||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||waiting||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

const emptyRevision={revision:'',change_note:'',file:null,location:''};
async function revisionBody(value) {
 const file=value.file?await uploadFile(value.file):null;
 return {revision:value.revision.trim(),change_note:value.change_note.trim()||null,file_id:file?.id??null,location:value.location.trim()||null};
}

// Yeni doküman (ilk revizyonuyla) veya kart bilgisi düzeltme (item verilirse).
function DocumentForm({item=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState({code:item?.code??'',title:item?.title??'',category:item?.category??'procedure',issuer:item?.issuer??'',customer_id:item?.customer?.id??'',part_revision_id:item?.part_revision?.id??'',
  review_months:item?.review.months??'',notes:item?.notes??''});
 const [revision,setRevision]=useState(emptyRevision),[options,setOptions]=useState(null),[search,setSearch]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const find=q=>api('/quality/documents/options'+query({q})).then(setOptions).catch(fail);
 useEffect(()=>{find('');},[]);
 const set=patch=>setForm(f=>({...f,...patch}));
 async function submit(e) {
  e.preventDefault();setBusy(true);setError('');
  try {
   const meta={code:form.code.trim(),title:form.title.trim(),category:form.category,issuer:form.issuer.trim()||null,customer_id:form.part_revision_id?null:form.customer_id||null,
    part_revision_id:form.part_revision_id||null,review_months:form.review_months===''?null:Number(form.review_months),notes:form.notes.trim()||null};
   const body=item?{version:item.version,...meta}:{...meta,...await revisionBody(revision)};
   const data=await api('/quality/documents'+(item?`/${item.id}/actions/update`:''),{method:'POST',body,idempotencyKey:keys.current.keyFor(body)});
   keys.current.reset();onDone(data.item.id);
  } catch(x){fail(x);} finally{setBusy(false);}
 }
 const parts=options?.part_revisions??[], customers=options?.customers??[], chosen=item?.part_revision;
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <Field label="Doküman kodu"><input className="field font-mono" required maxLength={60} value={form.code} placeholder="ör. PR-07" onChange={e=>set({code:e.target.value})}/></Field>
  <Field label="Ad" className="sm:col-span-2"><input className="field" required maxLength={200} value={form.title} onChange={e=>set({title:e.target.value})}/></Field>
  <Field label="Tür"><select className="field" value={form.category} onChange={e=>set({category:e.target.value})}>{Object.entries(CATEGORIES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
  <div className="flex items-end gap-2 sm:col-span-2"><Field label="Parça ara" className="flex-1"><input className="field" maxLength={100} value={search} placeholder="Parça no, ad, müşteri" onChange={e=>setSearch(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();find(search.trim());}}}/></Field><button type="button" className={ghost} onClick={()=>find(search.trim())}>Ara</button></div>
  <Field label={form.category==='drawing'?'Parça revizyonu':'Parça revizyonu (isteğe bağlı)'} className="sm:col-span-2"><select className="field" required={form.category==='drawing'} value={form.part_revision_id} onChange={e=>set({part_revision_id:e.target.value})}>
   <option value="">Parçaya bağlı değil</option>{chosen&&!parts.some(p=>p.id===chosen.id)&&<option value={chosen.id}>{partText(chosen)}</option>}
   {parts.map(p=><option key={p.id} value={p.id}>{partText(p)}{p.part_name?' · '+p.part_name:''} · {p.customer_code}</option>)}</select></Field>
  <Field label="Müşteri (isteğe bağlı)"><select className="field" disabled={Boolean(form.part_revision_id)} value={form.part_revision_id?'':form.customer_id} onChange={e=>set({customer_id:e.target.value})}>
   <option value="">{form.part_revision_id?'Parçanın müşterisi':'Müşteriye bağlı değil'}</option>{item?.customer&&!customers.some(c=>c.id===item.customer.id)&&<option value={item.customer.id}>{item.customer.code}</option>}
   {customers.map(c=><option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></Field>
  <Field label="Yayınlayan kurum (isteğe bağlı)"><input className="field" maxLength={120} value={form.issuer} placeholder="ör. SAE, ISO" onChange={e=>set({issuer:e.target.value})}/></Field>
  <Field label="Kaç ayda bir gözden geçirilsin?"><input className="field" type="number" min={1} max={60} value={form.review_months} placeholder="Boş = takip yok" onChange={e=>set({review_months:e.target.value})}/></Field>
  <Field label="Not (isteğe bağlı)"><input className="field" maxLength={1000} value={form.notes} onChange={e=>set({notes:e.target.value})}/></Field>
  {!item&&<><Field label="Revizyon"><input className="field" required maxLength={30} value={revision.revision} placeholder="ör. 00" onChange={e=>setRevision({...revision,revision:e.target.value})}/></Field>
   {options&&<FilePicker enabled={options.uploads_enabled} value={revision} onChange={setRevision} disabled={busy}/>}
   <p className="text-xs text-slate-500 sm:col-span-4">Kaydedince onay bekler. Sizden başka, onay yetkisi olan biri onaylayınca geçerli olur.</p></>}
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy||!options}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

function Detail({id,user,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState(null),[text,setText]=useState(''),[revision,setRevision]=useState(emptyRevision);
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const load=()=>api('/quality/documents/'+encodeURIComponent(id)).then(d=>setItem(d.item)).catch(fail);
 useEffect(()=>{load();},[id]);
 const start=name=>{setMode(name);setText('');setRevision(emptyRevision);setError('');setNotice('');};
 async function run(name,makeBody,message) {
  setBusy(true);setError('');setNotice('');
  try {const body={version:item.version,...await makeBody()};await api(`/quality/documents/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})});
   keys.current.reset();setMode(null);await load();setNotice(message);}
  catch(e){fail(e);if(e.status===409)await load();} finally{setBusy(false);}
 }
 const file=async work=>{setBusy(true);setError('');try{await work();}catch(e){fail(e);}finally{setBusy(false);}};
 const back=<button type="button" className={ghost} onClick={onBack}>← Dokümanlar</button>;
 if(!item) return <section className={card}>{back}{error?<Alert>{error}</Alert>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const active=item.status==='active', pending=item.revisions.find(r=>r.status==='pending'), edit=active&&has(user,'create');
 const decide=active&&pending&&!pending.own&&has(user,'release');
 return <section aria-labelledby="document-title" className={card}>{back}
  <h2 id="document-title" className="mt-4 font-semibold"><span className="font-mono">{item.code}</span> · {item.title}</h2>
  <p className="mt-1 text-sm text-slate-500">{[CATEGORIES[item.category]??item.category,item.issuer,item.part_revision&&'Parça '+partText(item.part_revision),item.customer&&'Müşteri '+item.customer.code].filter(Boolean).join(' · ')}</p>
  <Alert>{error}</Alert>
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item.obsolete&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm">Yürürlükten kalktı: {item.obsolete.by}, {time(item.obsolete.at)} · {item.obsolete.reason}</p>}
  {mode==='edit'?<DocumentForm item={item} onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)} onDone={async()=>{setMode(null);await load();setNotice('Doküman bilgileri kaydedildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-3">
   <div><dt className="text-xs text-slate-500">Geçerli revizyon</dt><dd>{item.current?.revision??'Yok'}</dd></div>
   <div><dt className="text-xs text-slate-500">Gözden geçirme</dt><dd>{item.review.months?`${item.review.months} ayda bir`:'Takip yok'}{item.review.last_on?` · son ${day(item.review.last_on)} (${item.review.last_by})`:''}</dd></div>
   <div><dt className="text-xs text-slate-500">Sonraki gözden geçirme</dt><dd className={item.review.overdue?'text-red-700':''}>{day(item.review.due)}{item.review.overdue?' (süresi geçti)':''}</dd></div>
   {item.notes&&<div className="sm:col-span-3"><dt className="text-xs text-slate-500">Not</dt><dd className="whitespace-pre-line">{item.notes}</dd></div>}</dl>}
  {pending&&<div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"><p className="font-medium">Rev. {pending.revision} onay bekliyor</p>
   {pending.own?<p className="mt-1">Bu revizyonu siz eklediniz. Onay yetkisi olan başka biri onaylamalı.</p>:!decide&&<p className="mt-1">Onay yetkisi olan biri karar verecek.</p>}
   {decide&&<div className="mt-3 flex flex-wrap items-end gap-2">{mode==='reject'?<><Field label="Ret nedeni" className="min-w-64 flex-1"><input className="field" maxLength={500} value={text} onChange={e=>setText(e.target.value)}/></Field>
     <button type="button" className={danger} disabled={busy||!text.trim()} onClick={()=>run('reject',()=>({revision_id:pending.id,note:text.trim()}),'Revizyon reddedildi.')}>Reddet</button><button type="button" className={ghost} onClick={()=>setMode(null)}>Vazgeç</button></>
    :<><button type="button" className={button} disabled={busy} onClick={()=>run('release',()=>({revision_id:pending.id,note:null}),'Revizyon onaylandı, artık geçerli.')}>Onayla</button><button type="button" className={danger} disabled={busy} onClick={()=>start('reject')}>Reddet</button></>}</div>}</div>}
  {active&&!['edit','reject'].includes(mode)&&<div className="mt-4 flex flex-wrap items-end gap-2">
   {mode==='revise'?<form className="grid w-full gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-4" onSubmit={e=>{e.preventDefault();run('revise',()=>revisionBody(revision),'Yeni revizyon eklendi, onay bekliyor.');}}>
     <Field label="Yeni revizyon"><input className="field" required maxLength={30} value={revision.revision} onChange={e=>setRevision({...revision,revision:e.target.value})}/></Field>
     <Field label="Ne değişti? (isteğe bağlı)" className="sm:col-span-3"><input className="field" maxLength={1000} value={revision.change_note} onChange={e=>setRevision({...revision,change_note:e.target.value})}/></Field>
     <FilePicker enabled={item.uploads_enabled} value={revision} onChange={setRevision} disabled={busy}/>
     <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} disabled={busy} onClick={()=>setMode(null)}>Vazgeç</button></div></form>
   :mode==='obsolete'?<><Field label="Yürürlükten kaldırma nedeni" className="min-w-64 flex-1"><input className="field" maxLength={500} value={text} onChange={e=>setText(e.target.value)}/></Field>
     <button type="button" className={danger} disabled={busy||!text.trim()} onClick={()=>run('obsolete',()=>({reason:text.trim()}),'Doküman yürürlükten kaldırıldı.')}>Kaldır</button><button type="button" className={ghost} onClick={()=>setMode(null)}>Vazgeç</button></>
   :<>{edit&&!pending&&<button type="button" className={button} disabled={busy} onClick={()=>start('revise')}>Yeni revizyon</button>}
     {edit&&<button type="button" className={ghost} disabled={busy} onClick={()=>start('edit')}>Bilgileri düzelt</button>}
     {edit&&item.current&&<button type="button" className={ghost} disabled={busy} onClick={()=>run('review',()=>({note:null}),'Gözden geçirildi olarak kaydedildi.')}>Gözden geçirildi, değişiklik yok</button>}
     {!pending&&has(user,'obsolete')&&<button type="button" className={danger} disabled={busy} onClick={()=>start('obsolete')}>Yürürlükten kaldır</button>}</>}</div>}
  <h3 className="mt-6 font-semibold">Revizyonlar</h3>
  <ul className="mt-2 divide-y divide-stone-100 text-sm">{item.revisions.map(r=><li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3"><div>
    <p><span className="font-medium">Rev. {r.revision}</span> · {REVISION_STATUS[r.status]}</p>
    <p className="text-xs text-slate-500">Ekleyen {r.created_by}, {time(r.created_at)}{r.decided_by?` · ${r.status==='rejected'?'reddeden':'onaylayan'} ${r.decided_by}, ${time(r.decided_at)}`:''}</p>
    {r.change_note&&<p className="whitespace-pre-line">{r.change_note}</p>}{r.decision_note&&<p className="text-red-800">{r.decision_note}</p>}
    <p className="break-all text-slate-600">{r.file?`${r.file.name} (${fileSize(r.file.size)})`:'Yeri: '+r.location}</p></div>
   {r.file&&<div className="flex gap-2">{canView(r.file)&&<button type="button" className={ghost} disabled={busy} onClick={()=>file(()=>viewFile(r))}>Aç</button>}
    <button type="button" className={ghost} disabled={busy} onClick={()=>file(()=>downloadFile(r))}>İndir</button></div>}</li>)}</ul>
 </section>;
}
