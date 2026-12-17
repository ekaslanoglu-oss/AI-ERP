import {useState,useEffect} from 'react';
import {api} from '../../../lib/api.js';
import {secondary} from '../../../shared/card-directory.jsx';
const status={planned:'Planlandı',started:'Başladı',completed:'Tamamlandı',released:'Üretimde',cancelled:'İptal'};
const execution={in_house:'İç üretim',subcontract:'Fason',external_process:'Dış proses',purchase:'Satın alma'};
const stamp=x=>x?new Date(x).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'—';
export default function Operations({onOpen,onSessionExpired}){
 const [q,setQ]=useState(''),[filter,setFilter]=useState(''),[query,setQuery]=useState({offset:0});
 const [page,setPage]=useState(null),[error,setError]=useState('');
 useEffect(()=>{
  let live=true;
  api('/production/operations?'+new URLSearchParams({...query,limit:25}))
   .then(r=>{if(live)setPage(r);})
   .catch(e=>{if(live){if(e.status===401)onSessionExpired();else setError(e.message);}});
  return ()=>{live=false;};
 },[query]);
 const load=offset=>{
  setError('');setPage(null);
  setQuery({offset,...(q.trim()?{q:q.trim()}:{}),...(filter?{status:filter}:{})});
 };
 const changed=(query.q??'')!==q.trim()||(query.status??'')!==filter;
 return <section className="mt-4 space-y-4">
  <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load(0);}}>
   <label className="min-w-0 flex-1 text-sm">İş emri, parça, işlem veya planlanan tezgâh
    <input className="field" maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></label>
   <label className="text-sm">Adım durumu<select className="field" value={filter} onChange={e=>setFilter(e.target.value)}>
    <option value="">Tümü</option>{['planned','started','completed'].map(k=><option key={k} value={k}>{status[k]}</option>)}
   </select></label><button className={secondary}>Listele</button>
  </form>
  {error?<p role="alert">{error}</p>:!page?<p role="status">Operasyonlar yükleniyor…</p>:<>
   {changed&&<p>Yeni filtreleri uygulamak için Listele düğmesine basın.</p>}
   {!page.items.length&&<p>Operasyon bulunamadı.</p>}
   {page.items.map(r=><article key={r.id} className="rounded-xl border border-[var(--line)] p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <strong>{r.number} · {r.part_no} · {r.drawing_revision||'Revizyonsuz'}</strong>
     <button className={secondary} type="button" onClick={()=>onOpen(r.work_order_id)}>İş emrini aç</button>
    </div>
    <p>İş emri · {status[r.work_status]??r.work_status}</p>
    <p className="mt-2 font-semibold">{r.step_no}. {r.name||'İşlem'} · {execution[r.execution]??r.execution} · {status[r.status]??r.status}</p>
    <details className="mt-2"><summary className="cursor-pointer">Operasyon ayrıntısı</summary>
     <p>Planlanan tezgâh · {r.machine||'—'} / Planlanan adet · {r.planned_quantity??'—'}</p>
     <p>Başlangıç · {stamp(r.started_at)} / Bitiş · {stamp(r.completed_at)}</p>
     <p>Belge · {r.document_no||'—'}</p>{r.description&&<p>{r.description}</p>}
    </details>
   </article>)}
   <div className="flex items-center gap-3 text-sm">
    <button className={secondary} disabled={changed||!page.offset} onClick={()=>load(Math.max(0,page.offset-page.limit))}>Önceki</button>
    {page.items.length>0&&<span>{page.offset+1}–{page.offset+page.items.length}</span>}
    <button className={secondary} disabled={changed||!page.has_more} onClick={()=>load(page.offset+page.limit)}>Sonraki</button>
   </div>
  </>}
 </section>;
}
