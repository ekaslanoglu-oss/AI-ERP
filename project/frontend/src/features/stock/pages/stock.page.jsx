import {calibrationDate as months,ledgerPage,latestRequest} from '../../../lib/stock-view.js';
import {filtersPending,openJobs} from '../../../lib/page-data.js';
// React kancaları.
import { Fragment, useEffect, useRef, useState } from 'react';
// Komut anahtarı üretici.
import {collectPages} from '../../../lib/collect-pages.js';
// Depoya henüz konmamış yarı mamul satırının kimliği yoktur (id null); o satır GKK kaydıyla tanınır.
const allRows=(load,filters)=>collectPages(offset=>load({...filters,limit:100,offset}),row=>row.id??(row.receipt?.id!=null?'receipt:'+row.receipt.id:null));
import Tools from './tools.jsx';
import Documents from './documents.jsx';
// Bitmiş ürün deposu (K-132).
import FinishedGoods from './finished-goods.jsx';
import { commandKeys } from '../../../lib/api.js';
// Hammadde biçimi ve ölçüsü (Çubuk / Levha; teklif ve siparişle ortak bileşen).
import MaterialSize from '../../../shared/components/material-size.jsx';
// Depo istekleri.
import { listItems,listItemKinds,createItemKind,updateItemKind,deleteItemKind,itemCodePreview,createItem,updateItem,listLocations,getLocation,createLocation,updateLocation,listLots,receiveLot,lotAction,listRequests,createRequest,cancelRequest,toPurchasing,activePurchaseRequests,listReservations,reserve,reservationAction,returnIssue,listMovements,listInstruments,getInstrument,createInstrument,instrumentAction,listSemiFinished,storeSemiFinished,issueSemiFinished,openWorkOrders,listLedger,listReceivers,suppliers as listSuppliers,receivableOrderLines,allReceivableOrderLines,orderedPurchaseRequests } from '../api.js';
import { RefreshButton } from '../../../shared/refresh-button.jsx';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const decimal=value=>String(value??'').trim().replace(',','.');
const text=value=>value.trim()||null;
// Stok türleri (K-109) sunucudan gelir; ad bulunamazsa sistem türünün eski adı gösterilir.
const KINDS={raw_material:'Hammadde',cutting_tool:'Kesici takım',holder:'Tutucu',consumable:'Sarf'};
const USAGES={raw_material:'Hammadde gibi (ölçü girişi, iş emri malzemesi)',tool:'Takım gibi (operasyon föyü takım listesi)',other:'Diğer'};
const kindLabel=item=>item.kind_name??KINDS[item.kind]??item.kind;
const LOT={quarantine:['Karantina (GKK bekliyor)','bg-amber-400/15 text-amber-300'],held:['Kalite blokajı','bg-red-400/15 text-red-300'],released:['Serbest','bg-emerald-400/15 text-emerald-300'],rejected:['Ret','bg-orange-400/15 text-orange-300']};
// Hareket defteri olayları (K-103).
const LEDGER={transfer_out:['Transfer çıkışı','bg-orange-400/15 text-orange-400'],transfer_in:['Transfer girişi','bg-teal-400/15 text-teal-400'],item_created:['Stok kartı açıldı','bg-slate-400/15 text-slate-300'],receipt:['Mal kabul','bg-emerald-400/15 text-emerald-300'],
 gkk_released:['GKK serbest','bg-emerald-400/15 text-emerald-300'],gkk_rejected:['GKK ret','bg-red-400/15 text-red-300'],reserved:['Tahsis','bg-sky-400/15 text-sky-300'],
 reservation_released:['Tahsis iptali','bg-slate-400/15 text-slate-300'],issue:['Çıkış (teslim)','bg-orange-400/15 text-orange-300'],return:['İade','bg-emerald-400/15 text-emerald-300'],
 adjustment:['Sayım düzeltmesi','bg-amber-400/15 text-amber-300'],scrap:['Hurda','bg-red-400/15 text-red-300'],semi_stored:['Yarı mamul depoya girdi','bg-emerald-400/15 text-emerald-300'],
 semi_issued:['Yarı mamul üretime verildi','bg-orange-400/15 text-orange-300'],
 finished_stored:['Bitmiş ürün depoya girdi','bg-emerald-400/15 text-emerald-300'],finished_issued:['Bitmiş ürün iş emrine verildi','bg-orange-400/15 text-orange-300'],
 finished_rejected:['Bitmiş ürün hatalı bulundu','bg-red-400/15 text-red-300'],finished_cancelled:['Bitmiş ürün girişi geri alındı','bg-slate-400/15 text-slate-300'],calibration:['Kalibrasyon','bg-sky-400/15 text-sky-300']};
// Teslim alan (K-103): personel listeden seçilir, kişi kendi PIN'ini girer (atölye PIN'i). PIN ekranda gizlidir, kaydedilmez.
function useOptions(key,load,set,fail){
 useEffect(()=>{
  let current=true;
  set([]);
  if(key)load().then(rows=>{if(current)set(rows);}).catch(e=>{if(current)fail(e);});
  return ()=>{current=false;};
 },[key]);
}

