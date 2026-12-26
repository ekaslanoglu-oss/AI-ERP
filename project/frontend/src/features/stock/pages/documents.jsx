import {useEffect,useState,useRef} from 'react';
import {api} from '../../../lib/api.js';
import {collectPages} from '../../../lib/collect-pages.js';
import {listLots} from '../api.js';
import { RefreshButton } from '../../../shared/refresh-button.jsx';

const primary='rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const minor='rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:opacity-50';
const status={draft:'Taslak',counted:'Onay bekliyor',approved:'Onaylandı',dispatched:'Yolda',received:'Teslim alındı'};
const qty=v=>v==null?'—':String(v).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'').replace('.',',');
function Field({label,children}){
 return <label className="block min-w-0 flex-1"><span className="mb-1 block text-sm font-medium">{label}</span>{children}</label>;
}
export default function Documents({type,can,locations,keys,run,busy,onSessionExpired}){
 const warehouse=type==='warehouses',count=type==='stocktakes';
 const base='/stock/'+type;
 const allowed=action=>can('stock.'+type+'.'+action);
 const [data,setData]=useState([]),[lots,setLots]=useState([]),[form,setForm]=useState(null);
 const [error,setError]=useState(''),[loading,setLoading]=useState(true),[q,setQ]=useState('');
 const serial=useRef(0);
 async function refresh(){
  const ticket=++serial.current;
  setLoading(true);setError('');
  try{
   const docs=await collectPages(offset=>api(base+'?limit=100&offset='+offset));
   const options=warehouse||!allowed('create')?[]:(await collectPages(offset=>listLots({status:count?'all':'released',offset,limit:100}))).items;
   if(ticket===serial.current){setData(docs.items);setLots(options);}
  }catch(e){if(e.status===401)onSessionExpired();else if(ticket===serial.current)setError(e.message);}
  finally{if(ticket===serial.current)setLoading(false);}
 }
 useEffect(()=>{if(!busy)refresh();return ()=>{serial.current++;};},[busy]);
 const blocked=busy||loading;
 const shelves=locations.filter(s=>s.active&&s.warehouse_id);
 const options=lots.filter(l=>!l.in_transit&&shelves.some(s=>s.id===l.location?.id)&&(count||(+l.balance>0&&+l.reserved===0)));
 const selected=options.find(l=>l.id===form?.lot);
 const begin=(action,row)=>setForm({action,row,name:row?.name??'',code:'',lot:'',location:'',quantity:'',reason:''});
 const bind=k=>({value:form[k],onChange:e=>setForm({...form,[k]:e.target.value})});
 async function submit(e){
  e.preventDefault();
  if(blocked)return;
  const {row,action}=form;
  const path=row?base+'/'+row.id+'/actions/'+action:base;
  let body=row?{version:row.version}:{};
  if(warehouse)body={...body,name:form.name.trim(),...(row?{location_id:form.location||null}:{code:form.code.trim()})};
  else if(!row){
   if(!selected)return;
   body={lot_id:selected.id,...(count?{}:{quantity:selected.balance,destination_id:form.location})};
  }else if(action==='count')body={...body,quantity:form.quantity.trim().replace(',','.'),reason:form.reason.trim()||null};
  const done=await run(()=>api(path,{method:'POST',body,idempotencyKey:keys.current.keyFor({path,body})}),'Depo işlemi kaydedildi.');
  if(done)setForm(null);
 }
 const filtered=data.filter(d=>[d.number,d.code,d.name,d.gkk_number,d.lot_no,d.item_code,d.source,d.destination,status[d.status]].join(' ').toLocaleLowerCase('tr').includes(q.trim().toLocaleLowerCase('tr')));
 const labels={create:warehouse?'Depo oluştur':count?'Sayım fişi aç':'Transfer fişi aç',update:'Depo ve raf düzenle',count:'Sayımı kaydet',approve:'Sayımı onayla',dispatch:'Gönder',receive:'Teslim al'};
 return <section className="mt-5 space-y-4">
  <p className="text-sm text-slate-500">{warehouse?'Önce depo oluşturun. Düzenle ile mevcut rafı bir depoya bağlayın.':count?'Sayım farkı yalnız onayda hareket defterine işlenir.':'Tahsis edilmemiş serbest lotun tamamı taşınır. Yoldaki miktar teslim alınana kadar kullanılamaz.'}</p>
  <div className="flex flex-wrap items-center gap-2">
   <input aria-label="Belgelerde ara" className="field max-w-sm" placeholder={warehouse?'Depo kodu veya adı':'Fiş, GKK, lot, raf veya durum'} value={q} onChange={e=>setQ(e.target.value)}/>
   {allowed('create')&&<button type="button" className={primary} disabled={blocked||!!form} onClick={()=>begin('create')}>+ {labels.create}</button>}
   <RefreshButton label="Listeyi yenile" className={minor} disabled={blocked} onRefresh={()=>{setForm(null);return refresh();}}/>
  </div>
  {error&&<p role="alert">{error}</p>}
  {loading&&<p role="status">Yükleniyor…</p>}
  {form&&<form onSubmit={submit} className="space-y-4 rounded-xl border-2 border-teal-700 p-4">
   <h3 className="font-bold">{labels[form.action]} {form.row?.number??form.row?.code}</h3>
   {warehouse?<div className="grid gap-3 sm:grid-cols-2">
    {!form.row&&<Field label="Depo kodu"><input className="field" required maxLength={30} {...bind('code')}/></Field>}
    <Field label="Depo adı"><input className="field" required maxLength={120} {...bind('name')}/></Field>
    {form.row&&<Field label="Bağlanacak raf"><select className="field" {...bind('location')}><option value="">Raf ekleme</option>
     {locations.filter(s=>s.active&&!s.warehouse_id).map(s=><option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></Field>}
   </div>:!form.row?<div className="space-y-3">
    <Field label="Lot ve mevcut bakiye"><select required className="field" value={form.lot} onChange={e=>setForm({...form,lot:e.target.value,location:''})}>
     <option value="">Lot seçin</option>{options.map(l=><option key={l.id} value={l.id}>{l.item.code} · {l.gkk_number} · {l.lot_no} · {l.location.code} · {qty(l.balance)}</option>)}</select></Field>
    {!options.length&&<p>Uygun lot yok. Rafların depoya bağlı olduğunu kontrol edin.</p>}
    {!count&&<Field label="Hedef raf"><select className="field" required {...bind('location')}><option value="">Hedef seçin</option>
     {shelves.filter(s=>s.id!==selected?.location?.id).map(s=><option key={s.id} value={s.id}>{s.code} · {s.name} · boş kapasite {qty(s.free)}</option>)}</select></Field>}
   </div>:<>
    <p>{form.row.gkk_number} · {form.row.lot_no} · {form.row.source} {count?' · Sistem '+qty(form.row.system_qty):' → '+form.row.destination+' · '+qty(form.row.quantity)} {form.row.unit}</p>
    {form.action==='count'&&<div className="grid gap-3 sm:grid-cols-2">
     <Field label="Fiziksel miktar"><input className="field" required inputMode="decimal" {...bind('quantity')}/></Field>
     <Field label="Gerekçe (fark varsa zorunlu)"><input className="field" maxLength={900} {...bind('reason')}/></Field>
    </div>}
    {form.action==='approve'&&<p>Sayım {qty(form.row.counted_qty)} · Fark {qty(form.row.difference)} · {form.row.reason}</p>}
   </>}
   <div className="flex gap-3"><button disabled={blocked} className={primary}>{labels[form.action]}</button>
    <button type="button" className={minor} disabled={busy} onClick={()=>setForm(null)}>Vazgeç</button></div>
  </form>}
  {!loading&&!error&&!filtered.length&&<p>Henüz eşleşen kayıt yok.</p>}
  <div className="divide-y divide-stone-300">{filtered.map(d=>{
   const actions=warehouse?['update']:count?(d.status==='draft'?['count']:d.status==='counted'?['count','approve']:[]):d.status==='draft'?['dispatch']:d.status==='dispatched'?['receive']:[];
   return <article key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
    <div className="space-y-1"><strong>{warehouse?d.code+' · '+d.name:d.number+' · '+status[d.status]}</strong>
     {warehouse?<p>Raflar · {d.locations.map(s=>s.code).join(', ')||'Bağlı raf yok'}</p>:<>
      <p>{d.item_code} · {d.gkk_number} · {d.lot_no} · {d.warehouse} / {d.source}{!count&&' → '+d.target_warehouse+' / '+d.destination}</p>
      <p>{count?'Sistem '+qty(d.system_qty)+' · Sayım '+qty(d.counted_qty)+' · Fark '+qty(d.difference):qty(d.quantity)} {d.unit} {d.reason}</p>
      <p className="text-xs text-slate-500">{d.actor} · {new Date(d.updated_at).toLocaleString('tr-TR')}</p>
     </>}
    </div>
    <div className="flex gap-2">{actions.filter(allowed).map(a=><button className={minor} key={a} type="button" disabled={blocked||!!form}
     onClick={()=>{begin(a,d);elevate();}}>{a==='count'&&d.status==='counted'?'Yeniden say':labels[a]}</button>)}</div>
   </article>;
  })}</div>
 </section>;
 function elevate(){requestAnimationFrame(()=>document.getElementById('stock-title')?.scrollIntoView({block:'start'}));}
}
