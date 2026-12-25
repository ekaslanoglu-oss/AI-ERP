import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Önlemden DÖF açma formu ve DÖF durum adları.
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
export const RISK_KINDS={risk:'Risk',opportunity:'Fırsat'};
export const RISK_CATEGORIES={supplier:'Tedarikçi',equipment:'Tezgâh / ekipman',personnel:'Personel',customer:'Müşteri',quality:'Kalite',safety:'İş sağlığı ve güvenliği',finance:'Finans',other:'Diğer'};
const LEVELS={high:'Yüksek',medium:'Orta',low:'Düşük'};
const LEVEL_CLASS={high:'bg-red-100 text-red-900',medium:'bg-amber-100 text-amber-900',low:'bg-emerald-100 text-emerald-900'};
const STATUS={active:'Etkin',closed:'Kapandı',all:'Tümü'};
const ATTENTION={review_overdue:'Gözden geçirmesi gecikenler',action_overdue:'Önlemi gecikenler'};
// Olasılık ve etki ölçeği (1–5).
const LIKELIHOOD=['','Çok düşük (neredeyse hiç)','Düşük (birkaç yılda bir)','Orta (yılda bir)','Yüksek (birkaç ayda bir)','Çok yüksek (sık sık)'];
const IMPACT=['','Önemsiz','Küçük (kısa gecikme)','Orta (müşteriye yansır)','Büyük (sevkiyat durur / şikâyet)','Çok büyük (müşteri kaybı / emniyet)'];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.risks.'+code);
const levelOf=score=>score>=15?'high':score>=8?'medium':'low';
const Level=({level,score})=><span className={'rounded px-2 py-0.5 text-xs font-semibold '+LEVEL_CLASS[level]}>{score} · {LEVELS[level]}</span>;

