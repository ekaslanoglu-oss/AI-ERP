// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Duruş istekleri ve yetkiler.
import { listDowntime,downtimeOptions,recordDowntime,correctDowntime } from '../api.js';
import { canCorrectDowntime } from '../permissions.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const field='field';
const SOURCE={shop_floor:'Tablet',office:'Ofis',maintenance:'Bakım emri'};
const END_SOURCE={shop_floor:'Tablet',office:'Ofis',maintenance:'Bakım emri',operation_start:'İş başlatıldı'};
const CATEGORY={planned:'Planlı',unplanned:'Plansız'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const minutes=value=>value===null||value===undefined?'—':value<60?`${value} dk`:`${Math.floor(value/60)} sa ${value%60} dk`;
// datetime-local değeri (tarayıcının yerel saati) ↔ ISO (UTC). Sunucu saat dilimli ISO ister.
const toIso=local=>local?new Date(local).toISOString():null;
const toLocal=iso=>{if(!iso) return '';const d=new Date(iso);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
// İstanbul günü (YYYY-MM-DD): varsayılan süzgeç son 7 gün.
const istanbulDay=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Üretim → Duruşlar (K-123): tezgâh duruşlarının listesi, neden bazında süre özeti, unutulmuş duruşun geçmişe kaydı ve düzeltme.
// Tablette açılan duruşlar ve bakım emirlerinin duruşları burada görünür. Bakım emrine bağlı duruşun zamanı ve nedeni emirden gelir; yalnız açıklaması düzeltilir.
export default function DowntimePage({user,onSessionExpired}) {
 const canCorrect=canCorrectDowntime(user);
 const [filters,setFilters]=useState({machine_id:'',reason_id:'',from:istanbulDay(-6),to:istanbulDay(0),open:''});
 const [data,setData]=useState(null),[options,setOptions]=useState({machines:[],reasons:[]}),[offset,setOffset]=useState(0);
 const [form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys()), latest=useRef(0);
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 async function load(next=filters,page=offset) {
  const token=++latest.current;
  try {const result=await listDowntime({...next,limit:50,offset:page});if(token===latest.current){setData(result);setOffset(page);}}
  catch(e){if(token===latest.current)fail(e);}
 }
 useEffect(()=>{load();downtimeOptions().then(setOptions).catch(fail);},[]);// ilk yükleme
 // Sistem nedenleri (ARIZA, BAKIM) bakım emriyle açılır: ofis kaydında seçilemez.
 const manualReasons=options.reasons.filter(r=>!r.system_role);
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setNotice(message);setForm(null);await load();}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT')load();}
  finally{setBusy(false);}
 }
 function submit() {
  const v=form.values;
  if(form.name==='record') {
   const body={machine_id:v.machine_id,reason_id:v.reason_id,started_at:toIso(v.started_at),ended_at:toIso(v.ended_at),note:v.note.trim()||null};
   return run(()=>recordDowntime(body,keys.current.keyFor({record:body})),'Duruş kaydedildi.');
  }
  const row=form.row;
  const body={version:row.version,reason_id:v.reason_id,started_at:row.maintenance_order?row.started_at:toIso(v.started_at),
   ended_at:row.maintenance_order?row.ended_at:toIso(v.ended_at),note:v.note.trim()||null,correction_reason:v.correction_reason};
  return run(()=>correctDowntime(row.id,body,keys.current.keyFor({id:row.id,body})),'Duruş düzeltildi.');
 }
 // Ofis kaydı ve düzeltmede seçilebilen nedenler; düzeltilen satırın kendi nedeni (sistem nedeni ya da sonradan pasife alınmış) listede kalır.
 const reasonChoices=row=>row?.maintenance_order?[row.reason]:row&&!manualReasons.some(r=>r.id===row.reason.id)?[row.reason,...manualReasons]:manualReasons;
 const set=(key,value)=>setForm({...form,values:{...form.values,[key]:value}});
 const filter=(key,value)=>{const next={...filters,[key]:value};setFilters(next);load(next,0);};
 const summary=data?.summary, planned=summary?.by_reason.filter(r=>r.category==='planned').reduce((sum,r)=>sum+r.minutes,0)??0;
 return <section aria-labelledby="downtime-title" className="space-y-5 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><h2 id="downtime-title" className="text-xl font-semibold">Duruşlar</h2>
    <p className="text-sm text-slate-500">Tezgâh duruşları: tabletten açılanlar, bakım / arıza emirleri ve ofis kayıtları. Süre özeti seçilen tarih aralığına düşen kısımdır.</p></div>
   {canCorrect&&<button type="button" className={button} onClick={()=>setForm({name:'record',values:{machine_id:'',reason_id:'',started_at:'',ended_at:'',note:''}})}>Geçmiş duruş kaydet</button>}
  </div>
  {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  <div className="flex flex-wrap items-end gap-3">
   <Field label="Tezgâh"><select className={field} value={filters.machine_id} onChange={e=>filter('machine_id',e.target.value)}>
    <option value="">Tümü</option>{options.machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' — '+m.name:''}</option>)}</select></Field>
   <Field label="Neden"><select className={field} value={filters.reason_id} onChange={e=>filter('reason_id',e.target.value)}>
    <option value="">Tümü</option>{options.reasons.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
   <Field label="Başlangıç günü"><input type="date" className={field} value={filters.from} onChange={e=>filter('from',e.target.value)}/></Field>
   <Field label="Bitiş günü"><input type="date" className={field} value={filters.to} onChange={e=>filter('to',e.target.value)}/></Field>
   <Field label="Durum"><select className={field} value={filters.open} onChange={e=>filter('open',e.target.value)}>
    <option value="">Tümü</option><option value="true">Süren</option><option value="false">Biten</option></select></Field>
   <button type="button" className={ghost} onClick={()=>load()}>Yenile</button>
  </div>
  {summary&&<div className="grid gap-3 sm:grid-cols-3">
   <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs uppercase text-slate-500">Toplam duruş</p><p className="text-lg font-semibold">{minutes(summary.minutes)}</p><p className="text-xs text-slate-500">{data.total} kayıt</p></div>
   <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs uppercase text-slate-500">Plansız / planlı</p><p className="text-lg font-semibold">{minutes(summary.minutes-planned)} / {minutes(planned)}</p></div>
   <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs uppercase text-slate-500">Nedene göre</p>
    <ul className="text-sm">{summary.by_reason.slice(0,5).map(r=><li key={r.id} className="flex justify-between gap-2"><span>{r.name} ({r.count})</span><span className="font-medium">{minutes(r.minutes)}</span></li>)}</ul></div>
  </div>}
  {form&&<form className="space-y-3 rounded-xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();submit();}}>
   <h3 className="font-semibold">{form.name==='record'?'Geçmiş duruş kaydet (tablette açılmamış duruş)':`Duruşu düzelt · ${form.row.machine.code}`}</h3>
   {form.name==='correct'&&form.row.maintenance_order&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Bu duruş {form.row.maintenance_order.number} bakım emrine bağlı: zamanı ve nedeni emirden gelir, yalnız açıklama düzeltilebilir.</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    {form.name==='record'&&<Field label="Tezgâh"><select className={field} required value={form.values.machine_id} onChange={e=>set('machine_id',e.target.value)}>
     <option value="">Seçin…</option>{options.machines.map(m=><option key={m.id} value={m.id}>{m.code}{m.name?' — '+m.name:''}</option>)}</select></Field>}
    <Field label="Neden"><select className={field} required value={form.values.reason_id} disabled={Boolean(form.row?.maintenance_order)} onChange={e=>set('reason_id',e.target.value)}>
     <option value="">Seçin…</option>{reasonChoices(form.row).map(r=><option key={r.id} value={r.id}>{r.name} ({CATEGORY[r.category]})</option>)}</select></Field>
    <Field label="Başladı"><input type="datetime-local" className={field} required disabled={Boolean(form.row?.maintenance_order)} value={form.values.started_at} onChange={e=>set('started_at',e.target.value)}/></Field>
    <Field label={form.name==='correct'&&form.row.open?'Bitti (boş bırakılırsa sürer)':'Bitti'}><input type="datetime-local" className={field} required={form.name==='record'||!form.row.open}
     disabled={Boolean(form.row?.maintenance_order)} value={form.values.ended_at} onChange={e=>set('ended_at',e.target.value)}/></Field>
    <Field label="Açıklama" className="sm:col-span-2"><input className={field} maxLength={1000} value={form.values.note} onChange={e=>set('note',e.target.value)}/></Field>
    {form.name==='correct'&&<Field label="Düzeltme gerekçesi (denetim kaydına yazılır)" className="sm:col-span-2"><input className={field} required maxLength={1000} value={form.values.correction_reason} onChange={e=>set('correction_reason',e.target.value)}/></Field>}
   </div>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  {!data?<p className="text-sm text-slate-500">Getiriliyor…</p>:!data.items.length?<p className="text-sm text-slate-500">Bu süzgeçte duruş yok.</p>:
   <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
     <th className="py-2 pr-2">Tezgâh</th><th className="py-2 pr-2">Neden</th><th className="py-2 pr-2">Başladı</th><th className="py-2 pr-2">Bitti</th><th className="py-2 pr-2">Süre</th>
     <th className="py-2 pr-2">Açan / kapatan</th><th className="py-2 pr-2">Açıklama</th><th/></tr></thead>
    <tbody>{data.items.map(d=><tr key={d.id} className={'border-b border-stone-100 '+(d.open?'bg-amber-50/60':'')}>
     <td className="py-2 pr-2 font-mono">{d.machine.code}</td>
     <td className="py-2 pr-2">{d.reason.name}<span className="block text-xs text-slate-500">{CATEGORY[d.reason.category]}{d.maintenance_order?' · '+d.maintenance_order.number:''}</span></td>
     <td className="py-2 pr-2">{time(d.started_at)}</td>
     <td className="py-2 pr-2">{d.open?<span className="font-semibold text-amber-800">Sürüyor</span>:time(d.ended_at)}</td>
     <td className="py-2 pr-2">{minutes(d.minutes)}</td>
     <td className="py-2 pr-2 text-xs">{SOURCE[d.source]}{d.started_by?' · '+d.started_by:''}{!d.open&&<span className="block text-slate-500">{END_SOURCE[d.end_source]}{d.ended_by?' · '+d.ended_by:''}</span>}</td>
     <td className="max-w-64 py-2 pr-2 text-xs">{d.note??''}</td>
     <td className="py-2">{canCorrect&&<button type="button" className={ghost} onClick={()=>setForm({name:'correct',row:d,values:{reason_id:d.reason.id,started_at:toLocal(d.started_at),
      ended_at:toLocal(d.ended_at),note:d.note??'',correction_reason:''}})}>Düzelt</button>}</td>
    </tr>)}</tbody></table></div>}
  {data&&data.total>data.limit&&<div className="flex items-center gap-2 text-sm">
   <button type="button" className={ghost} disabled={offset===0} onClick={()=>load(filters,Math.max(0,offset-data.limit))}>Önceki</button>
   <span>{offset+1}–{Math.min(offset+data.limit,data.total)} / {data.total}</span>
   <button type="button" className={ghost} disabled={offset+data.limit>=data.total} onClick={()=>load(filters,offset+data.limit)}>Sonraki</button></div>}
 </section>;
}