function ReceiverFields({value,onChange,fail}) {
 const [people,setPeople]=useState(null);
 useEffect(()=>{listReceivers().then(d=>setPeople(d.items)).catch(e=>{setPeople([]);fail(e);});},[]);// bir kez
 const person=(people??[]).find(p=>p.id===value.received_by_staff_id);
 return <><Field label="Teslim alan"><select className="field !w-52 !py-2" required value={value.received_by_staff_id} onChange={e=>onChange({...value,received_by_staff_id:e.target.value,pin:''})}>
   <option value="">{people?'Personel seçin…':'Yükleniyor…'}</option>{(people??[]).map(p=><option key={p.id} value={p.id}>{p.full_name}{p.job_title?' · '+p.job_title:''}{p.pin_locked?' (kilitli)':''}</option>)}</select></Field>
  <Field label="Teslim alanın PIN'i"><input className="field !w-28 !py-2" type="password" inputMode="numeric" autoComplete="off" required minLength={4} maxLength={6} pattern="[0-9]{4,6}"
   value={value.pin} onChange={e=>onChange({...value,pin:e.target.value.replace(/[^0-9]/g,'')})}/></Field>
  {person?.pin_temporary&&<p className="w-full text-xs text-amber-300">{person.full_name} geçici PIN'le kayıtlı; önce Atölye ekranından kendi 6 haneli PIN'ini belirlemeli.</p>}
  {people&&!people.length&&<p className="w-full text-xs text-amber-300">PIN'i belirlenmiş personel yok. Tanımlar → Personel'den PIN verin.</p>}</>;
}
const Chip=({tone,children})=><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>{children}</span>;
function Field({label,children,className=''}) {
 return <label className={'block text-sm '+className}><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
const Empty=({children})=><p role="status" className="mt-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-center text-sm text-slate-500">{children}</p>;
// Depo ekranı (firma mimari belgesi Bölüm 07–08): stok kartları, lotlar / GKK, tahsis ve çıkış, hareket defteri.
export default function StockPage({user,initial=null,onSessionExpired}) {
 const can=code=>user.permissions.includes(code);
 const [kinds,setKinds]=useState([]);
 const [tab,setTab]=useState({stock_lot:'lots',instrument:'instruments'}[initial?.type]??'items'),[requests,setRequests]=useState(null),[instruments,setInstruments]=useState(null),[locations,setLocations]=useState(null),[items,setItems]=useState(null),[lots,setLots]=useState(null),[reservations,setReservations]=useState(null),[moves,setMoves]=useState(null),[semi,setSemi]=useState(null);
 const [lotStatus,setLotStatus]=useState(initial?.type==='stock_lot'?'all':'quarantine'),[queries,setQueries]=useState({items:initial?.type==='stock_item'?initial.title:'',lots:initial?.type==='stock_lot'?initial.title:''}),[shown,setShown]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const keys=useRef(commandKeys());
 const fail=e=>{if(e.status===401)onSessionExpired();else setError(e.message);};
 const begin=useRef(latestRequest());
 async function load(status=lotStatus) {
  const current=begin.current();
  setBusy(true);setError('');
  try {
   if(can('stock.items.read')){
    const all=(await allRows(listItems,{})).items;
    const filtered=queries.items?(await allRows(listItems,{q:queries.items})).items:all;
    if(!current())return;
    setItems(all);setShown(filtered);
     const kindsData=await listItemKinds();
     if(!current())return;
     setKinds(kindsData.items);
   }
   const rows=await allRows(listLots,{status,q:queries.lots});
   if(!current())return;
   setLots(rows.items);
   {const data=await listLocations();if(!current())return;setLocations(data.items);}
   {const data=await allRows(listSemiFinished,{status:'open'});if(!current())return;setSemi(data.items);}
   if(can('stock.instruments.read')) {const data=await listInstruments();if(!current())return;setInstruments(data.items);}
   if(can('stock.reservations.read')||can('stock.requests.create')) {const data=await allRows(listRequests,{status:'open'});if(!current())return;setRequests(data.items);}
   if(can('stock.reservations.read')) {const data=await allRows(listReservations,{status:'open'});if(!current())return;setReservations(data.items);}
  } catch(e){if(current())fail(e);}
  finally{if(current())setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 async function run(work,message) {
  setBusy(true);setError('');setNotice('');
  try {await work();keys.current.reset();setNotice(message);await load();return true;}
  catch(e){fail(e);return false;}
  finally{setBusy(false);}
 }
 const props={busy,keys,run,can,fail};
 const low=(items??[]).filter(i=>i.below_min).length, quarantine=(lots??[]).filter(l=>l.status==='quarantine').length;
 const tools=[['units','Ölçü birimleri'],['calibrations','Kalibrasyon geçmişi'],['tool-loans','Takım zimmetleri'],['tool-life','Takım ömrü']].filter(([key])=>can('stock.items.read')&&can('stock.'+key+'.read'));
 const documents=[['warehouses','Depolar'],['stocktakes','Sayım fişleri'],['transfers','Transferler']].filter(([key])=>can('stock.items.read')&&can('stock.'+key+'.read'));
 const TABS=[...(can('stock.items.read')?[['items','Stok kartları',low||null]]:[]),
  ...(can('stock.reservations.read')||can('stock.requests.create')?[['requests','Çıkış istekleri',(requests??[]).filter(r=>r.overdue||r.shortage).length||null]]:[]),['lots','Lotlar / GKK',lotStatus==='quarantine'?quarantine||null:null],
  ['semi','Yarı mamul',(semi??[]).filter(x=>x.status==='awaiting').length||null],
  ['finished','Bitmiş ürün',null],
  ...documents,...tools,
  ['locations','Raflar',(locations??[]).filter(l=>l.percent>=80).length||null],
  ...(can('stock.instruments.read')?[['instruments','Ölçüm aletleri',(instruments??[]).filter(i=>['expired','due_soon','none','failed'].includes(i.calibration_state)).length||null]]:[]),
  ...(can('stock.reservations.read')?[['materials','Tahsis ve çıkış',reservations?.length||null]]:[]),...(can('stock.items.read')?[['ledger','Hareket defteri',null]]:[])];
 const active=TABS.some(([key])=>key===tab)?tab:TABS[0]?.[0];
 return <section aria-labelledby="stock-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0 flex-[1_1_16rem]"><h2 id="stock-title" className="font-semibold">Depo</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Mal kabul edilen lot karantinaya girer; GKK serbest bırakmadan kullanılamaz (sertifika şart). Serbest lottan iş emrine tahsis yapılır,
     stok çıkış fişiyle düşer. Artan malzeme iade, sayım farkı düzeltme hareketiyle işlenir. Dış proses / fason dönüşünde GKK'nın kabul ettiği parça Yarı mamul sekmesinde rafa alınır ve üretime verilir.</p></div>
   <RefreshButton before className={ghost} disabled={busy} onRefresh={()=>load()}/>
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
   {[['Stok kartı',items?.length??'…'],['Kritik stok altında',items?low:'…',low?'text-orange-400':''],['Karantinadaki lot',lots&&lotStatus==='quarantine'?quarantine:'—',quarantine?'text-amber-400':''],
    ['Açık tahsis',reservations?.length??'—']].map(([label,value,tone])=><div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
     <p className="text-xs text-slate-500">{label}</p><p className={'font-display mt-1 text-2xl font-semibold '+(tone??'')}>{value}</p></div>)}
  </div>
  <div role="tablist" className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">{TABS.map(([key,label,count])=><button key={key} role="tab" type="button" aria-selected={active===key}
   onClick={()=>setTab(key)} className={'rounded-lg px-3.5 py-2 text-sm transition '+(active===key?'bg-teal-800 font-semibold text-white':'text-slate-600 hover:bg-stone-100')}>
   {label}{count?<span className={'ml-2 rounded-full px-2 py-0.5 text-xs '+(active===key?'bg-white/20':'bg-stone-200')}>{count}</span>:null}</button>)}</div>
  {(active==='items'||active==='lots')&&<form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();load();}}>
   <Field label={active==='items'?'Ara (kod, ad, malzeme, boyut)':'Ara (GKK no, lot, heat, sertifika, malzeme)'} className="min-w-[16rem] flex-1"><input className="field" maxLength={100} value={queries[active]} onChange={e=>setQueries({...queries,[active]:e.target.value})}/></Field>
   {active==='lots'&&<Field label="Durum"><select className="field" value={lotStatus} onChange={e=>{setLotStatus(e.target.value);load(e.target.value);}}>
    <option value="quarantine">Karantina</option><option value="held">Kalite blokajı</option><option value="released">Serbest</option><option value="rejected">Ret</option><option value="all">Tümü</option></select></Field>}
   <button className={button} disabled={busy}>Ara</button></form>}
  {tools.some(([key])=>key===active)&&<Tools key={active} type={active} {...props} onSessionExpired={onSessionExpired}/>}
  {documents.some(([key])=>key===active)&&<Documents key={active} type={active} {...props} locations={locations??[]} onSessionExpired={onSessionExpired}/>}
  {active==='items'&&<ItemsTab items={shown} kinds={kinds} {...props}/>}
  {active==='lots'&&<LotsTab lots={lots} items={items} locations={locations} {...props}/>}
  {active==='semi'&&<SemiFinishedTab items={semi} locations={locations} {...props}/>}
  {active==='finished'&&<FinishedGoods locations={locations} {...props}/>}
  {active==='locations'&&<LocationsTab locations={locations} {...props}/>}
  {active==='requests'&&<RequestsTab requests={requests} items={items} {...props}/>}
  {active==='instruments'&&<InstrumentsTab instruments={instruments} initialId={initial?.type==='instrument'?initial.id:null} {...props}/>}
  {active==='materials'&&<MaterialsTab reservations={reservations} {...props}/>}
  {active==='ledger'&&<Ledger items={items} onSessionExpired={onSessionExpired}/>}
 </section>;
}
// Stok kartları: yeni kart, kritik stok, düzenleme.
function ItemsTab({items,kinds,busy,keys,run,can}) {
 const [form,setForm]=useState(null), [edit,setEdit]=useState(null), [preview,setPreview]=useState(null), [showKinds,setShowKinds]=useState(false);
 const activeKinds=kinds.filter(k=>k.active), formKind=kinds.find(k=>k.key===form?.kind);
 const set=(key,value)=>setForm({...form,[key]:value});
 // Tür seçilince sıradaki otomatik kod gösterilir (HM-0001); kesin kod kayıtta verilir.
 useEffect(()=>{setPreview(null);if(!form?.kind)return;itemCodePreview(form.kind).then(d=>setPreview(d.code)).catch(()=>setPreview(null));},[form?.kind,items]);// tür veya liste değişince
 // Tür değişince ölçü biçimi değişebilir (hammadde çubuk / levha); eski ölçü temizlenir.
 const setKind=kind=>setForm({...form,kind,dimensions:''});
 return <div className="mt-4">
  <div className="flex flex-wrap gap-2">
   {can('stock.items.manage')&&!form&&<button type="button" className={button} disabled={!activeKinds.length} onClick={()=>setForm({name:'',kind:(activeKinds.find(k=>k.key==='raw_material')??activeKinds[0])?.key??'',material_grade:'',dimensions:'',min_quantity:'',notes:''})}>+ Yeni stok kartı</button>}
   <button type="button" className={ghost} aria-expanded={showKinds} onClick={()=>setShowKinds(!showKinds)}>{showKinds?'Stok türlerini kapat':'Stok türleri'}</button></div>
  {showKinds&&<KindsPanel kinds={kinds} busy={busy} keys={keys} run={run} can={can}/>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const body={name:form.name.trim(),kind:form.kind,material_grade:text(form.material_grade),dimensions:text(form.dimensions),min_quantity:text(decimal(form.min_quantity)),notes:text(form.notes)};
    run(()=>createItem(body,keys.current.keyFor({create:body})),'Stok kartı açıldı.').then(done=>{if(done)setForm(null);});}}>
   <h3 className="font-semibold">Yeni stok kartı</h3>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Tür"><select className="field" value={form.kind} onChange={e=>setKind(e.target.value)}>{activeKinds.map(k=><option key={k.key} value={k.key}>{k.name}</option>)}</select></Field>
    <Field label="Kod (otomatik)"><input className="field font-mono" readOnly tabIndex={-1} value={preview??'…'} aria-describedby="item-code-note"/></Field>
    <Field label="Ad" className="lg:col-span-2"><input className="field" required maxLength={160} value={form.name} onChange={e=>set('name',e.target.value)}/></Field>
    <Field label="Malzeme cinsi"><input className="field" maxLength={100} placeholder="AL 7075-T6" value={form.material_grade} onChange={e=>set('material_grade',e.target.value)}/></Field>
    {formKind?.usage==='raw_material'
     ?<Field label="Biçim ve ölçü" className="lg:col-span-2"><MaterialSize value={form.dimensions} disabled={busy} onChange={v=>set('dimensions',v)}/></Field>
     :<Field label="Boyut"><input className="field" maxLength={100} placeholder="Ø10 x 72 mm" value={form.dimensions} onChange={e=>set('dimensions',e.target.value)}/></Field>}
    <Field label="Kritik stok (adet)"><input className="field" inputMode="decimal" value={form.min_quantity} onChange={e=>set('min_quantity',e.target.value)}/></Field>
    <Field label="Not"><input className="field" maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field></div>
   <p id="item-code-note" className="text-xs text-slate-500">Kod türün ön eki ve sıra numarasıyla kayıtta verilir ({activeKinds.map(k=>k.name+' '+k.prefix).join(', ')}). Yeni tür "Stok türleri"nden eklenir.
    Birim adettir; boyut kartta yazılır (ör. 5 adet Ø30 x 3000 mm çubuk).</p>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {!items?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!items.length?<Empty>Stok kartı yok.</Empty>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[960px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Kod / ad</th><th className="py-2.5 pr-3">Tür</th><th className="py-2.5 pr-3">Malzeme / boyut</th>
    <th className="py-2.5 pr-3">Serbest</th><th className="py-2.5 pr-3">Karantina</th><th className="py-2.5 pr-3">Tahsisli</th><th className="py-2.5 pr-3">Kullanılabilir</th><th className="py-2.5">Kritik</th></tr></thead>
   <tbody>{items.map(i=><tr key={i.id} className={'border-b border-stone-100 align-top'+(i.active?'':' opacity-60')}>
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{i.code}</span><span className="block text-xs text-slate-500">{i.name}</span></td>
    <td className="py-3 pr-3">{kindLabel(i)}</td><td className="py-3 pr-3">{i.material_grade??'—'}<span className="block text-xs text-slate-500">{i.dimensions??''}</span></td>
    <td className="py-3 pr-3">{qty(i.stock.released)}</td><td className="py-3 pr-3">{Number(i.stock.quarantine)?<span className="text-amber-400">{qty(i.stock.quarantine)}</span>:'0'}</td>
    <td className="py-3 pr-3">{qty(i.stock.reserved)}</td><td className="py-3 pr-3 font-semibold">{qty(i.stock.available)}</td>
    <td className="py-3">{edit?.id===i.id?<form className="flex items-end gap-2" onSubmit={e=>{e.preventDefault();
      const body={version:i.version,name:i.name,material_grade:i.material_grade,dimensions:i.dimensions,min_quantity:text(decimal(edit.min)),notes:i.notes,active:edit.active};
      run(()=>updateItem(i.id,body,keys.current.keyFor({id:i.id,body})),'Stok kartı güncellendi.').then(done=>{if(done)setEdit(null);});}}>
      <input className="field !w-20 !py-1.5" inputMode="decimal" value={edit.min} onChange={e=>setEdit({...edit,min:e.target.value})}/>
      <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={edit.active} onChange={e=>setEdit({...edit,active:e.target.checked})}/>Etkin</label>
      <button className={ghost} disabled={busy}>Kaydet</button></form>
     :<div className="flex items-center gap-2">{i.below_min?<Chip tone="bg-orange-400/15 text-orange-300">Kritik ({qty(i.min_quantity)} altı)</Chip>:<span className="text-xs text-slate-500">{i.min_quantity?'Min. '+qty(i.min_quantity):'—'}</span>}
      {can('stock.items.manage')&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setEdit({id:i.id,min:i.min_quantity??'',active:i.active})}>Düzenle</button>}</div>}</td></tr>)}</tbody></table></div>}
 </div>;
}
// Stok türleri (K-109): depo kendi türünü ekler (ad, kod ön eki, kullanım). Ön ek eklendikten sonra değişmez; hazır (sistem) türlerin kullanımı
// değişmez. Kartı olmayan tür, hazır türler dahil silinir (K-129); kartı olan silinmez, pasife alınır (pasif türde yeni kart açılmaz).
function KindsPanel({kinds,busy,keys,run,can}) {
 const [form,setForm]=useState(null);
 const manage=can('stock.items.manage');
 const save=e=>{e.preventDefault();
  const body=form.id?{version:form.version,name:form.name.trim(),prefix:form.prefix,usage:form.usage,active:form.active}:{name:form.name.trim(),prefix:form.prefix.trim().toUpperCase(),usage:form.usage};
  run(()=>form.id?updateItemKind(form.id,body,keys.current.keyFor({kind:form.id,body})):createItemKind(body,keys.current.keyFor({kind:body})),form.id?'Stok türü güncellendi.':'Stok türü eklendi.')
   .then(done=>{if(done)setForm(null);});};
 const remove=k=>{if(!window.confirm(k.name+' türü silinsin mi?'))return;const body={version:k.version};run(()=>deleteItemKind(k.id,body,keys.current.keyFor({deleteKind:k.id,body})),'Stok türü silindi.');};
 return <div className="mt-4 rounded-2xl border border-stone-200 p-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Stok türleri</h3>
   {manage&&!form&&<button type="button" className={ghost} onClick={()=>setForm({id:null,name:'',prefix:'',usage:'other',active:true})}>+ Yeni tür</button>}</div>
  <p className="mt-1 text-xs text-slate-500">Stok kartının türü. Kod ön eki kart kodunu verir (ör. YM → YM-0001) ve eklendikten sonra değişmez. "Hammadde gibi" türde kartta çubuk / levha ölçüsü girilir ve
   iş emri planı malzemeyi bu türlerden önerir; "Takım gibi" türün kartları operasyon föyündeki takım listesinde çıkar. Kartı olan tür silinmez, pasife alınır.</p>
  {form&&<form className="mt-3 grid gap-3 rounded-xl border-2 border-teal-700 p-3 sm:grid-cols-4" onSubmit={save}>
   <Field label="Ad"><input className="field" required maxLength={60} placeholder="Yarı mamul" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field>
   <Field label="Kod ön eki"><input className="field font-mono uppercase" required disabled={Boolean(form.id)} minLength={2} maxLength={4} pattern="[A-Za-z]{2,4}" placeholder="YM" value={form.prefix}
    onChange={e=>setForm({...form,prefix:e.target.value.replace(/[^A-Za-z]/g,'').toUpperCase()})}/></Field>
   <Field label="Kullanım" className="sm:col-span-2"><select className="field" disabled={form.system} value={form.usage} onChange={e=>setForm({...form,usage:e.target.value})}>
    {Object.entries(USAGES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
   {form.id&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>Etkin</label>}
   <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Ad</th><th className="py-2 pr-3">Ön ek</th><th className="py-2 pr-3">Kullanım</th>
    <th className="py-2 pr-3">Kart</th><th className="py-2"/></tr></thead>
   <tbody>{kinds.map(k=><tr key={k.id} className={'border-b border-stone-100'+(k.active?'':' opacity-60')}>
    <td className="py-2 pr-3">{k.name}{k.is_system&&<span className="ml-2 text-xs text-slate-500">(sistem)</span>}{!k.active&&<span className="ml-2 text-xs text-slate-500">(pasif)</span>}</td>
    <td className="py-2 pr-3 font-mono">{k.prefix}</td><td className="py-2 pr-3">{USAGES[k.usage]}</td><td className="py-2 pr-3">{k.item_count}</td>
    <td className="py-2 text-right">{manage&&<span className="flex justify-end gap-3">
     <button type="button" className="text-xs text-teal-800 underline" onClick={()=>setForm({id:k.id,version:k.version,name:k.name,prefix:k.prefix,usage:k.usage,active:k.active,system:k.is_system})}>Düzenle</button>
     {k.item_count===0&&<button type="button" className="text-xs text-red-700 underline" disabled={busy} onClick={()=>remove(k)}>Sil</button>}</span>}</td></tr>)}</tbody></table></div>
 </div>;
}
// Lotlar: mal kabul, GKK kararı, sayım düzeltmesi.
function LotsTab({lots,items,locations,busy,keys,run,can}) {
 const [form,setForm]=useState(null), [action,setAction]=useState(null), [supplierList,setSupplierList]=useState([]);
 // Mal kabul bekleyenler: gönderilmiş sipariş kalemleri, sipariş verilmiş talepler (siparişe bağlı olmayan) ve hiç mal kabulü olmayan yeni stok kartları.
 const [pendingLines,setPendingLines]=useState([]), [pendingRequests,setPendingRequests]=useState([]);
 const [pendingError,setPendingError]=useState(''),[supplierError,setSupplierError]=useState('');
 useEffect(()=>{
  let live=true;
  setPendingLines([]);setPendingRequests([]);setPendingError('');
  const optional=promise=>promise.catch(e=>{if(e.status===403)return {items:[]};throw e;});
  Promise.all([optional(allReceivableOrderLines()),optional(orderedPurchaseRequests())])
   .then(([lines,requests])=>{if(live){setPendingLines(lines.items);setPendingRequests(requests.items.filter(pr=>!pr.purchase_order));}})
   .catch(e=>{if(live)setPendingError(e.message||'Mal kabul bekleyenler yüklenemedi.');});
  return ()=>{live=false;};
 },[lots]);
 const expected=new Set([...pendingLines.map(l=>l.item.id),...pendingRequests.map(pr=>pr.item.id)]);
 const newCards=(items??[]).filter(i=>i.active&&!i.has_receipts&&!expected.has(i.id));
 const emptyForm={item_id:'',lot_no:'',heat_no:'',certificate_no:'',supplier_id:'',waybill_no:'',received_on:today(),quantity:'',location_id:'',purchase_request_id:'',purchase_order_line_id:'',notes:''};
 const startReceipt=values=>{setForm({...emptyForm,...values});window.scrollTo?.({top:0,behavior:'smooth'});};
 useEffect(()=>{
  let live=true;setSupplierError('');
  if(form)listSuppliers().then(d=>{if(live)setSupplierList(d.items);}).catch(e=>{
   if(live){setSupplierList([]);if(e.status!==403)setSupplierError(e.message||'Tedarikçiler yüklenemedi.');}
  });
  return ()=>{live=false;};
 },[Boolean(form)]);
 const set=(key,value)=>setForm({...form,[key]:value});
 // Seçilen malzemenin açık / siparişteki satın alma talepleri (K-087; izin yoksa boş).
 const [purchaseRequests,setPurchaseRequests]=useState([]);
 const [requestError,setRequestError]=useState('');
 useEffect(()=>{
  let live=true;setPurchaseRequests([]);setRequestError('');
  if(form?.item_id)activePurchaseRequests(form.item_id).then(d=>{if(live)setPurchaseRequests(d.items);})
   .catch(e=>{if(live&&e.status!==403)setRequestError(e.message||'Talepler yüklenemedi.');});
  return ()=>{live=false;};
 },[form?.item_id]);
 // Satın alma siparişine bağlı talepler burada seçilmez; onların kabulü sipariş kalemiyle yapılır (sunucu PURCHASE_ORDER_LINE_REQUIRED döner).
 const freeRequests=purchaseRequests.filter(pr=>!pr.purchase_order);
 // Seçilen malzemenin gönderilmiş satın alma siparişlerindeki bekleyen kalemleri (K-099; fiyatsız, izin yoksa boş).
 const [orderLines,setOrderLines]=useState([]);
 const [lineError,setLineError]=useState('');
 useEffect(()=>{
  let current=true;
  setOrderLines([]);setLineError('');
  if(form?.item_id) receivableOrderLines(form.item_id).then(d=>{if(current)setOrderLines(d.items);})
   .catch(e=>{if(current&&e.status!==403)setLineError('Bekleyen sipariş kalemleri yüklenemedi.');});
  return ()=>{current=false;};
 },[form?.item_id]);
 return <div className="mt-4">
  {[pendingError,supplierError,requestError].map((message,i)=>message&&<p key={i} role="alert" className="text-red-700">{message}</p>)}
  {lineError&&<p role="alert" className="text-red-700">{lineError}</p>}
  {can('stock.lots.receive')&&!form&&<button type="button" className={button} onClick={()=>setForm({...emptyForm})}>+ Mal kabul</button>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const body={item_id:form.item_id,lot_no:form.lot_no.trim(),heat_no:text(form.heat_no),certificate_no:text(form.certificate_no),supplier_id:form.supplier_id||null,waybill_no:text(form.waybill_no),
     received_on:form.received_on,quantity:decimal(form.quantity),location_id:form.location_id||null,purchase_request_id:form.purchase_request_id||null,purchase_order_line_id:form.purchase_order_line_id||null,notes:text(form.notes)};
    run(()=>receiveLot(body,keys.current.keyFor({receive:body})),'Mal kabul kaydedildi; lot karantinada. Kullanılabilmesi için aşağıdaki listede lotun satırındaki "GKK kararı" ile serbest bırakılmalı (kalite personeli).').then(done=>{if(done)setForm(null);});}}>
   <h3 className="font-semibold">Mal kabul</h3>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="Malzeme" className="sm:col-span-2"><select className="field" required value={form.item_id} onChange={e=>setForm({...form,item_id:e.target.value,purchase_order_line_id:'',purchase_request_id:''})}><option value="">Seçin…</option>
     {(items??[]).filter(i=>i.active).map(i=><option key={i.id} value={i.id}>{i.code} · {i.name}{i.dimensions?' · '+i.dimensions:''}</option>)}</select></Field>
    <Field label="Adet"><input className="field" inputMode="decimal" required value={form.quantity} onChange={e=>set('quantity',e.target.value)}/></Field>
    <Field label="Kabul tarihi"><input type="date" className="field" required value={form.received_on} onChange={e=>set('received_on',e.target.value)}/></Field>
    <Field label="Lot no (firmanın verdiği)"><input className="field" required maxLength={80} value={form.lot_no} onChange={e=>set('lot_no',e.target.value)}/></Field>
    <Field label="Heat / döküm no (sertifikadan)"><input className="field" maxLength={80} value={form.heat_no} onChange={e=>set('heat_no',e.target.value)}/></Field>
    <Field label="Sertifika no"><input className="field" maxLength={100} value={form.certificate_no} onChange={e=>set('certificate_no',e.target.value)}/></Field>
    <Field label="Raf"><select className="field" value={form.location_id} onChange={e=>set('location_id',e.target.value)}><option value="">—</option>
     {(locations??[]).map(l=><option key={l.id} value={l.id}>{l.code}{l.name?' · '+l.name:''} · %{l.percent.toLocaleString('tr-TR')} dolu ({l.free} adet boş)</option>)}</select></Field>
    <Field label="Tedarikçi" className="sm:col-span-2"><select className="field" value={form.supplier_id} onChange={e=>set('supplier_id',e.target.value)}><option value="">—</option>
     {supplierList.map(s=><option key={s.id} value={s.id}>{s.code} · {s.legal_name}</option>)}</select></Field>
    <Field label="İrsaliye no"><input className="field" maxLength={50} value={form.waybill_no} onChange={e=>set('waybill_no',e.target.value)}/></Field>
    {orderLines.length>0&&<Field label="Satın alma siparişi kalemi" className="sm:col-span-2"><select className="field" value={form.purchase_order_line_id} onChange={e=>{const line=orderLines.find(x=>x.id===e.target.value);
      setForm({...form,purchase_order_line_id:e.target.value,supplier_id:line?line.order.supplier.id:form.supplier_id,purchase_request_id:line?.request?.id??'',
       quantity:line&&!form.quantity?String(Number(line.remaining)).replace('.',','):form.quantity});}}><option value="">— (siparişsiz kabul)</option>
     {orderLines.map(l=><option key={l.id} value={l.id}>{l.order.number} / kalem {l.line_no} · {l.order.supplier.code} · kalan {Number(l.remaining).toLocaleString('tr-TR')} adet{l.request?' · '+l.request.number:''}</option>)}</select></Field>}
    {freeRequests.length>0&&!form.purchase_order_line_id&&<Field label="Satın alma talebi" className="sm:col-span-2"><select className="field" value={form.purchase_request_id} onChange={e=>{const pr=freeRequests.find(x=>x.id===e.target.value);
      setForm({...form,purchase_request_id:e.target.value,supplier_id:pr?.order?.supplier.id??form.supplier_id});}}><option value="">—</option>
     {freeRequests.map(pr=><option key={pr.id} value={pr.id}>{pr.number} · {Number(pr.quantity)} adet{pr.order?' · '+pr.order.supplier.code+(pr.order.order_no?' · '+pr.order.order_no:''):' · sipariş bekliyor'}</option>)}</select></Field>}
    <Field label="Not"><input className="field" maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field></div>
   {!form.certificate_no.trim()&&orderLines.find(l=>l.id===form.purchase_order_line_id)?.certificate_expected&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Bu siparişte tedarikçiden sertifika istendi, sertifika no girilmedi. Yine de kaydedebilirsiniz.</p>}
   <p className="text-xs text-slate-500">Lot karantinaya girer ve GKK numarası alır. Kaydettikten sonra kalite personeli listede lotun satırındaki "GKK kararı" ile Serbest / Ret der; serbest lot iş emrine tahsis edilir. Sertifika no burada veya GKK kararında yazılabilir; sertifikasız lot serbest bırakılamaz.</p>
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {(pendingLines.length+pendingRequests.length+newCards.length)>0&&<div className="mt-4 rounded-2xl border border-stone-200 p-4">
   <h3 className="font-semibold">Mal kabul bekleyenler <span className="ml-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-300">{pendingLines.length+pendingRequests.length+newCards.length}</span></h3>
   <p className="mt-1 text-xs text-slate-500">Tedarikçiye gönderilmiş satın alma siparişleri, sipariş verilmiş satın alma talepleri ve henüz hiç mal kabulü yapılmamış stok kartları. "Mal kabul yap" formu doldurur; mal kabulden sonra satır listeden düşer.</p>
   <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Kaynak</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Tedarikçi</th>
     <th className="py-2 pr-3">Bekleyen</th><th className="py-2 pr-3">Beklenen tarih</th><th className="py-2"><span className="sr-only">İşlem</span></th></tr></thead>
    <tbody>
     {pendingLines.map(l=><tr key={'po-'+l.id} className="border-b border-stone-100 align-top">
      <td className="py-2.5 pr-3"><span className="font-mono">{l.order.number}</span><span className="block text-xs text-slate-500">kalem {l.line_no}{l.request?' · '+l.request.number:''}</span></td>
      <td className="py-2.5 pr-3"><span className="font-mono">{l.item.code}</span><span className="block text-xs text-slate-500">{[l.item.name,l.item.dimensions].filter(Boolean).join(' · ')}</span></td>
      <td className="py-2.5 pr-3">{l.order.supplier.code}<span className="block text-xs text-slate-500">{l.order.supplier.name}</span></td>
      <td className="py-2.5 pr-3">{qty(l.remaining)} / {qty(l.quantity)} adet</td>
      <td className="py-2.5 pr-3">{l.due_on?day(l.due_on):'—'}{l.late&&<span className="ml-2 rounded-full bg-red-400/15 px-2 py-0.5 text-xs font-semibold text-red-300">Gecikti</span>}</td>
      <td className="py-2.5 text-right">{can('stock.lots.receive')&&!form&&<button type="button" className={ghost} onClick={()=>startReceipt({item_id:l.item.id,purchase_order_line_id:l.id,
       supplier_id:l.order.supplier.id,purchase_request_id:l.request?.id??'',quantity:String(Number(l.remaining)).replace('.',',')})}>Mal kabul yap</button>}</td></tr>)}
     {pendingRequests.map(pr=>{const left=Math.max(Number(pr.quantity)-Number(pr.received_quantity??0),0);return <tr key={'pr-'+pr.id} className="border-b border-stone-100 align-top">
      <td className="py-2.5 pr-3"><span className="font-mono">{pr.number}</span><span className="block text-xs text-slate-500">satın alma talebi{pr.order?.order_no?' · '+pr.order.order_no:''}</span></td>
      <td className="py-2.5 pr-3"><span className="font-mono">{pr.item.code}</span><span className="block text-xs text-slate-500">{[pr.item.name,pr.item.dimensions].filter(Boolean).join(' · ')}</span></td>
      <td className="py-2.5 pr-3">{pr.order?.supplier.code??'—'}<span className="block text-xs text-slate-500">{pr.order?.supplier.name??''}</span></td>
      <td className="py-2.5 pr-3">{qty(left)} / {qty(pr.quantity)} adet</td>
      <td className="py-2.5 pr-3">{pr.order?.expected_on?day(pr.order.expected_on):'—'}{pr.order?.late&&<span className="ml-2 rounded-full bg-red-400/15 px-2 py-0.5 text-xs font-semibold text-red-300">Gecikti</span>}</td>
      <td className="py-2.5 text-right">{can('stock.lots.receive')&&!form&&<button type="button" className={ghost} onClick={()=>startReceipt({item_id:pr.item.id,purchase_request_id:pr.id,
       supplier_id:pr.order?.supplier.id??'',quantity:left?String(left).replace('.',','):''})}>Mal kabul yap</button>}</td></tr>;})}
     {newCards.map(i=><tr key={'item-'+i.id} className="border-b border-stone-100 align-top">
      <td className="py-2.5 pr-3"><span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">Yeni stok kartı</span></td>
      <td className="py-2.5 pr-3"><span className="font-mono">{i.code}</span><span className="block text-xs text-slate-500">{[i.name,i.material_grade,i.dimensions].filter(Boolean).join(' · ')}</span></td>
      <td className="py-2.5 pr-3">—</td><td className="py-2.5 pr-3">Henüz mal kabul yok</td><td className="py-2.5 pr-3">—</td>
      <td className="py-2.5 text-right">{can('stock.lots.receive')&&!form&&<button type="button" className={ghost} onClick={()=>startReceipt({item_id:i.id})}>Mal kabul yap</button>}</td></tr>)}
    </tbody></table></div></div>}
  {!lots?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!lots.length?<Empty>Bu durumda lot yok.</Empty>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">GKK no</th><th className="py-2.5 pr-3">Malzeme</th><th className="py-2.5 pr-3">Lot / heat</th>
    <th className="py-2.5 pr-3">Sertifika</th><th className="py-2.5 pr-3">Kabul</th><th className="py-2.5 pr-3">Bakiye / kullanılabilir</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{lots.map(l=>{const [label,tone]=l.in_transit?['Transferde','bg-amber-400/15 text-amber-400']:LOT[l.status];return <tr key={l.id} className="border-b border-stone-100 align-top">
    <td className="py-3 pr-3 font-mono font-semibold">{l.gkk_number}</td>
    <td className="py-3 pr-3"><span className="font-mono">{l.item.code}</span><span className="block text-xs text-slate-500">{[l.item.material_grade,l.item.dimensions].filter(Boolean).join(' · ')}</span></td>
    <td className="py-3 pr-3">{l.lot_no}<span className="block text-xs text-slate-500">{l.heat_no?'Heat '+l.heat_no:''}{l.location?' · raf '+l.location.code:''}</span></td>
    <td className="py-3 pr-3">{l.certificate_no??<span className="text-amber-400">Yok</span>}</td>
    <td className="py-3 pr-3">{day(l.received_on)}<span className="block text-xs text-slate-500">{l.supplier?l.supplier.code:''}{l.waybill_no?' · İrs. '+l.waybill_no:''}{l.purchase_order?' · '+l.purchase_order.number:''}{l.purchase_request?' · '+l.purchase_request.number:''}</span></td>
    <td className="py-3 pr-3">{qty(l.balance)} / <span className="font-semibold">{qty(l.available)}</span>{Number(l.reserved)>0&&<span className="block text-xs text-slate-500">{qty(l.reserved)} tahsisli</span>}</td>
    <td className="py-3">{action?.id===l.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
      if(action.name==='decide'){const body={version:l.version,result:action.result,certificate_no:text(action.certificate_no),note:text(action.note)};
       run(()=>lotAction(l.id,'decide-quality',body,keys.current.keyFor({id:l.id,body})),action.result==='released'?'Lot serbest bırakıldı.':'Lot reddedildi.').then(done=>{if(done)setAction(null);});}
      else {const body={version:l.version,quantity:decimal(action.quantity),reason:action.reason.trim()};
       run(()=>lotAction(l.id,'adjust',body,keys.current.keyFor({id:l.id,body})),'Sayım düzeltmesi kaydedildi.').then(done=>{if(done)setAction(null);});}}}>
      {action.name==='decide'?<><Field label="Karar"><select className="field !py-2" value={action.result} onChange={e=>setAction({...action,result:e.target.value})}><option value="released">Serbest</option><option value="rejected">Ret</option></select></Field>
       {action.result==='released'&&<Field label="Sertifika no"><input className="field !w-36 !py-2" required maxLength={100} value={action.certificate_no} onChange={e=>setAction({...action,certificate_no:e.target.value})}/></Field>}
       <Field label={action.result==='rejected'?'Ret gerekçesi':'Not'}><input className="field !w-48 !py-2" required={action.result==='rejected'} maxLength={1000} value={action.note} onChange={e=>setAction({...action,note:e.target.value})}/></Field></>
      :<><Field label="Fark (+/− adet)"><input className="field !w-24 !py-2" required value={action.quantity} onChange={e=>setAction({...action,quantity:e.target.value})}/></Field>
       <Field label="Gerekçe"><input className="field !w-48 !py-2" required maxLength={1000} value={action.reason} onChange={e=>setAction({...action,reason:e.target.value})}/></Field></>}
      <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>
     :<div className="flex flex-wrap items-center gap-2"><Chip tone={tone}>{label}</Chip>
      {l.status==='quarantine'&&can('stock.lots.decide-quality')&&<button type="button" className={ghost} onClick={()=>setAction({id:l.id,name:'decide',result:'released',certificate_no:l.certificate_no??'',note:''})}>GKK kararı</button>}
      {!l.in_transit&&l.status!=='rejected'&&can('stock.movements.adjust')&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setAction({id:l.id,name:'adjust',quantity:'',reason:''})}>Sayım düzeltmesi</button>}
      {l.decision&&<span className="w-full text-xs text-slate-500">{l.decision.decided_by} · {time(l.decision.decided_at)}{l.decision.note?' · '+l.decision.note:''}</span>}</div>}</td></tr>;})}</tbody></table></div>}
 </div>;
}
// Yarı mamul (K-078, K-088): dış proses / fason dönüşünde GKK'nın kabul ettiği parça. Depocu rafa alır (depo girişi), sonra parça parça üretime verir;
// sonraki adım yalnız verilen adedi kullanır. Depoda parça varken sonraki adım kapanmaz.
const SEMI={awaiting:['Depo girişi bekliyor','bg-amber-400/15 text-amber-300'],stored:['Rafta','bg-sky-400/15 text-sky-300'],issued:['Üretime verildi','bg-emerald-400/15 text-emerald-300']};
function SemiFinishedTab({items,locations,busy,keys,run,can,fail}) {
 const [action,setAction]=useState(null), [history,setHistory]=useState(null);
 const showHistory=()=>allRows(listSemiFinished,{status:'issued'}).then(d=>setHistory(d.items)).catch(fail);
 const rows=history??items;
 return <div className="mt-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="max-w-3xl text-sm text-slate-500">Dış proses / fason dönüşünde GKK'nın kabul ettiği parçalar buraya düşer. Önce <b>Depoya al</b> (raf seçilir), sonra <b>Üretime ver</b>:
    iş emrinin sonraki adımı yalnız üretime verilen adedi kullanabilir. Son adımdan sonra verilen parça sevk edilebilir adede eklenir.</p>
   <button type="button" className={ghost} disabled={busy} onClick={()=>history?setHistory(null):showHistory()}>{history?'Açık kayıtlar':'Verilenler (geçmiş)'}</button>
  </div>
  {!rows?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!rows.length?<Empty>{history?'Üretime verilmiş yarı mamul yok.':'Depo girişi veya üretime verilmeyi bekleyen yarı mamul yok.'}</Empty>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1100px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">GKK no</th><th className="py-2.5 pr-3">İş emri / parça</th>
    <th className="py-2.5 pr-3">Dış proses</th><th className="py-2.5 pr-3">Sonraki adım</th><th className="py-2.5 pr-3">Kabul / rafta / verilen</th><th className="py-2.5 pr-3">Raf</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{rows.map(x=>{const [label,tone]=SEMI[x.status];const key=x.receipt.id;return <tr key={key} className="border-b border-stone-100 align-top">
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{x.receipt.gkk_number}</span><span className="block text-xs text-slate-500">Dönüş {day(x.receipt.received_on)}{x.receipt.certificate_no?' · Sert. '+x.receipt.certificate_no:''}</span></td>
    <td className="py-3 pr-3"><span className="font-mono">{x.work_order.number}</span>{x.work_order.is_urgent&&<span className="ml-2 text-xs font-semibold text-red-400">ACİL</span>}
     <span className="block text-xs text-slate-500">{[x.work_order.part_no,x.work_order.part_name,x.work_order.lot_no?'Lot '+x.work_order.lot_no:null].filter(Boolean).join(' · ')}</span></td>
    <td className="py-3 pr-3">{x.operation.step_no}. {x.operation.name??(x.operation.execution==='subcontract'?'Fason':'Dış proses')}<span className="block text-xs text-slate-500">{x.supplier.code} · {x.dispatch.number}</span></td>
    <td className="py-3 pr-3">{x.next_step?<>{x.next_step.step_no}. {x.next_step.name}</>:<span className="text-slate-500">Son adım (sevkiyat)</span>}</td>
    <td className="py-3 pr-3">{qty(x.quantity)} / <span className="font-semibold">{x.status==='awaiting'?'—':qty(x.remaining)}</span> / {qty(x.issued_quantity)}
     {x.issues.length>0&&<span className="block text-xs text-slate-500">{x.issues.map(i=>day(i.issued_on)+' '+qty(i.quantity)+(i.received_by?' ('+i.received_by+')':'')).join(' · ')}</span>}
     {Number(x.rejected_quantity)>0&&<span className="block text-xs text-orange-300">Kalite reddi {qty(x.rejected_quantity)}</span>}
     {x.hold&&<span className="mt-1 block rounded bg-red-400/15 px-2 py-0.5 text-xs font-semibold text-red-300" title={x.hold.reason}>Kalite blokajı {x.hold.number}</span>}</td>
    <td className="py-3 pr-3">{x.location?<span className="font-mono">{x.location.code}</span>:'—'}{x.stored_on&&<span className="block text-xs text-slate-500">{day(x.stored_on)}{x.stored_by?' · '+x.stored_by:''}</span>}</td>
    <td className="py-3">{action?.key===key?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
      if(action.name==='store'){const body={location_id:action.location_id,stored_on:action.date,notes:text(action.notes)};
       run(()=>storeSemiFinished(key,body,keys.current.keyFor({store:key,body})),'Yarı mamul rafa alındı. Sonraki adımın kullanabilmesi için "Üretime ver" ile verilmeli.').then(done=>{if(done)setAction(null);});}
      else {const body={version:x.version,quantity:decimal(action.quantity),issued_on:action.date,received_by_staff_id:action.received_by_staff_id,pin:action.pin,notes:text(action.notes)};
       run(()=>issueSemiFinished(x.id,body,keys.current.keyFor({issue:x.id,body})),'Üretime verildi; sonraki adım bu adedi kullanabilir.').then(done=>{if(done)setAction(null);});}}}>
      {action.name==='store'?<Field label="Raf"><select className="field !py-2" required value={action.location_id} onChange={e=>setAction({...action,location_id:e.target.value})}><option value="">Seçin…</option>
        {(locations??[]).map(l=><option key={l.id} value={l.id}>{l.code} · %{l.percent.toLocaleString('tr-TR')} dolu ({l.free} boş)</option>)}</select></Field>
       :<><Field label="Adet"><input className="field !w-24 !py-2" inputMode="decimal" required value={action.quantity} onChange={e=>setAction({...action,quantity:e.target.value})}/></Field>
        <ReceiverFields fail={fail} value={action} onChange={setAction}/></>}
      <Field label="Tarih"><input type="date" className="field !py-2" required value={action.date} onChange={e=>setAction({...action,date:e.target.value})}/></Field>
      <Field label="Not"><input className="field !w-40 !py-2" maxLength={1000} value={action.notes} onChange={e=>setAction({...action,notes:e.target.value})}/></Field>
      <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>
     :<div className="flex flex-wrap items-center gap-2"><Chip tone={tone}>{label}</Chip>
      {x.status==='awaiting'&&can('stock.lots.receive')&&<button type="button" className={ghost} onClick={()=>setAction({key,name:'store',location_id:'',date:today(),notes:''})}>Depoya al</button>}
      {x.status==='stored'&&!x.hold&&can('stock.issues.issue')&&<button type="button" className={ghost} onClick={()=>setAction({key,name:'issue',quantity:x.remaining,received_by_staff_id:'',pin:'',date:today(),notes:''})}>Üretime ver</button>}
      {x.legacy&&<span className="w-full text-xs text-slate-500">Depo köprüsünden önce doğrudan sonraki adıma geçti.</span>}</div>}</td></tr>;})}</tbody></table></div>}
 </div>;
}
// Raf içeriği: rafa tıklanınca açılır. Malzeme özeti (koda göre toplam), raftaki lotlar ve yarı mamul. Doluluk sayısıyla aynı kapsam (reddedilmemiş, bakiyesi olan lot;
// üretime verilmemiş yarı mamul). version doluluk değişince içeriği yeniden yükler.
function LocationContents({id,version}) {
 const [data,setData]=useState(null), [error,setError]=useState('');
 useEffect(()=>{let live=true;setError('');getLocation(id).then(d=>{if(live)setData(d);}).catch(e=>{if(live)setError(e.message);});return ()=>{live=false;};},[id,version]);// raf veya doluluk değişince
 if(error) return <p role="alert" className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>;
 if(!data) return <p className="mt-2 text-sm text-slate-500">Yükleniyor…</p>;
 const {lots,semi_finished:semi,finished_goods:finished=[]}=data;
 if(!lots.length&&!semi.length&&!finished.length) return <p role="status" className="mt-2 text-sm text-slate-500">Bu raf boş.</p>;
 // Malzeme özeti: aynı stok kartının lotları toplanır.
 const summary=[...lots.reduce((map,l)=>{const row=map.get(l.item.id)??{item:l.item,balance:0,count:0};row.balance+=Number(l.balance);row.count+=1;return map.set(l.item.id,row);},new Map()).values()];
 return <div className="mt-2 space-y-4">
  {summary.length>0&&<div><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Malzemeler</h4>
   <div className="mt-2 flex flex-wrap gap-2">{summary.map(s=><span key={s.item.id} className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm">
    <span className="font-mono font-semibold">{s.item.code}</span> · {s.item.name}{s.item.material_grade?' · '+s.item.material_grade:''}{s.item.dimensions?' · '+s.item.dimensions:''}
    <span className="ml-2 font-semibold">{qty(s.balance)} adet</span><span className="text-xs text-slate-500"> ({s.count} lot)</span></span>)}</div></div>}
  {lots.length>0&&<div className="overflow-x-auto"><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lotlar</h4>
   <table className="mt-2 w-full min-w-[820px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs text-slate-500"><tr><th className="py-2 pr-3">GKK no</th><th className="py-2 pr-3">Malzeme</th><th className="py-2 pr-3">Lot / heat</th>
     <th className="py-2 pr-3">Kabul</th><th className="py-2 pr-3">Bakiye / kullanılabilir</th><th className="py-2">Durum</th></tr></thead>
    <tbody>{lots.map(l=>{const [label,tone]=LOT[l.status];return <tr key={l.id} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3 font-mono">{l.gkk_number}</td>
     <td className="py-2 pr-3"><span className="font-mono">{l.item.code}</span><span className="block text-xs text-slate-500">{[l.item.name,l.item.material_grade,l.item.dimensions].filter(Boolean).join(' · ')}</span></td>
     <td className="py-2 pr-3">{l.lot_no}<span className="block text-xs text-slate-500">{l.heat_no?'Heat '+l.heat_no:''}{l.certificate_no?(l.heat_no?' · ':'')+'Sert. '+l.certificate_no:''}</span></td>
     <td className="py-2 pr-3">{day(l.received_on)}<span className="block text-xs text-slate-500">{l.supplier?.code??''}</span></td>
     <td className="py-2 pr-3">{qty(l.balance)} / <span className="font-semibold">{qty(l.available)}</span>{Number(l.reserved)>0&&<span className="block text-xs text-slate-500">{qty(l.reserved)} tahsisli</span>}</td>
     <td className="py-2"><Chip tone={tone}>{label}</Chip></td></tr>;})}</tbody></table></div>}
  {semi.length>0&&<div className="overflow-x-auto"><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Yarı mamul</h4>
   <table className="mt-2 w-full min-w-[720px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs text-slate-500"><tr><th className="py-2 pr-3">GKK no</th><th className="py-2 pr-3">İş emri / parça</th>
     <th className="py-2 pr-3">Rafta / kabul</th><th className="py-2">Depo girişi</th></tr></thead>
    <tbody>{semi.map(x=><tr key={x.id} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3 font-mono">{x.gkk_number}</td>
     <td className="py-2 pr-3"><span className="font-mono">{x.work_order.number}</span>{x.work_order.is_urgent&&<span className="ml-2 text-xs font-semibold text-red-400">ACİL</span>}
      <span className="block text-xs text-slate-500">{[x.work_order.part_no,x.work_order.part_name,x.work_order.lot_no?'Lot '+x.work_order.lot_no:null].filter(Boolean).join(' · ')}</span></td>
     <td className="py-2 pr-3"><span className="font-semibold">{qty(x.remaining)}</span> / {qty(x.quantity)}</td>
     <td className="py-2">{day(x.stored_on)}</td></tr>)}</tbody></table></div>}
  {finished.length>0&&<div className="overflow-x-auto"><h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bitmiş ürün</h4>
   <table className="mt-2 w-full min-w-[720px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs text-slate-500"><tr><th className="py-2 pr-3">Kayıt no</th><th className="py-2 pr-3">Parça / iş emri</th><th className="py-2 pr-3">Rafta</th><th className="py-2">Depo girişi</th></tr></thead>
    <tbody>{finished.map(x=><tr key={x.id} className="border-b border-stone-100 align-top">
     <td className="py-2 pr-3 font-mono">{x.number}</td>
     <td className="py-2 pr-3"><span className="font-mono">{x.work_order.part_no}</span>{x.work_order.drawing_revision?' rev. '+x.work_order.drawing_revision:''}<span className="block text-xs text-slate-500">{[x.work_order.part_name,x.work_order.number,x.work_order.lot_no?'Lot '+x.work_order.lot_no:null].filter(Boolean).join(' · ')}</span></td>
     <td className="py-2 pr-3 font-semibold">{qty(x.remaining)}</td><td className="py-2">{day(x.stored_on)}</td></tr>)}</tbody></table></div>}
 </div>;
}
// Raflar (K-083): doluluk oranı çubuklu tablo; kapasite adet, doluluk raftaki (reddedilmemiş) lotların bakiyesi.
function LocationsTab({locations,busy,keys,run,can}) {
 const [form,setForm]=useState(null), [open,setOpen]=useState(null);
 const tone=percent=>percent>=100?'bg-red-500':percent>=80?'bg-orange-400':'bg-teal-700';
 const total=(locations??[]).reduce((sum,l)=>({used:sum.used+Number(l.used),capacity:sum.capacity+Number(l.capacity)}),{used:0,capacity:0});
 return <div className="mt-4">
  {can('stock.items.manage')&&!form&&<button type="button" className={button} onClick={()=>setForm({id:null,code:'',name:'',capacity:'',active:true})}>+ Yeni raf</button>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const body=form.id?{version:form.version,name:text(form.name),capacity:decimal(form.capacity),active:form.active}:{code:form.code.trim(),name:text(form.name),capacity:decimal(form.capacity)};
    run(()=>form.id?updateLocation(form.id,body,keys.current.keyFor({id:form.id,body})):createLocation(body,keys.current.keyFor({location:body})),form.id?'Raf güncellendi.':'Raf eklendi.').then(done=>{if(done)setForm(null);});}}>
   <h3 className="font-semibold">{form.id?'Rafı düzenle':'Yeni raf'}</h3>
   <div className="grid gap-4 sm:grid-cols-4">
    <Field label="Raf kodu"><input className="field uppercase" required disabled={Boolean(form.id)} maxLength={30} placeholder="A-01" value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></Field>
    <Field label="Ad / açıklama" className="sm:col-span-2"><input className="field" maxLength={120} placeholder="A blok 1. raf" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field>
    <Field label="Kapasite (adet)"><input className="field" inputMode="decimal" required value={form.capacity} onChange={e=>setForm({...form,capacity:e.target.value})}/></Field></div>
   {form.id&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/>Etkin</label>}
   <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {!locations?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!locations.length?<Empty>Raf tanımlı değil. Raf ekleyin; mal kabulde lotun rafı seçilir.</Empty>:<>
   <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">Toplam doluluk: <span className="font-semibold">{total.capacity?Math.round(total.used/total.capacity*100):0}%</span>
    <span className="text-slate-500"> · {qty(total.used)} / {qty(total.capacity)} adet · {locations.length} raf</span></div>
   <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
    <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Raf</th><th className="w-[40%] py-2.5 pr-3">Doluluk</th>
     <th className="py-2.5 pr-3">Dolu / kapasite</th><th className="py-2.5 pr-3">Boş</th><th className="py-2.5 pr-3">Lot</th><th className="py-2.5"/></tr></thead>
    <tbody>{locations.map(l=><Fragment key={l.id}><tr className={'cursor-pointer border-b border-stone-100 align-middle hover:bg-stone-50'+(open===l.id?' bg-stone-50':'')}
     onClick={e=>{if(!e.target.closest('button'))setOpen(open===l.id?null:l.id);}}>
     <td className="py-3 pr-3"><button type="button" className="text-left" aria-expanded={open===l.id} onClick={()=>setOpen(open===l.id?null:l.id)}>
      <span className="font-mono font-semibold text-teal-800 underline decoration-dotted underline-offset-4">{open===l.id?'▾ ':'▸ '}{l.code}</span>
      <span className="block text-xs text-slate-500">{l.name??''}</span></button></td>
     <td className="py-3 pr-3"><div className="flex items-center gap-3"><div className="h-3 flex-1 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={l.percent} aria-valuemin={0} aria-valuemax={100} aria-label={l.code+' doluluk'}>
      <div className={'h-full rounded-full '+tone(l.percent)} style={{width:Math.min(100,l.percent)+'%'}}/></div>
      <span className={'w-14 text-right font-semibold '+(l.percent>=100?'text-red-400':l.percent>=80?'text-orange-400':'')}>%{l.percent.toLocaleString('tr-TR',{maximumFractionDigits:1})}</span></div></td>
     <td className="py-3 pr-3">{qty(l.used)} / {qty(l.capacity)}</td><td className="py-3 pr-3">{qty(l.free)}</td><td className="py-3 pr-3">{l.lot_count}</td>
     <td className="py-3">{can('stock.items.manage')&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setForm({id:l.id,version:l.version,code:l.code,name:l.name??'',capacity:String(l.capacity),active:l.active})}>Düzenle</button>}</td></tr>
     {open===l.id&&<tr className="border-b border-stone-200"><td colSpan={6} className="bg-stone-50 px-3 pb-4 pt-1"><LocationContents id={l.id} version={l.used+':'+l.lot_count}/></td></tr>}</Fragment>)}</tbody></table></div>
   <p className="mt-2 text-xs text-slate-500">Rafın içinde ne olduğunu görmek için raf koduna tıklayın.</p>
   <p className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500"><span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-teal-700 align-middle"/>%80 altı</span>
    <span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-orange-400 align-middle"/>%80 ve üstü</span><span><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-red-500 align-middle"/>Dolu / taşmış</span></p></>}
 </div>;
}
// Ölçüm aletleri (K-084): cihaz listesi, kalibrasyon durumu (yaklaşınca uyarı), kalibrasyon kaydı ve geçmiş.
const CAL={valid:['Geçerli','bg-emerald-400/15 text-emerald-300'],due_soon:['Süresi yaklaşıyor','bg-amber-400/15 text-amber-300'],expired:['Süresi geçti','bg-orange-400/15 text-orange-300'],
 failed:['Uygun değil','bg-orange-400/15 text-orange-300'],none:['Kalibrasyon yok','bg-slate-400/15 text-slate-300'],out_of_service:['Hizmet dışı','bg-slate-400/15 text-slate-300'],scrapped:['Hurda','bg-slate-400/15 text-slate-300']};
