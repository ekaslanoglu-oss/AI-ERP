import {useState,useEffect} from 'react';
import {api} from '../../../lib/api.js';
import {secondary} from '../../../shared/card-directory.jsx';

const statuses={open:'Açık',cancelled:'İptal',completed:'Tamamlandı',confirmed:'Onaylı',draft:'Taslak'};
const day=value=>value?.split('-').reverse().join('.');
export default function RevisionHistory({row,onSessionExpired}){
 const [rev,setRev]=useState(''),[offset,setOffset]=useState(0),[page,setPage]=useState(null);
 const [error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let alive=true;
  const params=new URLSearchParams({offset,limit:25});
  if(rev)params.set('revision_id',rev);
  api('/production/parts/'+encodeURIComponent(row.id)+'/orders?'+params)
   .then(value=>{if(alive)setPage(value);})
   .catch(e=>{if(alive){if(e.status===401)onSessionExpired();else setError(e.message);}});
  return ()=>{alive=false;};
 },[row.id,rev,offset,retry]);
 const go=n=>{setPage(null);setError('');setOffset(n);};
 const current=row.revisions.find(x=>x.id===rev);
 return <section className="space-y-3 px-5 pb-5">
  <h3 className="font-bold">Sipariş geçmişi</h3>
  <label className="block text-sm">Resim revizyonu
   <select className="field" value={rev} onChange={e=>{setRev(e.target.value);go(0);}}>
    <option value="">Tüm revizyonlar</option>
    {row.revisions.map(r=><option key={r.id} value={r.id}>{r.revision||'Revizyonsuz'}</option>)}
   </select></label>
  {current?.created_at&&<p className="text-xs">Revizyon kayıt tarihi · {new Date(current.created_at).toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'})}</p>}
  {error?<p role="alert">{error} <button type="button" className={secondary} onClick={()=>{setError('');setRetry(n=>n+1);}}>Yeniden dene</button></p>:
   !page?<p role="status">Geçmiş yükleniyor…</p>:<>
    {!page.items.length?<p>Bu sayfada sipariş kalemi bulunamadı.</p>:<div className="max-h-72 overflow-auto">
     <table className="w-full whitespace-nowrap text-left text-sm"><thead><tr>
      {['Müşteri PO','İş emri','Revizyon','Kafile','Adet','Termin','Kalem durumu'].map(h=><th key={h} className="p-2">{h}</th>)}
     </tr></thead><tbody>{page.items.map(o=><tr key={o.id} className="border-t border-[var(--line)]">
      {[o.customer_po,o.work_order,o.drawing_revision||'Revizyonsuz',o.lot_no,o.quantity,day(o.due_date),statuses[o.status]??o.status].map((v,i)=><td key={i} className="p-2">{v||'—'}</td>)}
     </tr>)}</tbody></table></div>}
    <div className="flex flex-wrap items-center gap-3 text-sm">
     <button type="button" className={secondary} disabled={!offset} onClick={()=>go(Math.max(0,offset-page.limit))}>Önceki</button>
     {page.items.length>0&&<span>{offset+1}–{offset+page.items.length}</span>}
     <button type="button" className={secondary} disabled={!page.has_more} onClick={()=>go(offset+page.limit)}>Sonraki</button>
    </div>
   </>}
 </section>;
}
