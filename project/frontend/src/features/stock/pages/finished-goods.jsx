// Bitmiş ürün deposu ekranları (K-132): Depo → "Bitmiş ürün" sekmesi ve iş emri ayrıntısındaki bölüm.
import { useEffect,useRef,useState } from 'react';
import { api,commandKeys } from '../../../lib/api.js';
import { allChoices,allAt } from '../../../lib/page-data.js';
const PATH='/stock/finished-goods';
const post=(path,body,key)=>api(PATH+path,{method:'POST',body,idempotencyKey:key});
const query=filters=>'?'+new URLSearchParams(filters);
export const listFinished=filters=>api(PATH+query(filters));
export const listFinishedRequests=filters=>api(PATH+'/requests'+query(filters));
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const decimal=value=>String(value??'').trim().replace(',','.');
const text=value=>value?.trim()||null;
const STATUS={pending:['Kalite onayı bekliyor','bg-amber-400/15 text-amber-300'],approved:['Onaylandı','bg-emerald-400/15 text-emerald-300'],rejected:['Reddedildi','bg-red-400/15 text-red-300'],cancelled:['Geri alındı','bg-slate-400/15 text-slate-300']};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
const Field=({label,children,className=''})=><label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
const Empty=({children})=><p role="status" className="mt-3 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-4 text-sm text-slate-500">{children}</p>;
const Part=({wo})=><><span className="font-mono">{wo.part_no}</span>{wo.drawing_revision?' rev. '+wo.drawing_revision:''}<span className="block text-xs text-slate-500">{[wo.part_name,wo.lot_no?'Kafile '+wo.lot_no:null].filter(Boolean).join(' · ')}</span></>;
const head='border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500', th='py-2.5 pr-3', td='py-3 pr-3';

