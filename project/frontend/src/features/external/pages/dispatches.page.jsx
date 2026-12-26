// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Dış proses istekleri.
import { listDispatches,readyDispatches,getDispatch,createDispatch,dispatchAction,listReceipts,decideReceipt,usableSuppliers } from '../api.js';
// Dış proses siparişleri sekmesi ve tedarikçiye e-posta (K-114).
import ExternalOrders from './orders.page.jsx';
import SupplierEmail from './emails.page.jsx';
// Firma logosu (FM-036 çıktısı).
import logo from '../../../assets/admasol-logo.png';
import { RefreshButton } from '../../../shared/refresh-button.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const daysBetween=(from,to)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);
const decimal=value=>String(value??'').trim().replace(',','.');
const text=value=>value.trim()||null;
const EXECUTION={external_process:'Dış proses',subcontract:'Fason',part:'Hazır parça',purchase:'Hazır parça'};
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
const TONE={ok:'bg-emerald-400/15 text-emerald-300',warn:'bg-amber-400/15 text-amber-300',risk:'bg-orange-400/15 text-orange-300',info:'bg-sky-400/15 text-sky-300',idle:'bg-slate-400/15 text-slate-300'};
// Gönderimin dönüş durumu (dışarıdaki parçalar tablosu).
function returnState(d) {
 if(d.status==='cancelled') return ['İptal',TONE.idle];
 if(d.status==='closed'&&Number(d.lost_quantity)>0) return [qty(d.lost_quantity)+' kayıp · Kapalı',TONE.risk];
 if(d.status==='closed') return ['Hepsi döndü',TONE.ok];
 if(!d.expected_return_on) return [Number(d.received_quantity)>0?'Kısmi döndü':'Dönüş tarihi yok',Number(d.received_quantity)>0?TONE.info:TONE.idle];
 const left=daysBetween(today(),d.expected_return_on);
 if(d.overdue) return [`${-left} gün gecikti`,TONE.risk];
 if(Number(d.received_quantity)>0) return ['Kısmi döndü',TONE.info];
 return [left===0?'Bugün dönmeli':`${left} gün kaldı`,left<=2?TONE.warn:TONE.idle];
}
// Dış proses ekranı: dışarıdaki parçalar, gönderilecekler, GKK bekleyenler, geçmiş; gönderim ayrıntısı ve FM-036 formu.
export default function ExternalPage({user,initialId=null,onSessionExpired}) {
 const can=code=>user.permissions.includes(code), send=can('external.dispatches.create'), receive=can('external.receipts.receive'), decide=can('external.receipts.decide-quality');
 const [tab,setTab]=useState('outside'),[outside,setOutside]=useState(null),[ready,setReady]=useState(null),[pending,setPending]=useState(null),[history,setHistory]=useState(null);
 const [suppliers,setSuppliers]=useState(null),[item,setItem]=useState(null),[printing,setPrinting]=useState(false),[q,setQ]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 async function load() {
  setBusy(true);setError('');
  try {
   setOutside((await listDispatches({status:'open',limit:100,q})).items);
   setPending((await listReceipts({status:'pending',limit:100})).items);
   if(send){setReady((await readyDispatches()).items);setSuppliers((await usableSuppliers()).items);}
   setHistory((await listDispatches({status:'all',limit:100,q})).items.filter(d=>d.status!=='open'));
  }
  catch(e){fail(e);}
  finally{setBusy(false);}
 }
 useEffect(()=>{load();if(initialId)open(initialId);},[]);// ilk yükleme; aramadan gelinirse kayıt açılır
 const open=id=>getDispatch(id).then(d=>{setItem(d.item);setError('');setNotice('');}).catch(fail);
 async function run(work,message,{reopen=true}={}) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);if(reopen&&data?.item?.id)setItem((await getDispatch(data.item.id)).item);await load();return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 if(printing&&item) return <ProcessForm item={item} onClose={()=>setPrinting(false)}/>;
 const outQty=(outside??[]).reduce((sum,d)=>sum+Number(d.outstanding_quantity),0), late=(outside??[]).filter(d=>d.overdue).length;
 const TABS=[['outside','Dışarıdaki parçalar',outside?.length],...(send?[['ready','Gönderilecekler',ready?.filter(r=>Number(r.operation.remaining)>0&&!r.operation.blocked).length]]:[]),
  ['gkk','GKK bekleyenler',pending?.length],['orders','Siparişler',null],['history','Geçmiş',null]];
 return <section aria-labelledby="external-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0 flex-[1_1_16rem]"><h2 id="external-title" className="font-semibold">Dış proses</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Dış proses ve fason adımlarına gelen parçalar onaylı tedarikçiye parça parça gönderilir. Dönen parça GKK'ya düşer;
     GKK'nın kabul ettiği adet depoya (Yarı mamul) girer ve depodan üretime verilince sonraki adıma geçer; ret uygunsuzluk açar.</p></div>
   {!item&&<RefreshButton before className={ghost} disabled={busy} onRefresh={load}/>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item?<Detail key={item.id+':'+item.version} user={user} onSessionExpired={onSessionExpired} closeLoss={can('external.dispatches.close-loss')} item={item} busy={busy} keys={keys} run={run} send={send} receive={receive} onBack={()=>{setItem(null);setNotice('');}} onPrint={()=>setPrinting(true)}/>:<>
   {/* Özet göstergeler. */}
   <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
    {[['Dışarıdaki parti',outside?.length??'…'],['Dışarıdaki adet',outside?qty(outQty):'…'],['Geciken parti',outside?late:'…',late?'text-orange-400':''],['GKK bekleyen',pending?.length??'…',pending?.length?'text-amber-400':'']]
     .map(([label,value,tone])=><div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"><p className="text-xs text-slate-500">{label}</p>
      <p className={'font-display mt-1 text-2xl font-semibold '+(tone??'')}>{value}</p></div>)}
   </div>
   {/* Sekmeler. */}
   <div role="tablist" className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">{TABS.map(([key,label,count])=><button key={key} role="tab" type="button" aria-selected={tab===key}
    onClick={()=>setTab(key)} className={'rounded-lg px-3.5 py-2 text-sm transition '+(tab===key?'bg-teal-800 font-semibold text-white':'text-slate-600 hover:bg-stone-100')}>
    {label}{count?<span className={'ml-2 rounded-full px-2 py-0.5 text-xs '+(tab===key?'bg-white/20':'bg-stone-200')}>{count}</span>:null}</button>)}</div>
   {(tab==='outside'||tab==='history')&&<form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load();}}>
    <Field label="Ara (DP no, iş emri, parça, firma, irsaliye)" className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={q} onChange={e=>setQ(e.target.value)}/></Field>
    <button className={button} disabled={busy}>Ara</button></form>}
   {tab==='outside'&&<OutsideTable rows={outside} onOpen={open}/>}
   {tab==='ready'&&<ReadyList rows={ready} suppliers={suppliers} busy={busy} keys={keys} run={run}/>}
   {tab==='gkk'&&<GkkList rows={pending} decide={decide} busy={busy} keys={keys} run={run} onOpen={open}/>}
   {tab==='history'&&<OutsideTable rows={history} onOpen={open} history/>}
   {tab==='orders'&&<ExternalOrders onSessionExpired={onSessionExpired}/>}
  </>}
 </section>;
}
// Dışarıdaki parçalar: hangi parça hangi firmada hangi işlemde; adet ilerlemesi ve dönüş durumu.
function OutsideTable({rows,onOpen,history=false}) {
 if(!rows) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 if(!rows.length) return <p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">
  {history?'Kapanmış veya iptal edilmiş gönderim yok.':'Şu an dışarıda parça yok.'}</p>;
 return <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[960px] text-left text-sm">
  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   <th className="py-2.5 pr-3">Parça</th><th className="py-2.5 pr-3">İşlem</th><th className="py-2.5 pr-3">Firma</th><th className="py-2.5 pr-3">Dönüş</th>
   <th className="py-2.5 pr-3">Gidiş</th><th className="py-2.5 pr-3">Beklenen dönüş</th><th className="py-2.5">Durum</th></tr></thead>
  <tbody>{rows.map(d=>{const [label,tone]=returnState(d), done=Math.min(100,Math.round(Number(d.received_quantity)/Math.max(1,Number(d.quantity))*100));
   return <tr key={d.id} onClick={()=>onOpen(d.id)} className="cursor-pointer border-b border-stone-100 align-top transition hover:bg-stone-50">
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{d.work_order.part_no}</span><span className="block text-xs text-slate-500">{d.work_order.part_name??''}</span>
     <span className="block font-mono text-xs text-teal-800">{d.number} · {d.work_order.number}</span></td>
    <td className="py-3 pr-3">{d.operation.name}<span className="block text-xs text-slate-500">{EXECUTION[d.operation.execution]}{d.operation.process_standard?' · '+d.operation.process_standard:''}</span></td>
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{d.supplier.code}</span><span className="block text-xs text-slate-500">{d.supplier.name}</span></td>
    <td className="py-3 pr-3"><div className="w-36"><div className="h-1.5 overflow-hidden rounded-full bg-stone-200"><div className="h-full rounded-full bg-teal-700" style={{width:done+'%'}}/></div>
     <span className="mt-1 block text-xs text-slate-500">{qty(d.received_quantity)} / {qty(d.quantity)} adet döndü</span></div></td>
    <td className="py-3 pr-3">{day(d.sent_on)}{d.waybill_no&&<span className="block text-xs text-slate-500">İrs. {d.waybill_no}</span>}</td>
    <td className="py-3 pr-3">{day(d.expected_return_on)}</td>
    <td className="py-3"><Chip tone={tone}>{label}</Chip></td></tr>;})}</tbody></table></div>;
}
// Gönderilecekler: üretimdeki iş emirlerinin dış proses / fason adımları; onaylı ve o işi yapabilen tedarikçiye gönderim.
function ReadyList({rows,suppliers,busy,keys,run}) {
 const [draft,setDraft]=useState(null);
 if(!rows) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 if(!rows.length) return <p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">Dış proses veya fason adımında bekleyen iş emri yok.</p>;
 // Adımı yapabilen tedarikçiler: dış proseste türü kartta seçili olanlar; fasonda fason işaretli olanlar.
 const capable=op=>(suppliers??[]).filter(s=>op.execution==='subcontract'?s.performs_subcontract:!op.process_type_id||s.process_types.some(x=>x.id===op.process_type_id));
 return <div className="mt-4 space-y-3">{rows.map(({work_order:w,operation:op,purchase_order_lines:orderLines=[]})=>{const list=capable(op), remaining=Number(op.remaining), key=op.id;
  return <div key={key} className="rounded-xl border border-stone-200 p-4">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><p className="font-semibold"><span className="font-mono">{w.part_no}</span> · {op.name}{w.is_urgent&&<span className="ml-2"><Chip tone={TONE.risk}>Acil</Chip></span>}</p>
     <p className="mt-1 text-xs text-slate-500"><span className="font-mono">{w.number}</span> · {w.customer_code} · {op.step_no}. adım · {EXECUTION[op.execution]}{op.process_standard?' · '+op.process_standard:''} · termin {day(w.due_date)}</p></div>
    <div className="text-right text-sm"><p><span className="font-display text-xl font-semibold">{qty(op.remaining)}</span> <span className="text-slate-500">adet gönderilebilir</span></p>
     <p className="text-xs text-slate-500">dışarıda {qty(op.open)} · GKK kabul {qty(op.accepted)}{Number(op.rejected)?` · ret ${qty(op.rejected)}`:''}</p></div>
   </div>
   {op.blocked?<p className="mt-3 text-sm text-amber-800">Önceki sipariş / ilk ürün adımı bitmeden gönderilemez.</p>
   :remaining<=0?<p className="mt-3 text-sm text-slate-500">{Number(op.open)>0?'Gönderilebilir adet yok; dışarıdaki parçaların dönüşü bekleniyor.':'Önceki adımdan sağlam parça gelince gönderilebilir.'}</p>
   :draft?.id===key?<form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6" onSubmit={e=>{e.preventDefault();
     // Sipariş kalemi seçilirse tedarikçi ve malzeme kaynağı kalemden gelir (K-111); siparişsiz fasonda malzeme kaynağı seçilir.
     const body={operation_id:op.id,supplier_id:draft.supplier_id,quantity:decimal(draft.quantity),sent_on:draft.sent_on,expected_return_on:draft.expected_return_on,waybill_no:text(draft.waybill_no),notes:text(draft.notes),
      purchase_order_line_id:draft.line_id||null,...(!draft.line_id&&['subcontract','part'].includes(op.execution)?{material_from:draft.material_from}:{})};
     run(()=>createDispatch(body,keys.current.keyFor({create:body})),'Gönderim kaydedildi. Formu ayrıntıdan yazdırabilirsiniz.').then(done=>{if(done)setDraft(null);});}}>
     <Field label="Satın alma siparişi (isteğe bağlı)" className="lg:col-span-2"><select className="field" value={draft.line_id} onChange={e=>{const line=orderLines.find(x=>x.id===e.target.value);
       setDraft(line?{...draft,line_id:line.id,supplier_id:line.order.supplier_id,material_from:line.material_from,quantity:String(Math.min(Number(line.remaining),remaining)).replace('.',',')}:{...draft,line_id:''});}}>
      <option value="">— Siparişsiz</option>{orderLines.map(x=><option key={x.id} value={x.id}>{x.order.number} / {x.line_no}. kalem · kalan {qty(x.remaining)}{x.kind==='subcontract'?' · '+(x.material_from==='supplier'?'malzeme tedarikçiden':'malzeme bizden'):''}</option>)}</select></Field>
     {op.execution==='part'&&<p className="text-sm text-slate-600 sm:col-span-2 lg:col-span-6">Hazır parça: gönderim yok. Kaydedince parça "dışarıda" görünür; gelince "Dönüşü kaydet" ile GKK'ya girer.</p>}
     {op.execution==='subcontract'&&<Field label="Malzeme" className="lg:col-span-2"><select className="field" disabled={Boolean(draft.line_id)} value={draft.material_from} onChange={e=>setDraft({...draft,material_from:e.target.value})}>
      <option value="ours">Bizden gönderiliyor</option><option value="supplier">Tedarikçinin malzemesi (gönderim yok)</option></select></Field>}
     <Field label="Tedarikçi" className="lg:col-span-2"><select className="field" required disabled={Boolean(draft.line_id)} value={draft.supplier_id} onChange={e=>setDraft({...draft,supplier_id:e.target.value})}>
      <option value="">Seçin…</option>{list.map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}{s.approval.effective==='conditional'?' (şartlı)':''}</option>)}</select></Field>
     <Field label="Adet"><input className="field" inputMode="decimal" required value={draft.quantity} onChange={e=>setDraft({...draft,quantity:e.target.value})}/></Field>
     <Field label={draft.material_from==='supplier'?'İş veriliş tarihi':'Gidiş tarihi'}><input type="date" className="field" required value={draft.sent_on} onChange={e=>setDraft({...draft,sent_on:e.target.value})}/></Field>
     <Field label="Beklenen dönüş (firmanın verdiği, isteğe bağlı)"><input type="date" className="field" min={draft.sent_on} value={draft.expected_return_on} onChange={e=>setDraft({...draft,expected_return_on:e.target.value})}/></Field>
     <Field label="İrsaliye no"><input className="field" maxLength={50} value={draft.waybill_no} onChange={e=>setDraft({...draft,waybill_no:e.target.value})}/></Field>
     <Field label="Not (formdaki ek notlar)" className="sm:col-span-2 lg:col-span-6"><input className="field" maxLength={1000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></Field>
     {!list.length&&<p className="text-sm text-amber-800 sm:col-span-2 lg:col-span-6">Bu işi yapabilen onaylı tedarikçi yok. Satın alma → Tedarikçiler ekranında firmanın yapabildiği işleri ve onay durumunu kontrol edin.</p>}
     <div className="flex gap-2 sm:col-span-2 lg:col-span-6"><button className={button} disabled={busy||!list.length}>{draft.material_from==='supplier'?'Kaydet (gelecek parça)':'Gönder'}</button><button type="button" className={ghost} onClick={()=>setDraft(null)}>Vazgeç</button></div>
    </form>
   :<button type="button" className={ghost+' mt-3'} disabled={busy} onClick={()=>setDraft({id:key,supplier_id:list.length===1?list[0].id:'',quantity:String(remaining).replace('.',','),
     sent_on:today(),expected_return_on:'',waybill_no:'',notes:'',line_id:'',material_from:op.execution==='part'?'supplier':'ours'})}>{op.execution==='part'?'Gelecek parçayı kaydet':op.execution==='subcontract'?'Fasona ver':'Dış prosese gönder'}</button>}
   {orderLines.length>0&&draft?.id!==key&&<p className="mt-2 text-xs text-teal-800">Bu adım için açık satın alma siparişi var: {orderLines.map(x=>x.order.number).join(', ')}</p>}
  </div>;})}</div>;
}
// GKK bekleyenler: dönen partiler; kabul + ret = gelen adet, ret UYG açar.
function GkkList({rows,decide,busy,keys,run,onOpen}) {
 const [form,setForm]=useState(null);
 if(!rows) return <p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>;
 if(!rows.length) return <p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">GKK kararı bekleyen dönüş yok.</p>;
 return <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">GKK no</th><th className="py-2.5 pr-3">Parça / işlem</th>
   <th className="py-2.5 pr-3">Firma</th><th className="py-2.5 pr-3">Gelen</th><th className="py-2.5 pr-3">Dönüş</th><th className="py-2.5">Karar</th></tr></thead>
  <tbody>{rows.map(r=><tr key={r.id} className="border-b border-stone-100 align-top">
   <td className="py-3 pr-3 font-mono font-semibold">{r.number}<button type="button" className="block font-mono text-xs text-teal-800 underline underline-offset-4" onClick={()=>onOpen(r.dispatch.id)}>{r.dispatch.number}</button></td>
   <td className="py-3 pr-3"><span className="font-mono">{r.dispatch.work_order.part_no}</span> · {r.dispatch.operation.name}<span className="block text-xs text-slate-500">{r.dispatch.work_order.number}{r.dispatch.operation.process_standard?' · '+r.dispatch.operation.process_standard:''}</span></td>
   <td className="py-3 pr-3">{r.dispatch.supplier.code}<span className="block text-xs text-slate-500">{r.dispatch.supplier.name}</span></td>
   <td className="py-3 pr-3 font-semibold">{qty(r.quantity)}</td>
   <td className="py-3 pr-3">{day(r.received_on)}<span className="block text-xs text-slate-500">{[r.waybill_no&&'İrs. '+r.waybill_no,r.certificate_no&&'Sert. '+r.certificate_no].filter(Boolean).join(' · ')}</span></td>
   <td className="py-3">{!decide?<span className="text-xs text-slate-500">Kararı kalite verir.</span>
    :form?.id===r.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
      const body={version:r.version,accepted_quantity:decimal(form.accepted),rejected_quantity:decimal(form.rejected),note:text(form.note)};
      run(()=>decideReceipt(r.id,body,keys.current.keyFor({id:r.id,body})),Number(body.rejected_quantity)>0?'GKK kararı kaydedildi; reddedilen adet için uygunsuzluk raporu açıldı. Kabul edilen parçalar Depo → Yarı mamul sekmesinde rafa alınıp üretime verilir.':'GKK kabulü kaydedildi. Parçalar Depo → Yarı mamul sekmesinde rafa alınıp üretime verilince sonraki adıma geçer.',{reopen:false})
       .then(done=>{if(done)setForm(null);});}}>
      <Field label="Kabul"><input className="field !w-20 !py-2" inputMode="decimal" required value={form.accepted} onChange={e=>{const accepted=e.target.value;
       setForm({...form,accepted,rejected:String(Math.max(0,Number(r.quantity)-Number(decimal(accepted)||0))).replace('.',',')});}}/></Field>
      <Field label="Ret"><input className="field !w-20 !py-2" inputMode="decimal" required value={form.rejected} onChange={e=>setForm({...form,rejected:e.target.value})}/></Field>
      <Field label={Number(decimal(form.rejected))>0?'Ret gerekçesi':'Not'}><input className="field !w-56 !py-2" maxLength={1000} required={Number(decimal(form.rejected))>0} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></Field>
      <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></form>
    :<button type="button" className={ghost} disabled={busy} onClick={()=>setForm({id:r.id,accepted:String(Number(r.quantity)).replace('.',','),rejected:'0',note:''})}>GKK kararı ver</button>}</td>
  </tr>)}</tbody></table>
  {decide&&<p className="mt-3 text-xs text-slate-500">GKK kararı için giriş hesabınız Tanımlar → Personel ekranında kalite bölümündeki bir personele bağlı olmalıdır; reddedilen adet için açılan UYG'de tespit eden olarak o kişi yazılır.</p>}
 </div>;
}
// Gönderim ayrıntısı: dönüşler, dönüş kaydı, iptal, FM-036 formu.
function Detail({item,user,onSessionExpired,closeLoss,busy,keys,run,send,receive,onBack,onPrint}) {
 const d=item, [form,setForm]=useState(null), [label,tone]=returnState(d);
 const act=(action,body,message)=>run(()=>dispatchAction(d.id,action,body,keys.current.keyFor({id:d.id,action,body})),message).then(done=>{if(done)setForm(null);});
 const row=(title,value)=><div><dt className="text-xs text-slate-500">{title}</dt><dd className="mt-0.5">{value||'—'}</dd></div>;
 return <div className="mt-6 space-y-5">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Dış proses</button>
    <h3 className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{d.number}</span><Chip tone={tone}>{label}</Chip></h3></div>
   {d.status!=='cancelled'&&<button type="button" className={ghost} onClick={onPrint}>Formu yazdır (FM-036)</button>}
  </div>
  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
   {row('Parça',<><span className="font-mono">{d.work_order.part_no}</span>{d.work_order.drawing_revision?' rev. '+d.work_order.drawing_revision:''}{d.work_order.part_name?' · '+d.work_order.part_name:''}</>)}
   {row('İş emri',<span className="font-mono">{d.work_order.number}</span>)}{row('Kafile',d.work_order.lot_no)}{row('Malzeme',d.work_order.material_grade)}
   {row('İşlem',`${d.operation.step_no}. adım · ${d.operation.name} (${EXECUTION[d.operation.execution]})`)}{row('Uygulanacak standart',d.operation.process_standard)}
   {row('Tedarikçi',d.supplier.code+' · '+d.supplier.name)}
   {row('Malzeme kaynağı',d.material_from==='supplier'?'Tedarikçinin malzemesi (gönderim yok)':'Bizden gönderildi')}{row('Satın alma siparişi',d.purchase_order?`${d.purchase_order.number} / ${d.purchase_order.line_no}. kalem`:'—')}{row('Gönderilen / dönen',qty(d.quantity)+' / '+qty(d.received_quantity)+' adet')}
   {row('Gidiş',day(d.sent_on)+(d.waybill_no?' · irs. '+d.waybill_no:''))}{row('Beklenen dönüş',day(d.expected_return_on))}{row('Gönderen',[d.created_by,time(d.created_at)].filter(Boolean).join(' · '))}
  </dl>
  {Number(d.lost_quantity)>0&&<section className="rounded-xl border border-amber-500 p-4">
   <h4 className="font-bold">Kayıpla kapatıldı · {qty(d.lost_quantity)} adet</h4>
   <p className="mt-1 break-words">{d.loss_reason}</p>
   <p className="mt-2 text-sm">{d.loss_by_name} · {time(d.closed_at)}</p>
  </section>}
  {[['Not',d.notes],['Sipariş notu (dış proses)',d.operation.process_notes],['İptal gerekçesi',d.cancel_reason]].filter(([,v])=>v).map(([l,v])=><p key={l} className="rounded-lg bg-stone-50 p-3 text-sm"><span className="font-medium">{l}:</span> {v}</p>)}
  {d.receipts.length>0&&<div><h4 className="text-sm font-semibold">Dönüşler</h4><div className="mt-2 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">GKK no</th><th className="py-2 pr-3">Tarih</th><th className="py-2 pr-3">Gelen</th>
    <th className="py-2 pr-3">İrsaliye / sertifika</th><th className="py-2">GKK</th></tr></thead>
   <tbody>{d.receipts.map(r=><tr key={r.id} className="border-b border-stone-100"><td className="py-2 pr-3 font-mono">{r.number}</td><td className="py-2 pr-3">{day(r.received_on)}</td>
    <td className="py-2 pr-3">{qty(r.quantity)}</td><td className="py-2 pr-3">{[r.waybill_no,r.certificate_no].filter(Boolean).join(' · ')||'—'}</td>
    <td className="py-2">{r.status==='pending'?<Chip tone={TONE.warn}>Karar bekliyor</Chip>:<>{qty(r.accepted_quantity)} kabul{Number(r.rejected_quantity)?<span className="text-orange-400"> · {qty(r.rejected_quantity)} ret</span>:''}</>}</td></tr>)}</tbody>
  </table></div></div>}
  {!form&&d.status==='open'&&<div className="flex flex-wrap gap-3">
   {receive&&<button type="button" className={button} disabled={busy} onClick={()=>setForm({name:'receive',quantity:String(Number(d.outstanding_quantity)).replace('.',','),received_on:today(),waybill_no:'',certificate_no:'',notes:''})}>Dönüşü kaydet</button>}
   {closeLoss&&Number(d.outstanding_quantity)>0&&<button type="button" className={ghost+' !border-amber-600'} disabled={busy}
    onClick={()=>setForm({name:'loss',reason:'',confirmed:false})}>Kalanı kayıp olarak kapat</button>}
   {send&&!d.receipts.length&&<button type="button" className={ghost+' !border-red-300 text-red-700'} disabled={busy} onClick={()=>setForm({name:'cancel',reason:''})}>Gönderimi iptal et</button>}
  </div>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    if(form.name==='loss'&&form.confirmed&&form.reason.trim()&&closeLoss&&!busy){
     act('close-loss',{version:d.version,quantity:d.outstanding_quantity,reason:form.reason.trim()},'Gönderim kayıp kaydıyla kapatıldı.');
     return;
    }
    if(form.name==='receive') act('receive',{version:d.version,quantity:decimal(form.quantity),received_on:form.received_on,waybill_no:text(form.waybill_no),certificate_no:text(form.certificate_no),notes:text(form.notes)},
     'Dönüş kaydedildi; parçalar GKK kararı bekliyor.');
    if(form.name==='cancel') act('cancel',{version:d.version,reason:form.reason.trim()},'Gönderim iptal edildi; adet yeniden gönderilebilir.');}}>
   {form.name==='receive'&&<><h4 className="font-semibold">Dönüşü kaydet</h4>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
     <Field label={`Gelen adet (en çok ${qty(d.outstanding_quantity)})`}><input className="field" inputMode="decimal" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
     <Field label="Dönüş tarihi"><input type="date" className="field" required min={d.sent_on} value={form.received_on} onChange={e=>setForm({...form,received_on:e.target.value})}/></Field>
     <Field label="Dönüş irsaliye no"><input className="field" maxLength={50} value={form.waybill_no} onChange={e=>setForm({...form,waybill_no:e.target.value})}/></Field>
     <Field label="Tedarikçi sertifika no"><input className="field" maxLength={100} value={form.certificate_no} onChange={e=>setForm({...form,certificate_no:e.target.value})}/></Field>
     <Field label="Not" className="sm:col-span-2 lg:col-span-4"><input className="field" maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field></div>
    {d.certificate_expected&&!form.certificate_no.trim()&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Bu siparişte tedarikçiden sertifika istendi, sertifika no girilmedi. Yine de kaydedebilirsiniz.</p>}
    <p className="text-sm text-slate-600">Gelen parçalar GKK numarasıyla karantinaya girer; kalite kararı verilene kadar sonraki adıma geçmez.</p></>}
   {form.name==='loss'&&<div className="space-y-3">
    <h4 className="font-bold">{d.number} · Kalan {qty(d.outstanding_quantity)} adet kayıp olarak kapatılacak</h4>
    <p>Parçalar daha sonra dönecekse gönderimi açık bırakın. Bu işlemden sonra bu gönderime yeni dönüş girilemez. Mevcut kalite ve depo işlemleri devam eder.</p>
    <Field label="Kayıp gerekçesi veya tutanak referansı"><input required maxLength={1000} className="field" value={form.reason}
     onChange={e=>setForm({...form,reason:e.target.value})}/></Field>
    <label className="flex items-center gap-2"><input type="checkbox" required checked={form.confirmed}
     onChange={e=>setForm({...form,confirmed:e.target.checked})}/>Kalan miktarın dönmeyeceğini doğruluyorum.</label>
   </div>}
   {form.name==='cancel'&&<><h4 className="font-semibold">Gönderimi iptal et</h4>
    <Field label="Gerekçe"><input className="field" required maxLength={1000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></Field></>}
   <div className="flex gap-2"><button className={button} disabled={busy||(form.name==='loss'&&(!form.confirmed||!form.reason.trim()))}>{form.name==='loss'?'Kaybı onayla ve kapat':'Kaydet'}</button><button type="button" disabled={busy} className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  {d.status==='open'&&(user.permissions.includes('external.emails.read')||user.permissions.includes('external.emails.send'))&&
   <SupplierEmail user={user} documentType="dispatch" documentId={d.id} onSessionExpired={onSessionExpired}/>}
 </div>;
}
// FM-036 Dış Proses İş Emri Formu (firmanın şablonu: iki nüsha, kesme çizgisi). Bilgiler gönderim kaydından ve siparişteki dış proses tanımından gelir.
const FORM={code:'FM-036',published:'08.09.2020',revision:'00  /  —'};
const cell='border border-black px-1.5 py-1 align-middle';
const head='border border-black bg-[#dbe5f1] px-1.5 py-1 text-center align-middle text-[8px] font-bold leading-tight';
const label=(tr,en)=><><span className="block font-bold">{tr}</span><span className="block text-[7px] italic">{en}</span></>;
function FormCopy({d,copy}) {
 const lines=[{part:d.work_order.part_no+(d.work_order.drawing_revision?' Rev. '+d.work_order.drawing_revision:''),qty:qty(d.quantity),material:d.work_order.material_grade,
  process:(d.operation.name||'').toLocaleUpperCase('tr-TR'),standard:d.operation.process_standard,remarks:[d.operation.process_notes,d.work_order.lot_no&&'Kafile '+d.work_order.lot_no].filter(Boolean).join(' · ')}];
 const empty=Array.from({length:6-lines.length});
 return <div className="text-[9px] leading-tight">
  <table className="w-full border-collapse"><tbody>
   <tr><td rowSpan={3} className={cell+' w-[25%] text-center'}><img src={logo} alt="Firma logosu" className="mx-auto h-[13mm] w-auto object-contain"/></td>
    <td rowSpan={2} className={cell+' text-center text-[13px] font-bold'}>DIŞ PROSES İŞ EMRİ FORMU</td><td className={cell+' w-[15%] font-bold'}>Doküman No</td><td className={cell+' w-[15%]'}>{FORM.code}</td></tr>
   <tr><td className={cell+' font-bold'}>Yayın Tarihi</td><td className={cell}>{FORM.published}</td></tr>
   <tr><td className={cell+' text-center text-[10px] italic'}>Out Process Work Order Form</td><td className={cell+' font-bold'}>Rev. No / Tarih</td><td className={cell}>{FORM.revision}</td></tr>
  </tbody></table>
  <p className="my-1 text-center text-[8px] font-bold tracking-wider">NÜSHA {copy}  /  Copy {copy}</p>
  <table className="w-full border-collapse"><tbody>
   <tr><td className={head+' w-[22%]'}>{label('İŞ EMRİ NO','Work Order No')}</td><td className={cell+' font-mono text-[11px] font-bold'}>{d.work_order.number}<span className="ml-2 text-[8px] font-normal">({d.number})</span></td>
    <td className={head+' w-[12%]'}>{label('TARİH','Date')}</td><td className={cell+' w-[22%] text-[10px]'}>{day(d.sent_on)}</td></tr>
   <tr><td className={head}>{label('TEDARİKÇİ FİRMA','Supplier')}</td><td colSpan={3} className={cell+' text-[10px] font-semibold'}>{d.supplier.name}</td></tr>
  </tbody></table>
  <p className="mt-1.5 border border-black bg-[#1f3864] py-1 text-center text-[9px] font-bold tracking-wide text-white">DIŞ PROSES ÖZELLİKLERİ   ·   Out Process Specifications</p>
  <table className="w-full border-collapse"><thead><tr>
   <th className={head+' w-[4%]'}>#</th><th className={head+' w-[17%]'}>{label('PARÇA NO','Part No')}</th><th className={head+' w-[8%]'}>{label('MİKTAR','Qty')}</th>
   <th className={head+' w-[14%]'}>{label('MALZEME','Material')}</th><th className={head+' w-[17%]'}>{label('UYGULANACAK PROSES','Applied Process')}</th>
   <th className={head+' w-[20%]'}>{label('UYGULANACAK İŞLEM VE STANDART','Applied Standard')}</th><th className={head}>{label('AÇIKLAMALAR','Remarks')}</th></tr></thead>
   <tbody>{lines.map((l,i)=><tr key={i} className="h-[6mm]"><td className={cell+' text-center'}>{i+1}</td><td className={cell+' font-mono'}>{l.part}</td><td className={cell+' text-center'}>{l.qty}</td>
    <td className={cell}>{l.material??''}</td><td className={cell}>{l.process}</td><td className={cell}>{l.standard??''}</td><td className={cell}>{l.remarks}</td></tr>)}
    {empty.map((_,i)=><tr key={'e'+i} className="h-[6mm]"><td className={cell+' text-center'}>{lines.length+i+1}</td><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/><td className={cell}/></tr>)}</tbody></table>
  <table className="mt-1.5 w-full border-collapse"><tbody><tr><td className={head+' w-[22%]'}>{label('EK NOTLAR','Additional Notes')}</td><td className={cell+' h-[9mm]'}>{d.notes??''}</td></tr></tbody></table>
  <p className="mt-1 text-[7.5px] italic">ⓘ  Teknik detaylar ekte sunulmuştur.  ·  Technical details are attached.</p>
  <table className="mt-1.5 w-full border-collapse"><tbody>
   <tr><td colSpan={2} className={head}>TESLİM EDEN  ·  Delivered by</td><td colSpan={2} className={head}>TESLİM ALAN  ·  Received by</td></tr>
   <tr className="h-[6mm]"><td className={head+' w-[14%]'}>{label('Ad Soyad','Name')}</td><td className={cell+' w-[36%]'}>{d.created_by??''}</td><td className={head+' w-[14%]'}>{label('Ad Soyad','Name')}</td><td className={cell}/></tr>
   <tr className="h-[10mm]"><td className={head}>{label('İmza','Signature')}</td><td className={cell}/><td className={head}>{label('İmza','Signature')}</td><td className={cell}/></tr>
   <tr className="h-[6mm]"><td className={head}>{label('Tarih','Date')}</td><td className={cell}>{day(d.sent_on)}</td><td className={head}>{label('Tarih','Date')}</td><td className={cell}/></tr>
  </tbody></table>
  <table className="mt-1.5 w-full border-collapse"><tbody><tr><td className={head+' w-[22%]'}>{label('AÇIKLAMA','Remarks')}</td>
   <td className={cell+' h-[8mm]'}>{[d.waybill_no&&'İrsaliye no: '+d.waybill_no,d.expected_return_on&&'Beklenen dönüş: '+day(d.expected_return_on)].filter(Boolean).join(' · ')}</td></tr></tbody></table>
 </div>;
}
function ProcessForm({item,onClose}) {
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="mx-auto max-w-[210mm] bg-white p-[7mm] text-black shadow print:shadow-none">
   <FormCopy d={item} copy={1}/>
   <p className="my-[4mm] text-center text-[9px] tracking-[2px] text-stone-500">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</p>
   <FormCopy d={item} copy={2}/>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — "Dış proses" ekranı (K-075…K-077, B05). Sekmeler: dışarıdaki parçalar (hangi parça hangi firmada hangi
 * işlemde; adet ilerlemesi, beklenen dönüş, gecikme), gönderilecekler (dış proses / fason adımları; onaylı ve o işi yapabilen tedarikçi, parça
 * parça, beklenen dönüş elle), GKK bekleyenler (kabul + ret; ret UYG açar), geçmiş. Ayrıntıda dönüş kaydı, iptal ve FM-036 Dış Proses İş Emri
 * Formu (firmanın şablonu, iki nüsha; parça, malzeme, proses, standart ve sipariş notu siparişteki dış proses tanımından gelir).
 * Düğmeler izne göre görünür; asıl yetki ve kurallar backend'dedir.
 */