// Kalite → Risk ve fırsatlar (K-124): olasılık × etki, önlem sonrası puan, seviyeye göre gözden geçirme, önlemler (sorumlu + son tarih, DÖF), kapanış.
export default function RisksPage({user,initialId=null,onSessionExpired,onOpenCapa}) {
 const [filters,setFilters]=useState({q:'',status:'active',level:'',category:'',kind:'',attention:''}),[page,setPage]=useState(null),[summary,setSummary]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(initialId),[creating,setCreating]=useState(false);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {
   const [response,s]=await Promise.all([api('/quality/risks'+query({...current,offset})),api('/quality/risks/summary')]);
   if(ticket!==pageTicket.current)return;setPage({...response,applied:current});setSummary(s.summary);
  } catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 const quick=patch=>{const next={...filters,...patch};setFilters(next);load(next);};
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onOpenCapa={onOpenCapa} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(false)}>← Risk listesi</button>
  <h2 className="mt-4 font-semibold">Yeni risk / fırsat</h2>
  <RiskForm onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}} onCancel={()=>setCreating(false)}/></section>;
 return <section aria-labelledby="risks-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="risks-title" className="font-semibold">Risk ve fırsatlar</h2>
    <p className="mt-2 text-sm text-slate-500">Firmanın başına gelebilecek olumsuzluklar (risk) ve değerlendirilebilecek fırsatlar (AS9100 6.1). Puan = olasılık × etki (1–25):
     15 ve üstü yüksek, 8–14 orta, altı düşük. Önlemden sonraki puan girilirse seviye ondan hesaplanır. Gözden geçirme aralığı: yüksek 3 ay, orta 6 ay, düşük 12 ay.</p></div>
   {can(user,'manage')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni risk / fırsat</button>}
  </div>
  {summary&&<div className="mt-6 grid gap-3 text-sm sm:grid-cols-6">
   {[['Yüksek risk',summary.high,'text-red-800',{level:'high',kind:'risk'}],['Orta risk',summary.medium,'text-amber-800',{level:'medium',kind:'risk'}],
     ['Düşük risk',summary.low,'text-emerald-800',{level:'low',kind:'risk'}],['Fırsat',summary.opportunities,'text-teal-800',{kind:'opportunity'}],
     ['Gözden geçirmesi geciken',summary.review_overdue,summary.review_overdue?'text-red-700':'text-slate-700',{attention:'review_overdue'}],
     ['Geciken önlem',summary.actions_overdue,summary.actions_overdue?'text-red-700':'text-slate-700',{attention:'action_overdue'}]].map(([label,value,color,patch])=>
    <button key={label} type="button" className="rounded-xl border border-stone-200 p-3 text-left hover:bg-stone-50" disabled={busy}
     onClick={()=>quick({level:'',kind:'',attention:'',status:'active',...patch})}><span className={'block text-2xl font-semibold '+color}>{value}</span><span className="text-xs text-slate-500">{label}</span></button>)}
  </div>}
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-6">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, başlık, sorumlu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   {[['Durum','status',STATUS,false],['Seviye','level',LEVELS,true],['Tür','kind',RISK_KINDS,true],['Kaynak','category',RISK_CATEGORIES,true],['Dikkat','attention',ATTENTION,true]].map(([label,key,options,any])=>
    <label key={key} className="text-sm"><span className="mb-1 block font-medium">{label}</span><select className="field" value={filters[key]} disabled={busy} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
     {any&&<option value="">Hepsi</option>}{Object.entries(options).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>)}
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan kayıt yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara</th><th className="py-2 pr-3">Risk / fırsat</th>
    <th className="py-2 pr-3">Puan</th><th className="py-2 pr-3">Sorumlu</th><th className="py-2 pr-3">Gözden geçirme</th><th className="py-2 pr-3">Önlemler</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(r=><tr key={r.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(r.id)}>{r.number}</button></td>
    <td className="py-2 pr-3"><span className="block max-w-80">{r.title}</span><span className="text-xs text-slate-500">{RISK_KINDS[r.kind]} · {RISK_CATEGORIES[r.category]}</span></td>
    <td className="py-2 pr-3"><Level level={r.level} score={r.score}/>{r.residual&&<span className="block text-xs text-slate-500">önlem öncesi {r.initial.score}</span>}</td>
    <td className="py-2 pr-3">{r.owner.name}</td>
    <td className={'py-2 pr-3 '+(r.review.overdue?'font-semibold text-red-700':'')}>{r.status==='active'?day(r.review.due):'—'}{r.review.overdue&&<span className="block text-xs">gecikti</span>}</td>
    <td className="py-2 pr-3">{r.actions_summary.total?<>{r.actions_summary.total} önlem{r.actions_summary.open?<span className="block text-xs text-amber-800">{r.actions_summary.open} açık</span>:null}
     {r.actions_summary.overdue?<span className="block text-xs font-semibold text-red-700">{r.actions_summary.overdue} gecikmiş</span>:null}</>:'—'}</td>
    <td className="py-2">{STATUS[r.status]}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Etkin personel (sorumlu seçimi).
function useStaff(onSessionExpired,setError) {
 const [staff,setStaff]=useState([]);
 useEffect(()=>{api('/quality/risks/staff').then(r=>setStaff(r.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// personel seçenekleri
 return staff;
}
function StaffSelect({staff,value,current=null,onChange}) {
 return <select className="field" required value={value} onChange={e=>onChange(e.target.value)}>
  <option value="">Seçin</option>{current&&!staff.some(s=>s.id===current.staff_id)&&<option value={current.staff_id}>{current.name}</option>}
  {staff.map(s=><option key={s.id} value={s.id}>{s.full_name}{s.job_title?' · '+s.job_title:''}</option>)}</select>;
}
// Olasılık × etki seçimi; prefix 'residual_': önlem sonrası (isteğe bağlı).
function Scores({form,set,prefix='',optional=false}) {
 const l=form[prefix+'likelihood'], i=form[prefix+'impact'], score=l&&i?Number(l)*Number(i):null;
 const pick=(key,labels,label)=><label className="text-sm"><span className="mb-1 block font-medium">{label}</span>
  <select className="field" required={!optional} value={form[prefix+key]} onChange={e=>set({[prefix+key]:e.target.value})}>
   <option value="">{optional?'Yok':'Seçin'}</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} — {labels[n]}</option>)}</select></label>;
 return <>{pick('likelihood',LIKELIHOOD,optional?'Önlem sonrası olasılık':'Olasılık')}{pick('impact',IMPACT,optional?'Önlem sonrası etki':'Etki')}
  <div className="flex items-end pb-2 text-sm">{score?<Level level={levelOf(score)} score={score}/>:<span className="text-slate-400">{optional?'Önlem sonrası puan yok':'Puan'}</span>}</div></>;
}
const scoreBody=form=>({likelihood:Number(form.likelihood),impact:Number(form.impact),
 residual_likelihood:form.residual_likelihood?Number(form.residual_likelihood):null,residual_impact:form.residual_impact?Number(form.residual_impact):null});
const residualHalf=form=>Boolean(form.residual_likelihood)!==Boolean(form.residual_impact);

// Yeni kayıt (item yok) ya da bilgi düzeltme (item var; puan gözden geçirmeyle değişir).
function RiskForm({item=null,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState(()=>({kind:item?.kind??'risk',category:item?.category??'',title:item?.title??'',description:item?.description??'',owner_staff_id:item?.owner.staff_id??'',
  likelihood:'',impact:'',residual_likelihood:'',residual_impact:''}));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const staff=useStaff(onSessionExpired,setError);
 const keys=useRef(commandKeys());
 const set=patch=>setForm(f=>({...f,...patch}));
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const info={kind:form.kind,category:form.category,title:form.title.trim(),description:form.description.trim()||null,owner_staff_id:form.owner_staff_id};
  const path=item?`/quality/risks/${encodeURIComponent(item.id)}/actions/update`:'/quality/risks', payload=item?{version:item.version,...info}:{...info,...scoreBody(form)};
  try {const next=(await api(path,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor(payload)})).item;keys.current.reset();onDone(next);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
  <label className="text-sm"><span className="mb-1 block font-medium">Tür</span><select className="field" value={form.kind} onChange={e=>set({kind:e.target.value})}>
   {Object.entries(RISK_KINDS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Kaynak</span><select className="field" required value={form.category} onChange={e=>set({category:e.target.value})}>
   <option value="">Seçin</option>{Object.entries(RISK_CATEGORIES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><StaffSelect staff={staff} value={form.owner_staff_id} current={item?.owner} onChange={v=>set({owner_staff_id:v})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Başlık</span><input className="field" required maxLength={200} value={form.title}
   placeholder={form.kind==='risk'?'ör. Tek CMM bozulursa ölçüm yapılamaz, sevkiyat durur':'ör. 5 eksen tezgâhla yeni müşteri parçaları'} onChange={e=>set({title:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Açıklama (isteğe bağlı)</span><textarea className="field" rows={2} maxLength={4000} value={form.description} onChange={e=>set({description:e.target.value})}/></label>
  {!item&&<><Scores form={form} set={set}/><Scores form={form} set={set} prefix="residual_" optional/></>}
  {item&&<p className="text-xs text-slate-500 sm:col-span-3">Puanlar "Gözden geçir" ile değişir.</p>}
  {residualHalf(form)&&<p className="text-xs text-amber-800 sm:col-span-3">Önlem sonrası puan için olasılık ve etkinin ikisi de seçilmeli.</p>}
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||residualHalf(form)}>{busy?'Kaydediliyor…':'Kaydet'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

function Detail({id,user,onBack,onSessionExpired,onOpenCapa}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [mode,setMode]=useState(null),[capaFor,setCapaFor]=useState(null);
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {setItem((await api('/quality/risks/'+encodeURIComponent(id))).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// kayıt değişince
 // Komut kısa yanıt döner; ayrıntı yeniden okunur.
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   await api(`/quality/risks/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})});
   keys.current.reset();await load();setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}return false;}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← Risk listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const active=item.status==='active', manage=active&&can(user,'manage'), openActions=item.actions.filter(a=>a.status==='open');
 const canCapa=user.permissions.includes('quality.corrective-actions.create'), canReadCapa=user.permissions.includes('quality.corrective-actions.read');
 return <section aria-labelledby="risk-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={onBack}>← Risk listesi</button>
  <h2 id="risk-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — {item.title}</h2>
  <p className="mt-1 text-sm text-slate-500">{RISK_KINDS[item.kind]} · {RISK_CATEGORIES[item.category]} · {STATUS[item.status]} · ekleyen {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {mode==='edit'?<RiskForm item={item} onSessionExpired={onSessionExpired} onCancel={()=>setMode(null)} onDone={async()=>{setMode(null);await load();setNotice('Kayıt düzeltildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-4">
   <div className="sm:col-span-4"><dt className="text-xs text-slate-500">Açıklama</dt><dd className="whitespace-pre-line">{item.description??'—'}</dd></div>
   <div><dt className="text-xs text-slate-500">Sorumlu</dt><dd>{item.owner.name}</dd></div>
   <div><dt className="text-xs text-slate-500">İlk puan (olasılık × etki)</dt><dd>{item.initial.likelihood} × {item.initial.impact} = <Level level={item.initial.level} score={item.initial.score}/></dd></div>
   <div><dt className="text-xs text-slate-500">Önlem sonrası puan</dt><dd>{item.residual?<>{item.residual.likelihood} × {item.residual.impact} = <Level level={item.residual.level} score={item.residual.score}/></>:'—'}</dd></div>
   <div><dt className="text-xs text-slate-500">Gözden geçirme</dt><dd className={item.review.overdue?'font-semibold text-red-700':''}>
    {active?<>sonraki {day(item.review.due)}{item.review.overdue?' (gecikti)':''}</>:'—'}{item.review.last_on&&<span className="block text-xs text-slate-500">son {day(item.review.last_on)}</span>}</dd></div>
  </dl>}
  {item.closed&&<p className="mt-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">Kapandı: {item.closed.by}, {time(item.closed.at)} · {item.closed.reason}</p>}
  {manage&&!mode&&<div className="mt-4 flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>setMode('review')}>Gözden geçir</button>
   <button type="button" className={ghost} disabled={busy} onClick={()=>setMode('edit')}>Bilgileri düzelt</button></div>}
  {mode==='review'&&<ReviewForm item={item} busy={busy} onCancel={()=>setMode(null)}
   onSave={async body=>{if(await run('review',{version:item.version,...body},'Gözden geçirme kaydedildi; sonraki gözden geçirme günü yenilendi.'))setMode(null);}}/>}
  {/* Önlemler. */}
  <div className="mt-6">
   <h3 className="text-sm font-semibold">Önlemler</h3>
   {!item.actions.length&&<p className="mt-2 text-sm text-slate-400">Önlem yok.</p>}
   <ol className="mt-2 space-y-3">{item.actions.map(a=><Action key={a.id} a={a} item={item} manage={manage} busy={busy} run={run} canCapa={canCapa} canReadCapa={canReadCapa}
    onOpenCapa={onOpenCapa} onStartCapa={()=>setCapaFor(a)} onSessionExpired={onSessionExpired} setError={setError}/>)}</ol>
   {capaFor&&<div className="mt-4"><OpenCapaForm source={{field:'risk_action_id',id:capaFor.id,label:`${item.number} önlem ${capaFor.sequence}`,description:capaFor.description}}
    onSessionExpired={onSessionExpired} onCancel={()=>setCapaFor(null)} onCreated={async created=>{setCapaFor(null);await load();setNotice(`DÖF ${created.number} açıldı.`);}}/></div>}
   {manage&&<ActionForm busy={busy} onSessionExpired={onSessionExpired} setError={setError} onSave={body=>run('add-action',{version:item.version,...body},'Önlem eklendi.')}/>}
  </div>
  {/* Gözden geçirme geçmişi. */}
  {item.reviews.length>0&&<div className="mt-6"><h3 className="text-sm font-semibold">Gözden geçirme geçmişi</h3>
   <ul className="mt-2 space-y-2">{item.reviews.map(v=><li key={v.id} className="rounded-xl border border-stone-200 p-3 text-sm">
    <p className="text-xs text-slate-500">{day(v.reviewed_on)} · {v.created_by??'—'} · sonraki {day(v.next_review_due)}</p>
    <p className="mt-1">Puan <Level level={v.initial.level} score={v.initial.score}/>{v.residual&&<> → önlem sonrası <Level level={v.residual.level} score={v.residual.score}/></>}</p>
    <p className="mt-1 whitespace-pre-line">{v.note}</p></li>)}</ul></div>}
  {active&&can(user,'close')&&<div className="mt-6 rounded-xl border border-stone-200 p-4">
   <h3 className="text-sm font-semibold">Kaydı kapat</h3>
   {openActions.length?<p className="mt-2 text-xs text-slate-500">Kapatmak için açık önlemler tamamlanmalı: {openActions.map(a=>a.sequence).join(', ')}.</p>
    :<CloseForm busy={busy} onClose={reason=>run('close',{version:item.version,reason},'Kayıt kapandı.')}/>}
  </div>}
 </section>;
}

function ReviewForm({item,busy,onSave,onCancel}) {
 const [form,setForm]=useState({reviewed_on:today(),likelihood:String(item.initial.likelihood),impact:String(item.initial.impact),
  residual_likelihood:item.residual?String(item.residual.likelihood):'',residual_impact:item.residual?String(item.residual.impact):'',note:''});
 const set=patch=>setForm(f=>({...f,...patch}));
 return <form className="mt-4 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-3" onSubmit={e=>{e.preventDefault();onSave({reviewed_on:form.reviewed_on,...scoreBody(form),note:form.note.trim()});}}>
  <p className="text-sm font-semibold sm:col-span-3">Gözden geçirme</p>
  <label className="text-sm"><span className="mb-1 block font-medium">Gözden geçirme günü</span><input type="date" className="field" required max={today()} value={form.reviewed_on} onChange={e=>set({reviewed_on:e.target.value})}/></label>
  <p className="text-xs text-slate-500 sm:col-span-2 sm:self-end">Sonraki gözden geçirme günü yeni seviyeye göre bu günden itibaren hesaplanır.</p>
  <Scores form={form} set={set}/><Scores form={form} set={set} prefix="residual_" optional/>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Değerlendirme</span><textarea className="field" rows={2} required maxLength={2000} value={form.note}
   placeholder="ör. Yedek CMM anlaşması yapıldı, olasılık düştü" onChange={e=>set({note:e.target.value})}/></label>
  {residualHalf(form)&&<p className="text-xs text-amber-800 sm:col-span-3">Önlem sonrası puan için olasılık ve etkinin ikisi de seçilmeli.</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||!form.note.trim()||residualHalf(form)}>Kaydet</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

function Action({a,item,manage,busy,run,canCapa,canReadCapa,onOpenCapa,onStartCapa,onSessionExpired,setError}) {
 const [mode,setMode]=useState(null),[note,setNote]=useState('');
 const editable=manage&&a.status==='open';
 return <li className={'rounded-xl border p-4 '+(a.status==='done'?'border-teal-200 bg-teal-50/30':a.overdue?'border-red-200 bg-red-50/40':'border-stone-200')}>
  <div className="flex flex-wrap items-baseline justify-between gap-2">
   <p className="text-sm"><span className="font-semibold">{a.sequence}.</span>
    <span className="ml-2 text-xs text-slate-500">sorumlu {a.owner.name} · son tarih <span className={a.overdue?'font-semibold text-red-700':''}>{day(a.due_date)}{a.overdue?' (gecikti)':''}</span></span></p>
   <span className="text-xs text-slate-500">{a.status==='done'?`Tamamlandı: ${a.done.by??''}, ${time(a.done.at)}`:'Açık'}</span></div>
  {mode==='edit'?<ActionForm initial={a} busy={busy} onSessionExpired={onSessionExpired} setError={setError} onCancel={()=>setMode(null)}
    onSave={async body=>{const done=await run('update-action',{version:item.version,action_id:a.id,...body},'Önlem düzeltildi.');if(done)setMode(null);return done;}}/>
   :<p className="mt-2 whitespace-pre-line text-sm">{a.description}</p>}
  {a.done&&<p className="mt-2 text-xs text-teal-900">Tamamlanma: {a.done.note}</p>}
  {a.capa&&<p className="mt-2 text-sm">DÖF: {canReadCapa&&onOpenCapa?<button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>onOpenCapa(a.capa.id)}>{a.capa.number}</button>
   :<span className="font-mono">{a.capa.number}</span>} ({CAPA_STATUS[a.capa.status]})</p>}
  {editable&&mode!=='edit'&&<div className="mt-3 flex flex-wrap items-end gap-2">
   {!a.capa&&<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('edit')}>Düzelt</button>}
   {!a.capa&&canCapa&&<button type="button" className={ghost} disabled={busy} onClick={onStartCapa}>DÖF aç</button>}
   {!a.capa&&(mode==='done'
    ?<><label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">Ne yapıldı?</span><input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
     <button type="button" className={ghost} disabled={busy||!note.trim()} onClick={async()=>{if(await run('complete-action',{version:item.version,action_id:a.id,note:note.trim()},'Önlem tamamlandı.'))setMode(null);}}>Tamamlandı</button>
     <button type="button" className={ghost} onClick={()=>setMode(null)}>Vazgeç</button></>
    :<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('done')}>Tamamlandı olarak işaretle</button>)}
   {a.capa&&<span className="text-xs text-amber-800">Bu önlem DÖF kapanınca tamamlanır.</span>}
  </div>}
 </li>;
}
function ActionForm({initial=null,busy,onSave,onCancel,onSessionExpired,setError}) {
 const staff=useStaff(onSessionExpired,setError);
 const empty={description:'',owner_staff_id:'',due_date:''};
 const [form,setForm]=useState(initial?{description:initial.description,owner_staff_id:initial.owner.staff_id,due_date:initial.due_date}:empty);
 return <form className="mt-3 grid gap-2 rounded-xl border border-stone-200 p-3 sm:grid-cols-3" onSubmit={async e=>{e.preventDefault();
   if(await onSave({...form,description:form.description.trim()})&&!initial)setForm(empty);}}>
  {!initial&&<p className="text-sm font-semibold sm:col-span-3">Önlem ekle</p>}
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Önlem</span><textarea className="field" rows={2} required maxLength={2000} value={form.description}
   placeholder="ör. Yedek CMM için yakındaki laboratuvarla anlaşma yapılsın" onChange={e=>setForm({...form,description:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><StaffSelect staff={staff} value={form.owner_staff_id} current={initial?.owner} onChange={v=>setForm({...form,owner_staff_id:v})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Son tarih</span><input type="date" className="field" required value={form.due_date} onChange={e=>setForm({...form,due_date:e.target.value})}/></label>
  <div className="flex items-end gap-2"><button className={ghost} disabled={busy||!form.description.trim()||!form.owner_staff_id||!form.due_date}>{initial?'Kaydet':'Önlem ekle'}</button>
   {onCancel&&<button type="button" className={ghost} onClick={onCancel}>Vazgeç</button>}</div>
 </form>;
}
function CloseForm({busy,onClose}) {
 const [reason,setReason]=useState('');
 return <><label className="mt-2 block text-sm"><span className="mb-1 block font-medium">Kapanış gerekçesi</span>
  <input className="field" maxLength={1000} value={reason} disabled={busy} placeholder="ör. İkinci tedarikçi onaylandı, risk kalmadı" onChange={e=>setReason(e.target.value)}/></label>
  <button type="button" className={button+' mt-2'} disabled={busy||!reason.trim()} onClick={()=>onClose(reason.trim())}>Kaydı kapat</button></>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Risk ve fırsatlar" ekranı (K-124). Üstte özet kutuları (yüksek / orta / düşük risk, fırsat, geciken gözden geçirme
 * ve önlem; tıklayınca süzer), liste (geçerli puana göre), yeni kayıt (tür, kaynak, sorumlu, olasılık × etki, isteğe bağlı önlem sonrası puan), bilgi düzeltme,
 * gözden geçirme (puanlar + değerlendirme; sonraki gün backend'de hesaplanır), önlemler (sorumlu personel, son tarih; düzeltme, notla tamamlama, DÖF açma),
 * gözden geçirme geçmişi ve kapanış. Komutlar kısa yanıt döner, ekran ayrıntıyı yeniden okur. Düğmeler izne göre görünür; asıl denetim backend'de.
 */
