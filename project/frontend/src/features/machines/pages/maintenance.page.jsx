// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { api,commandKeys } from '../../../lib/api.js';
// Bakım istekleri ve yetkiler.
import { machineStatus,listPlans,getPlan,createPlan,updatePlan,listOrders,getOrder,createOrder,orderAction } from '../api.js';
import { maintenanceAbilities } from '../permissions.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50';
const STATUS={open:'Açık',in_progress:'Devam ediyor',completed:'Tamamlandı (onay bekliyor)',approved:'Onaylandı',cancelled:'İptal'};
const STATUS_TONE={open:'bg-amber-100 text-amber-900',in_progress:'bg-sky-100 text-sky-900',completed:'bg-violet-100 text-violet-900',approved:'bg-emerald-100 text-emerald-900',cancelled:'bg-stone-100 text-stone-600'};
const KIND={planned:'Planlı bakım',breakdown:'Arıza'};
const DUE={overdue:['Tarihi geçti','text-red-700'],due_soon:['7 gün içinde','text-amber-700'],ok:['İleride','text-slate-500']};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const minutes=value=>value?`${Math.floor(value/60)} sa ${value%60} dk`:'—';
const text=value=>value.trim()||null;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const StatusBadge=({status})=><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+STATUS_TONE[status]}>{STATUS[status]}</span>;
const DueText=({state,date})=>{if(!state) return <span className="text-slate-500">{day(date)}</span>;const [label,tone]=DUE[state];
 return <span className={tone}>{day(date)} · {label}</span>;};