// Depo sekmesi: artan parçalar → depodaki bitmiş ürün → çekme istekleri (kalite kararı).
export default function FinishedGoods({locations,busy,keys,run,can,fail}) {
 const [data,setData]=useState(null),[form,setForm]=useState(null),[history,setHistory]=useState(false);
 const live=useRef(0);
 async function load(all=history) {
  const ticket=++live.current;
  try {
   const [surplus,lots,requests]=await Promise.all([allAt(api,PATH+'/surplus',row=>row.work_order.id),allChoices(listFinished,{status:all?'all':'open'}),allChoices(listFinishedRequests,{status:all?'all':'pending'})]);
   if(ticket===live.current) setData({surplus:surplus.items,lots:lots.items,requests:requests.items});
  } catch(e){if(ticket===live.current) fail(e);}
 }
 useEffect(()=>{load();return ()=>{live.current++;};},[history]);// ilk yükleme ve geçmiş görünümü
 const submit=(path,body,message)=>run(()=>post(path,body,keys.current.keyFor({path,body})),message).then(done=>{if(done)setForm(null);load();});
 const store=can('stock.lots.receive'), request=can('stock.requests.create')||can('stock.reservations.reserve'), decide=can('stock.lots.decide-quality');
 const field=(key,value)=>setForm({...form,[key]:value}), open=(name,id,values={})=>setForm({name,id,...values}), is=(name,id)=>form?.name===name&&form.id===id;
 const close=<button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button>;
 if(!data) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 return <div className="mt-4 space-y-8">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="max-w-3xl text-sm text-slate-500">Siparişten artan sağlam parça buraya alınır. Aynı parça (aynı resim revizyonu) başka bir iş emrinde gerekince buradan istenir; <b>kalite onaylayınca</b> o iş emrine geçer ve
    o kadar az üretilir.</p>
   <button type="button" className={ghost} disabled={busy} onClick={()=>setHistory(!history)}>{history?'Açık kayıtlar':'Tümü (geçmiş)'}</button>
  </div>
  <section aria-labelledby="fg-surplus"><h3 id="fg-surplus" className="font-semibold">Depoya alınmayı bekleyen artan parçalar</h3>
   {!data.surplus.length?<Empty>Artan parça yok. Atölye sipariş adedinden fazla sağlam parça ürettiğinde burada görünür.</Empty>:
   <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className={head}><tr><th className={th}>İş emri</th><th className={th}>Parça</th><th className={th}>Sipariş</th><th className={th}>Artan</th><th/></tr></thead>
    <tbody>{data.surplus.map(({work_order:wo,surplus,order_quantity})=><tr key={wo.id} className="border-b border-stone-100 align-top">
     <td className={td+' font-mono'}>{wo.number}</td><td className={td}><Part wo={wo}/></td><td className={td}>{qty(order_quantity)}</td><td className={td+' font-semibold'}>{qty(surplus)}</td>
     <td className="py-3">{is('store',wo.id)?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
       submit('',{work_order_id:wo.id,quantity:decimal(form.quantity),location_id:form.location,stored_on:form.date,notes:text(form.notes)},'Parçalar bitmiş ürün deposuna alındı.');}}>
       <Field label="Adet"><input className="field !w-24 !py-2" inputMode="decimal" required value={form.quantity} onChange={e=>field('quantity',e.target.value)}/></Field>
       <Field label="Raf"><select className="field !py-2" required value={form.location} onChange={e=>field('location',e.target.value)}><option value="">Seçin…</option>
        {(locations??[]).map(l=><option key={l.id} value={l.id}>{l.code} ({qty(l.free)} boş)</option>)}</select></Field>
       <Field label="Tarih"><input type="date" className="field !py-2" required value={form.date} onChange={e=>field('date',e.target.value)}/></Field>
       <Field label="Not"><input className="field !w-40 !py-2" maxLength={1000} value={form.notes} onChange={e=>field('notes',e.target.value)}/></Field>
       <button className={button} disabled={busy}>Kaydet</button>{close}</form>
      :store&&<button type="button" className={ghost} onClick={()=>open('store',wo.id,{quantity:surplus,location:'',date:today(),notes:''})}>Depoya al</button>}</td></tr>)}</tbody></table></div>}
  </section>
  <section aria-labelledby="fg-stock"><h3 id="fg-stock" className="font-semibold">Depodaki bitmiş ürünler</h3>
   {!data.lots.length?<Empty>Depoda bitmiş ürün yok.</Empty>:
   <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className={head}><tr><th className={th}>Kayıt no</th><th className={th}>Parça</th><th className={th}>Üretildiği iş emri</th>
     <th className={th}>Kalan / giren</th><th className={th}>Raf</th><th/></tr></thead>
    <tbody>{data.lots.map(x=><tr key={x.id} className="border-b border-stone-100 align-top">
     <td className={td}><span className="font-mono font-semibold">{x.number}</span><span className="block text-xs text-slate-500">{day(x.stored_on)}{x.stored_by?' · '+x.stored_by:''}</span></td>
     <td className={td}><Part wo={x.work_order}/></td><td className={td}><span className="font-mono">{x.work_order.number}</span><span className="block text-xs text-slate-500">{x.work_order.customer_code}</span></td>
     <td className={td}><span className="font-semibold">{x.status==='cancelled'?'—':qty(x.remaining)}</span> / {qty(x.quantity)}{Number(x.pending_quantity)>0&&<span className="block text-xs text-amber-400">{qty(x.pending_quantity)} adet için istek var</span>}
      {Number(x.rejected_quantity)>0&&<span className="block text-xs text-orange-300">{qty(x.rejected_quantity)} hatalı bulundu</span>}</td>
     <td className={td+' font-mono'}>{x.location.code}</td>
     <td className="py-3">{is('request',x.id)?<RequestForm lot={x} form={form} field={field} fail={fail} busy={busy} close={close}
        onSubmit={()=>submit('/requests',{lot_id:x.id,work_order_id:form.target,quantity:decimal(form.quantity),notes:text(form.notes)},'İstek açıldı; kalite onayı bekliyor.')}/>
      :is('cancel',x.id)?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();submit(`/${x.id}/actions/cancel`,{version:x.version,reason:form.reason.trim()},'Depo girişi geri alındı; parça iş emrine döndü.');}}>
        <Field label="Gerekçe"><input className="field !w-56 !py-2" required maxLength={1000} value={form.reason} onChange={e=>field('reason',e.target.value)}/></Field><button className={button} disabled={busy}>Girişi geri al</button>{close}</form>
      :x.status==='cancelled'?<span className="text-xs text-slate-500">Geri alındı: {x.cancel_reason}</span>
      :<div className="flex flex-wrap gap-2">{request&&Number(x.available)>0&&<button type="button" className={ghost} onClick={()=>open('request',x.id,{target:'',quantity:'',notes:''})}>İş emrine iste</button>}
       {store&&Number(x.remaining)===Number(x.quantity)&&!Number(x.pending_quantity)&&<button type="button" className={ghost} onClick={()=>open('cancel',x.id,{reason:''})}>Geri al</button>}</div>}</td></tr>)}</tbody></table></div>}
  </section>
  <section aria-labelledby="fg-requests"><h3 id="fg-requests" className="font-semibold">Çekme istekleri</h3>
   {!data.requests.length?<Empty>{history?'Çekme isteği yok.':'Kalite onayı bekleyen istek yok.'}</Empty>:
   <ul className="mt-2 space-y-3">{data.requests.map(r=><li key={r.id} className="rounded-xl border border-stone-200 p-4 text-sm">
    <RequestSummary r={r}/>
    {r.status==='pending'&&(is('approve',r.id)||is('reject',r.id)?<form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();const rejected=form.name==='reject';
       submit(`/requests/${r.id}/actions/decide`,{version:r.version,decision:rejected?'rejected':'approved',note:text(form.note),...(rejected&&text(form.defective)?{defective_quantity:decimal(form.defective)}:{})},
        rejected?'İstek reddedildi.':'Onaylandı; parça iş emrine geçti.');}}>
      {form.name==='reject'&&<Field label="Hatalı bulunan adet (varsa)"><input className="field !w-28 !py-2" inputMode="decimal" value={form.defective} onChange={e=>field('defective',e.target.value)}/></Field>}
      <Field label={form.name==='reject'?'Ret nedeni':'Not (isteğe bağlı)'}><input className="field !w-72 !py-2" required={form.name==='reject'} maxLength={1000} value={form.note} onChange={e=>field('note',e.target.value)}/></Field>
      <button className={button} disabled={busy}>{form.name==='reject'?'Reddet':'Onayla'}</button>{close}
      {form.name==='reject'&&<p className="w-full text-xs text-slate-500">Hatalı adet yazarsanız o parçalar raftan düşer ve uygunsuzluk raporu açılır (hurda / yeniden işlem kararı orada verilir). Boş bırakırsanız parça rafta kalır.</p>}</form>
     :<div className="mt-3 flex flex-wrap gap-2">{decide&&<><button type="button" className={button} onClick={()=>open('approve',r.id,{note:''})}>Onayla</button>
       <button type="button" className={ghost} onClick={()=>open('reject',r.id,{note:'',defective:''})}>Reddet</button></>}
      {request&&<button type="button" className={ghost} disabled={busy} onClick={()=>submit(`/requests/${r.id}/actions/cancel`,{version:r.version},'İstek geri alındı.')}>İsteği geri al</button>}</div>)}</li>)}</ul>}
  </section>
 </div>;
}
// İstek özeti: ne, nereden, nereye, malzeme izi, karar.
function RequestSummary({r}) {
 const [label,tone]=STATUS[r.status];
 return <>
  <div className="flex flex-wrap items-center justify-between gap-2"><p><span className="font-semibold">{qty(r.quantity)} adet</span> <span className="font-mono">{r.lot.work_order.part_no}</span>{r.lot.work_order.drawing_revision?' rev. '+r.lot.work_order.drawing_revision:''}
    {' → '}<span className="font-mono">{r.work_order.number}</span> <span className="text-slate-500">({r.work_order.customer_code})</span></p><Chip tone={tone}>{label}</Chip></div>
  <p className="mt-1 text-xs text-slate-500">{r.lot.number} · raf {r.lot.location_code} · üretildiği iş emri {r.lot.work_order.number}{r.lot.work_order.lot_no?' (kafile '+r.lot.work_order.lot_no+')':''} · isteyen {r.requested_by??'—'} {time(r.requested_at)}{r.notes?' · '+r.notes:''}</p>
  {r.materials.length>0&&<p className="mt-1 text-xs text-slate-500">Malzeme: {r.materials.map(m=>[m.item,m.gkk_number,m.heat_no&&'Heat '+m.heat_no,m.certificate_no&&'Sert. '+m.certificate_no].filter(Boolean).join(' · ')).join(' | ')}</p>}
  {r.decision&&<p className="mt-1 text-xs text-slate-500">Karar: {r.decision.by??'—'} {time(r.decision.at)}{r.decision.note?' · '+r.decision.note:''}{r.decision.nonconformance?` · ${qty(r.decision.defective_quantity)} hatalı, ${r.decision.nonconformance.number}`:''}</p>}</>;
}
// Hedef iş emri: açık iş emirlerinden aynı parça numarası. Resim revizyonunu ve ihtiyacı sunucu denetler.
function RequestForm({lot,form,field,fail,busy,close,onSubmit}) {
 const [orders,setOrders]=useState(null);
 useEffect(()=>{let live=true;
  allAt(api,'/production/work-orders?status=open&limit=100',group=>group.order.id).then(d=>{if(live)setOrders(d.items.flatMap(g=>g.work_orders.map(w=>({...w,customer:g.order.customer})))
   .filter(w=>w.status==='released'&&w.id!==lot.work_order.id&&w.part_no===lot.work_order.part_no));}).catch(e=>{if(live){setOrders([]);fail(e);}});
  return ()=>{live=false;};},[lot.id]);// kayıt değişince
 return <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();onSubmit();}}>
  {orders&&!orders.length?<p className="w-full text-xs text-slate-500">Bu parçayı üreten başka açık iş emri yok.</p>:<>
   <Field label="Hangi iş emrine"><select className="field !py-2" required value={form.target} onChange={e=>field('target',e.target.value)}><option value="">{orders?'Seçin…':'Yükleniyor…'}</option>
    {(orders??[]).map(w=><option key={w.id} value={w.id}>{w.number} · {qty(w.quantity)} adet{w.customer?.code?' · '+w.customer.code:''}</option>)}</select></Field>
   <Field label={`Adet (en çok ${qty(lot.available)})`}><input className="field !w-24 !py-2" inputMode="decimal" required value={form.quantity} onChange={e=>field('quantity',e.target.value)}/></Field>
   <Field label="Not"><input className="field !w-40 !py-2" maxLength={1000} value={form.notes} onChange={e=>field('notes',e.target.value)}/></Field><button className={button} disabled={busy}>İste</button></>}{close}</form>;
}
// İş emri ayrıntısı: depoda aynı parça varsa gösterir ve istetir; bu iş emrine çekilenler ve buradan depoya girenler listelenir. İlgili kayıt yoksa görünmez.
export function WorkOrderFinished({id,user,status,onSessionExpired}) {
 const can=code=>user.permissions.includes(code), allowed=['stock.items.read','stock.lots.decide-quality','stock.requests.create'].some(can), request=can('stock.requests.create')||can('stock.reservations.reserve');
 const [data,setData]=useState(null),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys()), live=useRef(0);
 const fail=e=>{if(e.status===401)onSessionExpired?.();else setError(e.message);};
 async function load() {
  const ticket=++live.current;
  try {
   const [stock,own,requests]=await Promise.all([listFinished({for_work_order:id,limit:100}),allChoices(listFinished,{status:'all',work_order_id:id}),allChoices(listFinishedRequests,{status:'all',work_order_id:id})]);
   if(ticket===live.current) setData({needed:stock.needed_quantity,lots:stock.items.filter(x=>x.work_order.id!==id&&Number(x.available)>0),own:own.items.filter(x=>x.status!=='cancelled'),requests:requests.items});
  } catch(e){if(ticket===live.current) fail(e);}
 }
 useEffect(()=>{if(allowed) load();return ()=>{live.current++;};},[id,allowed,status]);// iş emri değişince
 if(!allowed || (!error && (!data || !(data.lots.length||data.own.length||data.requests.length)))) return null;
 async function send(body) {
  setBusy(true);setError('');setNotice('');
  try {await post('/requests',body,keys.current.keyFor({body}));keys.current.reset();setForm(null);setNotice('İstek açıldı; kalite onaylayınca parça bu iş emrine geçer.');await load();} catch(e){fail(e);} finally{setBusy(false);}
 }
 return <section aria-label="Bitmiş ürün deposu" className="rounded-xl border border-stone-200 p-4 text-sm"><h3 className="font-semibold">Bitmiş ürün deposu</h3>
  {error&&<p role="alert" className="mt-2 text-red-800">{error}</p>}{notice&&<p role="status" className="mt-2 text-teal-800">{notice}</p>}
  {data?.lots.length>0&&status!=='planned'&&Number(data.needed)>0&&<ul className="mt-2 space-y-2">{data.lots.map(x=><li key={x.id} className="flex flex-wrap items-end gap-3">
   <span>Depoda bu parçadan <b>{qty(x.available)} adet</b> var: <span className="font-mono">{x.number}</span> · raf {x.location.code} · {x.work_order.number} iş emrinden</span>
   {request&&(form?.id===x.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();send({lot_id:x.id,work_order_id:id,quantity:decimal(form.quantity),notes:null});}}>
     <Field label={`Adet (bu iş emrine en çok ${qty(data.needed)})`}><input className="field !w-28 !py-2" inputMode="decimal" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
     <button className={button} disabled={busy}>İste</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></form>
    :<button type="button" className={ghost} onClick={()=>setForm({id:x.id,quantity:String(Math.min(Number(x.available),Number(data.needed)))})}>Bu iş emrine iste</button>)}</li>)}</ul>}
  {data?.lots.length>0&&status==='planned'&&<p className="mt-2 text-slate-500">Depoda bu parçadan {qty(data.lots.reduce((sum,x)=>sum+Number(x.available),0))} adet var; iş emri üretime açılınca buradan istenebilir.</p>}
  {data?.requests.length>0&&<ul className="mt-3 space-y-3">{data.requests.map(r=><li key={r.id} className="border-t border-stone-100 pt-2"><RequestSummary r={r}/></li>)}</ul>}
  {data?.own.length>0&&<p className="mt-3 text-slate-600">Bu iş emrinden depoya giren: {data.own.map(x=>`${x.number} · ${qty(x.quantity)} adet (kalan ${qty(x.remaining)}, raf ${x.location.code})`).join(' | ')}</p>}
 </section>;
}
