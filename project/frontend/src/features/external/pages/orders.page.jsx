// React kancaları.
import { useEffect, useState } from 'react';
// Dış proses siparişleri (fason / dış proses / hazır parça kalemli SAS siparişleri, fiyatsız).
import { listExternalOrders } from '../api.js';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const STATUS={draft:'Taslak',approved:'Onaylı',sent:'Tedarikçide',received:'Teslim alındı',cancelled:'İptal'};
const KIND={subcontract:'Fason',external_process:'Dış proses',part:'Hazır parça'};
// Dış proses ekranının "Siparişler" sekmesi: hangi siparişte ne kadar gönderildi / döndü / kaldı. Sipariş Satın alma ekranından açılır ve yönetilir.
export default function ExternalOrders({onSessionExpired}) {
 const [status,setStatus]=useState('active'),[rows,setRows]=useState(null),[error,setError]=useState('');
 useEffect(()=>{setRows(null);setError('');
  listExternalOrders({status}).then(d=>setRows(d.items)).catch(e=>{if(e.status===401)onSessionExpired?.();else setError(e.message);});},[status]);// filtre değişince
 return <div className="mt-4">
  <div className="flex flex-wrap items-end gap-3"><label className="text-sm"><span className="mb-1 block font-medium">Durum</span>
   <select className="field !py-2" value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Açık</option>{Object.entries(STATUS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    <option value="all">Hepsi</option></select></label>
   <p className="text-sm text-slate-500">Siparişler Satın alma ekranından açılır; burada yalnız fason / dış proses / hazır parça kalemleri, fiyatsız görünür.</p></div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {!rows&&!error&&<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>}
  {rows&&!rows.length&&<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Bu durumda dış proses siparişi yok.</p>}
  {rows?.length>0&&<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Sipariş</th><th className="py-2.5 pr-3">Firma</th>
    <th className="py-2.5 pr-3">Kalem</th><th className="py-2.5 pr-3">Sipariş</th><th className="py-2.5 pr-3">Gönderilen</th><th className="py-2.5 pr-3">Dönen</th><th className="py-2.5 pr-3">Kalan</th><th className="py-2.5">Termin</th></tr></thead>
   <tbody>{rows.flatMap(o=>o.lines.map((l,i)=><tr key={l.id} className={'align-top '+(i===o.lines.length-1?'border-b border-stone-200':'')}>
    <td className="py-2 pr-3">{i===0&&<><span className="font-mono font-semibold">{o.number}</span><span className="block text-xs text-slate-500">{STATUS[o.status]}{o.late?' · gecikti':''}</span></>}</td>
    <td className="py-2 pr-3">{i===0&&<><span className="font-mono">{o.supplier.code}</span><span className="block text-xs text-slate-500">{o.supplier.name}</span></>}</td>
    <td className="py-2 pr-3"><span className="text-xs font-semibold text-slate-500">{l.line_no}. {KIND[l.kind]}</span>
     <span className="block">{l.kind==='part'?l.description:`${l.work_order?.part_no??''} · ${l.operation?.step_no??''}. adım ${l.operation?.name??''}`}</span>
     {l.work_order&&<span className="block font-mono text-xs text-teal-800">{l.work_order.number}</span>}</td>
    <td className="py-2 pr-3">{qty(l.quantity)}</td><td className="py-2 pr-3">{l.dispatched_quantity===null?'—':qty(l.dispatched_quantity)}</td>
    <td className="py-2 pr-3">{qty(l.received_quantity)}</td><td className="py-2 pr-3 font-semibold">{qty(l.remaining)}</td>
    <td className={'py-2 '+(o.late?'text-orange-500':'')}>{day(l.expected_on??o.expected_on)}</td></tr>))}</tbody></table></div>}
 </div>;
}
