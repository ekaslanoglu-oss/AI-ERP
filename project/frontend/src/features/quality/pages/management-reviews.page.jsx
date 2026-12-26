import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Kalite hedefi yazımı ("en az %95").
import { amountText,targetText } from './objectives.page.jsx';
// Karardan DÖF açma formu ve DÖF durum adları.
import { OpenCapaForm,CAPA_STATUS } from './corrective-actions.page.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const danger='rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50 disabled:opacity-50';
export const REVIEW_STATUS={planned:'Planlandı',held:'Yapıldı',closed:'Kapandı',cancelled:'İptal'};
const FILTERS={active:'Planlanan ve yapılan',planned:'Planlandı',held:'Yapıldı',closed:'Kapandı',cancelled:'İptal',all:'Tümü'};
export const ACTION_KINDS={improvement:'İyileştirme',change:'Sistemde değişiklik',resource:'Kaynak ihtiyacı',other:'Diğer'};
const NC_SOURCES={first_piece:'İlk parça kontrolü',production:'Üretim',inspection:'Kontrol',incoming:'Giriş kontrolü (GKK)',customer_return:'Müşteri iadesi',quality_hold:'Kalite blokajı',customer_inspection:'Müşteri muayenesi'};
const DISPOSITIONS={scrap:'Hurda',rework:'Yeniden işlem',use_as_is:'Olduğu gibi kullan',return:'İade'};
const AUDIT_TYPES={internal:'İç',customer:'Müşteri',certification:'Belgelendirme'};
const FINDING_KINDS={major:'majör',minor:'minör',observation:'gözlem',improvement:'iyileştirme'};
// AS9100 9.3.2 girdileri: başlık ve yanında gösterilen sistem rakamları (backend COMMENT_KEYS ile aynı sıra).
const SECTIONS=[['previous_actions','Önceki YGG kararlarının durumu'],['context_changes','İç ve dış konulardaki değişiklikler'],
 ['customer_satisfaction','Müşteri memnuniyeti ve geri bildirimi'],['quality_objectives','Kalite hedeflerine ulaşma'],['process_performance','Proses performansı ve ürün uygunluğu'],
 ['nonconformities','Uygunsuzluklar ve düzeltici faaliyetler (DÖF)'],['monitoring','İzleme ve ölçme sonuçları'],['audits','Denetim sonuçları'],['suppliers','Dış tedarikçi performansı'],
 ['delivery','Zamanında teslim'],['resources','Kaynakların yeterliliği'],['risks','Risk ve fırsatlar için alınan önlemlerin etkinliği'],['improvement','İyileştirme fırsatları']];
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
const can=(user,code)=>user.permissions.includes('quality.management-reviews.'+code);
const counts=(map,labels)=>{const e=Object.entries(map??{});return e.length?e.map(([k,v])=>`${labels[k]??k} ${v}`).join(' · '):'—';};

