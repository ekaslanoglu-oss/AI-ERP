// Parça revizyonları, standart rota ve reçete (K-116).
import { useEffect, useRef, useState } from 'react';
import { api,commandKeys } from '../../../lib/api.js';
import { listRevisions,getRevision,revisionCommand,getRouting,getBom,saveBom } from '../api.js';
import LinkedDocuments from '../../quality/linked-documents.jsx';
import { PRODUCTION_PERMISSIONS as P,can } from '../permissions.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const decimal=value=>String(value??'').trim().replace(',','.');
const STATUS={draft:['Taslak','bg-sky-100 text-sky-800'],released:['Yayında','bg-emerald-100 text-emerald-800'],obsolete:['Geçersiz','bg-stone-200 text-stone-600']};
const EXECUTIONS={purchase:'Hazır alım',in_house:'İmalat',external_process:'Dış proses',subcontract:'Fason'};
const Chip=({status})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+STATUS[status][1]}>{STATUS[status][0]}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const revisionLabel=r=>r.revision||'Revizyonsuz';
export default function PartEngineeringPage({user,onSessionExpired}) {
 const manageRevisions=can(user,P.revisionsManage), manageBoms=can(user,P.bomsManage);
 const [status,setStatus]=useState('all'),[q,setQ]=useState(''),[items,setItems]=useState(null),[item,setItem]=useState(null),[form,setForm]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 async function load(value=status) {
  setBusy(true);setError('');
  try{setItems((await listRevisions({...(value==='all'?{}:{status:value}),q,limit:100})).items);}catch(e){fail(e);}finally{setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 const open=id=>getRevision(id).then(d=>{setItem(d.item);setForm(null);setError('');}).catch(fail);
 async function run(work,message,reopen) {
  setBusy(true);setError('');setNotice('');
  try{const data=await work();keys.current.reset();setNotice(message);setForm(null);const id=reopen??data?.id;if(id)await open(id);await load();return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 const command=(action,body,message)=>run(()=>revisionCommand(item.id,action,body,keys.current.keyFor({id:item.id,action,body})),message,item.id);
 return <section aria-labelledby="engineering-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="engineering-title" className="font-semibold">Parça revizyonları</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Revizyon taslak açılır, yayınlanınca parçanın önceki yayındaki revizyonu geçersiz olur. Taslak veya geçersiz revizyonla
     sipariş onaylanmaz. Siparişte yazılan yeni revizyon kendiliğinden yayında açılır. Standart rota iş emri planından kaydedilir; reçete parça başı malzemeyi tutar.</p></div>
   {!item&&!form&&manageRevisions&&<button type="button" className={button} onClick={()=>{setForm({name:'create',q:'',parts:null,part:null,revision:'',notes:''});setNotice('');}}>+ Yeni revizyon</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {form?.name==='create'&&<CreateForm form={form} setForm={setForm} busy={busy} fail={fail}
   onSubmit={body=>run(()=>revisionCommand(null,null,body,keys.current.keyFor(body)),'Revizyon taslak olarak açıldı.')}/>}
  {item&&form?.name!=='create'?<Detail {...{user,item,form,setForm,busy,manageRevisions,manageBoms,command,fail,keys,run}} onBack={()=>{setItem(null);setNotice('');}}/>:!form&&<>
   <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load();}}>
    <Field label="Durum"><select className="field !py-2" value={status} onChange={e=>{setStatus(e.target.value);load(e.target.value);}}>
     <option value="all">Hepsi</option><option value="draft">Taslak</option><option value="released">Yayında</option><option value="obsolete">Geçersiz</option></select></Field>
    <Field label="Ara (parça no, revizyon, müşteri)" className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></Field>
    <button className={button} disabled={busy}>Ara</button></form>
   {!items&&<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>}
   {items&&!items.length&&<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Kayıt yok.</p>}
   {items?.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead><tr className="text-xs text-slate-500">
    {['Parça no','Müşteri','Revizyon','Durum','Sipariş kalemi','İş emri','Rota','Reçete'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
    <tbody>{items.map(r=><tr key={r.id} className="cursor-pointer border-t border-stone-100 hover:bg-stone-50" onClick={()=>open(r.id)}>
     <td className="p-2 font-mono">{r.part_no}</td><td className="p-2">{r.customer_code}</td><td className="p-2">{revisionLabel(r)}</td><td className="p-2"><Chip status={r.status}/></td>
     <td className="p-2">{r.lines}</td><td className="p-2">{r.work_orders}</td><td className="p-2">{r.routing_id?'Var':'—'}</td><td className="p-2">{r.bom_id?'Var':'—'}</td>
    </tr>)}</tbody></table></div>}
  </>}
 </section>;
}
function CreateForm({form,setForm,busy,fail,onSubmit}) {
 const set=(key,value)=>setForm({...form,[key]:value});
 async function search(e) {
  e.preventDefault();
  try{set('parts',(await api('/production/parts?active=true&limit=50&q='+encodeURIComponent(form.q.trim()))).items);}catch(error){fail(error);}
 }
 return <div className="mt-6 space-y-4">
  <h3 className="font-semibold">Yeni revizyon</h3>
  {!form.part?<>
   <form className="flex flex-wrap items-end gap-3" onSubmit={search}>
    <Field label="Parça ara (parça no, ad, müşteri)" className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={form.q} onChange={e=>set('q',e.target.value)}/></Field>
    <button className={ghost} disabled={busy}>Ara</button>
    <button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></form>
   {form.parts&&!form.parts.length&&<p className="text-sm text-slate-500">Etkin parça bulunamadı. Parça kartı ilk siparişte açılır.</p>}
   {form.parts?.map(p=><button key={p.id} type="button" className="block w-full rounded-lg border border-stone-200 px-3 py-2 text-left text-sm hover:bg-stone-50" onClick={()=>set('part',p)}>
    <span className="font-mono">{p.part_no}</span> · {p.customer.code} · {p.name||'—'} · revizyonlar: {p.revisions.map(revisionLabel).join(', ')||'—'}</button>)}
  </>:<form className="grid max-w-2xl gap-4" onSubmit={e=>{e.preventDefault();onSubmit({part_id:form.part.id,revision:form.revision.trim()||null,notes:form.notes.trim()||null});}}>
   <p className="text-sm"><span className="font-mono">{form.part.part_no}</span> · {form.part.customer.code} · mevcut: {form.part.revisions.map(revisionLabel).join(', ')||'—'}
    <button type="button" className={ghost+' ml-3'} onClick={()=>set('part',null)}>Parçayı değiştir</button></p>
   <Field label="Resim revizyonu (boş = revizyonsuz)"><input className="field" maxLength={30} value={form.revision} onChange={e=>set('revision',e.target.value)}/></Field>
   <Field label="Not (değişiklik özeti)"><textarea className="field" rows={3} maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy}>Taslak aç</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
 </div>;
}
function Detail({user,item,form,setForm,busy,manageRevisions,manageBoms,command,fail,keys,run,onBack}) {
 const [routing,setRouting]=useState(null),[bom,setBom]=useState(null);
 useEffect(()=>{
  let live=true;setRouting(null);setBom(null);
  if(item.routing_id)getRouting(item.routing_id).then(d=>{if(live)setRouting(d.item);}).catch(fail);
  if(item.bom_id)getBom(item.bom_id).then(d=>{if(live)setBom(d.item);}).catch(fail);
  return ()=>{live=false;};
 },[item.id,item.routing_id,item.bom_id,item.version]);
 const set=(key,value)=>setForm({...form,[key]:value});
 return <div className="mt-6 space-y-6">
  <button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Revizyonlar</button>
  <div className="flex flex-wrap items-center gap-3"><h3 className="text-lg font-semibold"><span className="font-mono">{item.part_no}</span> · {revisionLabel(item)}</h3><Chip status={item.status}/></div>
  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
   <div><dt className="text-slate-500">Müşteri</dt><dd>{item.customer_code}</dd></div>
   <div><dt className="text-slate-500">Parça adı</dt><dd>{item.part_name||'—'}</dd></div>
   <div><dt className="text-slate-500">Sipariş kalemi / iş emri</dt><dd>{item.lines} / {item.work_orders}</dd></div>
   <div><dt className="text-slate-500">Yayınlayan</dt><dd>{item.released_by?item.released_by+' · '+time(item.released_at):'—'}</dd></div>
   {item.status==='obsolete'&&<div className="sm:col-span-2"><dt className="text-slate-500">Geçersiz kılınma</dt><dd>{[item.obsoleted_by,time(item.obsoleted_at),item.obsolete_reason].filter(Boolean).join(' · ')}</dd></div>}
   {item.notes&&<div className="sm:col-span-3"><dt className="text-slate-500">Not</dt><dd className="whitespace-pre-wrap">{item.notes}</dd></div>}
  </dl>
  <LinkedDocuments user={user} by={{part_revision_id:item.id}} title="Teknik resim ve dokümanlar"/>
  {manageRevisions&&!form&&<div className="flex flex-wrap gap-2">
   {item.status==='draft'&&<button type="button" className={ghost} disabled={busy} onClick={()=>setForm({name:'edit',revision:item.revision??'',notes:item.notes??''})}>Düzenle</button>}
   {item.status==='draft'&&<button type="button" className={button} disabled={busy} onClick={()=>{
    if(window.confirm('Revizyon yayınlanacak; parçanın yayındaki diğer revizyonları geçersiz olur. Devam edilsin mi?'))command('release',{version:item.version},'Revizyon yayınlandı.');}}>Yayınla</button>}
   {item.status!=='obsolete'&&<button type="button" className={ghost} disabled={busy} onClick={()=>setForm({name:'obsolete',reason:''})}>Geçersiz kıl</button>}
  </div>}
  {form?.name==='edit'&&<form className="grid max-w-2xl gap-4 rounded-xl border border-stone-200 p-4" onSubmit={e=>{e.preventDefault();
   command('update',{version:item.version,revision:form.revision.trim()||null,notes:form.notes.trim()||null},'Revizyon güncellendi.');}}>
   <Field label="Resim revizyonu (boş = revizyonsuz)"><input className="field" maxLength={30} value={form.revision} onChange={e=>set('revision',e.target.value)}/></Field>
   <Field label="Not"><textarea className="field" rows={3} maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {form?.name==='obsolete'&&<form className="grid max-w-2xl gap-4 rounded-xl border border-stone-200 p-4" onSubmit={e=>{e.preventDefault();
   command('obsolete',{version:item.version,reason:form.reason},'Revizyon geçersiz kılındı.');}}>
   <p className="text-sm text-slate-500">Açık iş emirleri etkilenmez; bu revizyonla yeni sipariş onaylanmaz.</p>
   <Field label="Gerekçe"><textarea className="field" rows={3} maxLength={1000} required value={form.reason} onChange={e=>set('reason',e.target.value)}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy||!form.reason.trim()}>Geçersiz kıl</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  <section className="space-y-2"><h4 className="font-semibold">Standart rota</h4>
   {!item.routing_id?<p className="text-sm text-slate-500">Kayıtlı rota yok. Bu revizyonun bir iş emri planında "Standart rota olarak kaydet" ile oluşturulur.</p>:!routing?<p className="text-sm text-slate-500">Yükleniyor…</p>:<>
    <p className="text-sm text-slate-500">Kaynak iş emri <span className="font-mono">{routing.source_work_order.number}</span> · {routing.updated_by||'—'} · {time(routing.updated_at)}{routing.notes?' · '+routing.notes:''}</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs text-slate-500">{['Adım','Yapılış','İşlem','Açıklama','Tezgâh','Ölçü'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
     <tbody>{routing.operations.map((op,i)=><tr key={i} className="border-t border-stone-100"><td className="p-2">{i+1}</td><td className="p-2">{EXECUTIONS[op.execution]??op.execution}</td>
      <td className="p-2">{op.operation_type_name||op.process_type_name||'—'}</td><td className="p-2">{[op.description,op.process_standard].filter(Boolean).join(' · ')||'—'}</td>
      <td className="p-2">{op.machine_code||op.machine_group_name||'—'}</td><td className="p-2">{op.characteristics?.length||'—'}</td></tr>)}</tbody></table></div>
   </>}
  </section>
  <BomSection {...{item,bom,busy,manage:manageBoms&&item.status!=='obsolete',fail,keys,run}}/>
 </div>;
}
// Reçete: stok kartı + parça başı miktar (tam liste kaydedilir).
function BomSection({item,bom,busy,manage,fail,keys,run}) {
 const [edit,setEdit]=useState(null),[search,setSearch]=useState({q:'',items:null});
 const start=()=>setEdit({notes:bom?.notes??'',lines:(bom?.lines??[]).map(l=>({item:l.item,quantity_per_part:String(l.quantity_per_part).replace('.',','),notes:l.notes??''}))});
 async function find(e) {
  e.preventDefault();
  try{setSearch({...search,items:(await api('/stock/items?active=true&limit=30&q='+encodeURIComponent(search.q.trim()))).items.filter(i=>i.kind_usage!=='tool')});}catch(error){fail(error);}
 }
 const setLine=(index,key,value)=>setEdit({...edit,lines:edit.lines.map((l,i)=>i===index?{...l,[key]:value}:l)});
 async function save(e) {
  e.preventDefault();
  const body={...(bom?{version:bom.version}:{part_revision_id:item.id}),notes:edit.notes.trim()||null,
   lines:edit.lines.map(l=>({item_id:l.item.id,quantity_per_part:decimal(l.quantity_per_part),notes:l.notes.trim()||null}))};
  if(await run(()=>saveBom(bom?.id,body,keys.current.keyFor({bom:bom?.id,body})),'Reçete kaydedildi.',item.id))setEdit(null);
 }
 return <section className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Reçete (malzeme listesi)</h4>
   {manage&&!edit&&<button type="button" className={ghost} disabled={busy||(item.bom_id&&!bom)} onClick={start}>{item.bom_id?'Reçeteyi düzenle':'Reçete oluştur'}</button>}</div>
  {!edit&&(!item.bom_id?<p className="text-sm text-slate-500">Reçete yok. İş emrinde malzeme ihtiyacı reçeteden hesaplanır (parça başı miktar × iş emri adedi).</p>:!bom?<p className="text-sm text-slate-500">Yükleniyor…</p>:<>
   {bom.notes&&<p className="text-sm">{bom.notes}</p>}
   <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-xs text-slate-500">{['#','Malzeme','Parça başı','Birim','Not'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
    <tbody>{bom.lines.map(l=><tr key={l.id} className="border-t border-stone-100"><td className="p-2">{l.line_no}</td><td className="p-2"><span className="font-mono">{l.item.code}</span> · {l.item.name}{!l.item.active&&' (pasif)'}</td>
     <td className="p-2">{qty(l.quantity_per_part)}</td><td className="p-2">{l.item.unit||'—'}</td><td className="p-2">{l.notes||'—'}</td></tr>)}</tbody></table></div>
   <p className="text-xs text-slate-500">Son değişiklik {bom.updated_by||'—'} · {time(bom.updated_at)}</p></>)}
  {edit&&<div className="space-y-3 rounded-xl border border-stone-200 p-4">
   {edit.lines.map((l,i)=><div key={l.item.id} className="grid items-end gap-2 sm:grid-cols-[1fr_9rem_1fr_auto]">
    <p className="text-sm"><span className="font-mono">{l.item.code}</span> · {l.item.name} {l.item.unit&&<span className="text-slate-500">({l.item.unit})</span>}</p>
    <Field label="Parça başı"><input className="field" inputMode="decimal" value={l.quantity_per_part} onChange={e=>setLine(i,'quantity_per_part',e.target.value)}/></Field>
    <Field label="Not"><input className="field" maxLength={500} value={l.notes} onChange={e=>setLine(i,'notes',e.target.value)}/></Field>
    <button type="button" className={ghost} onClick={()=>setEdit({...edit,lines:edit.lines.filter((_,j)=>j!==i)})}>Sil</button></div>)}
   <form className="flex flex-wrap items-end gap-2" onSubmit={find}>
    <Field label="Malzeme ekle (stok kartı ara)" className="min-w-[14rem] flex-1"><input className="field" maxLength={100} value={search.q} onChange={e=>setSearch({...search,q:e.target.value})}/></Field>
    <button className={ghost}>Ara</button></form>
   {search.items?.filter(i=>!edit.lines.some(l=>l.item.id===i.id)).map(i=><button key={i.id} type="button" className="block w-full rounded-lg border border-stone-200 px-3 py-1.5 text-left text-sm hover:bg-stone-50"
    onClick={()=>setEdit({...edit,lines:[...edit.lines,{item:{id:i.id,code:i.code,name:i.name,unit:i.unit,active:i.active},quantity_per_part:'',notes:''}]})}>
    <span className="font-mono">{i.code}</span> · {i.name} · {i.kind_name||i.kind}</button>)}
   {search.items&&!search.items.length&&<p className="text-sm text-slate-500">Uygun stok kartı bulunamadı (takımlar listelenmez).</p>}
   <form onSubmit={save} className="space-y-3">
    <Field label="Reçete notu"><input className="field" maxLength={1000} value={edit.notes} onChange={e=>setEdit({...edit,notes:e.target.value})}/></Field>
    <div className="flex gap-2"><button className={button} disabled={busy||!edit.lines.length}>Reçeteyi kaydet</button><button type="button" className={ghost} onClick={()=>setEdit(null)}>Vazgeç</button></div>
   </form></div>}
 </section>;
}
