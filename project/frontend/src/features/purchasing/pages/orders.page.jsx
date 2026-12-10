import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Satın alma siparişi, tedarikçi, talep ve malzeme istekleri.
import { listPurchaseOrders,getPurchaseOrder,getPurchaseOrderDocument,createPurchaseOrder,purchaseOrderAction,listSuppliers,listPurchaseRequests,listStockItems } from '../api.js';
// Yazdırılabilir sipariş formu.
import PurchaseOrderDocument from './order-document.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const money=(value,currency)=>Number(value).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+currency;
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const text=value=>String(value??'').trim()||null;
const decimal=value=>String(value??'').trim().replace(',','.');
const STATUS={draft:['Taslak','bg-slate-400/15 text-slate-300'],approved:['Onaylandı','bg-amber-400/15 text-amber-300'],sent:['Gönderildi','bg-sky-400/15 text-sky-300'],
 received:['Teslim alındı','bg-emerald-400/15 text-emerald-300'],cancelled:['İptal','bg-red-400/15 text-red-300']};
const RECEIPT={none:'Mal kabul yok',partial:'Kısmen geldi',complete:'Tamamı geldi'};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const emptyLine=()=>({item_id:'',request_id:'',quantity:'',unit_price:'',expected_on:'',notes:''});
// Formdaki satırdan (virgüllü ondalık) yaklaşık kalem tutarı; kesin tutar sunucuda hesaplanır.
const lineTotal=l=>{const q=Number(decimal(l.quantity)),p=Number(decimal(l.unit_price));return Number.isFinite(q*p)?Math.round(q*p*100)/100:0;};
// Taslak formu: üst bilgi + kalemler. Kalem bir açık satın alma talebine bağlanabilir (talep malzemesi ve adedi gelir).
function OrderForm({initial,suppliers,items,requests,busy,onSubmit,onCancel}) {
 const [form,setForm]=useState(initial);
 const set=(key,value)=>setForm({...form,[key]:value});
 const setLine=(index,changes)=>setForm({...form,lines:form.lines.map((l,i)=>i===index?{...l,...changes}:l)});
 const used=new Set(form.lines.map(l=>l.request_id).filter(Boolean));
 const freeRequests=requests.filter(r=>!used.has(r.id));
 const supplier=suppliers.find(s=>s.id===form.supplier_id);
 const total=form.lines.reduce((sum,l)=>sum+lineTotal(l),0);
 return <form className="mt-6 space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
  <div className="grid gap-3 sm:grid-cols-3">
   <Field label="Tedarikçi"><select className="field" required value={form.supplier_id} onChange={e=>set('supplier_id',e.target.value)}><option value="">Seçin…</option>
    {suppliers.map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}{s.can_receive_work?'':' (onaysız)'}</option>)}</select>
    {supplier&&!supplier.can_receive_work&&<span className="mt-1 block text-xs text-amber-800">Onaysız tedarikçi: taslak kaydedilir, onay için tedarikçi onaylı olmalı.</span>}</Field>
   <Field label="Para birimi"><select className="field" value={form.currency} onChange={e=>set('currency',e.target.value)}>{['TRY','USD','EUR'].map(c=><option key={c}>{c}</option>)}</select></Field>
   <Field label="Tedarikçi teklif no"><input className="field" maxLength={80} value={form.supplier_reference} onChange={e=>set('supplier_reference',e.target.value)}/></Field>
   <Field label="Beklenen teslim"><input type="date" className="field" value={form.expected_on} onChange={e=>set('expected_on',e.target.value)}/></Field>
   <Field label="Ödeme şartı"><input className="field" maxLength={200} placeholder="ör. 30 gün" value={form.payment_terms} onChange={e=>set('payment_terms',e.target.value)}/></Field>
   <Field label="Teslim şartı"><input className="field" maxLength={200} placeholder="ör. Fabrikamıza teslim" value={form.delivery_terms} onChange={e=>set('delivery_terms',e.target.value)}/></Field>
   <Field label="Not" className="sm:col-span-3"><textarea className="field" rows={2} maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field>
  </div>
  <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Satın alma talebi</th><th className="py-2 pr-2">Malzeme</th>
    <th className="py-2 pr-2">Adet</th><th className="py-2 pr-2">Birim fiyat</th><th className="py-2 pr-2">Tutar</th><th className="py-2 pr-2">Teslim</th><th className="py-2 pr-2">Not</th><th/></tr></thead>
   <tbody>{form.lines.map((l,i)=>{const linked=requests.find(r=>r.id===l.request_id)??initial.lines.find(x=>x.request_id===l.request_id&&x.request);return <tr key={i} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-2 font-semibold">{i+1}</td>
    <td className="py-2 pr-2"><select className="field !w-44 !py-2" value={l.request_id} onChange={e=>{const r=requests.find(x=>x.id===e.target.value);
      setLine(i,r?{request_id:r.id,item_id:r.item.id,quantity:r.quantity}:{request_id:''});}}><option value="">— (talepsiz)</option>
     {l.request_id&&!freeRequests.some(r=>r.id===l.request_id)&&<option value={l.request_id}>{linked?.number??linked?.request?.number??'Bağlı talep'}</option>}
     {freeRequests.map(r=><option key={r.id} value={r.id}>{r.number} · {r.item.code} · {qty(r.quantity)}</option>)}</select></td>
    <td className="py-2 pr-2"><select className="field !w-56 !py-2" required disabled={Boolean(l.request_id)} value={l.item_id} onChange={e=>setLine(i,{item_id:e.target.value})}><option value="">Seçin…</option>
     {l.item_id&&!items.some(x=>x.id===l.item_id)&&<option value={l.item_id}>{l.item_label??'Seçili malzeme'}</option>}
     {items.map(x=><option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}</select></td>
    <td className="py-2 pr-2"><input className="field !w-24 !py-2" required inputMode="decimal" value={l.quantity} onChange={e=>setLine(i,{quantity:e.target.value})}/></td>
    <td className="py-2 pr-2"><input className="field !w-28 !py-2" required inputMode="decimal" value={l.unit_price} onChange={e=>setLine(i,{unit_price:e.target.value})}/></td>
    <td className="py-2 pr-2 whitespace-nowrap">{money(lineTotal(l),form.currency)}</td>
    <td className="py-2 pr-2"><input type="date" className="field !py-2" value={l.expected_on} onChange={e=>setLine(i,{expected_on:e.target.value})}/></td>
    <td className="py-2 pr-2"><input className="field !w-40 !py-2" maxLength={500} value={l.notes} onChange={e=>setLine(i,{notes:e.target.value})}/></td>
    <td className="py-2">{form.lines.length>1&&<button type="button" className="text-xs text-red-700 underline" onClick={()=>setForm({...form,lines:form.lines.filter((_,x)=>x!==i)})}>Sil</button>}</td>
   </tr>;})}</tbody></table></div>
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div className="flex flex-wrap gap-2">
    <button type="button" className={ghost} disabled={form.lines.length>=100} onClick={()=>set('lines',[...form.lines,emptyLine()])}>+ Kalem</button>
    {freeRequests.length>0&&<button type="button" className={ghost} onClick={()=>set('lines',[...form.lines.filter(l=>l.item_id||l.request_id),
     ...freeRequests.map(r=>({...emptyLine(),request_id:r.id,item_id:r.item.id,quantity:r.quantity,expected_on:r.needed_by&&r.needed_by>=today()?r.needed_by:''}))].slice(0,100))}>Açık taleplerin tümünü ekle ({freeRequests.length})</button>}
   </div>
   <p className="text-sm">Toplam (yaklaşık): <span className="font-semibold">{money(total,form.currency)}</span></p>
  </div>
  {!items.length&&<p className="text-xs text-amber-800">Malzeme listesi okunamadı; kalem eklemek için stok kartlarını görme izni gerekir (Depo).</p>}
  <div className="flex gap-2"><button className={button} disabled={busy}>Taslağı kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Satın alma siparişleri (K-099; admasol-erp-mes aktarımı): taslak → onay → gönderim → mal kabul (Depo) → teslim alındı.
export default function PurchaseOrdersPage({user,onSessionExpired}) {
 const can=code=>user.permissions.includes(code), canCreate=can('purchasing.orders.create'), canApprove=can('purchasing.orders.approve');
 const [status,setStatus]=useState('active'),[items,setItems]=useState(null),[selected,setSelected]=useState(null),[editing,setEditing]=useState(null),[action,setAction]=useState(null);
 const [suppliers,setSuppliers]=useState([]),[stockItems,setStockItems]=useState([]),[requests,setRequests]=useState([]),[printing,setPrinting]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const listSequence=useRef(0);
 useEffect(()=>()=>{listSequence.current++;},[]);
 async function load(value=status){
  const ticket=++listSequence.current;
  setBusy(true);setError('');setItems(null);
  try{
   const result=await allChoices(listPurchaseOrders,{status:value});
   if(ticket===listSequence.current)setItems(result.items);
  }catch(e){if(ticket===listSequence.current)fail(e);}
  finally{if(ticket===listSequence.current)setBusy(false);}
 }
 async function openOrder(id) {
  setBusy(true);setError('');setAction(null);
  try {setSelected((await getPurchaseOrder(id)).item);}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 // Form listeleri: tedarikçiler, malzeme kartları, siparişe bağlanmamış açık talepler (izin yoksa boş).
 async function loadFormLists() {
  const optional=promise=>promise.catch(e=>{if(e.status===403)return {items:[]};throw e;});
  const [s,i,r]=await Promise.all([optional(allChoices(listSuppliers)),optional(allChoices(listStockItems)),
   optional(allChoices(listPurchaseRequests,{status:'open'}))]);
  setSuppliers(s.items);setStockItems(i.items);setRequests(r.items.filter(x=>!x.purchase_order));
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 async function run(work,message,{reopen=null}={}) {
  setBusy(true);setError('');setNotice('');
  try {const result=await work();keys.current.reset();setNotice(message);setAction(null);setEditing(null);await load();
   const id=reopen??result?.id;if(id) setSelected((await getPurchaseOrder(id)).item);}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 async function startEdit(order) {
  setBusy(true);setNotice('');setError('');
  try{await loadFormLists();}catch(e){fail(e);return;}finally{setBusy(false);}
  setEditing(order?{id:order.id,version:order.version,supplier_id:order.supplier.id,currency:order.currency,supplier_reference:order.supplier_reference??'',expected_on:order.expected_on??'',
   payment_terms:order.payment_terms??'',delivery_terms:order.delivery_terms??'',notes:order.notes??'',
   lines:order.lines.map(l=>({item_id:l.item.id,item_label:l.item.code+' · '+l.item.name,request_id:l.request?.id??'',request:l.request,quantity:l.quantity,unit_price:l.unit_price,expected_on:l.expected_on??'',notes:l.notes??''}))}
   :{supplier_id:'',currency:'TRY',supplier_reference:'',expected_on:'',payment_terms:'',delivery_terms:'',notes:'',lines:[emptyLine()]});
 }
 function save(form) {
  const body={supplier_id:form.supplier_id,currency:form.currency,supplier_reference:text(form.supplier_reference),expected_on:form.expected_on||null,
   payment_terms:text(form.payment_terms),delivery_terms:text(form.delivery_terms),notes:text(form.notes),
   lines:form.lines.map(l=>({item_id:l.item_id,request_id:l.request_id||null,quantity:decimal(l.quantity),unit_price:decimal(l.unit_price),expected_on:l.expected_on||null,notes:text(l.notes)}))};
  if(editing.id) {const payload={version:editing.version,...body};run(()=>purchaseOrderAction(editing.id,'update',payload,keys.current.keyFor({id:editing.id,payload})),'Taslak güncellendi.',{reopen:editing.id});}
  else run(()=>createPurchaseOrder(body,keys.current.keyFor({create:body})),'Taslak sipariş açıldı.');
 }
 function act(o,name,extra={},message) {
  const body={version:o.version,...extra};
  run(()=>purchaseOrderAction(o.id,name,body,keys.current.keyFor({id:o.id,name,body})),message,{reopen:o.id});
 }
 async function print(id) {
  setBusy(true);setError('');
  try {setPrinting(await getPurchaseOrderDocument(id));}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 if(printing) return <PurchaseOrderDocument doc={printing} onClose={()=>setPrinting(null)}/>;
 const counts=(items??[]).reduce((acc,o)=>({...acc,[o.status]:(acc[o.status]??0)+1}),{}), late=(items??[]).filter(o=>o.late).length;
 const o=selected;
 return <section aria-labelledby="po-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="po-title" className="font-semibold">Satın alma siparişleri</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Tedarikçiye verilen sipariş belgesi: kalemler, birim fiyat ve para birimi. Taslak onaylanır (tedarikçi onaylı olmalı), sipariş tarihiyle gönderilir;
     bağlı satın alma talepleri "sipariş verildi" olur. Mal kabul Depo ekranında sipariş kalemi seçilerek yapılır; tüm kalemler gelince sipariş kapanır.</p></div>
   <div className="flex items-end gap-2"><Field label="Göster"><select className="field" value={status} disabled={busy} onChange={e=>{setStatus(e.target.value);load(e.target.value);}}>
    <option value="active">Açık (taslak, onaylı, gönderilmiş)</option><option value="received">Teslim alınan</option><option value="cancelled">İptal</option><option value="all">Tümü</option></select></Field>
    <button type="button" className={ghost} disabled={busy} onClick={()=>load()}>Yenile</button>
    {canCreate&&!editing&&<button type="button" className={button} onClick={()=>{setSelected(null);startEdit(null);}}>+ Yeni sipariş</button>}</div>
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {editing&&<OrderForm key={editing.id??'new'} initial={editing} suppliers={suppliers} items={stockItems} requests={requests} busy={busy} onSubmit={save} onCancel={()=>setEditing(null)}/>}
  <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
   {[['Taslak',counts.draft??0],['Onay bekleyen gönderim',counts.approved??0,(counts.approved??0)?'text-amber-400':''],['Tedarikçide',counts.sent??0],['Teslimi geciken',late,late?'text-orange-400':'']].map(([label,value,tone])=>
    <div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className={'font-display mt-1 text-2xl font-semibold '+(tone??'')}>{items?value:'…'}</p></div>)}
  </div>
  {o&&!editing&&<article className="mt-6 rounded-2xl border border-stone-200 p-4" aria-label={'Sipariş '+o.number}>
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h3 className="font-mono text-lg font-semibold">{o.number} <Chip tone={STATUS[o.status][1]}>{STATUS[o.status][0]}</Chip></h3>
     <p className="mt-1 text-sm">{o.supplier.code} · {o.supplier.name}{o.supplier_reference?' · Teklif '+o.supplier_reference:''}</p>
     <p className="mt-1 text-xs text-slate-500">{[`Açan ${o.created_by??'—'} ${time(o.created_at)}`,o.approved_at&&`Onay ${o.approved_by} ${time(o.approved_at)}`,o.sent_at&&`Gönderim ${o.sent_by} (sipariş tarihi ${day(o.ordered_on)})`,
      o.received_at&&`Teslim alındı ${time(o.received_at)}`,o.cancelled_at&&`İptal ${time(o.cancelled_at)}: ${o.cancel_reason}`].filter(Boolean).join(' · ')}</p></div>
    <div className="flex flex-wrap gap-2">
     <button type="button" className={ghost} disabled={busy} onClick={()=>print(o.id)}>Sipariş formu</button>
     {canCreate&&o.status==='draft'&&<button type="button" className={ghost} onClick={()=>startEdit(o)}>Düzenle</button>}
     {canApprove&&o.status==='draft'&&<button type="button" className={button} disabled={busy} onClick={()=>act(o,'approve',{},'Sipariş onaylandı.')}>Onayla</button>}
     {canApprove&&o.status==='approved'&&<><button type="button" className={button} onClick={()=>setAction({name:'send',ordered_on:today()})}>Tedarikçiye gönder</button>
      <button type="button" className={ghost} disabled={busy} onClick={()=>act(o,'return-to-draft',{},'Sipariş taslağa döndü; düzenleyip yeniden onaylayın.')}>Taslağa döndür</button></>}
     {canApprove&&['draft','approved','sent'].includes(o.status)&&o.receipt==='none'&&<button type="button" className="text-xs text-red-700 underline" onClick={()=>setAction({name:'cancel',reason:''})}>İptal</button>}
     <button type="button" className={ghost} onClick={()=>setSelected(null)}>Kapat</button>
    </div>
   </div>
   {action&&<form className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3" onSubmit={e=>{e.preventDefault();
     if(action.name==='send') act(o,'send',{ordered_on:action.ordered_on},'Sipariş gönderildi; bağlı talepler "sipariş verildi" oldu.');
     else act(o,'cancel',{reason:action.reason.trim()},'Sipariş iptal edildi.');}}>
    {action.name==='send'?<Field label="Sipariş tarihi"><input type="date" className="field !py-2" required value={action.ordered_on} onChange={e=>setAction({...action,ordered_on:e.target.value})}/></Field>
     :<Field label="İptal gerekçesi"><input className="field !w-72 !py-2" required maxLength={1000} value={action.reason} onChange={e=>setAction({...action,reason:e.target.value})}/></Field>}
    <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button>
    {action.name==='send'&&<span className="w-full text-xs text-slate-500">Sipariş formunu yazdırıp / PDF alıp tedarikçiye iletin. Gönderimden sonra kalemler değişmez.</span>}
   </form>}
   <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
    {[['Beklenen teslim',day(o.expected_on)+(o.late?' (gecikti)':'')],['Ödeme şartı',o.payment_terms??'—'],['Teslim şartı',o.delivery_terms??'—'],['Toplam',money(o.total,o.currency)]].map(([k,v])=>
     <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className={'font-medium '+(k==='Beklenen teslim'&&o.late?'text-orange-400':'')}>{v}</dd></div>)}
   </dl>
   {o.notes&&<p className="mt-2 whitespace-pre-line text-sm text-slate-600">{o.notes}</p>}
   <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">#</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Talep</th>
     <th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">Gelen / kalan</th><th className="py-2 pr-3">Birim fiyat</th><th className="py-2 pr-3">Tutar</th><th className="py-2">Teslim</th></tr></thead>
    <tbody>{o.lines.map(l=><tr key={l.id} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3 font-semibold">{l.line_no}</td>
     <td className="py-2 pr-3"><span className="font-mono font-semibold">{l.item.code}</span><span className="block text-xs text-slate-500">{[l.item.name,l.item.material_grade,l.item.dimensions].filter(Boolean).join(' · ')}</span>
      {l.notes&&<span className="block text-xs text-slate-500">{l.notes}</span>}</td>
     <td className="py-2 pr-3">{l.request?<><span className="font-mono">{l.request.number}</span>{l.work_order&&<span className="block font-mono text-xs text-teal-800">{l.work_order.number}</span>}</>:'—'}</td>
     <td className="py-2 pr-3 font-semibold">{qty(l.quantity)}</td>
     <td className="py-2 pr-3">{qty(l.received_quantity)} / {qty(l.remaining)}</td>
     <td className="py-2 pr-3">{money(l.unit_price,o.currency)}</td>
     <td className="py-2 pr-3">{money(l.line_total,o.currency)}</td>
     <td className="py-2">{day(l.expected_on??o.expected_on)}</td></tr>)}</tbody></table></div>
   {o.receipts?.length>0&&<div className="mt-4"><h4 className="text-sm font-semibold">Mal kabuller</h4><ul className="mt-2 space-y-1 text-sm">{o.receipts.map(r=><li key={r.id}>
    Kalem {r.line_no} · <span className="font-mono">{r.gkk_number}</span> · Lot {r.lot_no}{r.heat_no?' / Heat '+r.heat_no:''} · {qty(r.quantity)} adet · {day(r.received_on)}{r.waybill_no?' · İrs. '+r.waybill_no:''}
    {' · '}{({quarantine:'karantinada (GKK bekliyor)',released:'serbest',rejected:'ret'})[r.status]}</li>)}</ul></div>}
  </article>}
  {!items?(busy?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:null):!items.length?<p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Sipariş yok.</p>:
  <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Sipariş</th><th className="py-2.5 pr-3">Tedarikçi</th><th className="py-2.5 pr-3">Kalem</th>
    <th className="py-2.5 pr-3">Toplam</th><th className="py-2.5 pr-3">Beklenen teslim</th><th className="py-2.5 pr-3">Mal kabul</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{items.map(x=>{const [label,tone]=STATUS[x.status];return <tr key={x.id} className={'cursor-pointer border-b border-stone-100 align-top hover:bg-stone-50 '+(selected?.id===x.id?'bg-teal-50':'')} onClick={()=>openOrder(x.id)}>
    <td className="py-3 pr-3"><button type="button" className="font-mono font-semibold text-teal-800 underline" onClick={e=>{e.stopPropagation();openOrder(x.id);}}>{x.number}</button>
     <span className="block text-xs text-slate-500">{time(x.created_at)}</span></td>
    <td className="py-3 pr-3">{x.supplier.code} · {x.supplier.name}</td>
    <td className="py-3 pr-3">{x.line_count}</td>
    <td className="py-3 pr-3 whitespace-nowrap">{money(x.total,x.currency)}</td>
    <td className="py-3 pr-3">{day(x.expected_on)}{x.late&&<span className="block text-xs text-orange-400">Gecikti</span>}</td>
    <td className="py-3 pr-3">{['sent','received'].includes(x.status)?RECEIPT[x.receipt]:'—'}</td>
    <td className="py-3"><Chip tone={tone}>{label}</Chip></td></tr>;})}</tbody></table></div>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — "Satın alma siparişleri" ekranı (K-099; admasol-erp-mes aktarımı Adım 21). Liste, taslak formu (kalemler, açık
 * talepleri kaleme bağlama), onay / taslağa dönüş / gönderim / iptal ve yazdırılabilir sipariş formu. Mal kabul Depo ekranında yapılır.
 * Düğmeler izne göre; asıl yetki ve tutar hesabı backend'dedir.
 */