// Bakım (Üretim): tezgâh durumu, bakım / arıza emirleri, bakım planları (K-106).
export default function MaintenancePage({user,onSessionExpired}) {
 const can=maintenanceAbilities(user);
 const [tab,setTab]=useState(can.readOrders?'status':'plans');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [machines,setMachines]=useState(null),[version,setVersion]=useState(0);
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 // Tezgâh listesi (durum panosu ve seçim kutuları); izin yoksa boş.
 useEffect(()=>{if(can.readOrders) machineStatus().then(setMachines).catch(fail);else setMachines({items:[]});},[version]);// her komuttan sonra tazelenir
 // Komut: çalıştır, anahtarı sıfırla, bildirim, listeleri tazele.
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);setVersion(v=>v+1);return data??true;}
  catch(e){fail(e);return null;}
  finally{setBusy(false);}
 }
 const tabs=[['status','Tezgâh durumu',can.readOrders],['orders','Bakım / arıza emirleri',can.readOrders],['plans','Bakım planları',can.readPlans]].filter(([,,v])=>v);
 const shared={busy,keys,run,fail,can,machines:machines?.items??[],version};
 return <section aria-labelledby="maintenance-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="maintenance-title" className="font-semibold">Bakım</h2>
  <p className="mt-2 max-w-3xl text-sm text-slate-500">Arıza bildirimi açıldığı anda, planlı bakım ise başladığında tezgâh durur: atölyede o tezgâhta iş başlatılamaz ve yeni ayar
   açılamaz. Emir tamamlanınca tezgâh serbest kalır; tamamlanan emir ayrıca onaylanır. Planlı bakım tamamlanınca planın sıradaki tarihi tamamlanma günü + aralık olur.</p>
  <div role="tablist" className="mt-5 flex flex-wrap gap-2 border-b border-stone-200">{tabs.map(([key,label])=>
   <button key={key} role="tab" type="button" aria-selected={tab===key} onClick={()=>{setTab(key);setNotice('');setError('');}}
    className={'-mb-px border-b-2 px-3 py-2 text-sm font-medium '+(tab===key?'border-teal-800 text-teal-900':'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>)}</div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {tab==='status'&&<MachineStatus data={machines} onOpenOrders={()=>setTab('orders')}/>}
  {tab==='orders'&&<Orders {...shared}/>}
  {tab==='plans'&&<Plans {...shared}/>}
 </section>;
}
// Tezgâh durumu: etkin tezgâhlar; durduran emir, açık emir, onay bekleyen, en yakın plan tarihi.
function MachineStatus({data,onOpenOrders}) {
 if(!data) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 if(!data.items.length) return <p className="mt-6 text-sm text-slate-500">Etkin tezgâh yok (Tanımlar → Makineler).</p>;
 const stopped=data.items.filter(m=>!m.available).length;
 return <div className="mt-6">
  <p className="text-sm">{stopped?<span className="font-semibold text-red-700">{stopped} tezgâh bakımda / arızalı.</span>:'Bütün tezgâhlar çalışabilir.'}</p>
  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data.items.map(m=>
   <div key={m.id} className={'rounded-xl border p-4 '+(m.available?'border-stone-200':'border-red-300 bg-red-50')}>
    <div className="flex items-center justify-between gap-2"><span className="font-mono font-semibold">{m.code}</span>
     <span className={'rounded-full px-2.5 py-1 text-xs font-semibold '+(m.available?'bg-emerald-100 text-emerald-900':'bg-red-100 text-red-800')}>{m.available?'Çalışabilir':'Durdu'}</span></div>
    <p className="text-sm text-slate-500">{[m.name,m.group].filter(Boolean).join(' · ')||'—'}</p>
    {m.blocking_order&&<p className="mt-2 text-sm text-red-800">{KIND[m.blocking_order.kind]} · <span className="font-mono">{m.blocking_order.number}</span> · {STATUS[m.blocking_order.status]}</p>}
    <dl className="mt-2 space-y-0.5 text-xs text-slate-600">
     <div>Sıradaki bakım: <DueText state={m.due_state} date={m.next_due_on}/></div>
     {m.active_orders>0&&<div>Açık / süren emir: {m.active_orders}</div>}
     {m.awaiting_approval>0&&<div>Onay bekleyen: {m.awaiting_approval}</div>}
    </dl>
   </div>)}</div>
  {stopped>0&&<button type="button" className={ghost+' mt-4'} onClick={onOpenOrders}>Emirleri aç</button>}
 </div>;
}
// Emirler: liste (süzgeç), arıza bildirimi, ayrıntı ve durum işlemleri.
function Orders({busy,keys,run,fail,can,machines,version}) {
 const [filters,setFilters]=useState({status:'active',kind:'',machine_id:''}),[page,setPage]=useState(null),[item,setItem]=useState(null),[reporting,setReporting]=useState(false);
 const load=(current=filters)=>listOrders({...current,limit:100}).then(setPage).catch(fail);
 const open=id=>getOrder(id).then(d=>{setItem(d.item);setReporting(false);}).catch(fail);
 useEffect(()=>{load();if(item)open(item.id);},[version]);// komut sonrası tazele
 if(reporting) return <ReportBreakdown busy={busy} keys={keys} run={run} machines={machines} onDone={id=>{setReporting(false);open(id);}} onCancel={()=>setReporting(false)}/>;
 if(item) return <OrderDetail item={item} busy={busy} keys={keys} run={run} can={can} onBack={()=>setItem(null)}/>;
 return <div className="mt-6">
  <div className="flex flex-wrap items-end justify-between gap-3">
   <form onSubmit={e=>{e.preventDefault();load(filters);}} className="grid flex-1 gap-4 sm:grid-cols-4">
    <Field label="Durum"><select className="field" value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}>
     <option value="active">Açık + devam eden</option><option value="">Tümü</option>{Object.entries(STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
    <Field label="Tür"><select className="field" value={filters.kind} onChange={e=>setFilters({...filters,kind:e.target.value})}>
     <option value="">Tümü</option><option value="breakdown">Arıza</option><option value="planned">Planlı bakım</option></select></Field>
    <Field label="Tezgâh"><select className="field" value={filters.machine_id} onChange={e=>setFilters({...filters,machine_id:e.target.value})}>
     <option value="">Tümü</option>{machines.map(m=><option key={m.id} value={m.id}>{m.code}</option>)}</select></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
   </form>
   {can.createOrder&&<button type="button" className={button} onClick={()=>setReporting(true)}>+ Arıza bildir</button>}
  </div>
  {page&&!page.items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan emir yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">No</th><th className="py-2 pr-3">Tür</th>
    <th className="py-2 pr-3">Tezgâh</th><th className="py-2 pr-3">Açıklama</th><th className="py-2 pr-3">Açılış</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(o=><tr key={o.id} className="border-b border-stone-100">
    <td className="py-2.5 pr-3"><button type="button" className="font-mono font-semibold text-teal-800 underline underline-offset-4" onClick={()=>open(o.id)}>{o.number}</button></td>
    <td className="py-2.5 pr-3">{KIND[o.kind]}</td><td className="py-2.5 pr-3 font-mono">{o.machine.code}{o.blocks_machine&&<span className="ml-2 font-sans text-xs font-semibold text-red-700">durdu</span>}</td>
    <td className="max-w-xs truncate py-2.5 pr-3">{o.description}</td><td className="py-2.5 pr-3">{time(o.opened_at)}</td><td className="py-2.5"><StatusBadge status={o.status}/></td></tr>)}</tbody></table></div>}
  {page&&page.total>page.items.length&&<p className="mt-3 text-xs text-slate-500">İlk {page.items.length} kayıt gösteriliyor ({page.total}). Süzgeci daraltın.</p>}
 </div>;
}
// Arıza bildirimi: tezgâh + açıklama. Kayıt anında tezgâh durur.
function ReportBreakdown({busy,keys,run,machines,onDone,onCancel}) {
 const [form,setForm]=useState({machine_id:'',description:'',downtime_reason_id:''}),[reasons,setReasons]=useState([]);
 // Duruş nedenleri (K-117): liste okuma izni yoksa seçim gösterilmez.
 useEffect(()=>{api('/settings/definitions/downtime-reasons').then(d=>setReasons(d.items.filter(r=>r.active))).catch(()=>setReasons([]));},[]);
 async function submit(e) {
  e.preventDefault();
  const body={kind:'breakdown',machine_id:form.machine_id,description:form.description,downtime_reason_id:form.downtime_reason_id||null};
  const data=await run(()=>createOrder(body,keys.current.keyFor({create:body})),'Arıza bildirildi; tezgâh durduruldu.');
  if(data?.id) onDone(data.id);
 }
 return <form onSubmit={submit} className="mt-6 space-y-4">
  <h3 className="text-lg font-semibold">Arıza bildir</h3>
  <p className="text-sm text-amber-800">Kayıt anında tezgâh durur: emir tamamlanana ya da iptal edilene kadar atölyede bu tezgâhta iş başlatılamaz.</p>
  <Field label="Tezgâh"><select className="field" required value={form.machine_id} onChange={e=>setForm({...form,machine_id:e.target.value})}>
   <option value="">Seçin</option>{machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' · '+m.name:''}{m.available?'':' (durdu)'}</option>)}</select></Field>
  {reasons.length>0&&<Field label="Duruş nedeni"><select className="field" value={form.downtime_reason_id} onChange={e=>setForm({...form,downtime_reason_id:e.target.value})}>
   <option value="">Seçilmedi</option>{reasons.map(r=><option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}</select></Field>}
  <Field label="Arıza açıklaması"><textarea className="field" required rows={4} maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></Field>
  <div className="flex gap-2"><button className={button} disabled={busy}>Bildir</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Emir ayrıntısı: başla, tamamla (yapılan iş + süre), onayla, iptal (gerekçe).
function OrderDetail({item,busy,keys,run,can,onBack}) {
 const o=item, [form,setForm]=useState(null);
 const act=(action,body,message)=>run(()=>orderAction(o.id,action,body,keys.current.keyFor({id:o.id,action,body})),message).then(done=>{if(done)setForm(null);});
 const live=['open','in_progress'].includes(o.status);
 return <div className="mt-6 space-y-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Emirler</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{o.number}</span><span>{KIND[o.kind]}</span>
    <span className="font-mono">· {o.machine.code}</span><StatusBadge status={o.status}/>{o.blocks_machine&&<span className="text-sm font-semibold text-red-700">Tezgâh durdu</span>}</h3></div>
  <dl className="grid gap-4 text-sm sm:grid-cols-3">
   {o.downtime_reason&&<div className="sm:col-span-3"><dt className="text-xs text-slate-500">Duruş nedeni</dt><dd className="mt-0.5">{o.downtime_reason.label}</dd></div>}
   <div className="sm:col-span-3"><dt className="text-xs text-slate-500">Açıklama</dt><dd className="mt-0.5 whitespace-pre-line">{o.description}</dd></div>
   {o.plan&&<div><dt className="text-xs text-slate-500">Plan</dt><dd className="mt-0.5">{o.plan.name} · plan tarihi {day(o.due_on)}</dd></div>}
   <div><dt className="text-xs text-slate-500">Açan</dt><dd className="mt-0.5">{o.opened_by??'—'} · {time(o.opened_at)}</dd></div>
   {o.started_at&&<div><dt className="text-xs text-slate-500">Başlayan</dt><dd className="mt-0.5">{o.started_by} · {time(o.started_at)}</dd></div>}
   {o.completed_at&&<><div><dt className="text-xs text-slate-500">Tamamlayan</dt><dd className="mt-0.5">{o.completed_by} · {time(o.completed_at)}</dd></div>
    <div><dt className="text-xs text-slate-500">Süre</dt><dd className="mt-0.5">{minutes(o.duration_minutes)}</dd></div>
    <div className="sm:col-span-3"><dt className="text-xs text-slate-500">Yapılan iş</dt><dd className="mt-0.5 whitespace-pre-line">{o.work_done}</dd></div></>}
   {o.approved_at&&<div><dt className="text-xs text-slate-500">Onaylayan</dt><dd className="mt-0.5">{o.approved_by} · {time(o.approved_at)}</dd></div>}
   {o.cancelled_at&&<div className="sm:col-span-2"><dt className="text-xs text-slate-500">İptal</dt><dd className="mt-0.5">{o.cancelled_by} · {time(o.cancelled_at)} — {o.cancel_reason}</dd></div>}
  </dl>
  {form?.kind==='complete'&&<div className="space-y-4 rounded-2xl border-2 border-teal-700 p-4">
   <Field label="Yapılan iş"><textarea className="field" rows={4} maxLength={2000} value={form.work_done} onChange={e=>setForm({...form,work_done:e.target.value})}/></Field>
   <Field label="Süre (dakika)" className="max-w-xs"><input className="field" inputMode="numeric" value={form.duration} onChange={e=>setForm({...form,duration:e.target.value})}/></Field>
   <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>act('complete',{version:o.version,work_done:form.work_done,
    duration_minutes:/^\d+$/.test(form.duration.trim())?Number(form.duration.trim()):-1},'Emir tamamlandı; tezgâh serbest. Onay bekliyor.')}>Tamamla</button>
    <button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></div>}
  {form?.kind==='cancel'&&<div className="space-y-4 rounded-2xl border-2 border-red-300 p-4">
   <Field label="İptal gerekçesi"><input className="field" maxLength={500} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field>
   <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>act('cancel',{version:o.version,reason:form.reason},'Emir iptal edildi.')}>İptal et</button>
    <button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></div>}
  {!form&&<div className="flex flex-wrap gap-2">
   {o.status==='open'&&can.start&&<button type="button" className={button} disabled={busy} onClick={()=>act('start',{version:o.version},
    o.kind==='planned'?'Bakım başladı; tezgâh durduruldu.':'Arıza çalışması başladı.')}>Başla</button>}
   {o.status==='in_progress'&&can.complete&&<button type="button" className={button} disabled={busy} onClick={()=>setForm({kind:'complete',work_done:'',duration:''})}>Tamamla</button>}
   {o.status==='completed'&&can.approve&&<button type="button" className={button} disabled={busy} onClick={()=>{if(window.confirm('Bakım kaydı onaylansın mı? Onaylanan kayıt değişmez.'))
    act('approve',{version:o.version},'Emir onaylandı.');}}>Onayla</button>}
   {live&&can.createOrder&&<button type="button" className={danger} disabled={busy} onClick={()=>setForm({kind:'cancel',reason:''})}>İptal et</button>}
  </div>}
 </div>;
}
// Planlar: liste (süzgeç), yeni plan, ayrıntı (düzenleme, emir açma, geçmiş).
function Plans({busy,keys,run,fail,can,machines,version}) {
 const [filters,setFilters]=useState({active:'true',due:'',machine_id:''}),[page,setPage]=useState(null),[item,setItem]=useState(null),[creating,setCreating]=useState(false);
 const load=(current=filters)=>listPlans({...current,limit:100}).then(setPage).catch(fail);
 const open=id=>getPlan(id).then(d=>{setItem(d.item);setCreating(false);}).catch(fail);
 useEffect(()=>{load();if(item)open(item.id);},[version]);// komut sonrası tazele
 if(creating) return <PlanForm busy={busy} machines={machines} onCancel={()=>setCreating(false)}
  onSave={async body=>{const data=await run(()=>createPlan(body,keys.current.keyFor({create:body})),'Bakım planı kaydedildi.');if(data?.id)open(data.id);}}/>;
 if(item) return <PlanDetail item={item} busy={busy} keys={keys} run={run} can={can} machines={machines} onBack={()=>setItem(null)}/>;
 return <div className="mt-6">
  <div className="flex flex-wrap items-end justify-between gap-3">
   <form onSubmit={e=>{e.preventDefault();load(filters);}} className="grid flex-1 gap-4 sm:grid-cols-4">
    <Field label="Tarih"><select className="field" value={filters.due} onChange={e=>setFilters({...filters,due:e.target.value})}>
     <option value="">Tümü</option><option value="overdue">Tarihi geçenler</option><option value="due_soon">7 gün içinde ve geçenler</option></select></Field>
    <Field label="Etkinlik"><select className="field" value={filters.active} onChange={e=>setFilters({...filters,active:e.target.value})}>
     <option value="true">Etkin</option><option value="false">Pasif</option><option value="">Tümü</option></select></Field>
    <Field label="Tezgâh"><select className="field" value={filters.machine_id} onChange={e=>setFilters({...filters,machine_id:e.target.value})}>
     <option value="">Tümü</option>{machines.map(m=><option key={m.id} value={m.id}>{m.code}</option>)}</select></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
   </form>
   {can.createPlan&&<button type="button" className={button} onClick={()=>setCreating(true)}>+ Yeni plan</button>}
  </div>
  {page&&!page.items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan plan yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Tezgâh</th><th className="py-2 pr-3">Plan</th>
    <th className="py-2 pr-3">Aralık</th><th className="py-2 pr-3">Sıradaki tarih</th><th className="py-2">Açık emir</th></tr></thead>
   <tbody>{page.items.map(p=><tr key={p.id} className={'border-b border-stone-100'+(p.active?'':' text-slate-400')}>
    <td className="py-2.5 pr-3 font-mono">{p.machine.code}</td>
    <td className="py-2.5 pr-3"><button type="button" className="font-semibold text-teal-800 underline underline-offset-4" onClick={()=>open(p.id)}>{p.name}</button>{p.active?'':' (pasif)'}</td>
    <td className="py-2.5 pr-3">{p.interval_days} gün</td><td className="py-2.5 pr-3"><DueText state={p.due_state} date={p.next_due_on}/></td>
    <td className="py-2.5">{p.open_order?<span className="font-mono">{p.open_order.number} · {STATUS[p.open_order.status]}</span>:'—'}</td></tr>)}</tbody></table></div>}
 </div>;
}
// Plan formu (yeni ve düzenleme). Düzenlemede tezgâh değişmez.
function PlanForm({busy,machines,initial,onSave,onCancel}) {
 const [form,setForm]=useState(initial??{machine_id:'',name:'',interval_days:'30',next_due_on:'',instructions:''});
 const set=(key,value)=>setForm(current=>({...current,[key]:value}));
 function submit(e) {
  e.preventDefault();
  const interval=/^\d+$/.test(String(form.interval_days).trim())?Number(String(form.interval_days).trim()):-1;
  const body={name:form.name,interval_days:interval,next_due_on:form.next_due_on,instructions:text(form.instructions)};
  onSave(initial?body:{machine_id:form.machine_id,...body});
 }
 return <form onSubmit={submit} className="mt-6 space-y-4">
  <h3 className="text-lg font-semibold">{initial?'Planı düzenle':'Yeni bakım planı'}</h3>
  <div className="grid gap-4 sm:grid-cols-2">
   {!initial&&<Field label="Tezgâh"><select className="field" required value={form.machine_id} onChange={e=>set('machine_id',e.target.value)}>
    <option value="">Seçin</option>{machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' · '+m.name:''}</option>)}</select></Field>}
   <Field label="Plan adı (ör. Yağ değişimi)"><input className="field" required maxLength={120} value={form.name} onChange={e=>set('name',e.target.value)}/></Field>
   <Field label="Aralık (gün)"><input className="field" required inputMode="numeric" value={form.interval_days} onChange={e=>set('interval_days',e.target.value)}/></Field>
   <Field label="Sıradaki tarih"><input className="field" type="date" required value={form.next_due_on} onChange={e=>set('next_due_on',e.target.value)}/></Field>
  </div>
  <Field label="Talimat"><textarea className="field" rows={3} maxLength={2000} value={form.instructions} onChange={e=>set('instructions',e.target.value)}/></Field>
  <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Plan ayrıntısı: bilgiler, emir açma, düzenleme, pasife alma, son emirler.
