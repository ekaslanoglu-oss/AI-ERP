import { CriticalPart } from '../../../shared/critical.jsx';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import { commandKeys } from '../../../lib/api.js';
// Sevkiyat istekleri.
import { listShipments,readyShipments,getShipment,createShipment,shipmentAction } from '../api.js';
// Firma logosu (COC çıktısı).
import logo from '../../../assets/admasol-logo.png';
// Sevkiyat tanımlama etiketi çıktısı (firmanın Word şablonları).
import ShipmentLabels from '../shipment-labels.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const STATUS={draft:'Kalite onayı bekliyor',approved:'Denetim bekliyor',accepted:'Sevke hazır',shipped:'Sevk edildi',rejected:'Denetimde reddedildi',cancelled:'İptal'};
// K-122: kalemde müşteri muayenesi şartı yoksa kalite onaylı kayıt doğrudan sevk edilir.
const statusOf=s=>s.status==='approved'&&!s.inspection_required?'Sevke hazır (muayene şartı yok)':STATUS[s.status];
const shippable=s=>s.status==='accepted'||(s.status==='approved'&&!s.inspection_required);
// Ölçü sonucu (ekranda anlık gösterim; kesin sonuç sunucuda hesaplanır).
function verdict(c,cell) {
 if(c.kind==='attribute') return cell===''||cell===undefined?null:cell==='ok';
 const v=decimal(cell);
 if(!v||Number.isNaN(Number(v))) return null;
 return Number(v)>=Number(c.lower_limit)&&Number(v)<=Number(c.upper_limit);
}
const limits=c=>c.kind==='attribute'?'var / yok':`${qty(c.lower_limit)} – ${qty(c.upper_limit)}${c.unit?' '+c.unit:''}`;
const FILTERS={open:'Açık',shipped:'Sevk edilen',closed:'Ret / iptal',all:'Tümü'};
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const decimal=value=>String(value??'').trim().replace(',','.');
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Sevkiyat sekmesi (Adım 12): sevke hazır iş emirlerinden sevkiyat hazırlama, kalite onayı (COC), ana yüklenici denetimi, sevk ve COC çıktısı.
export default function ShipmentsPage({user,initialId=null,onSessionExpired}) {
 const can=code=>user.permissions.includes(code), manage=can('sales.shipments.manage'), quality=can('quality.inspections.decide');
 const [filters,setFilters]=useState({q:'',status:'open'}),[page,setPage]=useState(null),[ready,setReady]=useState(null),[item,setItem]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[draft,setDraft]=useState(null),[printing,setPrinting]=useState(false),[labels,setLabels]=useState(false);
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await listShipments({...current,offset});if(ticket!==pageTicket.current)return;setPage({...response,applied:current});if(manage){setReady(null);const result=await readyShipments();if(ticket===pageTicket.current)setReady(result.items);}}
  catch(e){if(ticket!==pageTicket.current)return;fail(e);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{load();if(initialId)open(initialId);},[]);// ilk yükleme; aramadan gelinirse kayıt açılır
 const open=id=>getShipment(id).then(d=>{setItem(d.item);setError('');setNotice('');}).catch(fail);
 // Komut: başarıda ayrıntı ve liste tazelenir.
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {const data=await work();keys.current.reset();setNotice(message);if(data?.item)setItem((await getShipment(data.item.id)).item);await load();return true;}
  catch(e){fail(e);if(e.code==='VERSION_CONFLICT'&&item)open(item.id);return false;}
  finally{setBusy(false);}
 }
 if(printing&&item?.certificate) return <Certificate item={item} onClose={()=>setPrinting(false)}/>;
 if(labels&&item) return <ShipmentLabels item={item} onClose={()=>setLabels(false)}/>;
 return <section aria-labelledby="shipments-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="shipments-title" className="font-semibold">Sevkiyat</h2>
  <p className="mt-2 text-sm text-slate-500">Son adımlardan geçen parçalar kısmi olarak sevk edilebilir. Sıra: sevkiyatı hazırla → kalite onayı (COC numarası verilir) → müşteri / ana yüklenici muayenesi (sipariş kaleminde şart varsa) → sevk et.
   Bütün adet sevk edilince iş emri tamamlanır, sipariş kalemi kapanır.</p>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {item?<Detail item={item} busy={busy} manage={manage} quality={quality} keys={keys} run={run} onBack={()=>{setItem(null);setNotice('');}} onPrint={()=>setPrinting(true)} onLabels={()=>setLabels(true)}/>:<>
   {/* Sevke hazır iş emirleri. */}
   {manage&&<div className="mt-6"><h3 className="text-sm font-semibold">Sevke hazır iş emirleri</h3>
    {ready&&!ready.length&&<p className="mt-2 text-sm text-slate-500">Sevk edilebilir adedi olan iş emri yok. Adet, sevkiyat adımından önceki adımda (ör. paketleme) sağlam kayıt girildikçe oluşur.</p>}
    {ready&&ready.length>0&&<div className="mt-2 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
     <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">İş emri</th><th className="py-2 pr-3">Parça</th><th className="py-2 pr-3">Müşteri / PO</th>
      <th className="py-2 pr-3">Termin</th><th className="py-2 pr-3">Sevk edilebilir</th><th/></tr></thead>
     <tbody>{ready.map(w=><tr key={w.id} className="border-b border-stone-100 align-top">
      <td className="py-2 pr-3 font-mono">{w.number}</td>
      <td className="py-2 pr-3"><span className="font-mono">{w.part_no}</span><CriticalPart show={w.part_critical}/><span className="block text-xs text-slate-500">{w.part_name} · kafile {w.lot_no??'—'}</span></td>
      <td className="py-2 pr-3">{w.customer_code}<span className="block text-xs text-slate-500">PO {w.customer_po??'bekleniyor'}</span></td>
      <td className="py-2 pr-3">{day(w.due_date)}</td>
      <td className="py-2 pr-3">{qty(w.available_quantity)} / {qty(w.quantity)}</td>
      <td className="py-2">{draft?.id===w.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
        const body={work_order_id:w.id,quantity:decimal(draft.quantity),notes:draft.notes.trim()||null,delivery_address:draft.delivery_address.trim()||null};
        run(()=>createShipment(body,keys.current.keyFor({create:body})),'Sevkiyat hazırlandı; kalite onayı bekliyor.').then(done=>{if(done)setDraft(null);});}}>
        <Field label="Adet"><input className="field !w-24 !py-2" inputMode="decimal" required value={draft.quantity} onChange={e=>setDraft({...draft,quantity:e.target.value})}/></Field>
        <Field label="Not"><input className="field !w-48 !py-2" maxLength={1000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></Field>
        {/* Müşterinin Sevk (yoksa Fatura) adresi otomatik gelir; değiştirilebilir. */}
        <Field label="Teslimat adresi" className="w-full"><textarea className="field !py-2" rows={2} maxLength={1000} value={draft.delivery_address}
         placeholder={w.default_delivery_address?'':'Müşteride Sevk veya Fatura adresi yok; elle yazın.'} onChange={e=>setDraft({...draft,delivery_address:e.target.value})}/></Field>
        <button className={button} disabled={busy}>Hazırla</button><button type="button" className={ghost} onClick={()=>setDraft(null)}>Vazgeç</button></form>
       :<button type="button" className={ghost} disabled={busy} onClick={()=>setDraft({id:w.id,quantity:String(Number(w.available_quantity)).replace('.',','),notes:'',
         delivery_address:w.default_delivery_address??''})}>Sevkiyat hazırla</button>}</td></tr>)}</tbody></table></div>}</div>}
   {/* Sevkiyat listesi. */}
   <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-8 grid gap-4 sm:grid-cols-4">
    <Field label="Ara (sevk no, COC no, iş emri, parça, PO, müşteri kodu)" className="sm:col-span-2"><input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></Field>
    <Field label="Durum"><select className="field" value={filters.status} disabled={busy} onChange={e=>setFilters({...filters,status:e.target.value})}>
     {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
    <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
   </form>
   {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan sevkiyat yok.</p>}
   {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Sevk no</th><th className="py-2 pr-3">İş emri / parça</th><th className="py-2 pr-3">Müşteri / PO</th>
     <th className="py-2 pr-3">Adet</th><th className="py-2 pr-3">COC no</th><th className="py-2 pr-3">Durum</th><th className="py-2">Sevk tarihi</th></tr></thead>
    <tbody>{page.items.map(s=><tr key={s.id} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>open(s.id)}>{s.number}</button></td>
     <td className="py-2 pr-3"><span className="font-mono">{s.work_order.number}</span><span className="block text-xs text-slate-500"><span className="font-mono">{s.line.part_no}</span><CriticalPart show={s.line.part_critical}/> · kafile {s.line.lot_no??'—'}</span></td>
     <td className="py-2 pr-3">{s.customer.code}<span className="block text-xs text-slate-500">PO {s.order.customer_po??'bekleniyor'}</span></td>
     <td className="py-2 pr-3">{qty(s.quantity)}</td><td className="py-2 pr-3 font-mono">{s.coc_number??'—'}</td><td className="py-2 pr-3">{statusOf(s)}</td><td className="py-2">{day(s.shipped_on)}</td></tr>)}</tbody></table></div>}
   {page&&(page.offset>0||page.has_more)&&<div className="mt-5 flex items-center gap-3 text-sm">
    {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
    <button className={ghost} disabled={busy||pendingFilters||!page.has_more} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
  </>}
 </section>;
}
// Sevkiyat ayrıntısı ve duruma göre eylemler.
function Detail({item,busy,manage,quality,keys,run,onBack,onPrint,onLabels}) {
 const s=item, [form,setForm]=useState(null);
 const act=(action,body,message)=>run(()=>shipmentAction(s.id,action,body,keys.current.keyFor({id:s.id,action,body})),message).then(done=>{if(done)setForm(null);});
 const set=(key,value)=>setForm({...form,[key]:value});
 const row=(label,value)=><div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5">{value||'—'}</dd></div>;
 const open=!['shipped','rejected','cancelled'].includes(s.status);
 return <div className="mt-6 space-y-5">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><button type="button" onClick={onBack} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Sevkiyatlar</button>
    <h3 className="mt-2 text-xl font-semibold"><span className="font-mono">{s.number}</span><span className="ml-3 rounded-full bg-stone-100 px-2.5 py-1 align-middle text-xs font-medium">{statusOf(s)}</span></h3></div>
   <div className="flex flex-wrap gap-2">{!['rejected','cancelled'].includes(s.status)&&<button type="button" className={ghost} onClick={onLabels}>Etiket yazdır</button>}
    {s.certificate&&<button type="button" className={ghost} onClick={onPrint}>COC yazdır</button>}</div>
  </div>
  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
   {row('İş emri',<span className="font-mono">{s.work_order.number}</span>)}{row('Parça',<><span className="font-mono">{s.line.part_no}</span>{s.line.drawing_revision?' rev. '+s.line.drawing_revision:''}<CriticalPart show={s.line.part_critical}/></>)}
   {row('Parça adı',s.line.part_name)}{row('Kafile no',s.line.lot_no)}{row('Müşteri',s.customer.code+' · '+s.customer.name)}{row('Müşteri PO',s.order.customer_po??'Bekleniyor (sevk edilemez)')}
   {row('Sevk adedi',qty(s.quantity)+' / sipariş '+qty(s.line.quantity))}{row('Hazırlayan',[s.created_by,time(s.created_at)].filter(Boolean).join(' · '))}
   {row('COC no',s.coc_number&&<span className="font-mono">{s.coc_number}</span>)}{row('Kalite onayı',s.quality_approved_by&&s.quality_approved_by+' · '+time(s.quality_approved_at))}
   {row('Müşteri muayenesi',s.inspection?(s.inspection.result==='accepted'?'Kabul':'Ret')+' · '+day(s.inspection.inspected_on)+(s.inspection.inspector_name?' · '+s.inspection.inspector_name:'')
    :s.inspection_required?'Şart (sevkten önce)':'Şart yok')}
   {s.inspection&&row('Sunulan / reddedilen',qty(s.inspection.presented_quantity)+' / '+(s.inspection.rejected_quantity?qty(s.inspection.rejected_quantity):'0'))}
   {s.inspection?.nonconformance&&row('Uygunsuzluk (red)',<span className="font-mono">{s.inspection.nonconformance.number}</span>)}
   {row('Denetimi kaydeden',s.inspection&&s.inspection.recorded_by)}{row('Sevk tarihi',s.shipped_on&&day(s.shipped_on))}{row('İrsaliye no',s.waybill_no)}{row('Taşıyıcı / teslim alan',s.carrier)}
   {row('Sevk eden',s.shipped_by)}
  </dl>
  {s.finished_sources?.length>0&&<p className="rounded-lg bg-stone-50 p-3 text-sm"><span className="font-semibold">Bitmiş ürün deposundan gelen parçalar: </span>{sources(s)}</p>}
  {s.inspection_measurements?.length>0&&<Measurements rows={s.inspection_measurements}/>}
  {[['Teslimat adresi',s.delivery_address],['Not',s.notes],['Kalite notu',s.quality_note],['Denetim notu',s.inspection?.note],['İptal gerekçesi',s.cancel_reason]].filter(([,v])=>v).map(([l,v])=><p key={l} className="rounded-lg bg-stone-50 p-3 text-sm"><span className="font-medium">{l}:</span> {v}</p>)}
  {/* Eylem düğmeleri. */}
  {!form&&<div className="flex flex-wrap gap-3">
   {s.status==='draft'&&(quality?<button type="button" className={button} disabled={busy} onClick={()=>setForm({name:'approve',note:''})}>Kalite onayı ver (COC)</button>
    :<p className="text-sm text-slate-500">Kalite onayını kalite izni olan hesap verir.</p>)}
   {s.status==='approved'&&(quality?<button type="button" className={s.inspection_required?button:ghost} disabled={busy}
     onClick={()=>setForm({name:'inspect',result:'accepted',inspected_on:today(),inspector_name:'',note:'',rejected_quantity:'',pieces:'0',cells:{}})}>
     {s.inspection_required?'Muayene sonucunu gir':'Muayene kaydı gir (isteğe bağlı)'}</button>
    :<p className="text-sm text-slate-500">Muayene sonucunu kalite izni olan hesap girer.</p>)}
   {shippable(s)&&manage&&(s.order.customer_po
    ?<button type="button" className={button} disabled={busy} onClick={()=>setForm({name:'ship',shipped_on:today(),waybill_no:'',carrier:''})}>Sevk et</button>
    :<span className="self-center rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Müşteri PO'su gelmedi: Siparişler ekranından PO girilmeden sevk edilemez.</span>)}
   {open&&manage&&<button type="button" className={ghost+' !border-red-300 text-red-700'} disabled={busy} onClick={()=>setForm({name:'cancel',reason:''})}>Sevkiyatı iptal et</button>}
  </div>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();const v=s.version, text=value=>value.trim()||null;
    if(form.name==='approve') act('approve',{version:v,note:text(form.note)},'Kalite onayı verildi; COC numarası atandı.');
    if(form.name==='inspect') {
     const measurements=[], count=Math.min(Math.max(Number(form.pieces)||0,0),50);
     for(let piece=1;piece<=count;piece++) for(const c of s.inspection_characteristics??[]) {
      const cell=form.cells[c.id+':'+piece];
      if(cell===undefined||cell==='') continue;
      measurements.push(c.kind==='attribute'?{characteristic_id:c.id,piece_no:piece,attribute_ok:cell==='ok'}:{characteristic_id:c.id,piece_no:piece,value:decimal(cell)});
     }
     const rejected=decimal(form.rejected_quantity);
     act('inspect',{version:v,result:form.result,inspected_on:form.inspected_on,inspector_name:text(form.inspector_name),note:text(form.note),rejected_quantity:rejected||null,measurements},
      (form.result==='accepted'?'Muayene kabulü kaydedildi; sevke hazır.':'Muayene reddi kaydedildi; reddedilmeyen adet yeniden sevk edilebilir.')+(rejected?' Reddedilen adet için uygunsuzluk raporu açıldı.':''));
    }
    if(form.name==='ship') act('ship',{version:v,shipped_on:form.shipped_on,waybill_no:text(form.waybill_no),carrier:text(form.carrier)},'Sevk edildi.');
    if(form.name==='cancel') act('cancel',{version:v,reason:form.reason.trim()},'Sevkiyat iptal edildi; adet yeniden sevk edilebilir.');}}>
   {form.name==='approve'&&<><h4 className="font-semibold">Kalite onayı</h4>
    <p className="text-sm text-slate-600">{qty(s.quantity)} adet için uygunluk onayı verilir ve sıradaki COC numarası atanır. Numara geri alınmaz.</p>
    <Field label="Kalite notu (isteğe bağlı)"><input className="field" maxLength={1000} value={form.note} onChange={e=>set('note',e.target.value)}/></Field></>}
   {form.name==='inspect'&&<InspectForm s={s} form={form} set={set} setForm={setForm}/>}
   {form.name==='ship'&&<><h4 className="font-semibold">Sevk et</h4>
    <div className="grid gap-4 sm:grid-cols-3">
     <Field label="Sevk tarihi"><input type="date" className="field" required value={form.shipped_on} onChange={e=>set('shipped_on',e.target.value)}/></Field>
     <Field label="İrsaliye no (isteğe bağlı)"><input className="field" maxLength={50} value={form.waybill_no} onChange={e=>set('waybill_no',e.target.value)}/></Field>
     <Field label="Taşıyıcı / teslim alan (isteğe bağlı)"><input className="field" maxLength={200} value={form.carrier} onChange={e=>set('carrier',e.target.value)}/></Field></div>
    <p className="text-sm text-slate-600">Sevk kaydı geri alınamaz. İrsaliye muhasebe programında kesilir; burada yalnız numarası yazılır.</p></>}
   {form.name==='cancel'&&<><h4 className="font-semibold">Sevkiyatı iptal et</h4>
    <Field label="Gerekçe"><input className="field" required maxLength={1000} value={form.reason} onChange={e=>set('reason',e.target.value)}/></Field>
    {s.coc_number&&<p className="text-sm text-amber-800">{s.coc_number} numarası bu kayıtta kalır ve yeniden kullanılmaz.</p>}</>}
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
 </div>;
}
// Müşteri / denetçi muayenesi formu (K-122): sonuç, reddedilen adet (UYG kendiliğinden açılır), örnek parça başına balon ölçüleri.
function InspectForm({s,form,set,setForm}) {
 const chars=s.inspection_characteristics??[], count=Math.min(Math.max(Number(form.pieces)||0,0),50), rejected=decimal(form.rejected_quantity);
 const needsNote=form.result==='rejected'||!!rejected;
 const setCell=(key,value)=>setForm({...form,cells:{...form.cells,[key]:value}});
 return <><h4 className="font-semibold">Müşteri / ana yüklenici muayenesi</h4>
  <p className="text-sm text-slate-600">Muayeneye sunulan: <strong>{qty(s.quantity)}</strong> adet.{s.inspection_required?'':' Bu kalemde muayene şartı yok; kayıt isteğe bağlıdır.'}</p>
  <div className="grid gap-4 sm:grid-cols-4">
   <Field label="Sonuç"><select className="field" value={form.result} onChange={e=>set('result',e.target.value)}><option value="accepted">Kabul</option><option value="rejected">Ret (sevkiyat kapanır)</option></select></Field>
   <Field label="Muayene tarihi"><input type="date" className="field" required value={form.inspected_on} onChange={e=>set('inspected_on',e.target.value)}/></Field>
   <Field label="Denetçi (isteğe bağlı)"><input className="field" maxLength={120} value={form.inspector_name} onChange={e=>set('inspector_name',e.target.value)}/></Field>
   <Field label="Reddedilen adet (varsa)"><input className="field" inputMode="decimal" value={form.rejected_quantity} placeholder="0" onChange={e=>set('rejected_quantity',e.target.value)}/></Field></div>
  <Field label={needsNote?'Gerekçe (zorunlu; uygunsuzluk raporuna yazılır)':'Not (isteğe bağlı)'}><input className="field" maxLength={1000} required={needsNote} value={form.note} onChange={e=>set('note',e.target.value)}/></Field>
  {form.result==='accepted'&&rejected&&<p className="text-sm text-amber-800">Kabulde sevk adedi {qty(Number(s.quantity)-Number(rejected))} olur; reddedilen {qty(rejected)} adet için uygunsuzluk raporu açılır.</p>}
  {form.result==='rejected'&&<p className="text-sm text-amber-800">Ret sevkiyatı kapatır.{rejected?` Reddedilen ${qty(rejected)} adet için uygunsuzluk raporu açılır; kalan adet yeniden sevk edilebilir.`:' Adedin tamamı yeniden sevk edilebilir.'}</p>}
  {chars.length>0?<div className="space-y-2">
   <Field label="Ölçülen örnek parça sayısı (en çok 50)" className="max-w-xs"><input type="number" min={0} max={50} className="field" value={form.pieces} onChange={e=>set('pieces',e.target.value)}/></Field>
   {count>0&&<div className="overflow-x-auto"><table className="text-left text-sm">
    <thead className="border-b border-stone-200 text-xs text-slate-500"><tr><th className="py-1 pr-3">Balon</th><th className="py-1 pr-3">Tolerans</th>
     {Array.from({length:count},(_,i)=><th key={i} className="py-1 pr-2">Parça {i+1}</th>)}</tr></thead>
    <tbody>{chars.map(c=><tr key={c.id} className="border-b border-stone-100">
     <td className="py-1 pr-3"><span className="font-mono">{c.balloon_no}</span>{c.description&&<span className="block text-xs text-slate-500">{c.description}</span>}</td>
     <td className="whitespace-nowrap py-1 pr-3 text-xs">{limits(c)}</td>
     {Array.from({length:count},(_,i)=>{const key=c.id+':'+(i+1), value=form.cells[key]??'', okay=verdict(c,value);
      const tone=okay===null?'':okay?' !border-teal-600':' !border-red-500 bg-red-50';
      return <td key={i} className="py-1 pr-2">{c.kind==='attribute'
       ?<select className={'field !w-24 !py-1'+tone} value={value} aria-label={`Balon ${c.balloon_no} parça ${i+1}`} onChange={e=>setCell(key,e.target.value)}><option value="">—</option><option value="ok">Uygun</option><option value="nok">Uygun değil</option></select>
       :<input className={'field !w-24 !py-1'+tone} inputMode="decimal" value={value} aria-label={`Balon ${c.balloon_no} parça ${i+1}`} onChange={e=>setCell(key,e.target.value)}/>}</td>;})}
    </tr>)}</tbody></table></div>}
   <p className="text-xs text-slate-500">Boş bırakılan hücre kaydedilmez. Tolerans dışı değer de kaydedilir; reddedilen adedi ayrıca yazın.</p></div>
   :<p className="text-sm text-slate-500">İş emri planında balon ölçüsü yok; yalnız sonuç ve adet kaydedilir.</p>}</>;
}
// Muayene ölçüleri (kayıttan sonra): parça × balon.
function Measurements({rows}) {
 const balloons=[...new Map(rows.map(r=>[r.characteristic_id,r.balloon_no])).entries()], pieces=[...new Set(rows.map(r=>r.piece_no))].sort((a,b)=>a-b);
 const at=new Map(rows.map(r=>[r.characteristic_id+':'+r.piece_no,r]));
 return <div className="overflow-x-auto"><h4 className="mb-2 text-sm font-semibold">Muayene ölçüleri</h4><table className="text-left text-sm">
  <thead className="border-b border-stone-200 text-xs text-slate-500"><tr><th className="py-1 pr-3">Balon</th>{pieces.map(p=><th key={p} className="py-1 pr-3">Parça {p}</th>)}</tr></thead>
  <tbody>{balloons.map(([id,balloon])=><tr key={id} className="border-b border-stone-100"><td className="py-1 pr-3 font-mono">{balloon}</td>
   {pieces.map(p=>{const r=at.get(id+':'+p);return <td key={p} className={'py-1 pr-3 '+(r?.result==='fail'?'font-semibold text-red-700':'')}>
    {r?(r.value!==null?qty(r.value):r.attribute_ok?'Uygun':'Uygun değil'):'—'}</td>;})}</tr>)}</tbody></table></div>;
}
const cell='border border-stone-500 px-2 py-1.5 align-top';
const head='border border-stone-500 bg-sky-50 px-2 py-1.5 text-left text-[9px] font-bold uppercase';
// Bitmiş ürün deposundan bu iş emrine geçen parçaların kaynağı (K-132); iş emrinin tamamı içindir, sevkiyat başına ayrılmaz.
const sources=s=>s.finished_sources.map(x=>`${qty(x.quantity)} adet · iş emri ${x.work_order_number}${x.lot_no?' · kafile '+x.lot_no:''} (${x.number})`).join(', ');
// COC (uygunluk sertifikası) çıktısı: sade form; firmanın şablonu geldiğinde ona göre düzenlenecek.
function Certificate({item,onClose}) {
 const s=item, c=s.certificate, row=(label,value)=><tr><th className={head+' w-1/3'}>{label}</th><td className={cell}>{value||'—'}</td></tr>;
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[210mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="mx-auto max-w-[210mm] bg-white p-[10mm] text-[11px] text-black shadow print:shadow-none">
   <table className="w-full border-collapse"><tbody><tr>
    <td className="w-1/4 border border-stone-600 p-2 text-center"><img src={logo} alt="Firma logosu" className="mx-auto h-[12mm] w-auto object-contain"/></td>
    <td className="border border-stone-600 p-2 text-center text-base font-bold">UYGUNLUK SERTİFİKASI<span className="block text-[10px] font-normal">CERTIFICATE OF CONFORMANCE</span></td>
    <td className="w-1/4 border border-stone-600 p-2 text-center font-mono text-sm font-bold">{c.coc_number}</td></tr></tbody></table>
   <table className="mt-4 w-full border-collapse"><tbody>
    {row('Üretici',[c.company.legal_name??c.company.short_name,c.company.address].filter(Boolean).join(' — '))}
    {row('Müşteri',s.customer.name)}{row('Teslimat adresi',s.delivery_address)}{row('Müşteri sipariş no (PO)',s.order.customer_po??'—')}{row('Parça no',s.line.part_no)}{row('Parça adı',s.line.part_name)}
    {row('Resim revizyonu',s.line.drawing_revision)}{row('Malzeme',s.line.material_grade)}{row('Kafile no',s.line.lot_no)}{row('İş emri no',s.work_order.number)}
    {s.finished_sources?.length>0&&row('Bu iş emrine stoktan eklenen parçalar',sources(s))}
    {row('Sevk no',s.number)}{row('Sevk adedi',qty(s.quantity))}{row('Belge tarihi',time(c.issued_at))}
   </tbody></table>
   <p className="mt-5 leading-5">Bu belgede tanımlanan ürünlerin, sipariş şartlarına, ilgili teknik resim ve şartnamelere uygun olarak üretildiğini, gerekli kontrol ve muayenelerden
    geçirildiğini ve kayıtlarının firmamızda saklandığını beyan ederiz.</p>
   {s.quality_note&&<p className="mt-3"><span className="font-bold">Not:</span> {s.quality_note}</p>}
   <table className="mt-8 w-full border-collapse"><tbody><tr>
    <td className={cell+' h-[26mm] w-1/2'}><span className="block text-[9px] font-bold uppercase">Kalite onayı</span>{c.approved_by}<span className="block">{time(c.issued_at)}</span></td>
    <td className={cell+' h-[26mm] w-1/2'}><span className="block text-[9px] font-bold uppercase">İmza / kaşe</span></td></tr></tbody></table>
  </article>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — "Sevkiyat" ekranı (Adım 12). Sevke hazır iş emirlerinden kısmi adetle sevkiyat hazırlanır; kalite onayı COC
 * numarasını verir; ana yüklenici denetimi kabul/ret girilir; kabul edilen sevkiyat sevk edilir. COC çıktısı sade formdur (tarayıcının yazdır/PDF'i).
 * Düğmeler izne göre görünür (sales.shipments.manage, quality.inspections.decide); asıl doğrulama ve yetki backend'dedir. Fiyat gösterilmez.
 */
