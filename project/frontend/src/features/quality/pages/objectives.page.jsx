import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Tutmayan hedeften DÖF açma formu ve DÖF durum adları.
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
// Programın hesapladığı ölçüler: önerilen ad, yön, birim ve nasıl hesaplandığı.
const METRICS={
 on_time_delivery:{label:'Zamanında teslim',direction:'min',unit:'%',help:'Termininde giden sevkiyat / termini olan sevkiyat. Örnek: 20 sevkiyatın 19\'u zamanında gittiyse %95.',parts:['zamanında','sevkiyat']},
 defect_rate:{label:'Hatalı parça oranı',direction:'max',unit:'%',help:'Uygunsuzluk raporuna yazılan adet / işlenen parça (müşteri iadesi hariç). Örnek: 1000 parçanın 15\'i hatalıysa %1,5.',parts:['hatalı','parça']},
 return_rate:{label:'Müşteri iadesi',direction:'max',unit:'%',help:'Müşteriden geri gelen adet / sevk edilen adet. Örnek: 500 parçanın 2\'si döndüyse %0,4.',parts:['iade','sevk edilen']},
 supplier_score:{label:'Tedarikçi puanı',direction:'min',unit:'puan',help:'O yıl tamamlanan tedarikçi değerlendirmelerinin puan ortalaması.',parts:['toplam puan','değerlendirme']},
 manual:{label:'Diğer (sonucu elle yazılır)',help:'Sonucunu siz yazarsınız. Örnek: müşteri anketi puanı.'}};
const DIRECTIONS={min:'En az',max:'En çok'};
const STATUS={active:'Etkin',closed:'Kapandı',cancelled:'İptal',all:'Tümü'};
const ATTENTION={explanation:'Açıklama bekleyenler',missed:'Tutmayanlar'};
const OUTCOME={met:'Tuttu',missed:'Tutmadı',no_data:'Henüz veri yok'};
const OUTCOME_CLASS={met:'bg-emerald-50 text-emerald-800',missed:'bg-red-50 text-red-700',no_data:'bg-stone-200 text-slate-700'};
const SOURCE={target:'Hedef yazılınca',request:'Şimdi hesapla',entry:'Elle girildi'};
const number=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
export const amountText=(value,unit)=>value===null||value===undefined?'—':unit==='%'?'%'+number(value):`${number(value)} ${unit}`;
export const targetText=o=>`${o.direction==='min'?'en az':'en çok'} ${amountText(o.target,o.unit)}`;
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.objectives.'+code);
const Outcome=({value})=><span className={'rounded px-2 py-0.5 text-xs font-semibold '+OUTCOME_CLASS[value]}>{OUTCOME[value]}</span>;
// Kullanıcı virgülle yazabilir: "1,5" → "1.5".
const decimalText=value=>value.trim().replace(',','.');