function PlanDetail({item,busy,keys,run,can,machines,onBack}) {
 const p=item, [editing,setEditing]=useState(false);
 const save=body=>run(()=>updatePlan(p.id,{version:p.version,...body},keys.current.keyFor({id:p.id,body})),'Plan güncellendi.').then(done=>{if(done)setEditing(false);});
 if(editing) return <PlanForm busy={busy} machines={machines} initial={{name:p.name,interval_days:String(p.interval_days),next_due_on:p.next_due_on,instructions:p.instructions??''}}
  onSave={save} onCancel={()=>setEditing(false)}/>;
 const openOrder=()=>{const body={kind:'planned',plan_id:p.id};
  run(()=>createOrder(body,keys.current.keyFor({create:body})),'Planlı bakım emri açıldı. Bakım başlayınca tezgâh durur.');};
 return <div className="mt-6 space-y-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Planlar</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{p.machine.code}</span><span>{p.name}</span>
    {!p.active&&<span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs">Pasif</span>}</h3></div>
  <dl className="grid gap-4 text-sm sm:grid-cols-3">
   <div><dt className="text-xs text-slate-500">Aralık</dt><dd className="mt-0.5">{p.interval_days} gün</dd></div>
   <div><dt className="text-xs text-slate-500">Sıradaki tarih</dt><dd className="mt-0.5"><DueText state={p.due_state} date={p.next_due_on}/></dd></div>
   <div><dt className="text-xs text-slate-500">Son değişiklik</dt><dd className="mt-0.5">{p.updated_by??'—'} · {time(p.updated_at)}</dd></div>
   <div className="sm:col-span-3"><dt className="text-xs text-slate-500">Talimat</dt><dd className="mt-0.5 whitespace-pre-line">{p.instructions||'—'}</dd></div>
  </dl>
  <div className="flex flex-wrap gap-2">
   {p.active&&!p.open_order&&can.createOrder&&<button type="button" className={button} disabled={busy} onClick={openOrder}>Bakım emri aç</button>}
   {can.updatePlan&&<button type="button" className={ghost} disabled={busy} onClick={()=>setEditing(true)}>Düzenle</button>}
   {can.updatePlan&&<button type="button" className={ghost} disabled={busy||(p.active&&Boolean(p.open_order))} onClick={()=>save({active:!p.active})}>{p.active?'Pasife al':'Etkinleştir'}</button>}
  </div>
  {p.open_order&&<p className="text-sm">Açık emir: <span className="font-mono">{p.open_order.number}</span> · {STATUS[p.open_order.status]} (Bakım / arıza emirleri sekmesinden işlenir)</p>}
  <div><h4 className="text-sm font-semibold">Son emirler</h4>
   {!p.orders.length?<p className="mt-2 text-sm text-slate-500">Bu plandan emir açılmadı.</p>:<table className="mt-2 w-full text-left text-sm"><tbody>{p.orders.map(o=>
    <tr key={o.id} className="border-b border-stone-100"><td className="py-2 pr-3 font-mono">{o.number}</td><td className="py-2 pr-3">{day(o.due_on)}</td>
     <td className="py-2 pr-3">{o.completed_at?`${time(o.completed_at)} · ${minutes(o.duration_minutes)}`:'—'}</td><td className="py-2"><StatusBadge status={o.status}/></td></tr>)}</tbody></table>}</div>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / machines özelliği — "Üretim → Bakım" ekranı (Adım 23, K-106). Sekmeler: tezgâh durumu (GET /machines/status), bakım / arıza emirleri
 * (arıza bildirimi, başla, tamamla, onayla, iptal), bakım planları (yeni, düzenle, pasife al, plandan emir aç, son emirler).
 * Tezgâh kilidi ve plan tarihinin ileri alınması backend'dedir; ekran yalnız gösterir. Düğmeler izne göre görünür; asıl yetki backend'dedir.
 */