const EMPTY_INSTRUMENT={code:'',name:'',kind:'',serial_no:'',brand_model:'',measuring_range:'',resolution:'',location:'',interval_months:'',notes:'',status:'in_use'};
function InstrumentsTab({instruments,initialId=null,busy,keys,run,can,fail}) {
 const [form,setForm]=useState(null), [detail,setDetail]=useState(null), [cal,setCal]=useState(null), [filter,setFilter]=useState('all');
 const detailRequest=useRef(latestRequest());
 const open=id=>{
  const current=detailRequest.current();
  return getInstrument(id).then(d=>{if(current()){setDetail(d.item);setCal(null);}}).catch(e=>{if(current())fail(e);});
 };
 useEffect(()=>{if(initialId)open(initialId);},[]);// aramadan gelinirse
 const body=f=>({name:f.name.trim(),kind:text(f.kind),serial_no:text(f.serial_no),brand_model:text(f.brand_model),measuring_range:text(f.measuring_range),resolution:text(f.resolution),
  location:text(f.location),interval_months:f.interval_months===''?null:Number(f.interval_months),notes:text(f.notes)});
 const rows=(instruments??[]).filter(i=>filter==='all'||['expired','due_soon','none','failed'].includes(i.calibration_state));
 const set=(key,value)=>setForm({...form,[key]:value});
 if(detail) return <div className="mt-4 space-y-4">
  <button type="button" onClick={()=>{detailRequest.current();setDetail(null);}} className="text-sm font-medium text-teal-800 underline underline-offset-4">← Ölçüm aletleri</button>
  <h3 className="flex flex-wrap items-center gap-3 text-xl font-semibold"><span className="font-mono">{detail.code}</span>{detail.name}<Chip tone={CAL[detail.calibration_state][1]}>{CAL[detail.calibration_state][0]}</Chip></h3>
  <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">{[['Tür',detail.kind],['Seri no',detail.serial_no],['Marka / model',detail.brand_model],['Ölçüm aralığı',detail.measuring_range],
   ['Çözünürlük',detail.resolution],['Bulunduğu yer',detail.location],['Periyot',detail.interval_months?detail.interval_months+' ay':null],
   ['Geçerlilik',detail.last_calibration?day(detail.last_calibration.valid_until)+(detail.days_left!==null?` (${detail.days_left<0?-detail.days_left+' gün geçti':detail.days_left+' gün kaldı'})`:''):null]]
   .map(([l,v])=><div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className="mt-0.5">{v||'—'}</dd></div>)}</dl>
  {can('stock.calibrations.record')&&detail.status!=='scrapped'&&(cal?<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const b={version:detail.version,calibrated_on:cal.calibrated_on,valid_until:cal.valid_until,result:cal.result,certificate_no:text(cal.certificate_no),performed_by:text(cal.performed_by),notes:text(cal.notes)};
    run(()=>instrumentAction(detail.id,'calibrate',b,keys.current.keyFor({id:detail.id,b})),'Kalibrasyon kaydedildi.').then(done=>{if(done)open(detail.id);});}}>
    <h4 className="font-semibold">Kalibrasyon sonucu</h4>
    <div className="grid gap-4 sm:grid-cols-3">
     <Field label="Kalibrasyon tarihi"><input type="date" className="field" required value={cal.calibrated_on} onChange={e=>setCal({...cal,calibrated_on:e.target.value,valid_until:detail.interval_months?months(e.target.value,detail.interval_months):cal.valid_until})}/></Field>
     <Field label="Geçerlilik sonu"><input type="date" className="field" required min={cal.calibrated_on} value={cal.valid_until} onChange={e=>setCal({...cal,valid_until:e.target.value})}/></Field>
     <Field label="Sonuç"><select className="field" value={cal.result} onChange={e=>setCal({...cal,result:e.target.value})}><option value="pass">Uygun</option><option value="fail">Uygun değil</option></select></Field>
     <Field label={cal.result==='pass'?'Sertifika no':'Sertifika no (varsa)'}><input className="field" required={cal.result==='pass'} maxLength={100} value={cal.certificate_no} onChange={e=>setCal({...cal,certificate_no:e.target.value})}/></Field>
     <Field label="Kalibrasyonu yapan"><input className="field" maxLength={160} placeholder="Laboratuvar / firma" value={cal.performed_by} onChange={e=>setCal({...cal,performed_by:e.target.value})}/></Field>
     <Field label={cal.result==='fail'?'Gerekçe (zorunlu)':'Not'}><input className="field" required={cal.result==='fail'} maxLength={1000} value={cal.notes} onChange={e=>setCal({...cal,notes:e.target.value})}/></Field></div>
    <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setCal(null)}>Vazgeç</button></div></form>
   :<button type="button" className={button} onClick={()=>setCal({calibrated_on:today(),valid_until:detail.interval_months?months(today(),detail.interval_months):'',result:'pass',certificate_no:'',performed_by:'',notes:''})}>Kalibrasyon sonucu gir</button>)}
  <div><h4 className="text-sm font-semibold">Kalibrasyon geçmişi</h4>{!detail.history.length?<p className="mt-2 text-sm text-slate-500">Kayıt yok.</p>:
   <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
    <th className="py-2 pr-3">Tarih</th><th className="py-2 pr-3">Geçerlilik</th><th className="py-2 pr-3">Sonuç</th><th className="py-2 pr-3">Sertifika</th><th className="py-2 pr-3">Yapan</th><th className="py-2">Kaydeden · not</th></tr></thead>
    <tbody>{detail.history.map(h=><tr key={h.id} className="border-b border-stone-100"><td className="py-2 pr-3">{day(h.calibrated_on)}</td><td className="py-2 pr-3">{day(h.valid_until)}</td>
     <td className="py-2 pr-3">{h.result==='pass'?'Uygun':<span className="text-orange-400">Uygun değil</span>}</td><td className="py-2 pr-3">{h.certificate_no??'—'}</td><td className="py-2 pr-3">{h.performed_by??'—'}</td>
     <td className="py-2">{h.created_by??'—'}{h.notes?<span className="block text-xs text-slate-500">{h.notes}</span>:null}</td></tr>)}</tbody></table></div>}</div>
  {can('stock.instruments.manage')&&!form&&<button type="button" className={ghost} onClick={()=>setForm({...detail,kind:detail.kind??'',serial_no:detail.serial_no??'',brand_model:detail.brand_model??'',
   measuring_range:detail.measuring_range??'',resolution:detail.resolution??'',location:detail.location??'',interval_months:detail.interval_months??'',notes:detail.notes??''})}>Kartı düzenle</button>}
  {form&&<InstrumentForm form={form} set={set} busy={busy} onCancel={()=>setForm(null)} onSubmit={()=>{const b={...body(form),version:detail.version,status:form.status};
   run(()=>instrumentAction(detail.id,'update',b,keys.current.keyFor({id:detail.id,b})),'Cihaz kartı güncellendi.').then(done=>{if(done){setForm(null);open(detail.id);}});}}/>}
 </div>;
 return <div className="mt-4">
  <div className="flex flex-wrap items-end gap-3">
   {can('stock.instruments.manage')&&!form&&<button type="button" className={button} onClick={()=>setForm({...EMPTY_INSTRUMENT})}>+ Yeni ölçüm aleti</button>}
   <Field label="Göster"><select className="field" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Hepsi</option><option value="due">Kalibrasyon gereken</option></select></Field></div>
  {form&&<InstrumentForm form={form} set={set} busy={busy} create onCancel={()=>setForm(null)} onSubmit={()=>{const b={...body(form),code:form.code.trim()};
   run(()=>createInstrument(b,keys.current.keyFor({instrument:b})),'Ölçüm aleti eklendi. Kalibrasyon sonucunu ayrıntıdan girin.').then(done=>{if(done)setForm(null);});}}/>}
  {!instruments?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!rows.length?<Empty>{filter==='all'?'Ölçüm aleti tanımlı değil.':'Kalibrasyon gereken cihaz yok.'}</Empty>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[960px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Kod / ad</th><th className="py-2.5 pr-3">Tür · seri no</th><th className="py-2.5 pr-3">Aralık / çözünürlük</th>
    <th className="py-2.5 pr-3">Yer</th><th className="py-2.5 pr-3">Son kalibrasyon</th><th className="py-2.5 pr-3">Geçerlilik</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{rows.map(i=>{const [label,tone]=CAL[i.calibration_state];return <tr key={i.id} onClick={()=>open(i.id)} className="cursor-pointer border-b border-stone-100 align-top transition hover:bg-stone-50">
    <td className="py-3 pr-3"><span className="font-mono font-semibold">{i.code}</span><span className="block text-xs text-slate-500">{i.name}</span></td>
    <td className="py-3 pr-3">{i.kind??'—'}<span className="block text-xs text-slate-500">{i.serial_no??''}</span></td>
    <td className="py-3 pr-3">{i.measuring_range??'—'}<span className="block text-xs text-slate-500">{i.resolution??''}</span></td><td className="py-3 pr-3">{i.location??'—'}</td>
    <td className="py-3 pr-3">{i.last_calibration?day(i.last_calibration.calibrated_on):'—'}<span className="block text-xs text-slate-500">{i.last_calibration?.certificate_no??''}</span></td>
    <td className="py-3 pr-3">{i.last_calibration?day(i.last_calibration.valid_until):'—'}{i.days_left!==null&&i.status==='in_use'&&<span className={'block text-xs '+(i.days_left<0?'text-orange-400':i.days_left<=7?'text-amber-400':'text-slate-500')}>
     {i.days_left<0?-i.days_left+' gün geçti':i.days_left+' gün kaldı'}</span>}</td>
    <td className="py-3"><Chip tone={tone}>{label}</Chip></td></tr>;})}</tbody></table></div>}
  <p className="mt-3 text-xs text-slate-500">Geçerlilik sonuna az kalan cihaz "Süresi yaklaşıyor" olarak işaretlenir; kaç gün kala olacağı Yönetim → Sistem ayarları ekranındadır. Kalibrasyon geçmişi silinmez; düzeltme yeni kayıtla yapılır.</p>
 </div>;
}
function InstrumentForm({form,set,busy,create=false,onCancel,onSubmit}) {
 return <form className="mt-4 space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();onSubmit();}}>
  <h4 className="font-semibold">{create?'Yeni ölçüm aleti':'Cihaz kartı'}</h4>
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <Field label="Kod"><input className="field uppercase" required disabled={!create} maxLength={30} placeholder="MKR-01" value={form.code} onChange={e=>set('code',e.target.value)}/></Field>
   <Field label="Ad" className="lg:col-span-2"><input className="field" required maxLength={120} placeholder="Dış çap mikrometresi" value={form.name} onChange={e=>set('name',e.target.value)}/></Field>
   <Field label="Tür"><input className="field" maxLength={60} placeholder="Mikrometre, kumpas…" value={form.kind} onChange={e=>set('kind',e.target.value)}/></Field>
   <Field label="Seri no"><input className="field" maxLength={60} value={form.serial_no} onChange={e=>set('serial_no',e.target.value)}/></Field>
   <Field label="Marka / model"><input className="field" maxLength={120} value={form.brand_model} onChange={e=>set('brand_model',e.target.value)}/></Field>
   <Field label="Ölçüm aralığı"><input className="field" maxLength={60} placeholder="0-25 mm" value={form.measuring_range} onChange={e=>set('measuring_range',e.target.value)}/></Field>
   <Field label="Çözünürlük"><input className="field" maxLength={30} placeholder="0,001 mm" value={form.resolution} onChange={e=>set('resolution',e.target.value)}/></Field>
   <Field label="Bulunduğu yer"><input className="field" maxLength={120} placeholder="Kalite odası dolap 2" value={form.location} onChange={e=>set('location',e.target.value)}/></Field>
   <Field label="Kalibrasyon periyodu (ay)"><input className="field" inputMode="numeric" value={form.interval_months} onChange={e=>set('interval_months',e.target.value.replace(/\D/g,''))}/></Field>
   {!create&&<Field label="Durum"><select className="field" value={form.status} onChange={e=>set('status',e.target.value)}><option value="in_use">Kullanımda</option><option value="out_of_service">Hizmet dışı</option><option value="scrapped">Hurda</option></select></Field>}
   <Field label="Not" className="sm:col-span-2"><input className="field" maxLength={1000} value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field></div>
  <div className="flex gap-2"><button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}
