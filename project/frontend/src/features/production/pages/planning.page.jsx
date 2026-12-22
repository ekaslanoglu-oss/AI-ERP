import {useDirtyGuard} from '../../../app/router.jsx';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend isteği ve komut anahtarı.
import { api,commandKeys } from '../../../lib/api.js';
// Ortak çizelge grafiği.
import ScheduleChart,{ ScheduleLegend,clockText,durationText } from '../schedule-chart.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-50 disabled:opacity-40';
const WEEKDAYS=[[1,'Pazartesi'],[2,'Salı'],[3,'Çarşamba'],[4,'Perşembe'],[5,'Cuma'],[6,'Cumartesi'],[7,'Pazar']];
const trDate=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('tr-TR',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):'—';
const job=i=>`${i.work_order_number} · ${i.step_no}. adım`;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Üretim → Planlama (Adım 25, K-108): çizelge, tezgâh sırası, çalışma takvimi.
export default function PlanningPage({requested,setTab,user,onSessionExpired}) {
 const has=code=>user.permissions.includes(code);
 const can={schedule:has('production.schedule.read'),sequence:has('production.schedule.update'),calendar:has('machines.calendars.read'),calendarUpdate:has('machines.calendars.update')};
 const tabs=[['chart','Çizelge',can.schedule],['sequence','Sıra düzenle',can.sequence],['calendar','Çalışma takvimi',can.calendar]].filter(([,,v])=>v);
 const tab=tabs.some(([k])=>k===requested)?requested:tabs[0]?.[0];
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[version,setVersion]=useState(0),[schedule,setSchedule]=useState(null);
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 useEffect(()=>{if(can.schedule) api('/production/schedule').then(setSchedule).catch(fail);},[version]);// komut sonrası tazele
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);setVersion(v=>v+1);return data??true;}
  catch(e){fail(e);return null;}
  finally{setBusy(false);}
 }
 const shared={busy,keys,run,fail,can,schedule,version};
 return <section aria-labelledby="planning-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="planning-title" className="font-semibold">Planlama</h2>
   {can.schedule&&<button type="button" className={ghost} disabled={busy} onClick={()=>setVersion(v=>v+1)}>Yenile</button>}</div>
  <p className="mt-2 max-w-3xl text-sm text-slate-500">Çizelge her açılışta yeniden hesaplanır: çalışma takvimi, bakım / arıza günleri, föydeki süreler (ayar + adet × birim süre)
   ve iş emrindeki adım sırası. Elle sıraladığınız işler tezgâhta önde, kalanlar otomatik sırayla (acil → termin) arkada yer alır. Sıra yalnız plandır: atölyede gösterilir, başlatmayı engellemez.</p>
  <div role="tablist" className="mt-5 flex flex-wrap gap-2 border-b border-stone-200">{tabs.map(([key,label])=>
   <button key={key} role="tab" type="button" aria-selected={tab===key} onClick={()=>{setTab(key);setNotice('');setError('');}}
    className={'-mb-px border-b-2 px-3 py-2 text-sm font-medium '+(tab===key?'border-teal-800 text-teal-900':'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>)}</div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {tab==='chart'&&<Chart {...shared}/>}
  {tab==='sequence'&&<Sequence {...shared}/>}
  {tab==='calendar'&&<Calendar {...shared}/>}
 </section>;
}
// Çizelge + termin riski + tezgâhı atanamayan adımlar.
function Chart({schedule}) {
 const [highlight,setHighlight]=useState(null),[days,setDays]=useState(10);
 if(!schedule) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 const late=schedule.work_orders.filter(w=>w.late), unknown=schedule.work_orders.filter(w=>w.unknown);
 return <div className="mt-6 space-y-6">
  <div className="flex flex-wrap items-end gap-3"><Field label="Gösterilen gün"><select className="field" value={days} onChange={e=>setDays(Number(e.target.value))}>
   {[5,10,20,40].map(n=><option key={n} value={n}>{n} çalışma günü</option>)}</select></Field>
   {schedule.machines.some(m=>m.status==='down')&&<p className="text-sm font-semibold text-red-700">Arızalı / bakımdaki tezgâh: {schedule.machines.filter(m=>m.status==='down').map(m=>m.code).join(', ')}</p>}</div>
  {!schedule.machines.length?<p className="text-sm text-slate-500">Etkin tezgâh yok (Tanımlar → Makineler).</p>
   :<div><ScheduleChart schedule={schedule} maxDays={days} highlight={highlight} onSelect={b=>setHighlight(b.work_order_id===highlight?null:b.work_order_id)}/><ScheduleLegend/>
    <p className="mt-1 text-xs text-slate-500">Bir çubuğa tıklayınca o iş emrinin bütün adımları sarı çerçeveyle işaretlenir.</p></div>}
  <div><h3 className="font-semibold">Termin riski</h3>
   {!schedule.work_orders.length?<p className="mt-2 text-sm text-slate-500">Çizelgede iş yok.</p>:<>
    <p className="mt-1 text-sm">{late.length?<span className="font-semibold text-red-700">{late.length} iş emri termine yetişmiyor.</span>:'Termine yetişmeyen iş emri yok.'}
     {unknown.length>0&&<span className="text-amber-800"> {unknown.length} iş emrinin bitişi {schedule.calendar.horizon_days} günlük ufkun dışında.</span>}</p>
    <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
     <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">İş emri</th><th className="py-2 pr-3">Parça</th>
      <th className="py-2 pr-3">Termin</th><th className="py-2 pr-3">Tahmini bitiş</th><th className="py-2">Durum</th></tr></thead>
     <tbody>{schedule.work_orders.map(w=><tr key={w.id} className={'border-b border-stone-100 '+(highlight===w.id?'bg-yellow-50':'')}>
      <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setHighlight(w.id===highlight?null:w.id)}>{w.number}</button>
       {w.is_urgent&&<span className="ml-2 text-xs font-semibold text-orange-700">acil</span>}</td>
      <td className="py-2 pr-3">{w.part_no}</td><td className="py-2 pr-3">{trDate(w.due_date)}</td><td className="py-2 pr-3">{w.unknown?'Ufuk dışı':clockText(w.finish)}</td>
      <td className="py-2">{w.late?<span className="font-semibold text-red-700">Yetişmiyor</span>:w.unknown?<span className="text-amber-800">Bilinmiyor</span>:'Yetişiyor'}
       {!w.estimated&&<span className="ml-2 text-xs text-slate-500">(bazı adımlarda birim süre yok)</span>}</td></tr>)}</tbody></table></div></>}
  </div>
  {schedule.unassigned.length>0&&<div><h3 className="font-semibold">Tezgâh bulunamayan adımlar</h3>
   <p className="mt-1 text-sm text-slate-500">Bu adımların tezgâh grubunda etkin tezgâh yok; tezgâh tanımlayın ya da iş emri planında tezgâh seçin.</p>
   <ul className="mt-2 space-y-1 text-sm">{schedule.unassigned.map(g=><li key={g.machine_group_id??'none'}><strong>{g.machine_group_name??'Grupsuz'}</strong>: {g.items.map(job).join(', ')}</li>)}</ul></div>}
 </div>;
}
// Sıra düzenleme: tezgâh seçilir; sıradaki planlı adımlar yukarı / aşağı taşınır, aynı gruptaki başka tezgâhın adımı bu tezgâha alınır. Kaydedilenler 📌.
function Sequence({schedule,busy,keys,run}) {
 const [machineId,setMachineId]=useState(''),[list,setList]=useState(null),[dirty,setDirty]=useState(false);
 useDirtyGuard(dirty);
 const machine=schedule?.machines.find(m=>m.id===machineId)??null;
 // Tezgâh değişince veya çizelge tazelenince liste çizelgedeki sıradan kurulur (başlamış adım taşınmaz).
 useEffect(()=>{if(machine){setList(machine.queue);setDirty(false);}else setList(null);},[machineId,schedule]);
 if(!schedule) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 const sameGroup=m=>machine&&m.id!==machine.id&&m.machine_group_id&&m.machine_group_id===machine.machine_group_id;
 const candidates=machine?schedule.machines.filter(sameGroup).flatMap(m=>m.queue.filter(i=>i.machine_group_id===machine.machine_group_id).map(i=>({...i,from:m.code})))
  .filter(i=>!list?.some(x=>x.operation_id===i.operation_id)):[];
 const move=(index,step)=>{const next=[...list];[next[index],next[index+step]]=[next[index+step],next[index]];setList(next);setDirty(true);};
 const save=(ids,message)=>run(()=>api(`/production/schedule/machines/${encodeURIComponent(machine.id)}/actions/save`,{method:'POST',body:{version:machine.schedule_version,operation_ids:ids},
  idempotencyKey:keys.current.keyFor({machine:machine.id,ids,version:machine.schedule_version})}),message);
 return <div className="mt-6 space-y-5">
  <Field label="Tezgâh" className="max-w-sm"><select className="field" value={machineId} onChange={e=>setMachineId(e.target.value)}>
   <option value="">Seçin</option>{schedule.machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.machine_group_name?' · '+m.machine_group_name:''} ({m.queue.length} iş)</option>)}</select></Field>
  {machine&&<>
   {machine.current.length>0&&<p className="text-sm">Şu an çalışan: {machine.current.map(i=>`${job(i)} · ${i.part_no}`).join(', ')} (taşınmaz).</p>}
   {machine.status==='down'&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">Tezgâh arızalı / bakımda: işler engel bitince başlar.</p>}
   {!list?.length?<p className="text-sm text-slate-500">Bu tezgâhın sırasında planlı iş yok.</p>:<ol className="space-y-2">{list.map((i,index)=>
    <li key={i.operation_id} className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 p-3 text-sm">
     <span className="w-6 text-right font-semibold">{index+1}.</span>
     <span className="min-w-0 flex-1"><span className="font-mono font-semibold">{job(i)}</span> · {i.part_no}{i.operation?' · '+i.operation:''}
      {i.is_urgent&&<span className="ml-2 text-xs font-semibold text-orange-700">acil</span>}{i.pinned&&<span className="ml-2 text-xs">📌 elle sıralı</span>}{i.from&&<span className="ml-2 text-xs text-teal-800">{i.from} tezgâhından alınacak</span>}
      <span className="block text-xs text-slate-500">{durationText(i.minutes??60)}{i.estimated===false?' (birim süre yok)':''} · termin {trDate(i.due_date)}{i.start&&!dirty?` · başlangıç ${clockText(i.start)}`:''}
       {i.late&&!dirty&&<span className="font-semibold text-red-700"> · termine yetişmiyor</span>}{i.dependency_ignored&&!dirty&&<span className="text-amber-800"> · iş emrinin önceki adımından önce sıralı</span>}</span></span>
     <span className="flex gap-1"><button type="button" className={small} disabled={index===0} onClick={()=>move(index,-1)} aria-label="Yukarı">▲</button>
      <button type="button" className={small} disabled={index===list.length-1} onClick={()=>move(index,1)} aria-label="Aşağı">▼</button>
      {i.from&&<button type="button" className={small} onClick={()=>{setList(list.filter(x=>x.operation_id!==i.operation_id));setDirty(true);}}>Çıkar</button>}</span>
    </li>)}</ol>}
   {candidates.length>0&&<div><h3 className="text-sm font-semibold">Aynı gruptaki diğer tezgâhlardan bu tezgâha al</h3>
    <ul className="mt-2 space-y-1">{candidates.map(i=><li key={i.operation_id} className="flex items-center justify-between gap-3 text-sm">
     <span><span className="font-mono">{job(i)}</span> · {i.part_no} · şu an {i.from}</span>
     <button type="button" className={small} onClick={()=>{setList([...list,i]);setDirty(true);}}>Bu tezgâha al</button></li>)}</ul></div>}
   <div className="flex flex-wrap gap-2">
    <button type="button" className={button} disabled={busy||!dirty} onClick={()=>save(list.map(i=>i.operation_id),'Sıra kaydedildi; çizelge yeniden hesaplandı.')}>Sırayı kaydet</button>
    {dirty&&<button type="button" className={ghost} onClick={()=>{setList(machine.queue);setDirty(false);}}>Değişiklikleri geri al</button>}
    {machine.schedule_version!==null&&list?.some(i=>i.pinned)&&<button type="button" className={ghost} disabled={busy} onClick={()=>{
     if(window.confirm('Bu tezgâhtaki elle sıra kaldırılsın mı? İşler otomatik sıraya döner.')) save([],'Elle sıra kaldırıldı; işler otomatik sırada.');}}>Elle sırayı kaldır</button>}
   </div>
   <p className="text-xs text-slate-500">Kaydedince listedeki bütün işler bu tezgâhta bu sırayla sabitlenir (📌). Aynı anda başka biri bu tezgâhın sırasını değiştirdiyse kayıt reddedilir; sayfa yenilenir.</p>
  </>}
 </div>;
}
// Çalışma takvimi: haftalık çalışma saatleri (gün başına birden çok aralık) ve tatil / özel günler.
function Calendar({busy,keys,run,fail,can,version}) {
 const [item,setItem]=useState(null),[week,setWeek]=useState(null),[dirty,setDirty]=useState(false),[form,setForm]=useState({day:'',closed:true,start:'08:00',end:'12:00',note:''});
 useDirtyGuard(dirty);
 useEffect(()=>{api('/machines/calendars/default').then(d=>{setItem(d.item);setWeek(d.item.shifts.map(s=>({...s})));setDirty(false);}).catch(fail);},[version]);
 if(!item||!week) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 const edit=can.calendarUpdate, total=w=>week.filter(s=>s.weekday===w).reduce((sum,s)=>{const m=t=>Number(t.slice(0,2))*60+Number(t.slice(3));return sum+Math.max(0,m(s.end)-m(s.start));},0);
 const setShift=(index,key,value)=>{setWeek(week.map((s,i)=>i===index?{...s,[key]:value}:s));setDirty(true);};
 const saveWeek=()=>{const body={version:item.version,shifts:week.map(s=>({weekday:s.weekday,start_local:s.start,end_local:s.end}))};
  run(()=>api('/machines/calendars/default/actions/update-week',{method:'POST',body,idempotencyKey:keys.current.keyFor({week:body})}),'Haftalık çalışma saatleri kaydedildi.');};
 const addException=e=>{e.preventDefault();const body={version:item.version,day:form.day,note:form.note.trim()||null,...(form.closed?{}:{start_local:form.start,end_local:form.end})};
  run(()=>api('/machines/calendars/default/actions/add-exception',{method:'POST',body,idempotencyKey:keys.current.keyFor({exception:body})}),'Özel gün eklendi.')
   .then(done=>{if(done)setForm({...form,day:'',note:''});});};
 const remove=x=>{if(!window.confirm(`${trDate(x.day)} kaydı silinsin mi?`)) return;const body={version:item.version,exception_id:x.id};
  run(()=>api('/machines/calendars/default/actions/remove-exception',{method:'POST',body,idempotencyKey:keys.current.keyFor({remove:body})}),'Özel gün silindi.');};
 return <div className="mt-6 space-y-8">
  <div><h3 className="font-semibold">Haftalık çalışma saatleri</h3>
   <p className="mt-1 text-sm text-slate-500">Bütün tezgâhlar bu saatlerle çalışır. Öğle arası için günü iki aralık yazın (ör. 08:00–12:00 ve 13:00–17:00). Gece yarısını geçen vardiya iki
    güne bölünür (22:00–24:00 ve ertesi gün 00:00–06:00).</p>
   <div className="mt-3 space-y-3">{WEEKDAYS.map(([w,name])=><div key={w} className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 p-3 text-sm">
    <span className="w-24 font-medium">{name}</span>
    {!week.some(s=>s.weekday===w)&&<span className="text-slate-500">Kapalı</span>}
    {week.map((s,i)=>s.weekday!==w?null:<span key={i} className="flex items-center gap-1">
     <input type="time" className="field w-28" disabled={!edit} value={s.start} onChange={e=>setShift(i,'start',e.target.value)}/>–
     <input className="field w-20" disabled={!edit} value={s.end} placeholder="17:00" onChange={e=>setShift(i,'end',e.target.value)} aria-label="Bitiş (24:00 olabilir)"/>
     {edit&&<button type="button" className={small} onClick={()=>{setWeek(week.filter((_,j)=>j!==i));setDirty(true);}} aria-label="Aralığı sil">✕</button>}</span>)}
    {edit&&<button type="button" className={small} onClick={()=>{setWeek([...week,{weekday:w,start:'08:00',end:'17:00'}]);setDirty(true);}}>+ Aralık</button>}
    <span className="ml-auto text-xs text-slate-500">{durationText(total(w))}</span></div>)}</div>
   {edit&&<div className="mt-3 flex gap-2"><button type="button" className={button} disabled={busy||!dirty} onClick={saveWeek}>Saatleri kaydet</button>
    {dirty&&<button type="button" className={ghost} onClick={()=>{setWeek(item.shifts.map(s=>({...s})));setDirty(false);}}>Geri al</button>}</div>}
   <p className="mt-2 text-xs text-slate-500">Son değişiklik: {item.updated_by??'—'}</p>
  </div>
  <div><h3 className="font-semibold">Tatil ve özel günler</h3>
   <p className="mt-1 text-sm text-slate-500">Kapalı gün (bayram, tatil) ya da o güne özel çalışma saati (yarım gün, fazla mesai). Özel gün, o günün haftalık saatlerinin yerine geçer.</p>
   {edit&&<form onSubmit={addException} className="mt-3 grid gap-3 sm:grid-cols-5">
    <Field label="Tarih"><input type="date" className="field" required value={form.day} onChange={e=>setForm({...form,day:e.target.value})}/></Field>
    <Field label="Tür"><select className="field" value={form.closed?'closed':'hours'} onChange={e=>setForm({...form,closed:e.target.value==='closed'})}>
     <option value="closed">Kapalı (tatil)</option><option value="hours">Özel saat</option></select></Field>
    {!form.closed&&<><Field label="Başlangıç"><input type="time" className="field" required value={form.start} onChange={e=>setForm({...form,start:e.target.value})}/></Field>
     <Field label="Bitiş"><input className="field" required value={form.end} onChange={e=>setForm({...form,end:e.target.value})}/></Field></>}
    <Field label="Not"><input className="field" maxLength={200} value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="ör. Kurban Bayramı"/></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Ekle</button></div>
   </form>}
   {!item.exceptions.length?<p className="mt-3 text-sm text-slate-500">Kayıtlı özel gün yok.</p>:<table className="mt-3 w-full max-w-2xl text-left text-sm"><tbody>{item.exceptions.map(x=>
    <tr key={x.id} className="border-b border-stone-100"><td className="py-2 pr-3">{trDate(x.day)}</td><td className="py-2 pr-3">{x.start?`${x.start}–${x.end}`:'Kapalı'}</td>
     <td className="py-2 pr-3">{x.note??''}</td><td className="py-2 text-right">{edit&&<button type="button" className={small} disabled={busy} onClick={()=>remove(x)}>Sil</button>}</td></tr>)}</tbody></table>}
  </div>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — "Üretim → Planlama" ekranı (Adım 25, K-108). Sekmeler: çizelge (grafik, termin riski, tezgâh bulunamayan adımlar),
 * sıra düzenle (tezgâh sırası, aynı gruptan tezgâha alma, elle sırayı kaldırma), çalışma takvimi (haftalık aralıklar, tatil / özel günler).
 * Hesap ve bütün denetimler backend'dedir; düğmeler izne göre görünür.
 */