// Kalite → Yönetim gözden geçirmesi (K-123): plan → yapıldı (rakamlar dondurulur, yorumlar, kararlar) → kapandı. onOpenCapa(id): DÖF ekranında o DÖF'ü açar.
export default function ManagementReviewsPage({user,onSessionExpired,onOpenCapa}) {
 const [filters,setFilters]=useState({q:'',status:'active'}),[page,setPage]=useState(null),[overdue,setOverdue]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [open,setOpen]=useState(null),[creating,setCreating]=useState(false);
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {
   const [response,late]=await Promise.all([api('/quality/management-reviews'+query({...current,offset})),api('/quality/management-reviews/actions?status=overdue&limit=100')]);
   if(ticket!==pageTicket.current)return;setPage({...response,applied:current});setOverdue(late);
  } catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{if(!open&&!creating)load();},[open,creating]);// liste görünürken yükle
 if(open) return <Detail id={open} user={user} onSessionExpired={onSessionExpired} onOpenCapa={onOpenCapa} onBack={()=>setOpen(null)}/>;
 if(creating) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setCreating(false)}>← YGG listesi</button>
  <h2 className="mt-4 font-semibold">Yeni yönetim gözden geçirmesi</h2>
  <PlanForm onSessionExpired={onSessionExpired} onDone={item=>{setCreating(false);setOpen(item.id);}} onCancel={()=>setCreating(false)}/></section>;
 return <section aria-labelledby="reviews-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="reviews-title" className="font-semibold">Yönetim gözden geçirmesi (YGG)</h2>
    <p className="mt-2 text-sm text-slate-500">Yönetim bir dönemi değerlendirir (AS9100 9.3). Planlanır; dönemin rakamları (uygunsuzluk, DÖF, denetim, teslim, iade, tedarikçi puanı,
     önceki kararlar) sistemden gelir, her başlığa yorum yazılır. Toplantı "yapıldı" kaydedilince rakamlar dondurulur ve kararlar (sorumlu + son tarih) girilir.
     Karardan DÖF açılabilir. Bütün kararlar tamamlanınca YGG kapatılır.</p></div>
   {can(user,'create')&&<button type="button" className={button} onClick={()=>setCreating(true)}>Yeni YGG</button>}
  </div>
  {overdue?.items.length>0&&<div role="status" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
   <p className="font-semibold">Süresi geçen YGG kararları ({overdue.total})</p>
   <ul className="mt-2 space-y-1">{overdue.items.map(a=><li key={a.id}><button type="button" className="font-mono underline underline-offset-4" onClick={()=>setOpen(a.review.id)}>{a.review.number}</button>
    {' '}karar {a.sequence}: {a.description} — {a.owner.name}, son tarih {day(a.due_date)}</li>)}</ul></div>}
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (numara, gündem, özet)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan YGG yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Numara</th><th className="py-2 pr-3">Değerlendirilen dönem</th>
    <th className="py-2 pr-3">Plan / yapıldı</th><th className="py-2 pr-3">Kararlar</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{page.items.map(r=><tr key={r.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(r.id)}>{r.number}</button></td>
    <td className="py-2 pr-3">{day(r.period.from)} – {day(r.period.to)}{r.agenda&&<span className="block max-w-72 truncate text-xs text-slate-500">{r.agenda}</span>}</td>
    <td className={'py-2 pr-3 '+(r.overdue?'font-semibold text-red-700':'')}>{day(r.planned_on)}{r.overdue&&<span className="block text-xs">gecikti</span>}
     {r.held&&<span className="block text-xs text-slate-500">yapıldı {day(r.held.on)}</span>}</td>
    <td className="py-2 pr-3">{r.actions_summary.total?<>{r.actions_summary.total} karar{r.actions_summary.open?<span className="block text-xs text-amber-800">{r.actions_summary.open} açık</span>:null}
     {r.actions_summary.overdue?<span className="block text-xs font-semibold text-red-700">{r.actions_summary.overdue} gecikmiş</span>:null}</>:'—'}</td>
    <td className="py-2">{REVIEW_STATUS[r.status]}</td></tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
   <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Etkin personel (katılımcı / sorumlu seçimi).
function useStaff(onSessionExpired,setError) {
 const [staff,setStaff]=useState([]);
 useEffect(()=>{api('/quality/management-reviews/staff').then(r=>setStaff(r.items)).catch(e=>{if(e.status===401)onSessionExpired();else setError(e.message);});},[]);// personel seçenekleri
 return staff;
}
// Katılımcı kutuları. extra: listede olmayan (pasife alınmış) ama kayıtlı kişiler.
function Participants({staff,chosen,extra=[],onChange}) {
 const list=[...extra.filter(p=>!staff.some(s=>s.id===p.staff_id)).map(p=>({id:p.staff_id,full_name:p.name,job_title:p.job_title})),...staff];
 const toggle=id=>onChange(chosen.includes(id)?chosen.filter(x=>x!==id):[...chosen,id]);
 return <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-stone-200 p-2 sm:grid-cols-2">
  {list.map(s=><label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={chosen.includes(s.id)} onChange={()=>toggle(s.id)}/>
   {s.full_name}{s.job_title&&<span className="text-xs text-slate-500">· {s.job_title}</span>}</label>)}
  {!list.length&&<p className="text-xs text-slate-500">Etkin personel yok.</p>}</div>;
}

// Plan formu: yeni YGG (item yok) ya da planlı YGG'nin düzeltmesi (item var).
function PlanForm({item=null,onDone,onCancel,onSessionExpired}) {
 const year=String(new Date().getFullYear()-1);
 const [form,setForm]=useState(()=>({period_from:item?.period.from??year+'-01-01',period_to:item?.period.to??year+'-12-31',planned_on:item?.planned_on??'',agenda:item?.agenda??'',
  participant_staff_ids:item?.participants.map(p=>p.staff_id)??[]}));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const staff=useStaff(onSessionExpired,setError);
 const keys=useRef(commandKeys());
 const set=patch=>setForm(f=>({...f,...patch}));
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const body={...form,agenda:form.agenda.trim()||null};
  const path=item?`/quality/management-reviews/${encodeURIComponent(item.id)}/actions/update`:'/quality/management-reviews', payload=item?{version:item.version,...body}:body;
  try {const next=(await api(path,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor(payload)})).item;keys.current.reset();onDone(next);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-3">
  <label className="text-sm"><span className="mb-1 block font-medium">Dönem başlangıcı</span><input type="date" className="field" required value={form.period_from} onChange={e=>set({period_from:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Dönem bitişi</span><input type="date" className="field" required value={form.period_to} onChange={e=>set({period_to:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Toplantı tarihi (plan)</span><input type="date" className="field" required value={form.planned_on} onChange={e=>set({planned_on:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Gündem (isteğe bağlı)</span>
   <textarea className="field" rows={2} maxLength={2000} value={form.agenda} placeholder="ör. 2026 yılı kalite sistemi değerlendirmesi" onChange={e=>set({agenda:e.target.value})}/></label>
  <fieldset className="text-sm sm:col-span-3"><legend className="mb-1 font-medium">Katılımcılar (personel)</legend>
   <Participants staff={staff} chosen={form.participant_staff_ids} extra={item?.participants??[]} onChange={ids=>set({participant_staff_ids:ids})}/></fieldset>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-3">{error}</p>}
  <div className="flex gap-2 sm:col-span-3"><button className={button} disabled={busy||!form.participant_staff_ids.length}>{busy?'Kaydediliyor…':item?'Kaydet':'Planla'}</button>
   <button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

// Başlığın sistem rakamları (yoksa null).
function Figures({k,f}) {
 const line=(label,value)=><p><span className="text-slate-500">{label}:</span> {value}</p>;
 if(k==='previous_actions') return <>{line('Önceki kararlar',`${f.previous_actions.open} açık (${f.previous_actions.overdue} gecikmiş) · ${f.previous_actions.done} tamamlandı`)}
  {f.previous_actions.items.length>0&&<ul className="mt-1 list-disc pl-5">{f.previous_actions.items.map(a=><li key={a.review_number+'-'+a.sequence} className={a.overdue?'text-red-700':''}>
   {a.review_number} karar {a.sequence}: {a.description} — {a.owner}, {day(a.due_date)}{a.overdue?' (gecikti)':''}</li>)}</ul>}</>;
 if(k==='customer_satisfaction') return <>{f.complaints&&line('Müşteri şikâyeti',`${f.complaints.total} şikâyet · haklı ${f.complaints.justified} · haklı değil ${f.complaints.unjustified} · geç cevaplanan ${f.complaints.answered_late} (şu an açık ${f.complaints.open_now}, cevabı geciken ${f.complaints.late_now})`)}
  {line('Müşteri iadesi',`${f.returns.count} kayıt, ${qty(f.returns.quantity)} adet`)}
  {line('Müşteri / denetçi muayenesi',`${f.customer_inspections.inspected} sevkiyat · kabul ${f.customer_inspections.accepted} · ret ${f.customer_inspections.rejected} · reddedilen ${qty(f.customer_inspections.rejected_quantity)} adet`)}</>;
 if(k==='nonconformities') return <>{line('Uygunsuzluk raporu',`${f.nonconformities.total} rapor, ${qty(f.nonconformities.quantity)} adet (şu an açık ${f.nonconformities.open_now})`)}
  {line('Kaynak',counts(f.nonconformities.by_source,NC_SOURCES))}{line('Karar',counts(f.nonconformities.by_disposition,DISPOSITIONS))}
  {line('DÖF',`dönemde açılan ${f.corrective_actions.opened} · kapanan ${f.corrective_actions.closed} · şu an açık ${f.corrective_actions.open_now} (gecikmiş ${f.corrective_actions.overdue_now})`)}</>;
 if(k==='audits') return <>{line('Yapılan denetim',`${f.audits.performed} (${counts(f.audits.by_type,AUDIT_TYPES)})`)}
  {line('Bulgular',counts(f.audits.findings,FINDING_KINDS))}{line('Şu an açık bulgu',f.audits.open_findings_now)}
  {f.documents&&line('Dokümanlar',`geçerli ${f.documents.active} · onay bekleyen ${f.documents.pending} · gözden geçirmesi geciken ${f.documents.review_overdue}`)}</>;
 if(k==='suppliers') return line('Tamamlanan değerlendirme',f.suppliers.evaluated?`${f.suppliers.evaluated} tedarikçi · ortalama ${f.suppliers.average_score} puan · A ${f.suppliers.grades.A} · B ${f.suppliers.grades.B} · C ${f.suppliers.grades.C}`:'yok');
 if(k==='quality_objectives') return f.objectives?.total?<>{line('Hedefler',`${f.objectives.total} hedef · tutan ${f.objectives.met} · tutmayan ${f.objectives.missed}${f.objectives.no_data?` · sonucu yok ${f.objectives.no_data}`:''}${f.objectives.explanation_waiting?` · açıklama bekleyen ${f.objectives.explanation_waiting}`:''}`)}
  <ul className="mt-1 list-disc pl-5">{f.objectives.items.map(o=><li key={o.number} className={o.outcome==='missed'?'text-red-700':''}>{o.title} ({o.year}): hedef {targetText(o)}, sonuç {amountText(o.value,o.unit)}</li>)}</ul></>:null;
 if(k==='risks') return f.risks?<>{line('Etkin risk',`${f.risks.active-f.risks.opportunities} (yüksek ${f.risks.high} · orta ${f.risks.medium} · düşük ${f.risks.low}) · fırsat ${f.risks.opportunities}`)}
  {line('Gecikme',`gözden geçirmesi geciken ${f.risks.review_overdue} · açık önlem ${f.risks.actions_open} (gecikmiş ${f.risks.actions_overdue})`)}</>:null;
 if(k==='delivery') return <>{line('Sevk edilen',`${f.delivery.shipped} sevkiyat · zamanında ${f.delivery.on_time} · geç ${f.delivery.late}${f.delivery.no_due_date?` · termini yok ${f.delivery.no_due_date}`:''}`)}
  {line('Zamanında teslim oranı',f.delivery.on_time_rate===null?'—':'%'+Number(f.delivery.on_time_rate).toLocaleString('tr-TR'))}</>;
 return null;
}

// Bir YGG: plan, katılımcılar, rakamlar + yorumlar, yapıldı kaydı, kararlar (DÖF bağlantısı), kapanış / iptal.
function Detail({id,user,onBack,onSessionExpired,onOpenCapa}) {
 const [item,setItem]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState(false),[capaFor,setCapaFor]=useState(null),[comments,setComments]=useState({});
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {const next=(await api('/quality/management-reviews/'+encodeURIComponent(id))).item;setItem(next);setComments(next.comments);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[id]);// YGG değişince
 // Komut kısa yanıt döner; ayrıntı yeniden okunur.
 async function run(name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   await api(`/quality/management-reviews/${encodeURIComponent(id)}/actions/${name}`,{method:'POST',body,idempotencyKey:keys.current.keyFor({id,name,body})});
   keys.current.reset();await load();setNotice(message);return true;
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.status===409)await load();}return false;}
  finally{setBusy(false);}
 }
 if(!item) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← YGG listesi</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const planned=item.status==='planned', held=item.status==='held', openActions=item.actions.filter(a=>a.status==='open');
 const canComment=(planned||held)&&can(user,'record');
 const dirty=SECTIONS.some(([k])=>(comments[k]??'')!==(item.comments[k]??''));
 const canCapa=user.permissions.includes('quality.corrective-actions.create'), canReadCapa=user.permissions.includes('quality.corrective-actions.read');
 const back=()=>{if(dirty&&!window.confirm('Kaydedilmemiş yorumlar var. Çıkılsın mı?'))return;onBack();};
 return <section aria-labelledby="review-detail-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={back}>← YGG listesi</button>
  <h2 id="review-detail-title" className="mt-4 font-semibold"><span className="font-mono">{item.number}</span> — Yönetim gözden geçirmesi</h2>
  <p className="mt-1 text-sm text-slate-500">{REVIEW_STATUS[item.status]} · dönem {day(item.period.from)} – {day(item.period.to)} · plan {day(item.planned_on)}{item.overdue?' (gecikti)':''}
   · planlayan {item.created_by??'—'}, {time(item.created_at)}</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {editing?<PlanForm item={item} onSessionExpired={onSessionExpired} onCancel={()=>setEditing(false)} onDone={async()=>{setEditing(false);await load();setNotice('Plan kaydedildi.');}}/>
  :<dl className="mt-4 grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm sm:grid-cols-3">
   <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Gündem</dt><dd className="whitespace-pre-line">{item.agenda??'—'}</dd></div>
   <div><dt className="text-xs text-slate-500">Katılımcılar</dt><dd>{item.participants.map(p=>p.name).join(', ')||'—'}</dd></div>
   {item.held&&<div className="sm:col-span-3"><dt className="text-xs text-slate-500">Yapıldı: {day(item.held.on)} (kaydeden {item.held.by}, {time(item.held.at)})</dt>
    <dd className="whitespace-pre-line">{item.held.summary??'—'}</dd></div>}
  </dl>}
  {item.closed&&<p className="mt-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">Kapandı: {item.closed.by}, {time(item.closed.at)}{item.closed.note?' · '+item.closed.note:''}</p>}
  {item.cancelled&&<p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-slate-700">İptal edildi: {item.cancelled.by}, {time(item.cancelled.at)} · {item.cancelled.reason}</p>}
  {planned&&!editing&&can(user,'create')&&<div className="mt-4"><button type="button" className={ghost} disabled={busy} onClick={()=>setEditing(true)}>Planı düzelt</button></div>}
  {/* Rakamlar ve yorumlar. */}
  {item.status!=='cancelled'&&item.figures&&<div className="mt-6">
   <h3 className="text-sm font-semibold">Değerlendirme başlıkları</h3>
   <p className="mt-1 text-xs text-slate-500">{item.figures_live?`Rakamlar şu anki hâli (${time(item.figures.computed_at)}); toplantı "yapıldı" kaydedilince dondurulur.`
    :`Rakamlar toplantı kaydındaki hâli (${time(item.figures.computed_at)}).`}</p>
   <ol className="mt-3 space-y-3">{SECTIONS.map(([k,label],i)=><li key={k} className="rounded-xl border border-stone-200 p-4 text-sm">
    <p className="font-medium">{i+1}. {label}</p>
    <div className="mt-1 space-y-0.5 text-sm"><Figures k={k} f={item.figures}/></div>
    {canComment?<textarea className="field mt-2" rows={2} maxLength={4000} value={comments[k]??''} placeholder="Yorum / değerlendirme" disabled={busy}
     onChange={e=>setComments({...comments,[k]:e.target.value})}/>
     :<p className="mt-2 whitespace-pre-line text-slate-700">{item.comments[k]??<span className="text-slate-400">Yorum yok.</span>}</p>}
   </li>)}</ol>
   {canComment&&<div className="mt-3 flex items-center gap-3"><button type="button" className={button} disabled={busy||!dirty}
     onClick={()=>run('save-comments',{version:item.version,comments:Object.fromEntries(Object.entries(comments).filter(([,v])=>v.trim()))},'Yorumlar kaydedildi.')}>Yorumları kaydet</button>
    {dirty&&<span className="text-xs text-amber-800">Kaydedilmemiş değişiklik var.</span>}</div>}
  </div>}
  {planned&&can(user,'record')&&!editing&&<HoldForm item={item} busy={busy} onSessionExpired={onSessionExpired} setError={setError} disabled={dirty}
   onHold={body=>run('hold',{version:item.version,...body},'YGG yapıldı olarak kaydedildi; rakamlar donduruldu. Kararları girebilirsiniz.')}/>}
  {planned&&can(user,'create')&&!editing&&<CancelForm busy={busy} onCancel={reason=>run('cancel',{version:item.version,reason},'YGG iptal edildi.')}/>}
  {/* Kararlar. */}
  {!planned&&item.status!=='cancelled'&&<div className="mt-6">
   <h3 className="text-sm font-semibold">Kararlar</h3>
   {!item.actions.length&&<p className="mt-2 text-sm text-slate-400">Karar yok.</p>}
   <ol className="mt-2 space-y-3">{item.actions.map(a=><Action key={a.id} a={a} item={item} user={user} busy={busy} run={run} canCapa={canCapa} canReadCapa={canReadCapa}
    onOpenCapa={onOpenCapa} onStartCapa={()=>setCapaFor(a)} onSessionExpired={onSessionExpired} setError={setError}/>)}</ol>
   {capaFor&&<div className="mt-4"><OpenCapaForm source={{field:'management_review_action_id',id:capaFor.id,label:`${item.number} karar ${capaFor.sequence}`,description:capaFor.description}}
    onSessionExpired={onSessionExpired} onCancel={()=>setCapaFor(null)} onCreated={async created=>{setCapaFor(null);await load();setNotice(`DÖF ${created.number} açıldı.`);}}/></div>}
   {held&&can(user,'record')&&<ActionForm busy={busy} onSessionExpired={onSessionExpired} setError={setError} onSave={body=>run('add-action',{version:item.version,...body},'Karar eklendi.')}/>}
  </div>}
  {held&&can(user,'close')&&<div className="mt-6 rounded-xl border border-stone-200 p-4">
   <h3 className="text-sm font-semibold">YGG'yi kapat</h3>
   {openActions.length?<p className="mt-2 text-xs text-slate-500">Kapatmak için açık kararlar tamamlanmalı: {openActions.map(a=>a.sequence).join(', ')}.</p>
    :<CloseForm busy={busy} onClose={note=>run('close',{version:item.version,note},'YGG kapandı.')}/>}
  </div>}
 </section>;
}

function Action({a,item,user,busy,run,canCapa,canReadCapa,onOpenCapa,onStartCapa,onSessionExpired,setError}) {
 const [mode,setMode]=useState(null),[note,setNote]=useState('');
 const editable=item.status==='held'&&a.status==='open'&&can(user,'record');
 return <li className={'rounded-xl border p-4 '+(a.status==='done'?'border-teal-200 bg-teal-50/30':a.overdue?'border-red-200 bg-red-50/40':'border-stone-200')}>
  <div className="flex flex-wrap items-baseline justify-between gap-2">
   <p className="text-sm"><span className="font-semibold">{a.sequence}.</span> <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-medium">{ACTION_KINDS[a.kind]}</span>
    <span className="ml-2 text-xs text-slate-500">sorumlu {a.owner.name} · son tarih <span className={a.overdue?'font-semibold text-red-700':''}>{day(a.due_date)}{a.overdue?' (gecikti)':''}</span></span></p>
   <span className="text-xs text-slate-500">{a.status==='done'?`Tamamlandı: ${a.done.by??''}, ${time(a.done.at)}`:'Açık'}</span></div>
  {mode==='edit'?<ActionForm initial={a} busy={busy} onSessionExpired={onSessionExpired} setError={setError} onCancel={()=>setMode(null)}
    onSave={async body=>{const done=await run('update-action',{version:item.version,action_id:a.id,...body},'Karar düzeltildi.');if(done)setMode(null);return done;}}/>
   :<p className="mt-2 whitespace-pre-line text-sm">{a.description}</p>}
  {a.done&&<p className="mt-2 text-xs text-teal-900">Tamamlanma: {a.done.note}</p>}
  {a.capa&&<p className="mt-2 text-sm">DÖF: {canReadCapa&&onOpenCapa?<button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>onOpenCapa(a.capa.id)}>{a.capa.number}</button>
   :<span className="font-mono">{a.capa.number}</span>} ({CAPA_STATUS[a.capa.status]})</p>}
  {editable&&mode!=='edit'&&<div className="mt-3 flex flex-wrap items-end gap-2">
   {!a.capa&&<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('edit')}>Düzelt</button>}
   {!a.capa&&canCapa&&<button type="button" className={ghost} disabled={busy} onClick={onStartCapa}>DÖF aç</button>}
   {!a.capa&&(mode==='done'
    ?<><label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">Ne yapıldı?</span><input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
     <button type="button" className={ghost} disabled={busy||!note.trim()} onClick={async()=>{if(await run('complete-action',{version:item.version,action_id:a.id,note:note.trim()},'Karar tamamlandı.'))setMode(null);}}>Tamamlandı</button>
     <button type="button" className={ghost} onClick={()=>setMode(null)}>Vazgeç</button></>
    :<button type="button" className={ghost} disabled={busy} onClick={()=>setMode('done')}>Tamamlandı olarak işaretle</button>)}
   {a.capa&&<span className="text-xs text-amber-800">Bu karar DÖF kapanınca tamamlanır.</span>}
  </div>}
 </li>;
}
function ActionForm({initial=null,busy,onSave,onCancel,onSessionExpired,setError}) {
 const staff=useStaff(onSessionExpired,setError);
 const empty={kind:'improvement',description:'',owner_staff_id:'',due_date:''};
 const [form,setForm]=useState(initial?{kind:initial.kind,description:initial.description,owner_staff_id:initial.owner.staff_id,due_date:initial.due_date}:empty);
 return <form className="mt-3 grid gap-2 rounded-xl border border-stone-200 p-3 sm:grid-cols-4" onSubmit={async e=>{e.preventDefault();
   if(await onSave({...form,description:form.description.trim()})&&!initial)setForm(empty);}}>
  {!initial&&<p className="text-sm font-semibold sm:col-span-4">Karar ekle</p>}
  <label className="text-sm"><span className="mb-1 block font-medium">Tür</span><select className="field" value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}>
   {Object.entries(ACTION_KINDS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Sorumlu</span><select className="field" required value={form.owner_staff_id} onChange={e=>setForm({...form,owner_staff_id:e.target.value})}>
   <option value="">Seçin</option>{initial&&!staff.some(s=>s.id===initial.owner.staff_id)&&<option value={initial.owner.staff_id}>{initial.owner.name}</option>}
   {staff.map(s=><option key={s.id} value={s.id}>{s.full_name}{s.job_title?' · '+s.job_title:''}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Son tarih</span><input type="date" className="field" required value={form.due_date} onChange={e=>setForm({...form,due_date:e.target.value})}/></label>
  <label className="text-sm sm:col-span-4"><span className="mb-1 block font-medium">Karar</span><textarea className="field" rows={2} required maxLength={2000} value={form.description}
   placeholder="ör. Operatörlere ölçü eğitimi verilsin" onChange={e=>setForm({...form,description:e.target.value})}/></label>
  <div className="flex gap-2 sm:col-span-4"><button className={ghost} disabled={busy||!form.description.trim()||!form.owner_staff_id||!form.due_date}>{initial?'Kaydet':'Karar ekle'}</button>
   {onCancel&&<button type="button" className={ghost} onClick={onCancel}>Vazgeç</button>}</div>
 </form>;
}
function HoldForm({item,busy,disabled,onHold,onSessionExpired,setError}) {
 const staff=useStaff(onSessionExpired,setError);
 const [on,setOn]=useState(today()),[summary,setSummary]=useState(''),[chosen,setChosen]=useState(item.participants.map(p=>p.staff_id));
 return <div className="mt-6 grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <p className="text-sm font-semibold sm:col-span-4">Toplantı yapıldı</p>
  <label className="text-sm"><span className="mb-1 block font-medium">Yapıldığı gün</span><input type="date" className="field" max={today()} value={on} onChange={e=>setOn(e.target.value)}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Genel değerlendirme (isteğe bağlı)</span><textarea className="field" rows={2} maxLength={4000} value={summary} onChange={e=>setSummary(e.target.value)}/></label>
  <fieldset className="text-sm sm:col-span-4"><legend className="mb-1 font-medium">Toplantıya katılanlar</legend>
   <Participants staff={staff} chosen={chosen} extra={item.participants} onChange={setChosen}/></fieldset>
  {disabled&&<p className="text-xs text-amber-800 sm:col-span-4">Önce yorumları kaydedin.</p>}
  <div className="sm:col-span-4"><button type="button" className={button} disabled={busy||disabled||!on||!chosen.length}
   onClick={()=>onHold({held_on:on,summary:summary.trim()||null,participant_staff_ids:chosen})}>Yapıldı olarak kaydet</button></div>
 </div>;
}
function CancelForm({busy,onCancel}) {
 const [open,setOpen]=useState(false),[reason,setReason]=useState('');
 return <div className="mt-4">{open?<div className="flex flex-wrap items-end gap-2">
  <label className="min-w-64 flex-1 text-sm"><span className="mb-1 block font-medium">İptal gerekçesi</span><input className="field" maxLength={500} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
  <button type="button" className={danger} disabled={busy||!reason.trim()} onClick={async()=>{if(await onCancel(reason.trim()))setOpen(false);}}>İptal et</button>
  <button type="button" className={ghost} onClick={()=>setOpen(false)}>Vazgeç</button></div>
  :<button type="button" className="text-xs text-red-700 underline" onClick={()=>setOpen(true)}>YGG'yi iptal et</button>}</div>;
}
function CloseForm({busy,onClose}) {
 const [note,setNote]=useState('');
 return <><label className="mt-2 block text-sm"><span className="mb-1 block font-medium">Kapanış notu (isteğe bağlı)</span>
  <input className="field" maxLength={1000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
  <button type="button" className={button+' mt-2'} disabled={busy} onClick={()=>onClose(note.trim()||null)}>YGG'yi kapat</button></>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — "Yönetim gözden geçirmesi" ekranı (K-123). Liste (durum, arama; süresi geçen kararlar üstte kırmızı), yeni plan /
 * plan düzeltme (dönem, tarih, gündem, katılımcı personel), AS9100 9.3.2 başlıkları: sistem rakamları (planlıyken canlı, yapıldıktan sonra dondurulmuş) +
 * başlık başına yorum, yapıldı kaydı (katılanlar), kararlar (tür, sorumlu personel, son tarih; düzeltme, notla tamamlama, DÖF açma), kapanış ve iptal.
 * Komutlar kısa yanıt döner, ekran ayrıntıyı yeniden okur. Düğmeler izne göre görünür; asıl denetim backend'de.
 */
