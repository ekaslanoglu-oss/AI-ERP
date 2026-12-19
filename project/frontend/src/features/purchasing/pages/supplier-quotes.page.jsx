import {allChoices} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Tedarikçi teklifi ve tedarikçi istekleri.
import { listSupplierQuotes,compareSupplierQuotes,getSupplierQuoteDocument,supplierQuoteAction,listSuppliers } from '../api.js';
// Yazdırılabilir teklif talebi formu (sipariş formuyla aynı FRM-05 düzeni).
import PurchaseOrderDocument from './order-document.jsx';
// Tedarikçiye giden e-posta (K-114).
import { SupplierEmail } from '../../external/index.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const small='rounded-lg bg-teal-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const text=value=>String(value??'').trim()||null;
const decimal=value=>String(value??'').trim().replace(',','.');
const money=(value,currency)=>value===null||value===undefined||value===''?'—':Number(value).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:4})+' '+(currency??'');
const STATUS={draft:['Hazırlanıyor','bg-slate-400/15 text-slate-300'],requested:['Cevap bekleniyor','bg-amber-400/15 text-amber-300'],answered:['Cevaplandı','bg-sky-400/15 text-sky-300'],
 selected:['Seçildi','bg-emerald-400/15 text-emerald-300'],not_selected:['Seçilmedi','bg-stone-400/15 text-stone-400'],cancelled:['İptal','bg-red-400/15 text-red-300']};