// Kalite → Kalite hedefleri (K-133): her sevkiyatta yeniden hesaplanan ya da elle girilen sonuçlar, tutmayan hedefe açıklama, isteğe bağlı DÖF.
export default function ObjectivesPage({user,onSessionExpired,onOpenCapa}) {
 const [filters,setFilters]=useState({q:'',status:'active',year:'',attention:''}),[page,setPage]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(null),[creating,setCreating]=useState(false);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {
   const response=await api('/quality/objectives'+query({...current,offset}));
   if(ticket===pageTicket.current)setPage({...response,applied:current});
  } catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onOpenCapa={onOpenCapa} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(false)}>← Hedef listesi</button>
  <h2 className="mt-4 font-semibold">Yeni kalite hedefi</h2>
  <ObjectiveForm onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}} onCancel={()=>setCreating(false)}/></section>;
 return <section aria-labelledby="objectives-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="objectives-title" className="font-semibold">Kalite hedefleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Yıllık hedefler (AS9100 6.2). Program her sevkiyatta sonucu yılın başından o güne kadar yeniden hesaplar.
     Hedef tutmazsa nedeni ve ne yapılacağı yazılır.</p></div>
   {can(user,'manage')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni hedef</button>}
  </div>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-6">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, ad, sorumlu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Yıl</span><input className="field" inputMode="numeric" pattern="20[0-9][0-9]" title="ör. 2026" placeholder="Hepsi" maxLength={4} value={filters.year} disabled={busy}
    onChange={e=>setFilters({...filters,year:e.target.value})}/></label>
   {[['Durum','status',STATUS,false],['Dikkat','attention',ATTENTION,true]].map(([label,key,options,any])=>
    <label key={key} className="text-sm"><span className="mb-1 block font-medium">{label}</span><select className="field" value={filters[key]} disabled={busy} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
     {any&&<option value="">Hepsi</option>}{Object.entries(options).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>)}
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan hedef yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara</th><th className="py-2 pr-3">Hedef</th><th className="py-2 pr-3">Hedef değer</th>
    <th className="py-2 pr-3">Sonuç</th><th className="py-2 pr-3">Sorumlu</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(o=><tr key={o.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(o.id)}>{o.number}</button></td>
    <td className="py-2 pr-3"><span className="block max-w-80">{o.title}</span><span className="text-xs text-slate-500">{o.year}</span></td>
    <td className="py-2 pr-3">{targetText(o)}</td>
    <td className="py-2 pr-3"><span className={o.result.outcome==='missed'?'mr-2 font-semibold text-red-700':'mr-2'}>{amountText(o.result.value,o.unit)}</span><Outcome value={o.result.outcome}/>
     {o.explanation_waiting&&<span className="mt-1 block text-xs font-semibold text-red-700">açıklama bekliyor</span>}</td>
    <td className="py-2 pr-3">{o.owner.name}</td><td className="py-2">{STATUS[o.status]}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Yeni hedef (item yok) ya da düzeltme (item var; yıl, ölçü ve birim değişmez).
function ObjectiveForm({item=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState(()=>({period_year:String(item?.year??today().slice(0,4)),metric:item?.metric??'',title:item?.title??'',direction:item?.direction??'min',
  target:item?String(item.target).replace('.',','):'',unit:item?.unit??'',owner_staff_id:item?.owner.staff_id??'',notes:item?.notes??''}));
 const [staff,setStaff]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const keys=useRef(commandKeys());
 const set=patch=>setForm(f=>({...f,...patch}));
 useEffect(()=>{api('/quality/objectives/staff').then(r=>setStaff(r.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// personel seçenekleri
 const metric=METRICS[form.metric], manual=form.metric==='manual', unit=manual?form.unit.trim():metric?.unit, direction=manual?form.direction:metric?.direction;
 // Ölçü seçilince ad önerilir (kullanıcı kendi adını yazmadıysa).
 const pick=value=>set({metric:value,title:!form.title||Object.values(METRICS).some(m=>m.label===form.title)?(value&&value!=='manual'?METRICS[value].label:''):form.title});
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const info={title:form.title.trim(),target:decimalText(form.target),owner_staff_id:form.owner_staff_id,notes:form.notes.trim()||null};
  const path=item?`/quality/objectives/${encodeURIComponent(item.id)}/actions/update`:'/quality/objectives';
  const payload=item?{version:item.version,...info}:{...info,period_year:Number(form.period_year),metric:form.metric,...(manual?{direction:form.direction,unit:form.unit.trim()}:{})};
  try {const next=(await api(path,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor(payload)})).item;keys.current.reset();onDone(next);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
  {!item&&<><label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ne ölçülecek?</span><select className="field" required value={form.metric} onChange={e=>pick(e.target.value)}>
    <option value="">Seçin</option>{Object.entries(METRICS).map(([v,m])=><option key={v} value={v}>{m.label}</option>)}</select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Yıl</span><input type="number" className="field" required min={2020} max={2100} value={form.period_year} onChange={e=>set({period_year:e.target.value})}/></label></>}
  {metric&&<p className="text-xs text-slate-500 sm:col-span-3">{metric.help}</p>}
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Hedefin adı</span><input className="field" required maxLength={200} value={form.title} placeholder="ör. Müşteri anketi puanı" onChange={e=>set({title:e.target.value})}/></label>
  {!item&&manual&&<><label className="text-sm"><span className="mb-1 block font-medium">Sonuç nasıl olmalı?</span><select className="field" value={form.direction} onChange={e=>set({direction:e.target.value})}>
    <option value="min">En az hedef kadar</option><option value="max">En çok hedef kadar</option></select></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Birim</span><input className="field" required maxLength={30} placeholder="ör. puan, %, adet" value={form.unit} onChange={e=>set({unit:e.target.value})}/></label></>}
  <label className="text-sm"><span className="mb-1 block font-medium">Hedef{direction?` (${DIRECTIONS[direction].toLocaleLowerCase('tr-TR')}${unit?', '+unit:''})`:''}</span><input className="field" required inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?"
   title="Sayı, en çok 2 ondalık (ör. 95 ya da 1,5)" placeholder="ör. 95" value={form.target} onChange={e=>set({target:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><select className="field" required value={form.owner_staff_id} onChange={e=>set({owner_staff_id:e.target.value})}>
   <option value="">Seçin</option>{item&&!staff.some(s=>s.id===item.owner.staff_id)&&<option value={item.owner.staff_id}>{item.owner.name}</option>}
   {staff.map(s=><option key={s.id} value={s.id}>{s.full_name}{s.job_title?' · '+s.job_title:''}</option>)}</select></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Not (isteğe bağlı)</span><textarea className="field" rows={2} maxLength={2000} value={form.notes} placeholder="ör. Hedefe nasıl ulaşılacağı" onChange={e=>set({notes:e.target.value})}/></label>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

function Detail({id,user,onBack,onSessionExpired,onOpenCapa}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [mode,setMode]=useState(null),[capaFor,setCapaFor]=useState(null);
 const keys=useRef(commandKeys());
 async function load() {
  try {setItem((await api('/quality/objectives/'+encodeURIComponent(id))).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{setError('');load();},[id]);// kayıt değişince
 // Komut kısa yanıt döner; ayrıntı yeniden okunur.
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   const payload={version:item.version,...body};
   await api(`/quality/objectives/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor({id,name,payload})});
   keys.current.reset();await load();setNotice(message);setMode(null);
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← Hedef listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const active=item.status==='active', manage=active&&can(user,'manage'), explain=active&&can(user,'explain'), manual=item.metric==='manual', metric=METRICS[item.metric];
 const canCapa=item.status!=='cancelled'&&user.permissions.includes('quality.corrective-actions.create'), canReadCapa=user.permissions.includes('quality.corrective-actions.read');
 return <section aria-labelledby="objective-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← Hedef listesi</button>
  <h2 id="objective-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — {item.title}</h2>
  <p className="mt-1 text-sm text-slate-500">{item.year} · {STATUS[item.status]} · ekleyen {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {mode==='edit'?<ObjectiveForm item={item} onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)} onDone={async()=>{setMode(null);await load();setNotice('Hedef düzeltildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-4">
   <div><dt className="text-xs text-slate-500">Hedef</dt><dd className="font-semibold">{targetText(item)}</dd></div>
   <div><dt className="text-xs text-slate-500">Son sonuç</dt><dd><span className={'mr-2 font-semibold '+(item.result.outcome==='missed'?'text-red-700':'')}>{amountText(item.result.value,item.unit)}</span><Outcome value={item.result.outcome}/></dd></div>
   <div><dt className="text-xs text-slate-500">Sonucun günü</dt><dd>{day(item.result.on)}</dd></div>
   <div><dt className="text-xs text-slate-500">Sorumlu</dt><dd>{item.owner.name}</dd></div>
   <div className="sm:col-span-4"><dt className="text-xs text-slate-500">Nasıl ölçülüyor?</dt><dd>{manual?'Sonuç elle yazılır.':metric.help+' Yıl başından itibaren, her sevkiyatta yeniden hesaplanır.'}</dd></div>
   {item.notes&&<div className="sm:col-span-4"><dt className="text-xs text-slate-500">Not</dt><dd className="whitespace-pre-line">{item.notes}</dd></div>}
  </dl>}
  {item.ended&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm">{STATUS[item.status]}: {item.ended.by}, {time(item.ended.at)} · {item.ended.note}</p>}
  {manage&&!mode&&<div className="mt-4 flex flex-wrap gap-2">
   {manual?<button type="button" className={button} disabled={busy} onClick={()=>setMode('result')}>Sonuç yaz</button>
    :<button type="button" className={ghost} disabled={busy} onClick={()=>run('recalculate',{},'Sonuç yeniden hesaplandı.')}>Şimdi hesapla</button>}
   <button type="button" className={ghost} disabled={busy} onClick={()=>setMode('edit')}>Düzelt</button>
   <button type="button" className={ghost} disabled={busy} onClick={()=>setMode('close')}>Hedefi kapat</button>
   <button type="button" className={ghost} disabled={busy} onClick={()=>setMode('cancel')}>İptal et</button></div>}
  {mode==='result'&&<ResultForm unit={item.unit} busy={busy} onCancel={()=>setMode(null)} onSave={body=>run('record-result',body,'Sonuç kaydedildi.')}/>}
  {mode==='close'&&<NoteForm title="Hedefi kapat" help="Yıl bitince kapatılır; son sonuç kayıtta kalır." label="Kapanış notu" action="Hedefi kapat" busy={busy} onCancel={()=>setMode(null)} onSave={note=>run('close',{note},'Hedef kapandı.')}/>}
  {mode==='cancel'&&<NoteForm title="Hedefi iptal et" help="Yanlış açılan hedef içindir; yönetim gözden geçirmesinde sayılmaz." label="İptal nedeni" action="İptal et" busy={busy} onCancel={()=>setMode(null)} onSave={note=>run('cancel',{note},'Hedef iptal edildi.')}/>}
  {item.misses.length>0&&<div className="mt-6"><h3 className="text-sm font-semibold">Hedefin tutmadığı dönemler</h3>
   <ul className="mt-2 space-y-3">{item.misses.map(m=><Miss key={m.id} m={m} item={item} explain={explain} busy={busy} onExplain={body=>run('explain',{miss_id:m.id,...body},'Açıklama kaydedildi.')}
    canCapa={canCapa} canReadCapa={canReadCapa} onOpenCapa={onOpenCapa} onStartCapa={()=>setCapaFor(m)}/>)}</ul>
   {capaFor&&<div className="mt-4"><OpenCapaForm source={{field:'objective_miss_id',id:capaFor.id,label:item.number,description:'Tutmayan kalite hedefi: '+item.title}}
    onSessionExpired={onSessionExpired} onCancel={()=>setCapaFor(null)} onCreated={async created=>{setCapaFor(null);await load();setNotice(`DÖF ${created.number} açıldı.`);}}/></div>}</div>}
  <div className="mt-6"><h3 className="text-sm font-semibold">Sonuçlar{item.checks.length>=100?' (son 100)':''}</h3>
   {!item.checks.length?<p className="mt-2 text-sm text-slate-500">Henüz sonuç yok.</p>:<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Gün</th><th className="py-2 pr-3">Neden hesaplandı</th><th className="py-2 pr-3">Sonuç</th><th className="py-2 pr-3">O günkü hedef</th><th className="py-2">Not</th></tr></thead>
    <tbody>{item.checks.map(c=><tr key={c.id} className="border-b border-stone-100 align-top"><td className="py-2 pr-3">{day(c.measured_on)}</td>
     <td className="py-2 pr-3">{c.shipment?<>Sevkiyat <span className="font-mono">{c.shipment.number}</span></>:SOURCE[c.source]}<span className="block text-xs text-slate-500">{c.created_by??''}</span></td>
     <td className="py-2 pr-3"><span className="mr-2">{amountText(c.value,item.unit)}</span><Outcome value={c.outcome}/>
      {metric.parts&&c.denominator!==null&&<span className="block text-xs text-slate-500">{number(c.numerator)} {metric.parts[0]} / {number(c.denominator)} {metric.parts[1]}</span>}</td>
     <td className="py-2 pr-3">{amountText(c.target,item.unit)}</td><td className="py-2">{c.note??''}</td></tr>)}</tbody></table></div>}</div>
 </section>;
}

function Miss({m,item,explain,busy,onExplain,canCapa,canReadCapa,onOpenCapa,onStartCapa}) {
 const [editing,setEditing]=useState(false),[form,setForm]=useState({cause:m.explanation?.cause??'',plan:m.explanation?.plan??''});
 const e=m.explanation;
 useEffect(()=>{setEditing(false);},[e?.at]);// kaydedilince form kapanır
 return <li className={'rounded-xl border p-4 text-sm '+(e?'border-stone-200':'border-red-200 bg-red-50/40')}>
  <p><span className="font-semibold">{day(m.first.on)}</span> günü tutmadı: {amountText(m.first.value,item.unit)} (hedef {amountText(m.first.target,item.unit)}) ·{' '}
   {m.recovered_on?<span className="text-teal-800">{day(m.recovered_on)} günü yeniden tuttu</span>:<span className="font-semibold text-red-700">hâlâ tutmuyor</span>}</p>
  {e&&!editing&&<div className="mt-2 space-y-1"><p className="whitespace-pre-line"><span className="text-slate-500">Neden:</span> {e.cause}</p><p className="whitespace-pre-line"><span className="text-slate-500">Yapılacak:</span> {e.plan}</p>
   <p className="text-xs text-slate-500">{e.by??'—'}, {time(e.at)}</p></div>}
  {!e&&!explain&&<p className="mt-2 font-semibold text-red-700">Açıklama bekleniyor (sorumlu {item.owner.name}).</p>}
  {explain&&(!e||editing)&&<form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={ev=>{ev.preventDefault();onExplain({cause:form.cause.trim(),plan:form.plan.trim()});}}>
   <label><span className="mb-1 block font-medium">Neden tutmadı?</span><textarea className="field" rows={3} required maxLength={2000} value={form.cause} placeholder="ör. Kaplama firması parçaları 5 gün geç teslim etti" onChange={ev=>setForm({...form,cause:ev.target.value})}/></label>
   <label><span className="mb-1 block font-medium">Ne yapılacak?</span><textarea className="field" rows={3} required maxLength={2000} value={form.plan} placeholder="ör. İkinci bir kaplama firması onaylanacak" onChange={ev=>setForm({...form,plan:ev.target.value})}/></label>
   <div className="flex gap-2 sm:col-span-2"><button className={button} disabled={busy||!form.cause.trim()||!form.plan.trim()}>Açıklamayı kaydet</button>{e&&<button type="button" className={ghost} onClick={()=>setEditing(false)}>Vazgeç</button>}</div></form>}
  {e&&!editing&&<div className="mt-3 flex flex-wrap items-center gap-2">
   {explain&&<button type="button" className={ghost} disabled={busy} onClick={()=>{setForm({cause:e.cause,plan:e.plan});setEditing(true);}}>Açıklamayı düzelt</button>}
   {!m.capa&&canCapa&&<button type="button" className={ghost} disabled={busy} onClick={onStartCapa}>DÖF aç</button>}
   {m.capa&&<span>DÖF: {canReadCapa&&onOpenCapa?<button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>onOpenCapa(m.capa.id)}>{m.capa.number}</button>:<span className="font-mono">{m.capa.number}</span>} ({CAPA_STATUS[m.capa.status]})</span>}</div>}
 </li>;
}

function ResultForm({unit,busy,onSave,onCancel}) {
 const [form,setForm]=useState({value:'',measured_on:today(),note:''});
 return <form className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();onSave({value:decimalText(form.value),measured_on:form.measured_on,note:form.note.trim()||null});}}>
  <label className="text-sm"><span className="mb-1 block font-medium">Sonuç ({unit})</span><input className="field" required inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" title="Sayı, en çok 2 ondalık" value={form.value} onChange={e=>setForm({...form,value:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Gün</span><input type="date" className="field" required max={today()} value={form.measured_on} onChange={e=>setForm({...form,measured_on:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Not (isteğe bağlı)</span><input className="field" maxLength={1000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}
function NoteForm({title,help,label,action,busy,onSave,onCancel}) {
 const [note,setNote]=useState('');
 return <form className="mt-4 rounded-xl border border-stone-200 p-4" onSubmit={e=>{e.preventDefault();onSave(note.trim());}}>
  <h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-slate-500">{help}</p>
  <label className="mt-2 block text-sm"><span className="mb-1 block font-medium">{label}</span><input className="field" required maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label>
  <div className="mt-2 flex gap-2"><button className={button} disabled={busy||!note.trim()}>{action}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div></form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Kalite hedefleri" ekranı (K-133): liste, yeni hedef, düzeltme, elle sonuç, şimdi hesapla, tutmayan döneme açıklama,
 * DÖF açma, kapatma / iptal ve sonuç geçmişi. amountText / targetText Kalite ana ekranında ve YGG'de de kullanılır.
 */
