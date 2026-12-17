import {useEffect,useState} from 'react';
import {api} from '../../../lib/api.js';
import {getPlanTemplate} from '../api.js';
const button='rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:opacity-50';
const states={planned:'Planlandı',released:'Üretimde',completed:'Tamamlandı',cancelled:'İptal'};
const modes={external_process:'Dış proses',in_house:'İmalat',subcontract:'Fason',purchase:'Hazır alım'};
export default function RouteHistory({id,plan,form,options,busy,prepare,apply,close,onSessionExpired}){
 const [offset,setOffset]=useState(0),[page,setPage]=useState(null),[source,setSource]=useState('');
 const [preview,setPreview]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let live=true;
  const request=source?getPlanTemplate(id,{source:'previous',source_id:source}):
   api('/production/work-orders/'+encodeURIComponent(id)+'/route-history?limit=10&offset='+offset);
  request.then(data=>{
   if(!live)return;
   if(source)setPreview(data.item);
   else setPage(data);
  }).catch(e=>{if(live){if(e.status===401)onSessionExpired();else setError(e.message);}});
  return ()=>{live=false;};
 },[id,offset,source,retry]);
 function choose(value){setError('');setPreview(null);setSource(value);}
 function move(value){choose('');setPage(null);setOffset(value);}
 const next=preview?prepare(preview):null;
 function describe(op){
  if(!op)return '—';
  const name=op.execution==='external_process'?options.process_types.find(p=>p.id===op.process_type_id)?.name:
   options.operation_types.find(t=>t.id===op.operation_type_id)?.name;
  const machine=options.machines.find(m=>m.id===op.machine_id)?.code;
  return [modes[op.execution],name,op.description,machine,op.process_standard,op.planned_quantity&&op.planned_quantity+' adet',
   op.characteristics?.length?op.characteristics.length+' ölçü':null,op.sheet?.tools?.length?op.sheet.tools.map(t=>t.label||t.item_id).join(', '):null].filter(Boolean).join(' · ');
 }
 return <section className="my-4 space-y-3 rounded-xl border border-teal-700 p-4 text-sm">
  <div className="flex flex-wrap items-center justify-between gap-2"><strong>Rota geçmişi · {plan.line.part_no} · {plan.line.drawing_revision||'Revizyonsuz'}</strong>
   <button type="button" className={button} onClick={close}>Kapat</button></div>
  <p>Aynı revizyonda işlem sırası bulunan iş emirleri gösterilir. Kaynak iş emri değişmez.</p>
  {error&&<p role="alert">{error} <button type="button" className={button} onClick={()=>{setError('');setRetry(n=>n+1);}}>Tekrar dene</button></p>}
  {!error&&(!page||(source&&!preview))&&<p role="status">Yükleniyor…</p>}
  {page&&<div className="flex flex-wrap items-center gap-2">
   {page.items.length?<select className="field min-w-0 flex-1" aria-label="Kaynak iş emri" value={source} onChange={e=>choose(e.target.value)}>
    <option value="">İş emri seçin</option>
    {page.items.map(w=><option key={w.id} value={w.id}>{w.number} · {states[w.status]} · {w.steps} adım · {w.created_on}</option>)}
   </select>:<span>Bu sayfada başka rota yok.</span>}
   <button type="button" className={button} disabled={!offset} onClick={()=>move(offset-10)}>Önceki</button>
   <button type="button" className={button} disabled={!page.has_more} onClick={()=>move(offset+10)}>Sonraki</button>
  </div>}
  {preview&&<>
   <p>{preview.work_order_number} · {states[preview.source_status]} · İlk ürün gereksinimi {preview.first_article_required?'var':'yok'}. İlk parça onay muafiyetleri taşınmaz.</p>
   {page.items.find(r=>r.id===source)?.version!==preview.source_version&&<p>Liste açıldıktan sonra kaynak değişti. Önizlemede son okunan sürüm gösteriliyor.</p>}
   {preview.source_status==='cancelled'&&<p className="font-bold text-orange-800">Kaynak iş emri iptal edilmiş.</p>}
   {preview.warnings?.map((w,i)=><p key={i} className="text-orange-800">{w}</p>)}
   {next.added.length>0&&<p>Hedef siparişten eklenecek dış prosesler · {next.added.join(', ')}</p>}
   <div className="max-h-80 overflow-auto"><table className="w-full table-fixed text-left text-xs"><thead><tr><th className="w-10">Adım</th><th>Mevcut sıra</th><th>Önerilen sıra</th></tr></thead>
    <tbody>{Array.from({length:Math.max(form.operations.length,next.operations.length)},(_,i)=><tr key={i} className="border-t">
     <td>{i+1}</td><td className="break-words p-2">{describe(form.operations[i])}</td><td className="break-words p-2">{describe(next.operations[i])}</td>
    </tr>)}</tbody></table></div>
   {!preview.operations.length&&<p>Kaynakta aktarılabilecek etkin adım kalmadı.</p>}
   {next.operations.length>60&&<p>Öneri 60 adım sınırını aşıyor.</p>}
   <button type="button" disabled={busy||!preview.operations.length||next.operations.length>60} className={button} onClick={()=>apply(preview,next)}>Önerilen sırayı forma aktar</button>
   <p>Kalıcı değişiklik için planı kontrol edip kaydedin.</p>
  </>}
 </section>;
}
