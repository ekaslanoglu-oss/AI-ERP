import {allChoices} from '../../../lib/page-data.js';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Değerlendirme ve tedarikçi istekleri.
import { listEvaluations,getEvaluation,evaluationMetrics,createEvaluation,evaluationAction,listSuppliers } from '../api.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const thisYear=Number(new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}).slice(0,4));
const GRADE={A:['A','bg-emerald-400/15 text-emerald-300'],B:['B','bg-amber-400/15 text-amber-300'],C:['C','bg-red-400/15 text-red-300']};
const STATUS={draft:'Taslak',completed:'Tamamlandı'};
const SCORES=[[1,'1 — Çok zayıf'],[2,'2 — Zayıf'],[3,'3 — Orta'],[4,'4 — İyi'],[5,'5 — Çok iyi']];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const pct=value=>value===null||value===undefined?'Ölçülemedi':'%'+Number(value).toLocaleString('tr-TR',{maximumFractionDigits:2});
const text=value=>value.trim()||null;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const GradeBadge=({grade})=>{const [label,tone]=GRADE[grade]??GRADE.C;
 return <span className={'inline-block rounded-full px-2.5 py-1 text-xs font-bold '+tone}>{label}</span>;};
// Otomatik ölçütler (zamanında teslim, kalite) — form önizlemesi ve ayrıntıda ortak.
function Metrics({m}) {
 return <dl className="grid gap-4 text-sm sm:grid-cols-3">
  <div><dt className="text-xs text-slate-500">Zamanında teslim (ağırlık 30)</dt><dd className="mt-0.5 text-lg font-semibold">{pct(m.delivery.rate)}</dd>
   <dd className="text-xs text-slate-500">{m.delivery.deliveries?`${m.delivery.on_time} / ${m.delivery.deliveries} kabul zamanında, ${m.delivery.late} geç`:'Beklenen tarihi bilinen kabul yok'}</dd></div>
  <div><dt className="text-xs text-slate-500">Kalite kabul oranı (ağırlık 40)</dt><dd className="mt-0.5 text-lg font-semibold">{pct(m.quality.rate)}</dd>
   <dd className="text-xs text-slate-500">{m.quality.rate!==null?`${m.quality.accepted_quantity} kabul / ${m.quality.decided_quantity} karar (${m.quality.rejected_quantity} ret)`:'Kalite kararı verilmiş kabul yok'}</dd></div>
  <div><dt className="text-xs text-slate-500">Kabuller</dt><dd className="mt-0.5">{m.receipts.material} malzeme · {m.receipts.external} dış proses</dd>
   {m.receipts.pending_quality>0&&<dd className="text-xs text-amber-300">{m.receipts.pending_quality} kabul GKK kararı bekliyor (sayılmadı)</dd>}</div>
 </dl>;
}
// Tedarikçi değerlendirme (Satın alma): yıllık; otomatik ölçütler + elle fiyat ve iletişim puanı. Puan yalnız kayıttır, onay durumunu değiştirmez.
export default function SupplierEvaluationsPage({user,onSessionExpired}) {
 const canRecord=user.permissions.includes('purchasing.evaluations.record');
 const [filters,setFilters]=useState({year:String(thisYear),status:'',grade:''}),[page,setPage]=useState(null),[item,setItem]=useState(null),[creating,setCreating]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await listEvaluations({...current,offset,limit:100});if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;fail(e);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 const open=id=>getEvaluation(id).then(d=>{setItem(d.item);setCreating(false);setError('');}).catch(fail);
 async function run(work,message,{openId}={}) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);await load();const id=openId??data?.id;if(id)await open(id);return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 return <section aria-labelledby="evaluations-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="evaluations-title" className="font-semibold">Tedarikçi değerlendirme</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Yıllık değerlendirme. Zamanında teslim ve kalite kabul oranı mal kabul ve dış proses dönüşlerinden hesaplanır;
     fiyat ve iletişim / doküman uygunluğu 1–5 arası puanlanır. Puan 0–100 (A ≥ 80, B ≥ 60, C &lt; 60) yalnız kayıttır; onay durumunu değiştirmez.</p></div>
   {!item&&!creating&&canRecord&&<button type="button" className={button} onClick={()=>{setCreating(true);setNotice('');}}>+ Yeni değerlendirme</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {creating?<CreateEvaluation busy={busy} keys={keys} run={run} fail={fail} onOpen={id=>open(id)} onCancel={()=>setCreating(false)}/>
  :item?<EvaluationDetail item={item} busy={busy} keys={keys} run={run} canRecord={canRecord} onBack={()=>{setItem(null);setNotice('');}}/>:<>
   <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
    <Field label="Yıl"><input className="field" inputMode="numeric" maxLength={4} value={filters.year} disabled={busy} onChange={e=>setFilters({...filters,year:e.target.value})}/></Field>
    <Field label="Durum"><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
     <option value="">Tümü</option><option value="draft">Taslak</option><option value="completed">Tamamlandı</option></select></Field>
    <Field label="Sınıf"><select className="field" value={filters.grade} disabled={busy} onChange={e=>setFilters({...filters,grade:e.target.value})}>
     <option value="">Tümü</option><option value="A">A</option><option value="B">B</option><option value="C">C</option></select></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
   </form>
   {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan değerlendirme yok.</p>}
   {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Tedarikçi</th><th className="py-2 pr-3">Yıl</th>
     <th className="py-2 pr-3">Teslim</th><th className="py-2 pr-3">Kalite</th><th className="py-2 pr-3">Fiyat</th><th className="py-2 pr-3">İletişim</th><th className="py-2 pr-3">Puan</th><th className="py-2">Durum</th></tr></thead>
    <tbody>{page.items.map(e=><tr key={e.id} className="border-b border-stone-100">
     <td className="py-2.5 pr-3"><button type="button" className="text-left font-semibold text-teal-800 underline underline-offset-4" onClick={()=>open(e.id)}>
      <span className="font-mono">{e.supplier.code}</span> · {e.supplier.legal_name}</button></td>
     <td className="py-2.5 pr-3">{e.year}</td><td className="py-2.5 pr-3">{pct(e.criteria.delivery.rate)}</td><td className="py-2.5 pr-3">{pct(e.criteria.quality.rate)}</td>
     <td className="py-2.5 pr-3">{e.price_score} / 5</td><td className="py-2.5 pr-3">{e.communication_score} / 5</td>
     <td className="py-2.5 pr-3"><span className="mr-2 font-semibold">{e.score}</span><GradeBadge grade={e.grade}/></td><td className="py-2.5">{STATUS[e.status]}</td></tr>)}</tbody></table></div>}
   {page&&(page.offset>0||page.total>page.limit)&&<div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
    {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button type="button" className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(0,page.offset-page.limit))}>Önceki</button>
    <span>{page.items.length?page.offset+1:0}–{page.items.length?page.offset+page.items.length:0} / {page.total}</span>
    <button type="button" className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button>
   </div>}
  </>}
 </section>;
}
// Yeni değerlendirme: tedarikçi + yıl seçilince otomatik ölçütler gösterilir; elle puanlar girilir.
function CreateEvaluation({busy,keys,run,fail,onOpen,onCancel}) {
 const [suppliers,setSuppliers]=useState(null),[metrics,setMetrics]=useState(null);
 const [form,setForm]=useState({supplier_id:'',year:String(thisYear),price_score:'3',communication_score:'3',notes:''});
 const set=(key,value)=>setForm(current=>({...current,[key]:value}));
 useEffect(()=>{allChoices(listSuppliers,{active:'all'}).then(d=>setSuppliers(d.items)).catch(fail);},[]);// tedarikçi listesi bir kez
 useEffect(()=>{setMetrics(null);if(!form.supplier_id||!/^\d{4}$/.test(form.year))return;
  evaluationMetrics(form.supplier_id,form.year).then(setMetrics).catch(fail);},[form.supplier_id,form.year]);// seçim değişince ölçütler
 function submit(e) {
  e.preventDefault();
  const body={supplier_id:form.supplier_id,year:Number(form.year),price_score:Number(form.price_score),communication_score:Number(form.communication_score),notes:text(form.notes)};
  run(()=>createEvaluation(body,keys.current.keyFor({create:body})),'Değerlendirme kaydedildi (taslak). Tamamlayana kadar ölçütler her güncellemede yeniden hesaplanır.');
 }
 return <form onSubmit={submit} className="mt-6 space-y-5">
  <h3 className="text-lg font-semibold">Yeni değerlendirme</h3>
  <div className="grid gap-4 sm:grid-cols-4">
   <Field label="Tedarikçi" className="sm:col-span-3"><select className="field" required value={form.supplier_id} onChange={e=>set('supplier_id',e.target.value)}>
    <option value="">Seçin</option>{(suppliers??[]).map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}{s.active?'':' (pasif)'}</option>)}</select></Field>
   <Field label="Yıl"><input className="field" required inputMode="numeric" maxLength={4} value={form.year} onChange={e=>set('year',e.target.value)}/></Field>
  </div>
  {metrics&&<div className="rounded-2xl border border-stone-200 p-4"><p className="mb-3 text-sm font-medium">{metrics.year} yılı otomatik ölçütleri</p><Metrics m={metrics}/>
   {metrics.evaluation_id&&<p className="mt-3 text-sm text-amber-300">Bu yıl için değerlendirme zaten var. <button type="button" className="underline" onClick={()=>onOpen(metrics.evaluation_id)}>Aç</button></p>}</div>}
  <div className="grid gap-4 sm:grid-cols-2">
   <Field label="Fiyat (ağırlık 15)"><select className="field" value={form.price_score} onChange={e=>set('price_score',e.target.value)}>{SCORES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   <Field label="İletişim / doküman uygunluğu (ağırlık 15)"><select className="field" value={form.communication_score} onChange={e=>set('communication_score',e.target.value)}>{SCORES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
  </div>
  <Field label="Not"><textarea className="field" rows={3} maxLength={2000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
  <div className="flex gap-2"><button className={button} disabled={busy||Boolean(metrics?.evaluation_id)}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Ayrıntı: ölçütler, elle puanlar, puan; taslakta güncelleme ve tamamlama.
function EvaluationDetail({item,busy,keys,run,canRecord,onBack}) {
 const e=item, [edit,setEdit]=useState(null), draft=e.status==='draft';
 const act=(action,body,message)=>run(()=>evaluationAction(e.id,action,body,keys.current.keyFor({id:e.id,action,body})),message,{openId:e.id}).then(done=>{if(done)setEdit(null);});
 return <div className="mt-6 space-y-6">
  <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Değerlendirmeler</button>
   <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{e.supplier.code}</span><span>{e.supplier.legal_name}</span><span>· {e.year}</span>
    <span className="text-2xl">{e.score}</span><GradeBadge grade={e.grade}/><span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs">{STATUS[e.status]}</span></h3>
   <p className="mt-1 text-xs text-slate-500">{draft?`Son hesap: ${time(e.updated_at)} (${e.updated_by??'—'}). Taslak her kaydedilişte ölçütler yeniden hesaplanır.`
    :`Tamamlayan: ${e.completed_by} · ${time(e.completed_at)}. Ölçütler bu andaki hâliyle dondu.`}</p></div>
  <div className="rounded-2xl border border-stone-200 p-4"><Metrics m={e.criteria}/>
   {Object.keys(e.criteria.applied_weights).length<4&&<p className="mt-3 text-xs text-slate-500">Ölçülemeyen ölçütün ağırlığı diğerlerine oranla dağıtıldı.</p>}</div>
  {edit?<div className="space-y-4 rounded-2xl border-2 border-teal-700 p-4">
    <div className="grid gap-4 sm:grid-cols-2">
     <Field label="Fiyat"><select className="field" value={edit.price_score} onChange={x=>setEdit({...edit,price_score:x.target.value})}>{SCORES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
     <Field label="İletişim / doküman uygunluğu"><select className="field" value={edit.communication_score} onChange={x=>setEdit({...edit,communication_score:x.target.value})}>{SCORES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
    </div>
    <Field label="Not"><textarea className="field" rows={3} maxLength={2000} value={edit.notes} onChange={x=>setEdit({...edit,notes:x.target.value})}/></Field>
    <div className="flex gap-2"><button type="button" className={button} disabled={busy} onClick={()=>act('update',{version:e.version,price_score:Number(edit.price_score),
     communication_score:Number(edit.communication_score),notes:text(edit.notes)},'Değerlendirme güncellendi; ölçütler yeniden hesaplandı.')}>Kaydet</button>
     <button type="button" className={ghost} onClick={()=>setEdit(null)}>Vazgeç</button></div></div>
  :<dl className="grid gap-4 text-sm sm:grid-cols-3">
    <div><dt className="text-xs text-slate-500">Fiyat</dt><dd className="mt-0.5">{e.price_score} / 5</dd></div>
    <div><dt className="text-xs text-slate-500">İletişim / doküman</dt><dd className="mt-0.5">{e.communication_score} / 5</dd></div>
    <div><dt className="text-xs text-slate-500">Not</dt><dd className="mt-0.5 whitespace-pre-line">{e.notes||'—'}</dd></div></dl>}
  {draft&&canRecord&&!edit&&<div className="flex flex-wrap gap-2">
   <button type="button" className={ghost} disabled={busy} onClick={()=>setEdit({price_score:String(e.price_score),communication_score:String(e.communication_score),notes:e.notes??''})}>Düzenle / yeniden hesapla</button>
   <button type="button" className={button} disabled={busy} onClick={()=>{if(window.confirm('Değerlendirme tamamlansın mı? Tamamlanan değerlendirme değiştirilemez.'))
    act('complete',{version:e.version},'Değerlendirme tamamlandı.');}}>Tamamla</button></div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — "Tedarikçi değerlendirme" ekranı (Adım 22, K-100). Liste (yıl, durum, sınıf), yeni değerlendirme
 * (tedarikçi + yıl seçilince otomatik ölçütler GET /purchasing/evaluations/metrics'ten), ayrıntı, taslak güncelleme ve tamamlama.
 * Puan ve sınıf backend'de hesaplanır; ekran yalnız gösterir. Düğmeler izne göre görünür (purchasing.evaluations.record); asıl yetki backend'dedir.
 */