// Çıkış istekleri (K-085): planlama iş emri için malzeme ister (ihtiyaç tarihiyle); depo tahsis ve çıkış fişiyle karşılar, çıkış tamamlanınca istek kapanır.
const PROGRESS={waiting:['Bekliyor','bg-slate-400/15 text-slate-300'],partial:['Kısmen tahsisli','bg-sky-400/15 text-sky-300'],reserved:['Tahsisli, çıkış bekliyor','bg-sky-400/15 text-sky-300'],issued:['Verildi','bg-emerald-400/15 text-emerald-300']};
function RequestsTab({requests,items,busy,keys,run,can,fail}) {
 const [form,setForm]=useState(null), [workOrders,setWorkOrders]=useState([]), [action,setAction]=useState(null), [lots,setLots]=useState([]);
 useOptions(form?.open,async()=>openJobs((await openWorkOrders()).items),setWorkOrders,fail);
 useOptions(action?.name==='reserve'?action.id:null,async()=>
  (await allRows(listLots,{status:'usable'})).items.filter(l=>l.item.code===action.item_code),setLots,fail);
 const daysLeft=date=>Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000);
 return <div className="mt-4">
  {can('stock.requests.create')&&!form&&<button type="button" className={button} onClick={()=>setForm({open:true,work_order_id:'',item_id:'',quantity:'',needed_by:'',notes:''})}>+ Yeni çıkış isteği</button>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const body={work_order_id:form.work_order_id,item_id:form.item_id,quantity:decimal(form.quantity),needed_by:form.needed_by,notes:text(form.notes)};
    run(()=>createRequest(body,keys.current.keyFor({request:body})),'Çıkış isteği depoya iletildi.').then(done=>{if(done)setForm(null);});}}>
   <h3 className="font-semibold">Yeni malzeme çıkış isteği</h3>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="İş emri" className="sm:col-span-2"><select className="field" required value={form.work_order_id} onChange={e=>setForm({...form,work_order_id:e.target.value})}><option value="">Seçin…</option>
     {workOrders.map(w=><option key={w.id} value={w.id}>{w.number} · {w.part_no} · {w.customer?.code??''} · {Number(w.quantity)} adet</option>)}</select></Field>
    <Field label="Malzeme" className="sm:col-span-2"><select className="field" required value={form.item_id} onChange={e=>setForm({...form,item_id:e.target.value})}><option value="">Seçin…</option>
     {(items??[]).filter(i=>i.active).map(i=><option key={i.id} value={i.id}>{i.code} · {i.name}{i.dimensions?' · '+i.dimensions:''} · {qty(i.stock.available)} kullanılabilir</option>)}</select></Field>
    <Field label="Adet"><input className="field" inputMode="decimal" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
    <Field label="İhtiyaç tarihi"><input type="date" className="field" required value={form.needed_by} onChange={e=>setForm({...form,needed_by:e.target.value})}/></Field>
    <Field label="Not" className="sm:col-span-2"><input className="field" maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field></div>
   <div className="flex gap-2"><button className={button} disabled={busy}>İsteği gönder</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {!requests?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!requests.length?<Empty>Açık çıkış isteği yok.</Empty>:
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1040px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">İhtiyaç tarihi</th><th className="py-2.5 pr-3">İş emri</th><th className="py-2.5 pr-3">Malzeme</th>
    <th className="py-2.5 pr-3">İstenen</th><th className="py-2.5 pr-3">Tahsis / verilen</th><th className="py-2.5 pr-3">Stok</th><th className="py-2.5">Durum</th></tr></thead>
   <tbody>{requests.map(r=>{const [label,tone]=PROGRESS[r.progress], left=daysLeft(r.needed_by), done=Math.min(100,Math.round(Number(r.issued)/Math.max(1,Number(r.quantity))*100));
    return <tr key={r.id} className="border-b border-stone-100 align-top">
     <td className="py-3 pr-3">{day(r.needed_by)}<span className={'block text-xs '+(r.overdue?'text-orange-400':left<=2?'text-amber-400':'text-slate-500')}>{r.overdue?-left+' gün gecikti':left===0?'Bugün':left+' gün kaldı'}</span>
      <span className="block text-xs text-slate-500">İsteyen: {r.created_by??'—'} · {time(r.created_at)}</span></td>
     <td className="py-3 pr-3 font-mono">{r.work_order.number}</td>
     <td className="py-3 pr-3"><span className="font-mono font-semibold">{r.item.code}</span><span className="block text-xs text-slate-500">{[r.item.name,r.item.dimensions].filter(Boolean).join(' · ')}</span>{r.notes&&<span className="block text-xs text-slate-500">{r.notes}</span>}</td>
     <td className="py-3 pr-3 font-semibold">{qty(r.quantity)}</td>
     <td className="py-3 pr-3"><div className="w-32"><div className="h-1.5 overflow-hidden rounded-full bg-stone-200"><div className="h-full rounded-full bg-teal-700" style={{width:done+'%'}}/></div>
      <span className="mt-1 block text-xs text-slate-500">{qty(r.reserved)} tahsis · {qty(r.issued)} verildi</span></div></td>
     <td className="py-3 pr-3">{qty(r.item_available)} kullanılabilir{r.shortage&&!r.purchase_request&&<span className="mt-1 block"><Chip tone="bg-orange-400/15 text-orange-300">Satın alma gerekli</Chip></span>}
      {r.purchase_request&&<span className="mt-1 block text-xs"><span className="font-mono">{r.purchase_request.number}</span> · {({open:'satın almada',ordered:'sipariş verildi',received:'teslim alındı'})[r.purchase_request.status]} ({qty(r.purchase_request.quantity)})</span>}
      {r.shortage&&!r.purchase_request&&(can('stock.reservations.reserve')||can('stock.requests.create'))&&<button type="button" className="mt-1 block text-xs text-teal-800 underline" disabled={busy}
       onClick={()=>run(()=>toPurchasing(r.id,keys.current.keyFor({toPurchasing:r.id})),'Eksik adet satın alma talebine aktarıldı.')}>Satın almaya aktar</button>}</td>
     <td className="py-3">{action?.id===r.id?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
       if(action.name==='reserve'){const body={work_order_id:r.work_order.id,lot_id:action.lot_id,quantity:decimal(action.quantity),request_id:r.id,notes:null};
        run(()=>reserve(body,keys.current.keyFor({reserve:body})),'İsteğe tahsis yapıldı; çıkış fişi "Tahsis ve çıkış" sekmesinden kesilir.').then(d=>{if(d)setAction(null);});}
       else {const body={version:r.version,reason:action.reason.trim()};run(()=>cancelRequest(r.id,body,keys.current.keyFor({id:r.id,body})),'Çıkış isteği iptal edildi.').then(d=>{if(d)setAction(null);});}}}>
       {action.name==='reserve'?<><Field label="Serbest lot"><select className="field !w-56 !py-2" required value={action.lot_id} onChange={e=>setAction({...action,lot_id:e.target.value})}><option value="">Seçin…</option>
         {lots.map(l=><option key={l.id} value={l.id}>lot {l.lot_no}{l.heat_no?' / '+l.heat_no:''} · {qty(l.available)} adet</option>)}</select></Field>
        <Field label="Adet"><input className="field !w-20 !py-2" required value={action.quantity} onChange={e=>setAction({...action,quantity:e.target.value})}/></Field></>
       :<Field label="İptal gerekçesi"><input className="field !w-48 !py-2" required maxLength={1000} value={action.reason} onChange={e=>setAction({...action,reason:e.target.value})}/></Field>}
       <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>
      :<div className="flex flex-wrap items-center gap-2"><Chip tone={tone}>{label}</Chip>
       {can('stock.reservations.reserve')&&Number(r.to_reserve)>0&&<button type="button" className={ghost} onClick={()=>setAction({id:r.id,name:'reserve',item_code:r.item.code,lot_id:'',quantity:String(Number(r.to_reserve)).replace('.',',')})}>Tahsis et</button>}
       {can('stock.requests.create')&&Number(r.reserved)===0&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setAction({id:r.id,name:'cancel',reason:''})}>İptal</button>}</div>}</td></tr>;})}</tbody></table></div>}
  <p className="mt-3 text-xs text-slate-500">Çıkışı tamamlanan istek kendiliğinden kapanır. Stok yetmiyorsa eksik adet için satın alma talebi kendiliğinden açılır; sonradan eksik çıkarsa "Satın almaya aktar" ile gönderilir.</p>
 </div>;
}
// Tahsis ve çıkış: iş emrine serbest lottan tahsis, çıkış fişi, iade, tahsis iptali.
function MaterialsTab({reservations,busy,keys,run,can,fail}) {
 const [form,setForm]=useState(null), [workOrders,setWorkOrders]=useState([]), [usable,setUsable]=useState([]), [action,setAction]=useState(null);
 useOptions(form?.open,async()=>openJobs((await openWorkOrders()).items),setWorkOrders,fail);
 useOptions(form?.open,async()=>(await allRows(listLots,{status:'usable'})).items,setUsable,fail);
 return <div className="mt-4">
  {can('stock.reservations.reserve')&&!form&&<button type="button" className={button} onClick={()=>setForm({open:true,work_order_id:'',lot_id:'',quantity:'',notes:''})}>+ İş emrine tahsis</button>}
  {form&&<form className="space-y-4 rounded-2xl border-2 border-teal-700 p-4" onSubmit={e=>{e.preventDefault();
    const body={work_order_id:form.work_order_id,lot_id:form.lot_id,quantity:decimal(form.quantity),notes:text(form.notes)};
    run(()=>reserve(body,keys.current.keyFor({reserve:body})),'Malzeme iş emrine tahsis edildi. Çıkış fişiyle stoktan düşer.').then(done=>{if(done)setForm(null);});}}>
   <h3 className="font-semibold">İş emrine tahsis</h3>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <Field label="İş emri" className="sm:col-span-2"><select className="field" required value={form.work_order_id} onChange={e=>setForm({...form,work_order_id:e.target.value})}><option value="">Seçin…</option>
     {workOrders.map(w=><option key={w.id} value={w.id}>{w.number} · {w.part_no} · {w.customer?.code??''} · {Number(w.quantity)} adet</option>)}</select></Field>
    <Field label="Serbest lot" className="sm:col-span-2"><select className="field" required value={form.lot_id} onChange={e=>setForm({...form,lot_id:e.target.value})}><option value="">Seçin…</option>
     {usable.map(l=><option key={l.id} value={l.id}>{l.item.code} · lot {l.lot_no}{l.heat_no?' / heat '+l.heat_no:''} · {qty(l.available)} adet kullanılabilir</option>)}</select></Field>
    <Field label="Adet"><input className="field" inputMode="decimal" required value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
    <Field label="Not" className="lg:col-span-3"><input className="field" maxLength={1000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field></div>
   {!usable.length&&<p className="text-sm text-amber-800">Kullanılabilir serbest lot yok. Önce mal kabul yapılıp GKK serbest bırakmalı.</p>}
   <div className="flex gap-2"><button className={button} disabled={busy}>Tahsis et</button><button type="button" className={ghost} onClick={()=>setForm(null)}>Vazgeç</button></div></form>}
  {!reservations?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!reservations.length?<Empty>Çıkışı bekleyen tahsis yok.</Empty>:
  <div className="mt-4 space-y-3">{reservations.map(r=><div key={r.id} className="rounded-xl border border-stone-200 p-4">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><p className="font-semibold"><span className="font-mono">{r.work_order.number}</span> · <span className="font-mono">{r.item.code}</span> {r.item.name}</p>
     <p className="mt-1 text-xs text-slate-500">{r.lot.gkk_number} · lot {r.lot.lot_no}{r.lot.heat_no?' · heat '+r.lot.heat_no:''} · sertifika {r.lot.certificate_no??'—'}{r.item.dimensions?' · '+r.item.dimensions:''}</p></div>
    <p className="text-right text-sm"><span className="font-display text-xl font-semibold">{qty(r.remaining)}</span> <span className="text-slate-500">/ {qty(r.quantity)} adet çıkış bekliyor</span></p></div>
   {r.issues.length>0&&<ul className="mt-3 space-y-1 text-sm">{r.issues.map(x=><li key={x.id} className="flex flex-wrap items-center gap-2">
    <span className="font-mono">{x.number}</span> · {day(x.issued_on)} · {qty(x.quantity)} adet{x.received_by?' · '+x.received_by:''}{Number(x.returned)?<span className="text-slate-500"> · {qty(x.returned)} iade</span>:''}
    {can('stock.issues.issue')&&<button type="button" className="text-xs text-teal-800 underline" onClick={()=>setAction({id:r.id,issue:x.id,name:'return',quantity:'',reason:''})}>İade</button>}</li>)}</ul>}
   {action?.id===r.id?<form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();
     if(action.name==='issue'){const body={version:r.version,quantity:decimal(action.quantity),issued_on:action.issued_on,received_by_staff_id:action.received_by_staff_id,pin:action.pin,notes:null};
      run(()=>reservationAction(r.id,'issue',body,keys.current.keyFor({id:r.id,body})),'Çıkış fişi kesildi; stok düştü.').then(done=>{if(done)setAction(null);});}
     if(action.name==='return'){const body={quantity:decimal(action.quantity),reason:action.reason.trim()};
      run(()=>returnIssue(action.issue,body,keys.current.keyFor({issue:action.issue,body})),'İade kaydedildi; malzeme lota geri girdi.').then(done=>{if(done)setAction(null);});}
     if(action.name==='release'){const body={version:r.version,reason:action.reason.trim()};
      run(()=>reservationAction(r.id,'release',body,keys.current.keyFor({id:r.id,body})),'Tahsis iptal edildi; kalan adet serbest.').then(done=>{if(done)setAction(null);});}}}>
     {action.name==='issue'&&<><Field label="Adet"><input className="field !w-24 !py-2" required value={action.quantity} onChange={e=>setAction({...action,quantity:e.target.value})}/></Field>
      <Field label="Tarih"><input type="date" className="field !py-2" required value={action.issued_on} onChange={e=>setAction({...action,issued_on:e.target.value})}/></Field>
      <ReceiverFields fail={fail} value={action} onChange={setAction}/></>}
     {action.name==='return'&&<Field label="İade adedi"><input className="field !w-24 !py-2" required value={action.quantity} onChange={e=>setAction({...action,quantity:e.target.value})}/></Field>}
     {action.name!=='issue'&&<Field label="Gerekçe"><input className="field !w-56 !py-2" required maxLength={1000} value={action.reason} onChange={e=>setAction({...action,reason:e.target.value})}/></Field>}
     <button className={button} disabled={busy}>Kaydet</button><button type="button" className={ghost} onClick={()=>setAction(null)}>Vazgeç</button></form>
   :<div className="mt-3 flex flex-wrap gap-2">
     {can('stock.issues.issue')&&<button type="button" className={button} disabled={busy} onClick={()=>setAction({id:r.id,name:'issue',quantity:String(Number(r.remaining)).replace('.',','),issued_on:today(),received_by_staff_id:'',pin:''})}>Çıkış fişi kes</button>}
     {can('stock.reservations.reserve')&&<button type="button" className={ghost} disabled={busy} onClick={()=>setAction({id:r.id,name:'release',reason:''})}>Tahsisi iptal et</button>}</div>}
  </div>)}</div>}
  <p className="mt-4 text-xs text-slate-500">Bir iş emrine malzeme tahsis edildiyse ilk talaşlı adım, tahsisin tamamı çıkış fişiyle verilmeden atölyede başlatılamaz.</p>
 </div>;
}
// Hareket defteri (K-103): depodaki bütün olaylar — kim (işlemi yapan hesap), ne zaman, ne, ne kadar, kime (teslim alan / tedarikçi / karar veren).
function Ledger({items,onSessionExpired}) {
 const begin=useRef(latestRequest());
 const [filters,setFilters]=useState({kind:'',item_id:'',from:'',to:''}),[page,setPage]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 async function load(current=filters,offset=0) {
  const valid=begin.current();
  setLoading(true);setError('');
  try {
   const data=await listLedger({...current,limit:100,offset});
   if(valid())setPage(ledgerPage(page,data,current,offset));
  }catch(e){if(valid()){if(e.status===401)onSessionExpired();else setError(e.message);}}
  finally{if(valid())setLoading(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 return <div className="mt-4">
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="grid gap-3 sm:grid-cols-5">
   <Field label="Olay"><select className="field !py-2" value={filters.kind} onChange={e=>setFilters({...filters,kind:e.target.value})}><option value="">Tümü</option>
    {Object.entries(LEDGER).map(([k,[l]])=><option key={k} value={k}>{l}</option>)}</select></Field>
   <Field label="Malzeme"><select className="field !py-2" value={filters.item_id} onChange={e=>setFilters({...filters,item_id:e.target.value})}><option value="">Tümü</option>
    {(items??[]).map(i=><option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}</select></Field>
   <Field label="Başlangıç"><input type="date" className="field !py-2" value={filters.from} onChange={e=>setFilters({...filters,from:e.target.value})}/></Field>
   <Field label="Bitiş"><input type="date" className="field !py-2" value={filters.to} onChange={e=>setFilters({...filters,to:e.target.value})}/></Field>
   <div className="flex items-end"><button className={button} disabled={loading}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {filtersPending(page,filters)&&<p role="status">Filtre değişti. Sonuçları güncellemek için Listele’ye basın.</p>}
  {!page&&error?null:!page?<p className="mt-6 text-sm text-slate-500">Yükleniyor…</p>:!page.items.length?<Empty>Süzgeçlere uyan hareket yok.</Empty>:<>
  <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1100px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2.5 pr-3">Zaman</th><th className="py-2.5 pr-3">Olay</th>
    <th className="py-2.5 pr-3">Malzeme</th><th className="py-2.5 pr-3">GKK / fiş / lot</th><th className="py-2.5 pr-3">Adet</th><th className="py-2.5 pr-3">İş emri</th>
    <th className="py-2.5 pr-3">İşlemi yapan</th><th className="py-2.5 pr-3">Teslim alan / ilgili</th><th className="py-2.5">Açıklama</th></tr></thead>
   <tbody>{page.items.map(e=>{const [label,tone]=LEDGER[e.kind]??[e.kind,''];const n=e.quantity===null?null:Number(e.quantity);
    return <tr key={e.id} className="border-b border-stone-100 align-top">
    <td className="whitespace-nowrap py-2.5 pr-3">{time(e.at)}</td><td className="py-2.5 pr-3"><Chip tone={tone}>{label}</Chip></td>
    <td className="py-2.5 pr-3">{e.item?<><span className="font-mono">{e.item.code}</span><span className="block text-xs text-slate-500">{e.item.name}</span></>:'—'}</td>
    <td className="py-2.5 pr-3 font-mono text-xs">{e.reference??'—'}</td>
    <td className={'py-2.5 pr-3 font-semibold '+(n===null?'':n<0?'text-orange-400':'text-emerald-300')}>{n===null?'—':(n>0&&['receipt','return','adjustment','semi_stored','finished_stored'].includes(e.kind)?'+':'')+qty(e.quantity)}</td>
    <td className="py-2.5 pr-3 font-mono">{e.work_order?.number??'—'}</td><td className="py-2.5 pr-3">{e.actor??'—'}</td>
    <td className="py-2.5 pr-3">{e.counterpart??'—'}</td><td className="py-2.5 text-xs text-slate-500">{e.detail??''}</td></tr>;})}</tbody></table></div>
  {page.has_more&&<button type="button" className={ghost+' mt-3'} disabled={loading||filtersPending(page,filters)} onClick={()=>load(filters,page.items.length)}>Daha fazla göster</button>}</>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / stock özelliği — "Depo" ekranı (firma mimari belgesi Bölüm 07–08; K-079…K-082). Sekmeler: stok kartları (kritik stok), lotlar / GKK
 * (mal kabul, GKK kararı, sayım düzeltmesi), tahsis ve çıkış (iş emrine tahsis, çıkış fişi, iade, tahsis iptali), hareket defteri.
 * Düğmeler izne göre görünür; asıl yetki ve kurallar backend'dedir.
 */
