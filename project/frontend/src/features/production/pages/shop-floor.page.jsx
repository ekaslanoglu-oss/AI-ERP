// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Atölye istekleri.
import { shopStaff,shopBoard,shopInbox,shopOperation,shopCommand,shopMachines } from '../api.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// CMM raporundan ölçü doldurma (K-120).
import CmmImportPanel from '../../quality/cmm-import-panel.jsx';
// Ortak sınıflar (dokunmatik ekran için büyük).
const big='rounded-xl bg-teal-800 px-5 py-3 text-base font-semibold text-white disabled:opacity-50';
const danger='rounded-xl bg-red-700 px-5 py-3 text-base font-semibold text-white disabled:opacity-50';
const ghost='rounded-xl border border-stone-300 bg-white px-4 py-3 text-base hover:bg-stone-50 disabled:opacity-50';
const input='field !py-3 text-base';
const STATUS={planned:'Bekliyor',started:'Devam ediyor',completed:'Bitti'};
// Adım renkleri (index.css): yumuşak yeşil = bitti, yumuşak sarı = devam ediyor, sade = bekliyor; sıradaki adım sarı halkayla.
const STATUS_STYLE={planned:'border-stone-300 step-waiting',started:'step-active',completed:'step-done'};
const FIRST_PIECE={pending:'İlk parça bekleniyor',approved:'İlk parça onaylı',rejected:'İlk parça reddedildi',not_required:''};
const DISPOSITIONS={scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan',return:'İade'};
const NC_STATUS={open:'Karar bekliyor',rework:'Yeniden işlemde',closed:'Kapandı'};
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const num=value=>value===null||value===undefined?'':String(Number(value)).replace('.',',');
const day=value=>value?value.split('-').reverse().join('.'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'';
const decimal=value=>String(value??'').trim().replace(',','.');
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Adımda işlem yapabilecek personel (K-062): görevin adım yetkilerine göre. action 'start': başlat / yeni ayar; 'work': adet kaydı / bitir.
// Hazır alım adımı İmalat gibi yürür (K-069).
const internal=execution=>execution==='in_house'||execution==='purchase';
const stepStaff=(op,action)=>s=>!internal(op.execution)||op.category==='lifecycle'?s.works_lifecycle:op.category==='inspection'?s.department==='quality'
 :op.category==='machining'?(action==='work'?s.works_machining:s.starts_machining):s.works_manual;
// Kişi + PIN alanları (her atölye komutunda). qualityOnly: yalnız kalite bölümü listelenir. allow: ek süzgeç (adım yetkisi).
const LEVELS={training:'eğitimde',qualified:'yetkin',trainer:'eğitmen'};
// Yetkinlik uyarısı (K-117): talaşlı adımda seçilen kişinin bu tezgâh grubunda geçerli yetkinliği yoksa uyarı (işlem durmaz).
function skillWarning(person,op) {
 if(!person||!op||op.category!=='machining'||!op.machine_group_id) return null;
 const skill=(person.skills??[]).find(k=>k.machine_group_id===op.machine_group_id);
 const group=op.machine_group_name??'bu tezgâh grubu';
 if(!skill) return person.full_name+' için '+group+' yetkinliği kayıtlı değil.';
 if(skill.state==='expired') return person.full_name+' için '+group+' yetkinliğinin süresi '+day(skill.valid_until)+' tarihinde doldu.';
 if(skill.level==='training') return person.full_name+' '+group+' için eğitimde; eğitmen gözetiminde çalışmalı.';
 if(skill.state==='expiring') return person.full_name+' için '+group+' yetkinliği '+day(skill.valid_until)+' tarihinde doluyor.';
 return null;
}
function Person({staff,value,onChange,qualityOnly=false,allow=null,label='Kim yapıyor?',op=null}) {
 const list=staff.filter(s=>s.has_pin&&(!qualityOnly||s.department==='quality')&&(!allow||allow(s)));
 const warning=skillWarning(list.find(s=>s.id===value.staff_id),op);
 if(!list.length) return <p className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">Bu işlem için yetkili ve PIN'i olan personel yok. Yetkiler Tanımlar &gt; Görevler ekranında, PIN Tanımlar &gt; Personel ekranında verilir.</p>;
 return <div className="grid gap-3 sm:grid-cols-2">
  <Field label={label}><select className={input} value={value.staff_id} required onChange={e=>onChange({...value,staff_id:e.target.value})}>
   <option value="">Adınızı seçin…</option>{list.map(s=><option key={s.id} value={s.id}>{s.full_name} — {s.job_title_name}{s.pin_locked?' (kilitli)':''}</option>)}</select></Field>
  <Field label="PIN"><input className={input} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value.pin} required
   onChange={e=>onChange({...value,pin:e.target.value.replace(/\D/g,'')})}/></Field>
  {warning&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-base text-amber-900 sm:col-span-2">Yetkinlik uyarısı: {warning}</p>}
 </div>;
}
const blankPerson={staff_id:'',pin:''};
// Ölçü değeri girişi: değişkende sayı (limitlere göre renk), nitelikte uygun/uygun değil.
function MeasureInput({ch,value,onChange}) {
 if(ch.kind==='attribute') return <select className={input+(value==='false'?' !border-red-500 !bg-red-50':'')} value={value??''} onChange={e=>onChange(e.target.value)}>
  <option value="">—</option><option value="true">Uygun</option><option value="false">Uygun değil</option></select>;
 const n=Number(decimal(value)), out=value!==''&&value!==undefined&&Number.isFinite(n)&&(n<Number(ch.lower_limit)||n>Number(ch.upper_limit));
 return <input className={input+(out?' !border-red-500 !bg-red-50':'')} inputMode="decimal" value={value??''} onChange={e=>onChange(e.target.value)}/>;
}
const limits=ch=>ch.kind==='attribute'?'uygun / uygun değil':`${num(ch.nominal)} (${num(ch.lower_limit)} – ${num(ch.upper_limit)})${ch.unit?' '+ch.unit:''}`;
const toMeasurement=(ch,value,extra={})=>value===''||value===undefined?null:{characteristic_id:ch.id,...(ch.kind==='attribute'?{ok:value==='true'}:{value:decimal(value)}),...extra};
// Atölye sekmesi: iş listesi, adım ekranı, kalite kutusu, PIN değiştirme.
// Seçilecek tezgâh yok: adımın tezgâh grubunda etkin tezgâh tanımlı değil (liste yalnız o gruptaki etkin tezgâhları gösterir).
// Seçilen tezgâhta açık duruş (K-123): başlatma / yeni ayar duruşu kapatır, operatör onaylar. Bakım emrine bağlı duruş tabletten kapanmaz.
const minutes=value=>value===null||value===undefined?'':value<60?`${value} dk`:`${Math.floor(value/60)} sa ${value%60} dk`;
function DowntimeNotice({machine,checked,onChange}) {
 const d=machine?.downtime;
 if(!d) return null;
 if(d.maintenance_order) return <p className="rounded-xl bg-red-50 p-3 text-base text-red-800">
  <strong>{machine.code}</strong> bakımda ({d.maintenance_order.number}, {d.reason.name}). Bakım emri kapanmadan bu tezgâhta iş başlatılamaz.</p>;
 return <label className="flex items-start gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-base text-amber-900">
  <input type="checkbox" className="mt-1 h-5 w-5" checked={checked===true} onChange={e=>onChange(e.target.checked)}/>
  <span><strong>{machine.code}</strong> duruşta: {d.reason.name}{d.note?` (${d.note})`:''}, {minutes(d.minutes)}. İşi başlatınca duruş kapanır. Onaylıyorum.</span></label>;
}
function NoMachines({op}) {
 return <p role="alert" className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">
  {op.machine_group_name?<>Bu adımın tezgâh grubunda (<strong>{op.machine_group_name}</strong>) etkin tezgâh yok.</>:'Tanımlı etkin tezgâh yok.'} Yönetici Tanımlar → Makine ve ekipman
  ekranında tezgâhı ekleyip türünü "Tezgâh / makine", grubunu {op.machine_group_name?<strong>{op.machine_group_name}</strong>:'doğru grup'} seçmeli (etkin olmalı); sonra bu ekranı yenileyin.</p>;
}
export default function ShopFloorPage({user,onSessionExpired}) {
 // Kalite kararı izni (K-055): yoksa karar düğmeleri gösterilmez (atölye tableti); asıl denetim backend'de.
 const quality=user.permissions.includes('quality.inspections.decide');
 // Atölye terminali izni (K-063): yoksa (yalnız kalite hesabı) üretim adımlarının düğmeleri görünmez.
 const terminal=user.permissions.includes('production.shop-floor.use');
 const [view,setView]=useState({name:'board'}),[staff,setStaff]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='PIN_CHANGE_REQUIRED')setView({name:'pin'});}};
 // Neden listesi (K-117) personel dizisine eklenir; formlar staff'ı zaten alıyor.
 const loadStaff=()=>shopStaff().then(d=>setStaff(Object.assign(d.items,{scrapReasons:d.scrap_reasons??[],cmmMappings:d.cmm_mappings??[]}))).catch(fail);
 useEffect(()=>{loadStaff();},[]);// ilk yükleme
 // Komut: başarıda anahtar sıfırlanır, adım ekranı güncellenir.
 async function run(path,body,message) {
  setError('');setNotice('');
  try {const data=await shopCommand(path,body,keys.current.keyFor({path,body:{...body,pin:undefined}}));keys.current.reset();setNotice(message);return data;}
  catch(e){fail(e);if(['PIN_LOCKED','PIN_INVALID'].includes(e.code))loadStaff();return null;}
 }
 const tab=(name,label)=><button type="button" onClick={()=>{setView({name});setError('');setNotice('');}}
  className={'rounded-full px-5 py-2.5 text-base font-medium '+(view.name===name||(name==='board'&&view.name==='operation')?'bg-slate-950 text-white':'border border-stone-300 bg-white')}>{label}</button>;
 const props={staff,run,fail,setError,quality,terminal,openOperation:id=>{setView({name:'operation',id});setError('');setNotice('');}};
 return <section aria-labelledby="shop-title" className="space-y-5 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="shop-title" className="text-xl font-semibold">Atölye</h2>
   <nav className="flex flex-wrap gap-2">{tab('board','İş listesi')}{tab('machines','Tezgâhlar')}{tab('inbox','Kalite kutusu')}{tab('pin','PIN değiştir')}</nav></div>
  {notice&&<p role="status" className="rounded-xl bg-teal-50 p-4 text-base text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-base text-red-800">{error}</p>}
  {view.name==='board'&&<Board {...props}/>}
  {view.name==='operation'&&<Operation key={view.id} id={view.id} {...props} onBack={()=>setView({name:'board'})}/>}
  {view.name==='machines'&&<Machines {...props}/>}
  {view.name==='inbox'&&<Inbox {...props}/>}
  {view.name==='pin'&&<PinChange staff={staff} run={run} onDone={()=>{loadStaff();setView({name:'board'});}}/>}
 </section>;
}
// İş listesi: üretimdeki iş emirleri, adımlar renkli düğme olarak.
function Board({openOperation,fail}) {
 const [data,setData]=useState(null),[group,setGroup]=useState(''),[q,setQ]=useState('');
 const latest=useRef(0);
 const load=async(next={machine_group_id:group,q})=>{
  const token=++latest.current;
  try{const result=await shopBoard(next);if(token===latest.current)setData(result);}
  catch(error){if(token===latest.current)fail(error);}
 };
 useEffect(()=>{load();},[]);// ilk yükleme
 const groups=[...new Map((data?.items??[]).flatMap(w=>w.operations).filter(o=>o.machine_group_id).map(o=>[o.machine_group_id,o.machine_group_name])).entries()];
 return <div className="space-y-4">
  <form onSubmit={e=>{e.preventDefault();load();}} className="flex flex-wrap items-end gap-3">
   <Field label="Tezgâh grubu"><select className={input} value={group} onChange={e=>{setGroup(e.target.value);load({machine_group_id:e.target.value,q});}}>
    <option value="">Tümü</option>{groups.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
   <Field label="Ara (iş emri, parça, kafile)"><input className={input} value={q} maxLength={100} onChange={e=>setQ(e.target.value)}/></Field>
   <button className={ghost}>Listele</button><button type="button" className={ghost} onClick={()=>load()}>Yenile</button>
  </form>
  {!data&&<p className="text-base text-slate-500">Getiriliyor…</p>}
  {data&&!data.items.length&&<p className="text-base text-slate-500">Üretimde iş emri yok.</p>}
  {data?.items.map(wo=><article key={wo.id} className={'rounded-2xl border p-4 '+(wo.is_urgent?'border-red-300 bg-red-50/40':'border-stone-200')}>
   <div className="flex flex-wrap items-baseline justify-between gap-2">
    <p className="text-lg font-semibold"><span className="font-mono">{wo.number}</span>{wo.first_article_required&&<span className="ml-2 text-sm text-slate-500">(FAI)</span>}
     {wo.is_urgent&&<span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-sm font-semibold text-red-800">ACİL</span>}</p>
    <p className="text-sm text-slate-600">termin {day(wo.due_date)}</p></div>
   <p className="text-base"><span className="font-mono">{wo.part_no}</span>{wo.drawing_revision&&<> rev. {wo.drawing_revision}</>} · {wo.part_name} · {qty(wo.quantity)} adet · kafile {wo.lot_no??'—'}</p>
   <div className="mt-3 flex flex-wrap gap-2">{wo.operations.map(op=><button key={op.id} type="button" onClick={()=>openOperation(op.id)}
    className={'min-w-36 rounded-xl border-2 px-3 py-2 text-left text-sm '+STATUS_STYLE[op.status]+(op.id===wo.current_step_id?' step-current':'')}>
    <span className="block font-semibold">{op.step_no}. {op.name}</span>
    <span className="block text-xs text-slate-600">{STATUS[op.status]}{op.quantity_step&&op.status!=='planned'?` · ${qty(op.good)}/${qty(op.available)}`:''}{op.machine_code?` · ${op.machine_code}`:''}</span>
     {op.schedule&&<span className="block text-xs text-slate-500" title="Planlama sırası (yalnız bilgi; başka iş de başlatılabilir)">Plan: {op.schedule.machine_code} · {op.schedule.position}. sıra</span>}
    {op.first_piece_status&&FIRST_PIECE[op.first_piece_status]&&op.status==='started'&&<span className={'block text-xs '+(op.first_piece_status==='approved'?'text-teal-800':'text-amber-800')}>{FIRST_PIECE[op.first_piece_status]}</span>}
    {Number(op.lost_quantity)>0&&<span className="block text-xs font-semibold text-amber-800">{qty(op.lost_quantity)} adet kayıp</span>}
    {Number(op.held_in_stock??0)>0&&op.status!=='completed'&&<span className="block text-xs font-semibold text-amber-800">{qty(op.held_in_stock)} adet yarı mamul depoda</span>}
    {(op.pending_entries>0||op.open_nonconformances>0)&&<span className="block text-xs text-red-700">{op.pending_entries?`${op.pending_entries} kontrol bekliyor `:''}{op.open_nonconformances?`${op.open_nonconformances} UYG açık`:''}</span>}
   </button>)}</div>
  </article>)}
 </div>;
}
// Tezgâhlar (K-123): her tezgâhın durumu; duruş başlat (neden + açıklama; ARIZA arıza emri açar) / duruşu bitir.
// Duruşu talaşlı adımı başlatan veya çalışan personel açar / kapatır; bakım emrine bağlı duruş emirle kapanır.
const MACHINE_STATE={idle:['Boşta','border-stone-300'],running:['Çalışıyor','border-teal-600 bg-teal-50/50'],stopped:['Duruşta','border-amber-500 bg-amber-50'],maintenance:['Bakımda','border-red-500 bg-red-50']};
const machineStaff=s=>s.starts_machining===true||s.works_machining===true;
function Machines({staff,run,fail,terminal}) {
 const [data,setData]=useState(null),[group,setGroup]=useState(''),[form,setForm]=useState(null),[groups,setGroups]=useState([]);
 const latest=useRef(0);
 const load=async(next=group)=>{
  const token=++latest.current;
  try{const result=await shopMachines(next);if(token!==latest.current) return;setData(result);
   if(!next) setGroups([...new Map(result.items.filter(m=>m.machine_group_id).map(m=>[m.machine_group_id,m.machine_group_name])).entries()]);}
  catch(error){if(token===latest.current)fail(error);}
 };
 useEffect(()=>{load();},[]);// ilk yükleme
 const reasons=data?.reasons??[], reason=reasons.find(r=>r.id===form?.reason_id);
 async function submit() {
  const machine=form.machine, p=form.person;
  const done=form.name==='start'
   ?await run(`/machines/${machine.id}/actions/start-downtime`,{...p,reason_id:form.reason_id,note:form.note?.trim()||null},
     reason?.system_role==='breakdown'?'Arıza bildirildi; bakım emri açıldı.':'Duruş başladı.')
   :await run(`/machines/${machine.id}/actions/end-downtime`,p,'Duruş bitti.');
  if(done){setForm(null);load();}
 }
 return <div className="space-y-4">
  <div className="flex flex-wrap items-end gap-3">
   <Field label="Tezgâh grubu"><select className={input} value={group} onChange={e=>{setGroup(e.target.value);load(e.target.value);}}>
    <option value="">Tümü</option>{groups.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
   <button type="button" className={ghost} onClick={()=>load()}>Yenile</button></div>
  {!data&&<p className="text-base text-slate-500">Getiriliyor…</p>}
  {data&&!data.items.length&&<p className="text-base text-slate-500">Etkin tezgâh yok.</p>}
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data?.items.map(m=>{const [label,style]=MACHINE_STATE[m.status], d=m.downtime;
   return <article key={m.id} className={'rounded-2xl border-2 p-4 '+style}>
    <div className="flex items-baseline justify-between gap-2"><p className="text-lg font-semibold"><span className="font-mono">{m.code}</span>{m.name&&<span className="ml-2 text-sm font-normal text-slate-600">{m.name}</span>}</p>
     <span className="text-sm font-semibold">{label}</span></div>
    {m.started_operations>0&&<p className="text-sm text-slate-600">{m.started_operations} adım devam ediyor</p>}
    {d&&<p className="mt-1 text-base">{d.reason.name}{d.note&&<span className="text-slate-600"> · {d.note}</span>}<span className="block text-sm text-slate-600">{time(d.started_at)} başladı · {minutes(d.minutes)}</span></p>}
    {m.maintenance_order&&<p className="mt-1 text-sm text-red-800">Bakım emri {m.maintenance_order.number}: bakım ekibi kapatır.</p>}
    {terminal&&<div className="mt-3 flex flex-wrap gap-2">
     {!d&&!m.maintenance_order&&<button type="button" className={danger} onClick={()=>setForm({name:'start',machine:m,reason_id:'',note:'',person:blankPerson})}>Duruş başlat</button>}
     {d&&!d.maintenance_order&&<><button type="button" className={big} onClick={()=>setForm({name:'end',machine:m,person:blankPerson})}>Duruşu bitir</button>
      <button type="button" className={ghost} onClick={()=>setForm({name:'start',machine:m,reason_id:reasons.find(r=>r.system_role==='breakdown')?.id??'',note:d.note??'',person:blankPerson,breakdownOnly:true})}>Arızaya çevir</button></>}
    </div>}
   </article>;})}</div>
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();submit();}}>
   <h4 className="text-lg font-semibold">{form.name==='start'?(form.breakdownOnly?'Arıza bildir':'Duruş başlat'):'Duruşu bitir'} · <span className="font-mono">{form.machine.code}</span></h4>
   {form.name==='start'&&<>
    {!form.breakdownOnly&&<div className="flex flex-wrap gap-2">{reasons.map(r=><button key={r.id} type="button" onClick={()=>setForm({...form,reason_id:r.id})}
     className={'rounded-xl border-2 px-4 py-3 text-base '+(form.reason_id===r.id?'border-teal-700 bg-teal-50 font-semibold':r.system_role==='breakdown'?'border-red-300':'border-stone-300')}>
     {r.name}{r.category==='planned'&&<span className="ml-1 text-xs text-slate-500">(planlı)</span>}</button>)}</div>}
    {reason?.system_role==='breakdown'&&<p className="rounded-xl bg-red-50 p-3 text-base text-red-800">Arıza bildirimi bakım emri (BKM) açar. Tezgâh bakım emri kapanana kadar çalıştırılamaz.</p>}
    <Field label={reason?.note_required?'Açıklama (zorunlu)':reason?.system_role==='breakdown'?'Arıza açıklaması (bakım emrine yazılır)':'Açıklama (isteğe bağlı)'}>
     <input className={input} maxLength={1000} required={reason?.note_required===true} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></Field></>}
   <Person staff={staff} allow={machineStaff} value={form.person} onChange={person=>setForm({...form,person})}/>
   <div className="flex flex-wrap gap-3"><button className={form.name==='start'?danger:big} disabled={form.name==='start'&&!form.reason_id}>Kaydet</button>
    <button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
 </div>;
}
// Adım ekranı: föy, adetler, ilk parça, adet kaydı, kayıtlar, uygunsuzluklar.
// Planlanandan farklı tezgâh uyarısı (K-061).
const Deviation=({planned,actual})=>planned&&actual&&planned!==actual?<span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">planlanandan farklı (plan: {planned})</span>:null;
function Operation({id,staff,run,fail,onBack,quality,terminal}) {
 const [op,setOp]=useState(null),[form,setForm]=useState(null);
 const load=()=>shopOperation(id).then(d=>setOp(d.item)).catch(fail);
 useEffect(()=>{load();},[id]);// adım değişince
 if(!op) return <p className="text-base text-slate-500">Adım getiriliyor…</p>;
 // Komut yanıtı kısadır (yalnız kimlikler; idempotency kaydı 64 KB ile sınırlı); başarıda adımın güncel hâli yeniden okunur.
 const act=async(path,body,message)=>{const data=await run(path,body,message);if(data){setForm(null);await load();}};
 // Planlanan tezgâh (seçim listesindeyse) ve seçimin ondan farklı olup olmadığı (K-061).
 const plannedId=op.machines?.find(m=>m.code===op.planned_machine_code)?.id, deviates=machineId=>Boolean(op.requires_machine&&op.planned_machine_code&&machineId&&op.machines.find(m=>m.id===machineId)?.code!==op.planned_machine_code);
 // Bu hesap bu adımda başlat / ayar / kayıt / bitir yapabilir mi (K-063)? Kontrol adımı her iki hesaptan, diğerleri yalnız atölye terminalinden.
 const shipping=op.type_code==='shipping', office=op.office_external===true;
 // Kullanılabilir adet yok ama önceki dış prosesin parçaları depoda (K-104).
 const waitingStock=op.quantity_step&&Number(op.held_in_stock??0)>0&&Number(op.remaining??0)<=0;
 const mayWork=!shipping&&!office&&(terminal||(internal(op.execution)&&op.category==='inspection'));
 const fp=op.last_setup?.first_piece_status, canRecord=mayWork&&op.status==='started'&&op.quantity_step&&(!op.first_piece_required||fp==='approved')&&(op.category!=='inspection'||quality);
 const open=name=>setForm({name,person:blankPerson,values:{}});
 const sheet=op.sheet;
 return <div className="space-y-5">
  <div><button type="button" onClick={onBack} className="text-base font-medium text-teal-800 underline underline-offset-4">← İş listesi</button>
   <p className="mt-2 text-sm text-slate-600"><span className="font-mono">{op.work_order.number}</span> · <span className="font-mono">{op.work_order.part_no}</span>
    {op.work_order.drawing_revision&&<> rev. {op.work_order.drawing_revision}</>} · {op.work_order.part_name} · kafile {op.work_order.lot_no??'—'} · {op.work_order.material??''}</p>
   <h3 className="mt-1 text-2xl font-semibold">{op.step_no}. {op.name}</h3>
   <p className="text-base">{STATUS[op.status]}{op.machine_group_name&&<> · {op.machine_group_name}</>}{op.last_setup?.machine_code&&<> · <strong>{op.last_setup.machine_code}</strong> (ayar {op.last_setup.setup_no})<Deviation planned={op.planned_machine_code} actual={op.last_setup.machine_code}/></>}
    {op.started_by_name&&<span className="text-sm text-slate-500"> · başlatan {op.started_by_name} {time(op.started_at)}</span>}</p>
   <div className="mt-2 flex flex-wrap gap-1.5">{op.steps.map(s=><span key={s.id} className={'rounded-full border px-2 py-0.5 text-xs '+(s.id===op.id?'border-slate-900 font-semibold':STATUS_STYLE[s.status])}>{s.step_no}. {s.name}</span>)}</div>
  </div>
  {op.quantity_step&&<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Gelen (kullanılabilir)',op.available],['Sağlam',op.good],['Hatalı',op.nonconforming],['Kalan',op.remaining]].map(([l,v])=>
   <div key={l} className="rounded-xl bg-stone-50 p-3"><p className="text-xs text-slate-500">{l}</p><p className="text-2xl font-semibold">{qty(v)}</p></div>)}</div>}
  {Number(op.lost_quantity)>0&&<p className="rounded-xl border border-amber-500 p-3">Kesinleşen dış proses kaybı · {qty(op.lost_quantity)} adet</p>}
  {sheet&&<details className="rounded-xl border border-stone-200 p-3 text-sm"><summary className="cursor-pointer font-medium">Operasyon föyü</summary>
   <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-3">{[['Sıra',sheet.sequence_label],['Kalıp no',sheet.fixture_no],['Mengene no',sheet.vise_no],['CAM / program',[sheet.cam_program_no,sheet.cam_program_revision].filter(Boolean).join(' rev. ')],
    ['Birim süre (dk)',num(sheet.cycle_minutes)],['Ayar süresi (dk)',num(sheet.setup_minutes)],['Ham malzeme',sheet.raw_material_size],['Ölçüm oranı',sheet.measurement_ratio?num(sheet.measurement_ratio)+'%':'']]
    .map(([l,v])=><div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd>{v||'—'}</dd></div>)}</dl>
   {sheet.sub_operations?.length>0&&<ol className="mt-2 list-decimal pl-5">{sheet.sub_operations.map((s,i)=><li key={i}>{s}</li>)}</ol>}
   {sheet.tools?.length>0&&<div className="mt-2"><p className="text-xs font-semibold text-slate-500">Takım listesi</p><ul className="mt-1 space-y-0.5">{sheet.tools.map((t,i)=><li key={i}>
    <span className="font-mono">{t.code}</span> · {t.name}{t.dimensions?' · '+t.dimensions:''} · {t.quantity} adet{t.notes?' · '+t.notes:''}</li>)}</ul></div>}
   {sheet.notes&&<p className="mt-2 whitespace-pre-line">{sheet.notes}</p>}</details>}
  {op.notes&&<p className="rounded-xl bg-amber-50 p-3 text-sm">Not: {op.notes}</p>}
  {op.short_close_reason&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Eksik kapatıldı: {op.short_close_reason}</p>}
  {op.first_articles_join&&<p className="text-sm text-slate-600">Kabul edilen ilk ürünler bu adımda kafileye katılır.</p>}
  {op.side_step&&<p className="text-sm text-slate-600">İlk ürün adımı: ilk ürünler kafileye dahildir; bu adımlar bitmeden seri adımlar başlamaz. Kabul edilen ilk ürünler planda seçilen adımda (seçilmediyse talaşlı adımlardan sonra) kafileye katılır.</p>}
  {shipping&&op.status!=='completed'&&<p className="rounded-xl bg-stone-50 p-3 text-base text-slate-700">Sevkiyat adımı ofisteki Sevkiyat ekranından yürür: sevk kaydı girildikçe ilerler, bütün adet sevk edilince kendiliğinden biter.</p>}
  {office&&op.status!=='completed'&&<p className="rounded-xl bg-stone-50 p-3 text-base text-slate-700">Bu adım ofisteki Üretim → Dış proses ekranından yürür: firmaya gönderim kaydıyla başlar, dönen bütün partilere GKK kararı verilince kendiliğinden biter. Tabletten işlem yapılmaz.</p>}
  {!shipping&&!office&&!mayWork&&op.status!=='completed'&&!form&&<p className="rounded-xl bg-stone-50 p-3 text-base text-slate-700">Üretim adımı: başlatma, adet kaydı ve bitirme atölye tabletinden yapılır. Bu hesaptan yalnız kalite işlemleri yapılır.</p>}
  {/* K-104: önceki dış prosesin parçaları yarı mamul depodaysa (GKK kabul etti, üretime verilmedi) adım başlatılamaz; parça depodan üretime verilmeli. */}
  {waitingStock&&op.status!=='completed'&&<p className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">Önceki dış prosesten dönen <strong>{qty(op.held_in_stock)} adet</strong> yarı mamul
   depoda bekliyor. Depo → Yarı mamul ekranından "Üretime ver" yapılmadan bu adım {op.status==='planned'?'başlatılamaz':'bu parçaları işleyemez'}.</p>}
  {/* Eylem düğmeleri. */}
  {!form&&<div className="flex flex-wrap gap-3">
   {op.status==='planned'&&mayWork&&!waitingStock&&<button type="button" className={big} onClick={()=>open('start')}>Başlat</button>}
   {op.status==='started'&&fp==='pending'&&quality&&op.characteristics.length>0&&<button type="button" className={big} onClick={()=>open('measure')}>İlk parça ölçümü</button>}
   {op.status==='started'&&fp==='pending'&&quality&&<button type="button" className={big} onClick={()=>open('decide')}>İlk parça kararı (kalite)</button>}
   {op.status==='started'&&mayWork&&op.quantity_step&&op.last_setup&&fp!=='pending'&&<button type="button" className={ghost} onClick={()=>open('setup')}>Yeni ayar</button>}
   {canRecord&&<button type="button" className={big} onClick={()=>open('record')}>Adet kaydı</button>}
   {op.status==='started'&&mayWork&&<button type="button" className={ghost} onClick={()=>open('complete')}>Adımı bitir</button>}
   <button type="button" className={ghost} onClick={load}>Yenile</button>
  </div>}
  {!quality&&op.status==='started'&&!form&&(fp==='pending'||(op.quantity_step&&op.category==='inspection'))&&<p className="rounded-xl bg-stone-50 p-3 text-base text-slate-700">
   {fp==='pending'?'İlk parça kalitede: ölçümü ve kararı kalite kendi hesabından girer.':'Kontrol adımının kaydını kalite kendi hesabından girer.'}</p>}
  {op.status==='started'&&op.first_piece_required&&fp==='rejected'&&!form&&<p className="rounded-xl bg-red-50 p-3 text-base text-red-800">İlk parça reddedildi; üretim durdu. Ayarı düzeltip "Yeni ayar" açın.</p>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();submit();}}>
   {form.name==='start'&&<><h4 className="text-lg font-semibold">Adımı başlat</h4>
    {op.requires_machine&&<Field label="Tezgâh"><select className={input} required value={form.values.machine_id??plannedId??''}
     onChange={e=>setForm({...form,values:{...form.values,machine_id:e.target.value}})}><option value="">Seçin…</option>{op.machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' — '+m.name:''}{m.code===op.planned_machine_code?' (planlanan)':''}</option>)}</select></Field>}
    {op.requires_machine&&!op.machines.length&&<NoMachines op={op}/>}
    {op.requires_machine&&<DowntimeNotice machine={op.machines.find(m=>m.id===(form.values.machine_id??plannedId))} checked={form.values.end_downtime}
     onChange={value=>setForm({...form,values:{...form.values,end_downtime:value}})}/>}
    {deviates(form.values.machine_id??plannedId)&&<><p className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">Planlanan tezgâh <strong>{op.planned_machine_code}</strong>; farklı tezgâh seçtiniz. Nedenini yazın.</p>
     <Field label="Neden farklı tezgâh?"><input className={input} required maxLength={500} value={form.values.machine_reason??''} onChange={e=>setForm({...form,values:{...form.values,machine_reason:e.target.value}})}/></Field></>}
    {op.requires_machine&&op.category==='machining'&&(op.first_piece_waived?<p className="text-sm text-amber-800">Bu adımda ilk parça onayı planda kapatılmış.</p>
     :<p className="text-sm text-slate-600">CNC adımı: ilk parça ölçülüp kalite onaylamadan adet girilemez.</p>)}</>}
   {form.name==='setup'&&<><h4 className="text-lg font-semibold">Yeni ayar (tezgâh, program veya bağlama değişti)</h4>
    {op.requires_machine&&<Field label="Tezgâh"><select className={input} required value={form.values.machine_id??''} onChange={e=>setForm({...form,values:{...form.values,machine_id:e.target.value}})}>
     <option value="">Seçin…</option>{op.machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' — '+m.name:''}{m.code===op.planned_machine_code?' (planlanan)':''}</option>)}</select></Field>}
    {op.requires_machine&&!op.machines.length&&<NoMachines op={op}/>}
    {op.requires_machine&&<DowntimeNotice machine={op.machines.find(m=>m.id===form.values.machine_id)} checked={form.values.end_downtime}
     onChange={value=>setForm({...form,values:{...form.values,end_downtime:value}})}/>}
    {deviates(form.values.machine_id)&&<p className="rounded-xl bg-amber-50 p-3 text-base text-amber-900">Planlanan tezgâh <strong>{op.planned_machine_code}</strong>; farklı tezgâh seçtiniz. Nedeni aşağıya yazın.</p>}
    <Field label="Neden?"><input className={input} required maxLength={500} value={form.values.reason??''} onChange={e=>setForm({...form,values:{...form.values,reason:e.target.value}})}/></Field></>}
   {form.name==='measure'&&<><h4 className="text-lg font-semibold">İlk parça ölçümü (ayar {op.last_setup.setup_no})</h4>
    <CmmImportPanel mappings={staff.cmmMappings??[]} characteristics={op.characteristics} onApply={values=>setForm(f=>({...f,values:{...f.values,...values}}))}/>
    <div className="space-y-2">{op.characteristics.map(ch=><div key={ch.id} className="grid items-end gap-2 sm:grid-cols-[1fr_12rem]">
     <p className="text-base"><strong>{ch.balloon_no}</strong> {ch.description} <span className="text-sm text-slate-500">{limits(ch)}{ch.instrument?' · '+ch.instrument:''}</span></p>
     <MeasureInput ch={ch} value={form.values[ch.id]} onChange={v=>setForm({...form,values:{...form.values,[ch.id]:v}})}/></div>)}</div></>}
   {form.name==='decide'&&<><h4 className="text-lg font-semibold">İlk parça kararı</h4>
    <FirstPieceSummary op={op}/>
    <div className="flex gap-3">{[['approved','Onayla'],['rejected','Reddet']].map(([v,l])=><label key={v} className={'flex items-center gap-2 rounded-xl border px-4 py-3 text-base '+(form.values.decision===v?'border-teal-700 bg-teal-50':'border-stone-300')}>
     <input type="radio" name="decision" checked={form.values.decision===v} onChange={()=>setForm({...form,values:{...form.values,decision:v}})}/>{l}</label>)}</div>
    {form.values.decision==='rejected'&&<Field label="Uygunsuzluk açıklaması (rapor açılır)"><textarea className={input} rows={3} required maxLength={2000} value={form.values.description??''}
     onChange={e=>setForm({...form,values:{...form.values,description:e.target.value}})}/></Field>}
    <Field label="Not (isteğe bağlı)"><input className={input} maxLength={1000} value={form.values.note??''} onChange={e=>setForm({...form,values:{...form.values,note:e.target.value}})}/></Field></>}
   {form.name==='record'&&<RecordForm op={op} form={form} setForm={setForm} mappings={staff.cmmMappings??[]}/>}
   {form.name==='complete'&&<><h4 className="text-lg font-semibold">Adımı bitir</h4>
    <p className="text-base">{op.quantity_step?`Sağlam ${qty(op.good)} · hatalı ${qty(op.nonconforming)}. Bütün kayıtlar onaylı ve uygunsuzluklar kapalı olmalı.`:'Bu adım miktarsızdır.'}</p>
    {op.quantity_step&&Number(op.remaining)>0&&<><p className="rounded-xl bg-red-50 p-3 text-base text-red-800">Kalan {qty(op.remaining)} adet işlenmedi. Adım <strong>eksik kapatılacak</strong>; sonraki adımlar {qty(op.good)} adetle devam eder.</p>
     <Field label="Eksik kapatma gerekçesi (zorunlu)"><input className={input} required maxLength={1000} value={form.values.short??''} onChange={e=>setForm({...form,values:{...form.values,short:e.target.value}})}/></Field></>}
    {op.sampling.required>op.sampling.measured&&<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Uyarı: ölçüm oranına göre {op.sampling.required} parça ölçülmeliydi, {op.sampling.measured} ölçüldü.</p>}</>}
   <Person staff={staff} qualityOnly={['decide','measure'].includes(form.name)} allow={['decide','measure'].includes(form.name)?null:stepStaff(op,['start','setup'].includes(form.name)?'start':'work')} op={['decide','measure'].includes(form.name)?null:op} value={form.person} onChange={person=>setForm({...form,person})} label={['decide','measure'].includes(form.name)?'Kalite personeli':'Kim yapıyor?'}/>
   <div className="flex flex-wrap gap-3"><button className={form.values.decision==='rejected'?danger:big}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  <Entries op={op} staff={staff} act={act} quality={quality}/>
  <Reports op={op} staff={staff} act={act} quality={quality}/>
  {op.setups.length>0&&<details className="rounded-xl border border-stone-200 p-3 text-sm"><summary className="cursor-pointer font-medium">Ayarlar ve ilk parça geçmişi</summary>
   <ul className="mt-2 space-y-1">{op.setups.map(s=><li key={s.id}>Ayar {s.setup_no} · {s.machine_code??'—'}<Deviation planned={op.planned_machine_code} actual={s.machine_code}/> · {s.started_by_name} {time(s.started_at)}{s.reason?` · ${s.reason}`:''} · <strong>{FIRST_PIECE[s.first_piece_status]||'—'}</strong>
    {s.decided_by_name&&<> ({s.decided_by_name} {time(s.decided_at)})</>}</li>)}</ul></details>}
 </div>;
 // Açık duruş onayı yalnız seçilen tezgâhta duruş varken gönderilir (onaysız istekte sunucu 409 MACHINE_DOWNTIME_OPEN döner).
 function downtimeFlag(machineId) {
  return op.requires_machine&&op.machines.find(m=>m.id===machineId)?.downtime&&form.values.end_downtime===true?{end_downtime:true}:{};
 }
 // Formu gönderir.
 async function submit() {
  const p=form.person, v=form.values;
  if(form.name==='start') {const machine_id=op.requires_machine?(v.machine_id??plannedId??null):null;
   return act(`/operations/${op.id}/actions/start`,{...p,machine_id,...(deviates(machine_id)&&v.machine_reason?.trim()?{machine_reason:v.machine_reason.trim()}:{}),...downtimeFlag(machine_id)},'Adım başlatıldı.');}
  if(form.name==='setup') return act(`/operations/${op.id}/actions/new-setup`,{...p,machine_id:op.requires_machine?v.machine_id:null,reason:v.reason,...downtimeFlag(v.machine_id)},'Yeni ayar açıldı.');
  if(form.name==='measure') return act(`/setups/${op.last_setup.id}/actions/measure-first-piece`,{...p,measurements:op.characteristics.map(ch=>toMeasurement(ch,v[ch.id])).filter(Boolean)},'İlk parça ölçümü kaydedildi.');
  if(form.name==='decide') return act(`/setups/${op.last_setup.id}/actions/decide-first-piece`,{...p,decision:v.decision,note:v.note||null,nonconformance_description:v.description||null},
   v.decision==='approved'?'İlk parça onaylandı.':'İlk parça reddedildi; uygunsuzluk raporu açıldı.');
  if(form.name==='record') {
   const measurements=(v.pieces??[]).flatMap(piece=>op.characteristics.map(ch=>toMeasurement(ch,piece.values[ch.id],{piece_no:Number(piece.piece_no)})).filter(Boolean));
   return act(`/operations/${op.id}/actions/record`,{...p,good_quantity:String(v.good??'').trim(),nonconforming_quantity:String(v.nonconforming||'0').trim(),notes:v.notes||null,
    nonconformance_description:v.description||null,measurements},'Adet kaydedildi.');
  }
  if(form.name==='complete') return act(`/operations/${op.id}/actions/complete`,{...p,...(v.short?.trim()?{short_close_reason:v.short.trim()}:{})},'Adım bitirildi.');
 }
}
// İlk parça ölçüm özeti (karar formunda).
function FirstPieceSummary({op}) {
 const setup=op.setups.find(s=>s.id===op.last_setup.id), values=setup?.measurements??[];
 if(!op.characteristics.length) return <p className="text-sm text-slate-600">Bu adımda ölçü tanımlı değil.</p>;
 return <table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th>Balon</th><th>Ölçü</th><th>Limit</th><th>Ölçülen</th></tr></thead>
  <tbody>{op.characteristics.map(ch=>{const list=values.filter(m=>m.characteristic_id===ch.id);return <tr key={ch.id} className="border-t border-stone-100">
   <td className="py-1 font-semibold">{ch.balloon_no}</td><td>{ch.description}</td><td>{limits(ch)}</td>
   <td>{list.length?list.map(m=><span key={m.id} className={'mr-2 '+(m.result==='fail'?'font-semibold text-red-700':'text-teal-800')}>{m.value!==null?num(m.value):(m.attribute_ok?'Uygun':'Uygun değil')}</span>):<span className="text-amber-700">ölçülmedi</span>}</td></tr>;})}</tbody></table>;
}
// Adet kaydı formu: sağlam, hatalı, açıklama, örnek ölçümleri.
function RecordForm({op,form,setForm,mappings=[]}) {
 const v=form.values, set=(key,value)=>setForm({...form,values:{...v,[key]:value}});
 const pieces=v.pieces??[], need=Math.max(0,op.sampling.required-op.sampling.measured);
 const setPiece=(index,piece)=>set('pieces',pieces.map((p,i)=>i===index?piece:p));
 return <>
  <h4 className="text-lg font-semibold">Adet kaydı</h4>
  <p className="text-sm text-slate-600">Kalan {qty(op.remaining)} adet. Tolerans dışı ölçülen parçaları hatalı adede sayın.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <Field label="Sağlam adet"><input className={input} inputMode="numeric" required value={v.good??''} onChange={e=>set('good',e.target.value.replace(/\D/g,''))}/></Field>
   <Field label="Hatalı adet"><input className={input} inputMode="numeric" value={v.nonconforming??''} onChange={e=>set('nonconforming',e.target.value.replace(/\D/g,''))}/></Field>
  </div>
  {Number(v.nonconforming)>0&&<Field label="Uygunsuzluk açıklaması (rapor açılır)"><textarea className={input} rows={3} required maxLength={2000} value={v.description??''} onChange={e=>set('description',e.target.value)}/></Field>}
  <Field label="Not (isteğe bağlı)"><input className={input} maxLength={1000} value={v.notes??''} onChange={e=>set('notes',e.target.value)}/></Field>
  {op.characteristics.length>0&&<div className="space-y-2 rounded-xl bg-stone-50 p-3">
   <p className="text-sm font-medium">Ara ölçümler {op.sampling.ratio&&<>(ölçüm oranı %{num(op.sampling.ratio)}; bu adımda {op.sampling.measured}/{op.sampling.required} ölçüldü{need?`, en az ${need} parça daha`:''})</>}</p>
   {pieces.map((piece,index)=><div key={index} className="flex flex-wrap items-end gap-2 border-t border-stone-200 pt-2">
    <Field label="Parça no" className="w-24"><input className={input} inputMode="numeric" value={piece.piece_no} onChange={e=>setPiece(index,{...piece,piece_no:e.target.value.replace(/\D/g,'')})}/></Field>
    {op.characteristics.map(ch=><Field key={ch.id} label={`${ch.balloon_no} ${limits(ch)}`} className="w-44"><MeasureInput ch={ch} value={piece.values[ch.id]} onChange={x=>setPiece(index,{...piece,values:{...piece.values,[ch.id]:x}})}/></Field>)}
    <button type="button" className={ghost} onClick={()=>set('pieces',pieces.filter((_,i)=>i!==index))} aria-label="Parçayı kaldır">×</button></div>)}
   <div className="flex flex-wrap items-start gap-2"><button type="button" className={ghost} onClick={()=>set('pieces',[...pieces,{piece_no:String(pieces.length+1),values:{}}])}>+ Ölçülen parça</button>
    {/* CMM raporu (K-120): bir rapor bir parça; yeni parça satırı olarak eklenir, parça no düzeltilebilir. */}
    <CmmImportPanel mappings={mappings} characteristics={op.characteristics} label="+ CMM raporundan parça" onApply={values=>set('pieces',[...pieces,{piece_no:String(pieces.length+1),values}])}/></div>
  </div>}
 </>;
}
// Kayıtlar: kontrol onayı (kalite).
function Entries({op,staff,act,quality}) {
 const [check,setCheck]=useState(null);
 if(!op.entries.length) return null;
 return <div><h4 className="text-lg font-semibold">Kayıtlar</h4>
  <ul className="mt-2 space-y-2">{op.entries.map(e=><li key={e.id} className={'rounded-xl border p-3 '+(e.check_status==='cancelled'?'border-stone-200 text-slate-400 line-through':e.check_status==='pending'?'border-amber-300 bg-amber-50/50':'border-stone-200')}>
   <p className="text-base">#{e.entry_no} · {e.performed_by_name} · {time(e.recorded_at)} · sağlam <strong>{qty(e.good_quantity)}</strong> · hatalı <strong>{qty(e.nonconforming_quantity)}</strong>
    {e.nonconformance_numbers.length>0&&<span className="text-red-700"> · {e.nonconformance_numbers.join(', ')}</span>}</p>
   <p className="text-sm text-slate-600">{e.check_status==='approved'?`Kontrol eden: ${e.checked_by_name} ${time(e.checked_at)}`:e.check_status==='pending'?'Kontrol bekliyor':`İptal: ${e.cancel_reason}`}
    {e.measurements.length>0&&` · ${e.measurements.length} ölçüm (${e.measurements.filter(m=>m.result==='fail').length} tolerans dışı)`}{e.notes&&` · ${e.notes}`}</p>
   {e.check_status==='pending'&&op.status==='started'&&quality&&(check?.id===e.id
    ?<form className="mt-2 space-y-3" onSubmit={async ev=>{ev.preventDefault();await act(`/entries/${e.id}/actions/check`,check.person,'Kayıt onaylandı.');setCheck(null);}}>
      <Person staff={staff} qualityOnly label="Kontrol eden (kalite)" value={check.person} onChange={person=>setCheck({...check,person})}/>
      <div className="flex gap-3"><button className={big}>Onayla</button><button type="button" className={ghost} onClick={()=>setCheck(null)}>Vazgeç</button></div></form>
    :<button type="button" className={ghost+' mt-2'} onClick={()=>setCheck({id:e.id,person:blankPerson})}>Kontrol et</button>)}
  </li>)}</ul></div>;
}
// Uygunsuzluk raporları: karar ve yeniden işlem kapanışı (kalite).
function Reports({op,staff,act,quality}) {
 const [edit,setEdit]=useState(null);
 if(!op.nonconformances.length) return null;
 return <div><h4 className="text-lg font-semibold">Uygunsuzluk raporları</h4>
  <ul className="mt-2 space-y-2">{op.nonconformances.map(n=><li key={n.id} className={'rounded-xl border p-3 '+(n.status==='closed'?'border-stone-200':'border-red-300 bg-red-50/40')}>
   <p className="text-base"><strong className="font-mono">{n.number}</strong> · {qty(n.quantity)} adet · {NC_STATUS[n.status]}{n.disposition&&` · ${DISPOSITIONS[n.disposition]}`}{Number(n.recovered_quantity)>0&&` · sağlama dönen ${qty(n.recovered_quantity)}`}</p>
   <p className="text-sm text-slate-600">{n.description} · {n.detected_by_name} {time(n.detected_at)}</p>
   {n.status!=='closed'&&!quality&&<p className="mt-2 text-sm text-slate-500">Kararı kalite kendi hesabından verir.</p>}
   {n.status!=='closed'&&quality&&(edit?.id===n.id?<NonconformanceForm report={n} staff={staff} state={edit} setState={setEdit} act={act}/>
    :<button type="button" className={ghost+' mt-2'} onClick={()=>setEdit({id:n.id,person:blankPerson,values:{}})}>{n.status==='open'?'Karar ver (kalite)':'Yeniden işlem kontrolü (kalite)'}</button>)}
  </li>)}</ul></div>;
}
// Uygunsuzluk karar / yeniden işlem kapanışı formu (kalite kutusunda da kullanılır).
function NonconformanceForm({report,staff,state,setState,act}) {
 const v=state.values, set=(key,value)=>setState({...state,values:{...v,[key]:value}});
 async function submit() {
  if(report.status==='open') await act(`/nonconformances/${report.id}/actions/disposition`,{...state.person,disposition:v.disposition,note:v.note||null,customer_deviation_no:v.deviation||null,reason_id:v.reason||null},'Uygunsuzluk kararı kaydedildi.');
  else await act(`/nonconformances/${report.id}/actions/close-rework`,{...state.person,accepted_quantity:String(v.accepted??'').trim(),note:v.note||null},'Yeniden işlem kontrolü kaydedildi.');
  setState(null);
 }
 return <form className="mt-2 space-y-3" onSubmit={e=>{e.preventDefault();submit();}}>
  {report.status==='open'?<>
   <div className="flex flex-wrap gap-2">{Object.entries(DISPOSITIONS).map(([k,l])=><label key={k} className={'flex items-center gap-2 rounded-xl border px-3 py-2 text-base '+(v.disposition===k?'border-teal-700 bg-teal-50':'border-stone-300')}>
    <input type="radio" name={'d'+report.id} checked={v.disposition===k} onChange={()=>set('disposition',k)}/>{l}</label>)}</div>
   {v.disposition==='use_as_is'&&<Field label="Müşteri sapma onay no (zorunlu)"><input className={input} required maxLength={100} value={v.deviation??''} onChange={e=>set('deviation',e.target.value)}/></Field>}
   {staff.scrapReasons?.length>0&&<Field label="Neden (hurda / uygunsuzluk)"><select className={input} value={v.reason??''} onChange={e=>set('reason',e.target.value)}>
    <option value="">Seçilmedi</option>{staff.scrapReasons.map(r=><option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}</select></Field>}</>
   :<Field label={`Kabul edilen adet (en çok ${qty(report.quantity)})`}><input className={input} inputMode="numeric" required value={v.accepted??''} onChange={e=>set('accepted',e.target.value.replace(/\D/g,''))}/></Field>}
  <Field label="Not"><input className={input} maxLength={2000} value={v.note??''} onChange={e=>set('note',e.target.value)}/></Field>
  <Person staff={staff} qualityOnly label="Kalite personeli" value={state.person} onChange={person=>setState({...state,person})}/>
  <div className="flex gap-3"><button className={big} disabled={report.status==='open'&&!v.disposition}>Kaydet</button><button type="button" className={ghost} onClick={()=>setState(null)}>Vazgeç</button></div>
 </form>;
}
// Kalite kutusu: kontrol bekleyen kayıtlar, ilk parça kararları, açık uygunsuzluklar.
function Inbox({staff,run,fail,openOperation,quality}) {
 const [data,setData]=useState(null),[check,setCheck]=useState(null),[edit,setEdit]=useState(null);
 const load=()=>shopInbox().then(setData).catch(fail);
 useEffect(()=>{load();},[]);// ilk yükleme
 const act=async(path,body,message)=>{const done=await run(path,body,message);if(done)load();};
 if(!data) return <p className="text-base text-slate-500">Getiriliyor…</p>;
 const where=x=><><span className="font-mono">{x.work_order_number}</span> · {x.part_no} · {x.step_no}. {x.operation_name}</>;
 return <div className="space-y-6">
  <div className="flex flex-wrap items-center justify-between gap-2">{quality?<span/>:<p className="text-sm text-slate-600">Onay ve kararları kalite kendi hesabından verir; bu ekranda yalnız bekleyenler görünür.</p>}
   <button type="button" className={ghost} onClick={load}>Yenile</button></div>
  <section><h3 className="text-lg font-semibold">İlk parça kararı bekleyenler ({data.setups.length})</h3>
   {!data.setups.length&&<p className="text-sm text-slate-500">Yok.</p>}
   <ul className="mt-2 space-y-2">{data.setups.map(s=><li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/50 p-3">
    <p className="text-base">{where(s)} · ayar {s.setup_no} · {s.machine_code??'—'}{s.planned_machine_code&&s.machine_code&&s.planned_machine_code!==s.machine_code&&<span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">planlanandan farklı (plan: {s.planned_machine_code}{s.reason?' — '+s.reason:''})</span>} · {s.started_by_name} · {s.measurement_count?`${s.measurement_count} ölçüm${s.failed_count?`, ${s.failed_count} tolerans dışı`:''}`:'ölçülmedi'}</p>
    <button type="button" className={ghost} onClick={()=>openOperation(s.operation_id)}>Adımı aç</button></li>)}</ul></section>
  <section><h3 className="text-lg font-semibold">Kontrol bekleyen kayıtlar ({data.entries.length})</h3>
   {!data.entries.length&&<p className="text-sm text-slate-500">Yok.</p>}
   <ul className="mt-2 space-y-2">{data.entries.map(e=><li key={e.id} className="rounded-xl border border-stone-200 p-3">
    <p className="text-base">{where(e)} · #{e.entry_no} · {e.performed_by_name} · sağlam {qty(e.good_quantity)} · hatalı {qty(e.nonconforming_quantity)} · {time(e.recorded_at)}</p>
    {check?.id===e.id?<form className="mt-2 space-y-3" onSubmit={async ev=>{ev.preventDefault();await act(`/entries/${e.id}/actions/check`,check.person,'Kayıt onaylandı.');setCheck(null);}}>
     <Person staff={staff.filter(s=>s.id!==e.performed_by_staff_id)} qualityOnly label="Kontrol eden (kalite)" value={check.person} onChange={person=>setCheck({...check,person})}/>
     <div className="flex gap-3"><button className={big}>Onayla</button><button type="button" className={ghost} onClick={()=>setCheck(null)}>Vazgeç</button></div></form>
    :<div className="mt-2 flex gap-2">{quality&&<button type="button" className={ghost} onClick={()=>setCheck({id:e.id,person:blankPerson})}>Kontrol et</button>}
      <button type="button" className={ghost} onClick={()=>openOperation(e.operation_id)}>Adımı aç</button></div>}</li>)}</ul></section>
  <section><h3 className="text-lg font-semibold">Açık uygunsuzluklar ({data.nonconformances.length})</h3>
   {!data.nonconformances.length&&<p className="text-sm text-slate-500">Yok.</p>}
   <ul className="mt-2 space-y-2">{data.nonconformances.map(n=><li key={n.id} className="rounded-xl border border-red-300 bg-red-50/40 p-3">
    <p className="text-base"><strong className="font-mono">{n.number}</strong> · {where(n)} · {qty(n.quantity)} adet · {NC_STATUS[n.status]}</p>
    <p className="text-sm text-slate-600">{n.description} · {n.detected_by_name}</p>
    {edit?.id===n.id?<NonconformanceForm report={n} staff={staff} state={edit} setState={setEdit} act={act}/>
     :quality&&<button type="button" className={ghost+' mt-2'} onClick={()=>setEdit({id:n.id,person:blankPerson,values:{}})}>{n.status==='open'?'Karar ver':'Yeniden işlem kontrolü'}</button>}</li>)}</ul></section>
 </div>;
}
// Kendi PIN'ini belirleme (geçici PIN sonrası zorunlu).
function PinChange({staff,run,onDone}) {
 const [person,setPerson]=useState(blankPerson),[next,setNext]=useState(''),[again,setAgain]=useState(''),[mismatch,setMismatch]=useState(false);
 return <form className="max-w-xl space-y-4" onSubmit={async e=>{e.preventDefault();if(next!==again){setMismatch(true);return;}setMismatch(false);
  if(await run('/pin',{...person,new_pin:next},'PIN değiştirildi. Artık yeni PIN\'inizle işlem yapabilirsiniz.')) onDone();}}>
  <p className="text-base text-slate-600">Yöneticinin verdiği geçici PIN ile önce burada kendi PIN'inizi belirleyin. Eski 4–5 haneli PIN'i olanlar da burada yenisini belirler. Yeni PIN tam 6 rakam; 111111, 123456 gibi kolay PIN kabul edilmez.</p>
  <Person staff={staff} value={person} onChange={setPerson} label="Adınız"/>
  <div className="grid gap-3 sm:grid-cols-2">
   <Field label="Yeni PIN"><input className={input} type="password" inputMode="numeric" autoComplete="off" minLength={6} maxLength={6} required value={next} onChange={e=>setNext(e.target.value.replace(/\D/g,''))}/></Field>
   <Field label="Yeni PIN (tekrar)"><input className={input} type="password" inputMode="numeric" autoComplete="off" minLength={6} maxLength={6} required value={again} onChange={e=>setAgain(e.target.value.replace(/\D/g,''))}/></Field>
  </div>
  {mismatch&&<p role="alert" className="text-base text-red-700">Yeni PIN'ler aynı değil.</p>}
  <button className={big}>PIN'i değiştir</button>
 </form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — "Atölye" ekranı (Adım 11, K-043…K-049). Tablet ve telefon için büyük dokunmatik düğmeler.
 * Tablet ortak hesapla açık kalır; her işlemde kişi listeden seçilir ve PIN girilir (PIN tarayıcıda saklanmaz, istek anahtarına girmez).
 * İş listesi (üretimdeki iş emirleri ve adımları) → adım ekranı: başlat (tezgâh), ilk parça ölçümü ve kalite kararı, yeni ayar, adet kaydı
 * (sağlam/hatalı, ara ölçümler, uygunsuzluk açıklaması), kontrol onayı, uygunsuzluk kararı, adımı bitir. Kalite kutusu bekleyen işleri toplar.
 * Kurallar ve yetki (kalite bölümü, kısmi aktarım, tolerans) backend'de; ekran yalnız yol gösterir.
 */