const KIND={material:'Malzeme',part:'Hazır parça',subcontract:'Fason',external_process:'Dış proses',service:'Hizmet / diğer'};
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const lineLabel=l=>l.item?`${l.item.code} · ${l.item.name}`:l.kind==='part'||l.kind==='service'?l.description:l.operation?`${l.work_order?.number??''} · ${l.operation.step_no}. adım ${l.operation.name??''}`:'';
const answeredStatus=q=>['answered','selected'].includes(q.status);
// Teklif isteklerini gruba göre toplar (aynı istekle açılan teklifler; grup no = ilk teklifin numarası).
const groupsOf=items=>{const map=new Map();for(const q of items){if(!map.has(q.group_no))map.set(q.group_no,[]);map.get(q.group_no).push(q);}return [...map.entries()];};
// Tedarikçi teklifleri (K-112): talep / kalem için birden çok tedarikçiden fiyat istenir; cevaplar (birim fiyat, teslim süresi) yan yana karşılaştırılır,
// seçilen teklif fiyatsız taslak siparişe çevrilir (K-110; fiyat teklifte kalır), diğerleri "seçilmedi" olur.
export default function SupplierQuotesPanel({user,onSessionExpired,refresh=0,openGroup=null,onOrderCreated}) {
 const can=code=>user.permissions.includes(code), canCreate=can('purchasing.supplier-quotes.create'), canSelect=can('purchasing.supplier-quotes.select')&&can('purchasing.orders.create');
 const [status,setStatus]=useState('active'),[items,setItems]=useState(null),[group,setGroup]=useState(null),[compare,setCompare]=useState(null);
 const [action,setAction]=useState(null),[suppliers,setSuppliers]=useState([]),[printing,setPrinting]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const listSequence=useRef(0);
 useEffect(()=>()=>{listSequence.current++;},[]);
 async function load(value=status){
  const ticket=++listSequence.current;
  setBusy(true);setError('');
  try{const result=await allChoices(listSupplierQuotes,{status:value});if(ticket===listSequence.current)setItems(result.items);}
  catch(e){if(ticket===listSequence.current)fail(e);}
  finally{if(ticket===listSequence.current)setBusy(false);}
 }
 async function openCompare(groupNo) {
  setBusy(true);setError('');setAction(null);
  try {setCompare(await compareSupplierQuotes(groupNo));setGroup(groupNo);}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();},[refresh]);// ilk yükleme ve teklif isteği açıldıktan sonra
 useEffect(()=>{if(openGroup){setNotice('');openCompare(openGroup);}},[openGroup]);
 async function run(quote,name,body,message) {
  setBusy(true);setError('');setNotice('');
  try {
   const result=await supplierQuoteAction(quote.id,name,body,keys.current.keyFor({id:quote.id,name,body}));
   keys.current.reset();setAction(null);setNotice(message(result));
   await Promise.all([load(),openCompare(group)]);
   if(name==='select'&&result.order)onOrderCreated?.(result.order.id);
  } catch(e){fail(e);}
  finally{setBusy(false);}
 }
 async function startAddSupplier() {
  setBusy(true);setError('');
  try {setSuppliers((await allChoices(listSuppliers)).items.filter(s=>s.active));setAction({name:'add-supplier',supplier_id:''});}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 async function print(id) {
  setBusy(true);setError('');
  try {setPrinting(await getSupplierQuoteDocument(id));}
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 if(printing) return <PurchaseOrderDocument doc={printing} onClose={()=>setPrinting(null)}/>;
 const quotes=compare?.items??[], lines=quotes[0]?.lines??[], closed=quotes.some(q=>q.status==='selected');
 // En düşük birim fiyat / toplam: yalnız aynı para biriminde cevaplanmış teklifler arasında işaretlenir.
 const priced=quotes.filter(q=>answeredStatus(q)&&q.currency);
 const sameCurrency=priced.length>1&&priced.every(q=>q.currency===priced[0].currency);
 const lowest=line=>{if(!sameCurrency)return null;
  const values=priced.map(q=>q.lines.find(l=>l.line_no===line.line_no)?.unit_price).filter(v=>v!==null&&v!==undefined).map(Number);
  return values.length>1?Math.min(...values):null;};
 const lowestTotal=sameCurrency?Math.min(...priced.map(q=>Number(q.total))):null;
 const target=action?.id?quotes.find(q=>q.id===action.id):null;
 const setLine=(i,changes)=>setAction({...action,lines:action.lines.map((x,j)=>j===i?{...x,...changes}:x)});
 return <div className="mt-6 rounded-2xl border border-stone-200 p-4">
  <div className="flex flex-wrap items-end justify-between gap-3">
   <div><h3 className="font-semibold">Tedarikçi teklifleri</h3>
    <p className="mt-1 max-w-3xl text-xs text-slate-500">Talepleri işaretleyip "Seçilenlerle teklif iste" deyin ve teklif istenecek tedarikçileri seçin (her tedarikçiye ayrı teklif talebi formu).
     Formu basıp gönderdikten sonra "İstendi" işaretleyin; tedarikçinin fiyatı gelince "Cevabı gir". Cevaplar yan yana karşılaştırılır; "Seç" teklifi taslak siparişe çevirir
     (siparişte fiyat yok, fiyat teklifte kalır) ve diğer teklifler "seçilmedi" olur.</p></div>
   <Field label="Göster"><select className="field !py-2" value={status} disabled={busy} onChange={e=>{setStatus(e.target.value);load(e.target.value);}}>
    <option value="active">Açık (hazırlanıyor, cevap bekleyen, cevaplanan)</option><option value="selected">Seçilen</option><option value="not_selected">Seçilmeyen</option>
    <option value="cancelled">İptal</option><option value="all">Tümü</option></select></Field>
  </div>
  {error&&<p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-3 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
  {compare&&<article className="mt-4 rounded-2xl border-2 border-teal-700 p-4" aria-label={'Teklif karşılaştırma '+compare.group_no}>
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h4 className="font-mono text-lg font-semibold">{compare.group_no} <span className="font-sans text-sm font-normal text-slate-500">· {quotes.length} tedarikçi</span></h4>
     <p className="mt-1 text-xs text-slate-500">{[quotes[0]?.created_by&&'Açan '+quotes[0].created_by,quotes[0]?.reply_by&&'Cevap için son tarih '+day(quotes[0].reply_by)].filter(Boolean).join(' · ')}</p>
     {quotes[0]?.notes&&<p className="mt-1 whitespace-pre-line text-sm text-slate-600">{quotes[0].notes}</p>}</div>
    <div className="flex flex-wrap gap-2">
     {canCreate&&!closed&&<button type="button" className={ghost} disabled={busy} onClick={startAddSupplier}>+ Tedarikçi ekle</button>}
     <button type="button" className={ghost} onClick={()=>{setCompare(null);setGroup(null);setAction(null);}}>Kapat</button></div>
   </div>
   {action?.name==='add-supplier'&&<form className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3" onSubmit={e=>{e.preventDefault();
     run(quotes[0],'add-supplier',{supplier_id:action.supplier_id},r=>`${r.number} açıldı (aynı kalemler, fiyatsız).`);}}>
    <Field label="Tedarikçi"><select className="field !py-2" required value={action.supplier_id} onChange={e=>setAction({...action,supplier_id:e.target.value})}><option value="">Seçin…</option>
     {suppliers.filter(s=>!quotes.some(q=>q.supplier.id===s.id&&q.status!=='cancelled')).map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}</option>)}</select></Field>
    <button className={button} disabled={busy}>Ekle</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>}
   <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm" style={{minWidth:`${420+quotes.length*210}px`}}>
    <thead className="align-top"><tr className="border-b border-stone-200">
     <th className="py-2 pr-3 text-xs uppercase tracking-wide text-slate-500">Kalem</th><th className="py-2 pr-3 text-xs uppercase tracking-wide text-slate-500">Adet</th>
     {quotes.map(q=><th key={q.id} className={'min-w-[200px] py-2 pr-3 font-normal '+(q.status==='selected'?'bg-emerald-50':'')}>
      <span className="block font-semibold">{q.supplier.code} · {q.supplier.name}</span>
      <span className="block font-mono text-xs text-slate-500">{q.number}</span>
      <span className="mt-1 flex flex-wrap items-center gap-1"><Chip tone={STATUS[q.status][1]}>{STATUS[q.status][0]}</Chip>
       {q.reply_late&&<span className="text-xs text-orange-400">Cevap gecikti</span>}{q.expired&&<span className="text-xs text-orange-400">Süresi doldu</span>}</span>
      <span className="mt-1 block text-xs text-slate-500">{[q.requested_on&&'İstendi '+day(q.requested_on),q.supplier_reference&&'Teklif '+q.supplier_reference,q.valid_until&&'Geçerli '+day(q.valid_until)].filter(Boolean).join(' · ')}</span>
      {q.order&&<button type="button" className="mt-1 block font-mono text-xs text-teal-800 underline" onClick={()=>onOrderCreated?.(q.order.id)}>{q.order.number}</button>}
      {q.close_reason&&<span className="mt-1 block text-xs text-slate-500">{q.close_reason}</span>}
      <span className="mt-2 flex flex-wrap gap-1">
       {['draft','requested'].includes(q.status)&&<button type="button" className="text-xs text-teal-800 underline" disabled={busy} onClick={()=>print(q.id)}>Teklif talebi formu</button>}
       {['draft','requested'].includes(q.status)&&(can('external.emails.read')||can('external.emails.send'))&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setAction({name:'email',id:q.id})}>E-posta</button>}
       {canCreate&&q.status==='draft'&&<button type="button" className={small} onClick={()=>setAction({name:'request',id:q.id,requested_on:today()})}>İstendi</button>}
       {canCreate&&['requested','answered'].includes(q.status)&&<button type="button" className={q.status==='requested'?small:'text-xs text-teal-800 underline'} onClick={()=>setAction({name:'answer',id:q.id,
        currency:q.currency??'TRY',supplier_reference:q.supplier_reference??'',valid_until:q.valid_until??'',payment_terms:q.payment_terms??'',delivery_terms:q.delivery_terms??'',
        lines:q.lines.map(l=>({id:l.id,unit_price:l.unit_price===null?'':String(l.unit_price).replace('.',','),lead_days:l.lead_days===null?'':String(l.lead_days)}))})}>
        {q.status==='requested'?'Cevabı gir':'Cevabı düzelt'}</button>}
       {canSelect&&q.status==='answered'&&!q.expired&&!closed&&<button type="button" className={small} disabled={busy} onClick={()=>setAction({name:'select',id:q.id})}>Seç → sipariş</button>}
       {canCreate&&['draft','requested','answered'].includes(q.status)&&<button type="button" className="text-xs text-red-700 underline" onClick={()=>setAction({name:'cancel',id:q.id,reason:''})}>İptal</button>}
      </span></th>)}
    </tr></thead>
    <tbody>{lines.map(line=>{const min=lowest(line);return <tr key={line.line_no} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3"><span className="block text-xs font-semibold text-slate-500">{line.line_no}. {KIND[line.kind]}</span><span className="font-semibold">{lineLabel(line)}</span>
      {line.request&&<span className="block font-mono text-xs text-slate-500">{line.request.number}</span>}
      {line.work_order&&line.kind!=='material'&&<span className="block font-mono text-xs text-teal-800">{line.work_order.number}</span>}
      {line.expected_on&&<span className="block text-xs text-slate-500">İstenen teslim {day(line.expected_on)}</span>}</td>
     <td className="py-2 pr-3 font-semibold">{qty(line.quantity)}</td>
     {quotes.map(q=>{const l=q.lines.find(x=>x.line_no===line.line_no), hasPrice=l&&l.unit_price!==null&&l.unit_price!==undefined;
      const best=min!==null&&hasPrice&&Number(l.unit_price)===min&&answeredStatus(q);
      return <td key={q.id} className={'py-2 pr-3 '+(q.status==='selected'?'bg-emerald-50':'')}>{!hasPrice?
       <span className="text-xs text-slate-400">{answeredStatus(q)?'Teklif yok':'—'}</span>
       :<><span className={'font-semibold '+(best?'text-emerald-600':'')}>{money(l.unit_price,q.currency)}</span>{best&&<span className="ml-1 text-xs text-emerald-600">en düşük</span>}
        <span className="block text-xs text-slate-500">Tutar {money(l.line_total,q.currency)}{l.lead_days!==null?` · ${l.lead_days} gün`:''}</span></>}</td>;})}
    </tr>;})}
    <tr className="align-top"><td className="py-2 pr-3 font-semibold" colSpan={2}>Toplam (teklif verilen kalemler)</td>
     {quotes.map(q=><td key={q.id} className={'py-2 pr-3 '+(q.status==='selected'?'bg-emerald-50':'')}>{q.total===null?'—':<>
      <span className={'font-semibold '+(lowestTotal!==null&&Number(q.total)===lowestTotal&&answeredStatus(q)?'text-emerald-600':'')}>{money(q.total,q.currency)}</span>
      <span className="block text-xs text-slate-500">{q.priced_line_count}/{q.line_count} kalem{q.max_lead_days!==null?` · en geç ${q.max_lead_days} gün`:''}</span>
      {(q.payment_terms||q.delivery_terms)&&<span className="block text-xs text-slate-500">{[q.payment_terms,q.delivery_terms].filter(Boolean).join(' · ')}</span>}</>}</td>)}</tr>
    </tbody></table></div>
   {priced.length>1&&!sameCurrency&&<p className="mt-2 text-xs text-amber-800">Teklifler farklı para biriminde; en düşük fiyat işaretlenmedi.</p>}
   {target&&action.name==='email'&&<div><p className="mt-4 text-sm font-semibold">{target.number} · {target.supplier.name}</p>
    <SupplierEmail user={user} documentType="supplier_quote" documentId={target.id} onSessionExpired={onSessionExpired} onClose={()=>setAction(null)}/></div>}
   {target&&action.name==='request'&&<form className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3" onSubmit={e=>{e.preventDefault();
     run(target,'request',{version:target.version,requested_on:action.requested_on},()=>`${target.number} tedarikçiye istendi.`);}}>
    <span className="w-full text-sm font-semibold">{target.number} · {target.supplier.name}</span>
    <Field label="İstek tarihi"><input type="date" className="field !py-2" required max={today()} value={action.requested_on} onChange={e=>setAction({...action,requested_on:e.target.value})}/></Field>
    <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button>
    <span className="w-full text-xs text-slate-500">Teklif talebi formunu yazdırıp / PDF alıp tedarikçiye iletin.</span></form>}
   {target&&action.name==='answer'&&<form className="mt-4 space-y-3 rounded-xl border-2 border-teal-700 p-3" onSubmit={e=>{e.preventDefault();
     run(target,'answer',{version:target.version,currency:action.currency,supplier_reference:text(action.supplier_reference),valid_until:action.valid_until||null,
      payment_terms:text(action.payment_terms),delivery_terms:text(action.delivery_terms),
      lines:action.lines.map(l=>({id:l.id,unit_price:decimal(l.unit_price)||null,lead_days:String(l.lead_days).trim()===''?null:String(l.lead_days).trim()}))},()=>`${target.number} cevabı kaydedildi.`);}}>
    <h4 className="text-sm font-semibold">{target.number} · {target.supplier.name} — tedarikçi cevabı</h4>
    <div className="grid gap-3 sm:grid-cols-5">
     <Field label="Para birimi"><select className="field !py-2" value={action.currency} onChange={e=>setAction({...action,currency:e.target.value})}>{['TRY','USD','EUR'].map(c=><option key={c}>{c}</option>)}</select></Field>
     <Field label="Tedarikçi teklif no"><input className="field !py-2" maxLength={80} value={action.supplier_reference} onChange={e=>setAction({...action,supplier_reference:e.target.value})}/></Field>
     <Field label="Geçerlilik"><input type="date" className="field !py-2" value={action.valid_until} onChange={e=>setAction({...action,valid_until:e.target.value})}/></Field>
     <Field label="Ödeme şartı"><input className="field !py-2" maxLength={200} value={action.payment_terms} onChange={e=>setAction({...action,payment_terms:e.target.value})}/></Field>
     <Field label="Teslim şartı"><input className="field !py-2" maxLength={200} value={action.delivery_terms} onChange={e=>setAction({...action,delivery_terms:e.target.value})}/></Field>
    </div>
    <div className="space-y-2">{target.lines.map((l,i)=><div key={l.id} className="grid items-end gap-2 sm:grid-cols-[1fr_10rem_8rem]">
     <span className="text-sm">{l.line_no}. {lineLabel(l)} · <span className="font-semibold">{qty(l.quantity)}</span> adet</span>
     <Field label="Birim fiyat"><input className="field !py-2" inputMode="decimal" placeholder="Teklif yoksa boş" value={action.lines[i].unit_price} onChange={e=>setLine(i,{unit_price:e.target.value})}/></Field>
     <Field label="Teslim (gün)"><input className="field !py-2" inputMode="numeric" value={action.lines[i].lead_days} onChange={e=>setLine(i,{lead_days:e.target.value})}/></Field></div>)}</div>
    <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></div></form>}
   {target&&action.name==='select'&&<form className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-emerald-50 p-3" onSubmit={e=>{e.preventDefault();
     run(target,'select',{version:target.version},r=>`${target.number} seçildi; taslak sipariş ${r.order.number} açıldı (fiyatsız). Diğer açık teklifler "seçilmedi" oldu.`);}}>
    <p className="w-full text-sm"><span className="font-semibold">{target.supplier.name}</span> teklifi ({money(target.total,target.currency)}) seçilsin mi? Teklif verilen {target.priced_line_count} kalemle
     taslak satın alma siparişi açılır; gruptaki diğer {quotes.filter(q=>q.id!==target.id&&['draft','requested','answered'].includes(q.status)).length} açık teklif "seçilmedi" olur.</p>
    <button className={button} disabled={busy}>Seç ve siparişe çevir</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>}
   {target&&action.name==='cancel'&&<form className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-stone-50 p-3" onSubmit={e=>{e.preventDefault();
     run(target,'cancel',{version:target.version,reason:action.reason.trim()},()=>`${target.number} iptal edildi.`);}}>
    <Field label={`${target.number} iptal gerekçesi`}><input className="field !w-72 !py-2" required maxLength={1000} value={action.reason} onChange={e=>setAction({...action,reason:e.target.value})}/></Field>
    <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>}
  </article>}
  {!items?<p className="mt-4 text-sm text-slate-500">Yükleniyor…</p>:!items.length?<p role="status" className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-4 text-center text-sm text-slate-500">
   {status==='active'?'Açık teklif isteği yok.':'Teklif yok.'}</p>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Teklif isteği</th><th className="py-2 pr-3">Tedarikçiler</th>
    <th className="py-2 pr-3">Kalem</th><th className="py-2">Cevap</th></tr></thead>
   <tbody>{groupsOf(items).map(([groupNo,list])=><tr key={groupNo} className={'cursor-pointer border-b border-stone-100 align-top hover:bg-stone-50 '+(group===groupNo?'bg-teal-50':'')} onClick={()=>openCompare(groupNo)}>
    <td className="py-2.5 pr-3"><button type="button" className="font-mono font-semibold text-teal-800 underline" onClick={e=>{e.stopPropagation();openCompare(groupNo);}}>{groupNo}</button>
     {list[0].reply_by&&<span className="block text-xs text-slate-500">Cevap {day(list[0].reply_by)}</span>}</td>
    <td className="py-2.5 pr-3"><span className="flex flex-wrap gap-1">{list.map(q=><span key={q.id} title={q.supplier.name}><Chip tone={STATUS[q.status][1]}>{q.supplier.code} · {STATUS[q.status][0]}</Chip></span>)}</span></td>
    <td className="py-2.5 pr-3">{list[0].line_count}</td>
    <td className="py-2.5">{list.filter(answeredStatus).length} / {list.filter(q=>q.status!=='cancelled').length}
     {list.some(q=>q.reply_late)&&<span className="block text-xs text-orange-400">Geciken cevap var</span>}</td></tr>)}</tbody></table></div>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — tedarikçi teklifleri bölümü (K-112). "Talepler ve siparişler" ekranının içinde durur (ayrı menü yok):
 * teklif istekleri gruplu listelenir; grup açılınca kalem × tedarikçi karşılaştırma tablosu, istendi / cevap / seçim / iptal / tedarikçi ekleme ve teklif talebi formu.
 * Teklif isteği formu sipariş formuyla ortaktır (orders.page.jsx). Düğmeler izne göre; asıl yetki ve tutar hesabı backend'dedir.
 */
