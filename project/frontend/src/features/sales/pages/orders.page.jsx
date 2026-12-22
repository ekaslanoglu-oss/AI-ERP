import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Sipariş ve teklif istekleri.
import { listOrders,getOrder,getOrderDocument,listOrderProcessTypes,orderAction,orderLineAction,getQuote } from '../api.js';
// Sipariş formu çıktısı.
import OrderDocument from './order-document.jsx';
// Çubuk / levha ölçü girişi (teklifle ortak).
import MaterialSize from '../../../shared/components/material-size.jsx';
// Kaydedilmemiş değişiklikler başka ekrana geçince kaybolmasın (bellekte, oturum boyunca).
import { rememberDraft,forgetDraft,restoreDraft } from '../../../shared/unsaved-drafts.js';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// İzinler.
import { SALES_PERMISSIONS as P,can } from '../permissions.js';
// Seçenek adları.
const STATUS={draft:'Taslak',confirmed:'Onaylandı',completed:'Tamamlandı',cancelled:'İptal'};
const STATUS_STYLE={draft:'bg-stone-100 text-slate-700',confirmed:'bg-teal-50 text-teal-800',completed:'bg-sky-50 text-sky-800',cancelled:'bg-stone-100 text-slate-500'};
const STAGES={pre:'Talaşlı imalat öncesi',post:'Talaşlı imalat sonrası'};
const FREIGHT={supplier:'Tarafımıza ait',customer:'Müşteriye ait'};
// Ortak sınıflar.
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-2 !py-2';
// Etiketli alan.
function Field({label,children,className=''}) {
 return <label className={'text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Sunucu ondalığı → giriş metni; giriş metni → API ondalığı.
const toInput=value=>value===null||value===undefined?'':(String(value).includes('.')?String(value).replace(/0+$/,'').replace(/\.$/,''):String(value)).replace('.',',');
const toDecimal=value=>String(value??'').trim().replace(',','.');
const num=value=>{const n=Number(toDecimal(value));return Number.isFinite(n)?n:0;};
const quantity=value=>Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?value.split('-').reverse().join('.'):'—';
const text=value=>value.trim()?value.trim():null;
// Bugün (YYYY-MM-DD, tarayıcı saatine göre): termin kutularında önceki günler seçilemez; asıl denetim sunucuda.
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
// Dış proses listesi düzenleyicisi.
function Processes({value,types,disabled,onChange}) {
 const set=(index,key,next)=>onChange(value.map((row,i)=>i===index?{...row,[key]:next}:row));
 const typeName=id=>types.find(t=>t.id===id)?.name;
 return <div className="space-y-2">
  {value.map((row,index)=><div key={index} className="flex flex-wrap items-end gap-2">
   <select className={small+' !w-36'} value={row.stage} disabled={disabled} onChange={e=>set(index,'stage',e.target.value)} aria-label="Aşama">
    {Object.entries(STAGES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
   <select className={small+' !w-44'} value={row.process_type_id} disabled={disabled} required onChange={e=>set(index,'process_type_id',e.target.value)} aria-label="Dış proses">
    <option value="">Seçin…</option>{types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
    {row.process_type_id&&!typeName(row.process_type_id)&&<option value={row.process_type_id}>{row.name??'Pasif tür'}</option>}</select>
   {/* Uygulanacak standart (K-070): iş emrindeki dış proses adımına kendiliğinden geçer. */}
   <input className={small+' !w-48'} value={row.standard??''} maxLength={200} disabled={disabled} placeholder="Standart (ör. MIL-A-8625 Tip II)" onChange={e=>set(index,'standard',e.target.value)} aria-label="Uygulanacak standart"/>
   <input className={small+' !w-52'} value={row.notes} maxLength={500} disabled={disabled} placeholder="Not (ör. siyah anodize)" onChange={e=>set(index,'notes',e.target.value)} aria-label="Not"/>
   {!disabled&&<button type="button" className={ghost} aria-label="Dış prosesi kaldır" onClick={()=>onChange(value.filter((_,i)=>i!==index))}>×</button>}
  </div>)}
  {!disabled&&value.length<20&&<select className={small+' !w-auto'} value="" onChange={e=>{const t=types.find(x=>x.id===e.target.value);if(t)onChange([...value,{process_type_id:t.id,stage:t.default_stage,standard:'',notes:''}]);}}>
   <option value="">+ Dış proses ekle…</option>{types.map(t=><option key={t.id} value={t.id}>{t.name} ({STAGES[t.default_stage].toLocaleLowerCase('tr-TR')})</option>)}</select>}
  {disabled&&!value.length&&<p className="text-xs text-slate-500">Dış proses yok.</p>}
 </div>;
}
// Kalem dış proseslerinin kısa gösterimi.
const processSummary=list=>list.length?list.map(p=>`${p.name}${p.standard?' – '+p.standard:''} (${p.stage==='pre'?'talaşlı imalat öncesi':'talaşlı imalat sonrası'})`).join(', '):'—';
// Ayrıntıyı taslak formuna çevirir.
const lineForm=line=>({key:line.id,id:line.id,quote_line_id:line.quote_line_id,part_no:line.part_no,description:line.description??'',drawing_revision:line.drawing_revision??'',
 quantity:toInput(line.quantity),unit_price:line.unit_price,due_date:line.due_date??'',lot_no:line.lot_no??'',material_grade:line.material_grade??'',material_standard:line.material_standard??'',material_size:line.material_size??'',
 customer_inspection_required:line.customer_inspection_required===true,processes:line.processes.map(p=>({process_type_id:p.process_type_id,name:p.name,stage:p.stage,standard:p.standard??'',notes:p.notes??''})),quote_quantity:line.quote_quantity,
 ordered_elsewhere:line.ordered_elsewhere,lot_no_reused:line.lot_no_reused,open:false});
const toForm=item=>({customer_po:item.customer_po??'',order_date:item.order_date,due_date:item.due_date??'',delivery_place:item.delivery_place??'',freight_by:item.freight_by??'',
 payment_terms:item.payment_terms??'',notes:item.notes??'',lines:item.lines.map(lineForm)});
const processBody=list=>list.map(p=>({process_type_id:p.process_type_id,stage:p.stage,standard:text(p.standard??''),notes:text(p.notes)}));
const toBody=(form,version)=>({version,customer_po:text(form.customer_po),order_date:form.order_date,due_date:form.due_date||null,delivery_place:text(form.delivery_place),freight_by:form.freight_by||null,
 payment_terms:text(form.payment_terms),notes:text(form.notes),lines:form.lines.map(line=>({...(line.id?{id:line.id}:{}),quote_line_id:line.quote_line_id,
  quantity:toDecimal(line.quantity),due_date:line.due_date||null,lot_no:text(line.lot_no),material_grade:text(line.material_grade),material_standard:text(line.material_standard),material_size:text(line.material_size),
  customer_inspection_required:line.customer_inspection_required===true,processes:processBody(line.processes)}))});
// Teklif adedi uyarısı: bu kalem + diğer siparişler teklif adedini aşıyor mu?
function overQuote(line,qty) {
 const total=num(qty)+Number(line.ordered_elsewhere||0);
 return total>Number(line.quote_quantity)?`Teklif adedi ${quantity(line.quote_quantity)}; diğer siparişlerle toplam ${quantity(total)}.`:null;
}
// Müşteri / denetçi muayenesi şartı (K-122): işaretliyse her sevkiyat, sevkten önce müşteri denetiminden kabul almalıdır.
function InspectionFlag({checked,disabled,onChange,compact=false}) {
 return <label className={'flex items-start gap-2 text-sm '+(compact?'mt-1 max-w-36 text-xs':'')}>
  <input type="checkbox" className="mt-0.5" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>
  <span>Müşteri muayenesi{!compact&&<span className="block text-xs text-slate-500">İşaretliyse her sevkiyat, sevk edilmeden önce müşteri / denetçi muayenesinden kabul almalıdır.</span>}</span></label>;
}
// Onaylı kalem için küçük formlar: bilgi düzenleme, termin değişikliği, iptal.
function LineAction({kind,line,orderDue,types,busy,onSubmit,onCancel}) {
 const [info,setInfo]=useState({lot_no:line.lot_no??'',material_grade:line.material_grade??'',material_standard:line.material_standard??'',material_size:line.material_size??'',
  customer_inspection_required:line.customer_inspection_required===true,
  processes:line.processes.map(p=>({process_type_id:p.process_type_id,name:p.name,stage:p.stage,standard:p.standard??'',notes:p.notes??''}))});
 const [due,setDue]=useState(line.due_date??''),[reason,setReason]=useState('');
 // Gerekçe isteyen eylemlerde gerekçe boşsa gönderilmez (düğme de kapalı).
 const needsReason=kind!=='update', ready=!needsReason||reason.trim().length>0;
 const submit=event=>{event?.preventDefault();event?.stopPropagation();if(busy||!ready)return;
  if(kind==='update') onSubmit({lot_no:text(info.lot_no),material_grade:text(info.material_grade),material_standard:text(info.material_standard),material_size:text(info.material_size),
   customer_inspection_required:info.customer_inspection_required,processes:processBody(info.processes)});
  else if(kind==='change-due') onSubmit({due_date:due||null,reason});
  else onSubmit({reason});};
 // Bu bölüm sipariş formunun (tablo satırı) içinde durur; iç içe <form> geçersizdir ve ana formu da gönderip kaydı bozuyordu.
 // Bu yüzden <form> değil: "Kaydet" düğmesi ve kutularda Enter tuşu yalnız bu bölümü gönderir, ana forma ulaşmaz.
 return <div role="group" aria-label="Kalem işlemi" onKeyDown={event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT')submit(event);}}
  className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
  {kind==='update'&&<><div className="grid gap-3 sm:grid-cols-3">
   <Field label="Kafile no"><input className={small} value={info.lot_no} maxLength={60} disabled={busy} onChange={e=>setInfo({...info,lot_no:e.target.value})}/></Field>
   <Field label="Malzeme cinsi"><input className={small} value={info.material_grade} maxLength={100} disabled={busy} onChange={e=>setInfo({...info,material_grade:e.target.value})}/></Field>
   <Field label="Malzeme standardı"><input className={small} value={info.material_standard} maxLength={100} placeholder="ör. AMS 4078" disabled={busy} onChange={e=>setInfo({...info,material_standard:e.target.value})}/></Field>
   <Field label="Malzeme ölçüsü"><MaterialSize value={info.material_size} disabled={busy} onChange={material_size=>setInfo({...info,material_size})}/></Field></div>
   <InspectionFlag checked={info.customer_inspection_required} disabled={busy} onChange={value=>setInfo({...info,customer_inspection_required:value})}/>
   <Processes value={info.processes} types={types} disabled={busy} onChange={processes=>setInfo({...info,processes})}/></>}
  {kind==='change-due'&&<div className="grid gap-3 sm:grid-cols-3"><Field label="Kalemin kendi termini (boş = sipariş termini)"><div className="flex gap-2">
   <input type="date" className={small} value={due} min={today()} disabled={busy} onChange={e=>setDue(e.target.value)}/>
   {due&&<button type="button" className={ghost} disabled={busy} onClick={()=>setDue('')} title={'Sipariş terminine uy ('+day(orderDue)+')'}>Temizle</button>}</div></Field>
   <Field label="Gerekçe (zorunlu)" className="sm:col-span-2"><input className={small} value={reason} maxLength={1000} required disabled={busy} onChange={e=>setReason(e.target.value)}/></Field></div>}
  {kind==='cancel'&&<Field label="İptal gerekçesi (zorunlu; iş emri de iptal olur)" className="block"><input className={small} value={reason} maxLength={1000} required disabled={busy} onChange={e=>setReason(e.target.value)}/></Field>}
  <div className="flex gap-2"><button type="button" className={button} disabled={busy||!ready} onClick={submit}>Kaydet</button><button type="button" className={ghost} disabled={busy} onClick={onCancel}>Vazgeç</button></div>
 </div>;
}
// Sipariş ekranı: taslakta tam düzenleme ve onay; onaylıda kalem bazlı eylemler.
function OrderEditor({id,user,onBack,onSessionExpired}) {
 const [item,setItem]=useState(null),[form,setForm]=useState(null),[saved,setSaved]=useState(''),[types,setTypes]=useState([]),[quoteLines,setQuoteLines]=useState([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[lineAction,setLineAction]=useState(null),[cancelling,setCancelling]=useState(false),[reason,setReason]=useState(''),
  [dueChange,setDueChange]=useState(null),[printing,setPrinting]=useState(null);
 const keys=useRef(commandKeys());
 const [poEntry,setPoEntry]=useState('');
 async function load() {
  try {
   const detail=(await getOrder(id)).item, next=toForm(detail), base=JSON.stringify(next), draft=restoreDraft('order:'+id,{version:detail.version,base});
   setItem(detail);setForm(draft?.form??next);setSaved(base);
   if(draft?.form) setNotice('Kaydedilmemiş değişiklikleriniz geri yüklendi. Kaydetmeyi unutmayın.');
   if(draft?.stale) setNotice('Sipariş siz başka ekrandayken değişti; kaydedilmemiş değişiklikleriniz uygulanamadı, son hâli gösteriliyor.');
   if(detail.status==='draft'&&can(user,P.quotesRead)) setQuoteLines((await getQuote(detail.quote.id)).item.lines);
  } catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();listOrderProcessTypes().then(data=>setTypes(data.items)).catch(()=>setTypes([]));},[id]);// id değişince yeniden yükle
 // Form her değiştiğinde kaydedilmemiş hâli bellekte tutulur (kaydedilince / geri alınınca silinir).
 useEffect(()=>{if(item&&form) rememberDraft('order:'+id,{version:item.version,base:saved,form});},[form,saved,item?.version]);// form değişince
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();forgetDraft('order:'+id);setLineAction(null);setCancelling(false);setReason('');setDueChange(null);setNotice(message);await load();}
  catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(['VERSION_CONFLICT','INVALID_ORDER_STATUS'].includes(e.code))load();}}
  finally{setBusy(false);}
 }
 const act=(action,body,message)=>run(()=>orderAction(id,action,body,keys.current.keyFor({action,body})),message);
 const lineAct=(lineId,action,body,message)=>run(()=>orderLineAction(id,lineId,action,body,keys.current.keyFor({lineId,action,body})),message);
 // Sipariş formu: kayıtlı (sunucudaki) bilgilerden üretilir.
 async function print() {
  setError('');setNotice('');
  try {setPrinting((await getOrderDocument(id)).item);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 if(printing) return <OrderDocument doc={printing} onClose={()=>setPrinting(null)}/>;
 if(!item||!form) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><p className="text-sm text-slate-500">{error||'Sipariş getiriliyor…'}</p></section>;
 const draft=item.status==='draft', editable=draft&&can(user,P.ordersUpdate), disabled=busy||!editable, dirty=JSON.stringify(form)!==saved;
 const set=(key,value)=>setForm({...form,[key]:value});
 const setLine=(index,line)=>set('lines',form.lines.map((row,i)=>i===index?line:row));
 const addQuoteLine=quoteLineId=>{const q=quoteLines.find(l=>l.id===quoteLineId);if(!q)return;
  set('lines',[...form.lines,{key:'new-'+crypto.randomUUID(),quote_line_id:q.id,part_no:q.part_no,description:q.description??'',drawing_revision:q.drawing_revision??'',quantity:toInput(q.quantity),
   unit_price:q.unit_price,due_date:'',lot_no:'',material_grade:'',material_standard:'',material_size:'',customer_inspection_required:false,processes:[],quote_quantity:q.quantity,
   // Teklifteki sipariş toplamından bu siparişin kayıtlı kalemleri düşülür (diğer siparişler; kalemin kendisi ayrıca eklenir).
   ordered_elsewhere:String(Math.max(Number(q.ordered_quantity??0)-item.lines.filter(l=>l.quote_line_id===q.id&&l.status!=='cancelled').reduce((s,l)=>s+Number(l.quantity),0),0)),
   lot_no_reused:false,open:true}]);};
 return <section className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6">
  <div><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Siparişler</button>
    <button type="button" className={ghost} disabled={busy||dirty} title={dirty?'Önce kaydedin':''} onClick={print}>Sipariş formu</button></div>
   <h2 className="mt-2 text-xl font-semibold">{item.work_order_number&&<span className="mr-3 font-mono">{item.work_order_number}</span>}{item.customer_po?<span>PO {item.customer_po}</span>:<span className="rounded-full bg-amber-400/15 px-2.5 py-1 align-middle text-xs font-semibold text-amber-300">PO bekleniyor</span>}
    <span className={'ml-3 rounded-full px-2.5 py-1 align-middle text-xs font-medium '+STATUS_STYLE[item.status]}>{STATUS[item.status]}</span></h2>
   <p className="mt-1 text-sm text-slate-500">{item.customer.code} · {item.customer.name} · Teklif <span className="font-mono">{item.quote.number}</span>{item.quote.revision>0&&`-R${item.quote.revision}`}
    {item.confirmation&&<> · Onay: {new Date(item.confirmation.at).toLocaleString('tr-TR')}, {item.confirmation.by.name}</>}</p></div>
  {/* K-105: PO sonradan gelir; onaylı siparişe bir kez girilir. Girilene kadar sevk edilemez. */}
  {!item.customer_po&&['confirmed','completed'].includes(item.status)&&<form className="flex flex-wrap items-end gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
   onSubmit={e=>{e.preventDefault();act('set-po',{version:item.version,customer_po:poEntry.trim()},'Müşteri PO numarası kaydedildi.');}}>
   <p className="w-full">Müşteri sipariş numarası (PO) henüz gelmedi. Üretim sürer; <strong>PO girilmeden sevk edilemez.</strong></p>
   {can(user,P.ordersUpdate)&&<><Field label="Gelen PO"><input className="field" value={poEntry} maxLength={100} required disabled={busy} onChange={e=>setPoEntry(e.target.value)}/></Field>
    <button className={button} disabled={busy||!poEntry.trim()}>PO'yu kaydet</button></>}</form>}
  {item.cancellation&&<p className="rounded-lg bg-stone-50 p-3 text-sm">İptal: {new Date(item.cancellation.at).toLocaleString('tr-TR')} · {item.cancellation.by.name} · {item.cancellation.reason}</p>}
  {draft&&<p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Taslak: sipariş terminini ve kalemlerin kafile no, malzeme ve dış proses bilgilerini girin, kaydedin ve onaylayın. Farklı termini olan kalemin tarihini ayrıca yazın; boş kalem sipariş terminine uyar. Onayda parça kartları açılır,
   siparişe iş emri numarası verilir (IE-{new Date().getFullYear()}-…) ve her kalem kendi iş emrini alır. Onaydan sonra adet ve fiyat değişmez.</p>}
  {/* Ana form yalnız taslak siparişi kaydeder; onaylı siparişte kalem işlemleri kendi bölümünden gönderilir. */}
  <form onSubmit={e=>{e.preventDefault();if(!editable||busy||!dirty)return;act('update',toBody(form,item.version),'Sipariş kaydedildi.');}} className="space-y-6">
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Müşteri sipariş no (PO)"><input className="field" value={form.customer_po} maxLength={100} placeholder="Boşsa: PO bekleniyor" disabled={disabled} onChange={e=>set('customer_po',e.target.value)}/></Field>
    <Field label="Sipariş tarihi"><input type="date" className="field" value={form.order_date} required disabled={disabled} onChange={e=>set('order_date',e.target.value)}/></Field>
    <Field label={draft?'Sipariş termini (onayda zorunlu)':'Sipariş termini'}>{draft
     ?<input type="date" className="field" value={form.due_date} min={today()} disabled={disabled} onChange={e=>set('due_date',e.target.value)}/>
     :<div className="flex items-center gap-2 pt-2"><strong>{day(item.due_date)}</strong>
      {item.original_due_date&&item.original_due_date!==item.due_date&&<span className="text-xs text-slate-500">ilk: {day(item.original_due_date)}</span>}
      {item.status==='confirmed'&&can(user,P.ordersChangeDue)&&!dueChange&&<button type="button" className={ghost+' !py-1'} disabled={busy} onClick={()=>setDueChange({due:item.due_date,reason:''})}>Değiştir</button>}</div>}</Field>
    <Field label="Nakliye"><select className="field" value={form.freight_by} disabled={disabled} onChange={e=>set('freight_by',e.target.value)}><option value="">—</option>{Object.entries(FREIGHT).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
    <Field label="Teslimat yeri"><input className="field" value={form.delivery_place} maxLength={200} disabled={disabled} onChange={e=>set('delivery_place',e.target.value)}/></Field>
    <Field label="Ödeme koşulları" className="lg:col-span-2"><input className="field" value={form.payment_terms} maxLength={300} disabled={disabled} onChange={e=>set('payment_terms',e.target.value)}/></Field>
    <Field label="Not" className="lg:col-span-2"><input className="field" value={form.notes} maxLength={4000} disabled={disabled} onChange={e=>set('notes',e.target.value)}/></Field>
   </div>
   <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-2">{draft?'#':'İş emri'}</th><th className="py-2 pr-2">Parça</th>
     <th className="py-2 pr-2">Adet</th><th className="py-2 pr-2">Termin</th><th className="py-2 pr-2">Kafile no</th><th className="py-2 pr-2">Malzeme</th>
     <th className="py-2 pr-2">Dış proses</th><th className="py-2"><span className="sr-only">İşlemler</span></th></tr></thead>
    <tbody>{form.lines.map((line,index)=>{const source=item.lines.find(l=>l.id===line.id), cancelled=source?.status==='cancelled', warn=draft?overQuote(line,line.quantity):null;
     return [<tr key={line.key} className={'border-b border-stone-100 align-top '+(cancelled?'text-slate-400 line-through':'')}>
      <td className="py-2 pr-2 pt-3 font-mono text-xs">{draft?index+1:source?.work_order?.number??'—'}{source?.work_order?.is_urgent&&<span className="ml-1 rounded bg-red-50 px-1 text-red-700 no-underline">acil</span>}</td>
      <td className="py-2 pr-2 pt-3"><span className="font-mono">{line.part_no}</span>{line.drawing_revision&&<span className="text-slate-500"> rev. {line.drawing_revision}</span>}
       {line.description&&<span className="block text-xs text-slate-500">{line.description}</span>}</td>
      <td className="py-2 pr-2">{draft?<input className={small+' !w-24'} inputMode="decimal" value={line.quantity} required disabled={disabled} onChange={e=>setLine(index,{...line,quantity:e.target.value})}/>
       :<span className="block pt-1">{quantity(line.quantity)}</span>}{warn&&<span className="mt-1 block max-w-40 text-xs text-amber-700">{warn}</span>}</td>
      <td className="py-2 pr-2">{draft?<><input type="date" className={small} value={line.due_date} min={today()} disabled={disabled} title="Boş = sipariş termini" onChange={e=>setLine(index,{...line,due_date:e.target.value})}/>
       {!line.due_date&&<span className="mt-1 block text-xs text-slate-500">sipariş: {day(form.due_date||null)}</span>}</>
       :<span className="block pt-1">{day(source?.effective_due_date)}{!source?.due_date&&<span className="block text-xs text-slate-500">sipariş termini</span>}
        {source?.effective_original_due_date&&source.effective_original_due_date!==source.effective_due_date&&<span className="block text-xs text-slate-500">ilk: {day(source.effective_original_due_date)}</span>}</span>}</td>
      <td className="py-2 pr-2">{draft?<input className={small+' !w-28'} value={line.lot_no} maxLength={60} disabled={disabled} onChange={e=>setLine(index,{...line,lot_no:e.target.value})}/>
       :<span className="block pt-1">{line.lot_no||'—'}</span>}
       {draft?<InspectionFlag compact checked={line.customer_inspection_required} disabled={disabled} onChange={value=>setLine(index,{...line,customer_inspection_required:value})}/>
        :line.customer_inspection_required&&<span className="mt-1 inline-block rounded bg-sky-50 px-1.5 text-xs text-sky-800">müşteri muayenesi</span>}
       {line.lot_no_reused&&<span className="mt-1 block max-w-36 text-xs text-amber-700">Bu kafile no aynı parçada başka siparişte de var.</span>}</td>
      <td className="py-2 pr-2">{draft?<div className="space-y-1"><input className={small+' !w-36'} value={line.material_grade} maxLength={100} placeholder="Cinsi" disabled={disabled} onChange={e=>setLine(index,{...line,material_grade:e.target.value})}/>
       <input className={small+' !w-36'} value={line.material_standard} maxLength={100} placeholder="Standardı" disabled={disabled} onChange={e=>setLine(index,{...line,material_standard:e.target.value})}/>
       <MaterialSize compact value={line.material_size} disabled={disabled} onChange={material_size=>setLine(index,{...line,material_size})}/></div>
       :<span className="block pt-1">{[line.material_grade,line.material_standard,line.material_size].filter(Boolean).join(' · ')||'—'}</span>}</td>
      <td className="py-2 pr-2 pt-3 text-xs">{processSummary(line.processes.map(p=>({...p,name:p.name??types.find(t=>t.id===p.process_type_id)?.name})))}</td>
      <td className="whitespace-nowrap py-2">
       {draft&&<button type="button" className={ghost} onClick={()=>setLine(index,{...line,open:!line.open})} aria-expanded={line.open}>{line.open?'Kapat':'Dış proses'}</button>}
       {editable&&<button type="button" className={ghost+' ml-1'} disabled={busy} aria-label="Kalemi çıkar" onClick={()=>set('lines',form.lines.filter((_,i)=>i!==index))}>×</button>}
       {item.status==='confirmed'&&!cancelled&&<span className="flex flex-col gap-1">
        {can(user,P.ordersUpdate)&&<button type="button" className={ghost} disabled={busy} onClick={()=>setLineAction({kind:'update',id:line.id})}>Bilgiler</button>}
        {can(user,P.ordersChangeDue)&&<button type="button" className={ghost} disabled={busy} onClick={()=>setLineAction({kind:'change-due',id:line.id})}>Termin</button>}
        {can(user,P.ordersCancel)&&<button type="button" className={ghost} disabled={busy} onClick={()=>setLineAction({kind:'cancel',id:line.id})}>İptal</button>}</span>}
      </td></tr>,
      draft&&line.open&&<tr key={line.key+'-p'} className="border-b border-stone-100"><td/><td colSpan={7} className="pb-3"><Processes value={line.processes} types={types} disabled={disabled} onChange={processes=>setLine(index,{...line,processes})}/></td></tr>,
      lineAction&&line.id&&lineAction.id===line.id&&<tr key={line.key+'-a'}><td/><td colSpan={7} className="pb-3"><LineAction kind={lineAction.kind} line={source} orderDue={item.due_date} types={types} busy={busy} onCancel={()=>setLineAction(null)}
       onSubmit={body=>lineAct(line.id,lineAction.kind,{version:item.version,...body},{update:'Kalem bilgileri kaydedildi.','change-due':'Kalem termini kaydedildi; ilk termin saklandı.',cancel:'Kalem ve iş emri iptal edildi.'}[lineAction.kind])}/></td></tr>];})}</tbody>
   </table></div>
   {editable&&quoteLines.length>0&&form.lines.length<100&&<select className={small+' !w-auto'} value="" disabled={busy} onChange={e=>addQuoteLine(e.target.value)}>
    <option value="">+ Tekliften kalem ekle…</option>{quoteLines.map(l=><option key={l.id} value={l.id}>{l.line_no}. {l.part_no} — {quantity(l.quantity)} adet</option>)}</select>}
   {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
   <div className="flex flex-wrap gap-2">
    {editable&&<button className={button} disabled={busy||!dirty}>{busy?'Kaydediliyor…':'Kaydet'}</button>}
    {editable&&dirty&&<button type="button" className={ghost} disabled={busy} onClick={()=>{if(window.confirm('Kaydedilmemiş değişiklikler geri alınsın mı?')){setForm(JSON.parse(saved));setNotice('');}}}>Değişiklikleri geri al</button>}
    {draft&&can(user,P.ordersConfirm)&&<button type="button" className={button} disabled={busy||dirty} title={dirty?'Önce kaydedin':''}
     onClick={()=>act('confirm',{version:item.version},'Sipariş onaylandı; iş emirleri açıldı.')}>Siparişi onayla</button>}
    {['draft','confirmed'].includes(item.status)&&can(user,P.ordersCancel)&&!cancelling&&<button type="button" className={ghost} disabled={busy} onClick={()=>setCancelling(true)}>Siparişi iptal et</button>}
    {draft&&dirty&&<span className="self-center text-xs text-slate-500">Onaylamadan önce kaydedin.</span>}
   </div>
  </form>
  {dueChange&&<form onSubmit={e=>{e.preventDefault();act('change-due',{version:item.version,due_date:dueChange.due,reason:dueChange.reason},'Sipariş termini değiştirildi; ilk termin saklandı.');}}
   className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
   <h4 className="text-sm font-semibold">Sipariş terminini değiştir</h4>
   <p className="text-xs text-slate-600">Kendi termini olmayan bütün kalemler ve iş emirleri yeni tarihe uyar. Kendi termini olan kalemler değişmez.</p>
   <div className="grid gap-3 sm:grid-cols-3"><Field label="Yeni sipariş termini"><input type="date" className="field" value={dueChange.due} min={today()} required disabled={busy} onChange={e=>setDueChange({...dueChange,due:e.target.value})}/></Field>
    <Field label="Gerekçe (zorunlu)" className="sm:col-span-2"><input className="field" value={dueChange.reason} maxLength={1000} required disabled={busy} onChange={e=>setDueChange({...dueChange,reason:e.target.value})}/></Field></div>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} disabled={busy} onClick={()=>setDueChange(null)}>Vazgeç</button></div>
  </form>}
  {cancelling&&<form onSubmit={e=>{e.preventDefault();act('cancel',{version:item.version,reason},'Sipariş iptal edildi.');}} className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
   <Field label={item.status==='confirmed'?'İptal gerekçesi (açık kalemler ve iş emirleri de iptal olur)':'İptal gerekçesi'} className="block">
    <textarea className="field" rows={2} value={reason} maxLength={1000} required disabled={busy} onChange={e=>setReason(e.target.value)}/></Field>
   <div className="flex gap-2"><button className={button} disabled={busy}>İptal et</button><button type="button" className={ghost} disabled={busy} onClick={()=>setCancelling(false)}>Vazgeç</button></div>
  </form>}
 </section>;
}
// Siparişler sekmesi: liste ve süzgeçler. Yeni sipariş teklif ekranından ("Siparişe dönüştür") açılır.
export default function OrdersPage({user,onSessionExpired,initialId=null}) {
 const [filters,setFilters]=useState({q:'',status:''}),[page,setPage]=useState(null),[open,setOpen]=useState(initialId),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await listOrders({...current,offset});if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 useEffect(()=>{if(initialId)setOpen(initialId);},[initialId]);
 if(open) return <OrderEditor id={open} user={user} onSessionExpired={onSessionExpired} onBack={()=>{setOpen(null);load();}}/>;
 return <section aria-labelledby="orders-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="orders-title" className="font-semibold">Siparişler</h2>
  <p className="mt-2 text-sm text-slate-500">Sipariş, müşterinin kabul ettiği tekliften "Siparişe dönüştür" ile açılır ve müşterinin sipariş numarasıyla (PO) izlenir. Onayda siparişe iş emri numarası verilir.</p>
  <form onSubmit={event=>{event.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <Field label="Ara (PO, iş emri no, müşteri, parça no, kafile)" className="sm:col-span-2"><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
   <Field label="Durum"><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}><option value="">Tümü</option>
    {Object.entries(STATUS).map(([s,l])=><option key={s} value={s}>{l}</option>)}</select></Field>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan sipariş bulunamadı.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-4">İş emri no</th><th className="py-2 pr-4">PO</th><th className="py-2 pr-4">Müşteri</th>
    <th className="py-2 pr-4">Sipariş tarihi</th><th className="py-2 pr-4">En yakın termin</th><th className="py-2 pr-4">Durum</th><th className="py-2"><span className="sr-only">Aç</span></th></tr></thead>
   <tbody>{page.items.map(item=><tr key={item.id} className="border-b border-stone-100">
    <td className="py-3 pr-4 font-mono">{item.work_order_number??'—'}</td>
    <td className="py-3 pr-4">{item.customer_po??<span className="font-semibold text-amber-300">PO bekleniyor</span>}<span className="block text-xs text-slate-500">Teklif {item.quote.number} · {item.line_count} kalem</span></td>
    <td className="py-3 pr-4">{item.customer.name}<span className="block text-xs text-slate-500">{item.customer.code}</span></td>
    <td className="py-3 pr-4">{day(item.order_date)}</td><td className="py-3 pr-4">{day(item.nearest_due)}</td>
    <td className="py-3 pr-4"><span className={'rounded-full px-2.5 py-1 text-xs font-medium '+STATUS_STYLE[item.status]}>{STATUS[item.status]}</span></td>
    <td className="py-3"><button type="button" onClick={()=>setOpen(item.id)} className="text-sm font-medium text-teal-800 underline underline-offset-4">Aç</button></td>
   </tr>)}</tbody></table></div>}
  {page&&page.total>page.limit&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{Math.min(page.offset+page.limit,page.total)} / {page.total}</span>
   <button className={ghost} disabled={busy||pendingFilters||page.offset+page.limit>=page.total} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  {busy&&<p role="status" className="mt-5 text-sm text-slate-500">Siparişler getiriliyor…</p>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — "Siparişler" ekranı (Adım 09).
 * Liste (PO, iş emri no, müşteri, parça no, kafile araması; durum süzgeci). Sipariş ekranında taslakta başlık ve kalemler (adet,
 * kafile no, malzeme cinsi/ölçüsü, talaşlı imalat öncesi/sonrası dış prosesler; termin üstte, kalemde isteğe bağlı) düzenlenir, tekliften kalem eklenir ve sipariş
 * onaylanır. Onaylıda her kalemin iş emri numarası görünür; kalem bilgileri, termin (gerekçeli; ilk termin saklanır) ve iptal
 * kalem bazlıdır. Teklif adedi aşımı ve kafile no tekrarı uyarıdır, engel değildir. Asıl yetki ve kurallar backend'dedir.
 */
