import { intervalBody } from '../../production/key-measurements.js';
import { KeyInput } from '../../../shared/critical.jsx';
import {filtersPending} from '../../../lib/page-data.js';
// React kancaları.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Excel'den yapıştırma yardımcıları (yalnız tarayıcıda; dosya yüklenmez).
import { IMPORT_FIELDS,MAX_BALLOONS,parseClipboard,guessMapping,buildRows } from '../balloon-import.js';
// PDF balonlama (K-091): pdf.js ve pdf-lib büyük olduğundan yalnız açılınca yüklenir.
const BalloonPdfPage=lazy(()=>import('./balloon-pdf.page.jsx'));
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const small='field !px-2 !py-1.5 text-sm';
const FILTERS={all:'Tümü',without:'Listesi olmayan',with:'Listesi olan'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const query=filters=>{const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([k,v])=>[k,String(v)]));const t=params.toString();return t?'?'+t:'';};
// Sunucu ondalığı ↔ giriş (virgül).
const toInput=value=>value===null||value===undefined?'':String(value).replace('.',',');
const toDecimal=value=>{const text=String(value??'').trim().replace(',','.');return text===''?null:text;};
const text=value=>typeof value==='string'&&value.trim()?value.trim():null;
const formRow=ch=>({key:crypto.randomUUID(),balloon_no:ch.balloon_no??'',description:ch.description??'',kind:ch.kind??'variable',nominal:toInput(ch.nominal),
 lower_limit:toInput(ch.lower_limit),upper_limit:toInput(ch.upper_limit),unit:ch.unit??'',instrument:ch.instrument??'',is_key:ch.is_key===true,key_interval:ch.key_interval?String(ch.key_interval):'',position:ch.position??null});
const bodyRow=ch=>({balloon_no:ch.balloon_no.trim(),description:text(ch.description),kind:ch.kind,unit:text(ch.unit),instrument:text(ch.instrument),is_key:ch.is_key===true,key_interval:intervalBody(ch),position:ch.position??null,
 ...(ch.kind==='variable'?{nominal:toDecimal(ch.nominal),lower_limit:toDecimal(ch.lower_limit),upper_limit:toDecimal(ch.upper_limit)}:{nominal:null,lower_limit:null,upper_limit:null})});
const balloonKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR');
const revisionLabel=r=>r.part.part_no+(r.revision?' · Rev '+r.revision:' · revizyonsuz');

// Kalite → Balon listeleri: parça resim revizyonu başına balonlu ölçü listesi (K-090). İş emri hazırlığında adımlara bu listeden ölçü eklenir.
export default function ControlPlansPage({user,onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',list:'all'}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(null);
 const canEdit=user.permissions.includes('quality.control-plans.update');
 const pendingFilters=filtersPending(page,filters);
 const pageTicket=useRef(0);
 useEffect(()=>()=>{pageTicket.current++;},[]);
 async function load(current=filters,offset=0) {
  const ticket=++pageTicket.current;
  setBusy(true);setError('');
  try {const response=await api('/quality/control-plans'+query({...current,offset}));if(ticket!==pageTicket.current)return;setPage({...response,applied:current});}
  catch(e){if(ticket!==pageTicket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(ticket===pageTicket.current)setBusy(false);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 if(open) return <Editor revisionId={open} canEdit={canEdit} onSessionExpired={onSessionExpired} onBack={()=>{setOpen(null);load(page?.applied??filters,page?.offset??0);}}/>;
 return <section aria-labelledby="cp-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <h2 id="cp-title" className="font-semibold">Balon listeleri</h2>
  <p className="mt-2 text-sm text-slate-500">Parçanın resim revizyonu için balonlu ölçü listesi bir kez girilir (Excel'den yapıştırılabilir). İş emri hazırlığında her adıma ölçüler
   bu listeden seçilir; aynı parça tekrar geldiğinde liste hazırdır. Parça ve revizyon sipariş onaylanınca açılır. Teknik resim sisteme yüklenmez.</p>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-6 grid gap-4 sm:grid-cols-4">
   <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ara (parça no, parça adı, revizyon, müşteri kodu)</span>
    <input className="field" value={filters.q} maxLength={100} disabled={busy} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Liste</span><select className="field" value={filters.list} disabled={busy} onChange={e=>setFilters({...filters,list:e.target.value})}>
    {Object.entries(FILTERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className="flex items-end"><button className={button} disabled={busy}>Listele</button></div>
  </form>
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan parça revizyonu yok.</p>}
  {page&&page.items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Parça / revizyon</th><th className="py-2 pr-3">Müşteri</th>
    <th className="py-2 pr-3">Balon listesi</th><th className="py-2 pr-3">Son iş emri</th><th className="py-2">Son değişiklik</th></tr></thead>
   <tbody>{page.items.map(r=><tr key={r.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3"><button type="button" className="font-mono text-teal-800 underline underline-offset-4" onClick={()=>setOpen(r.id)}>{r.part.part_no}</button>
     <span className="block text-xs text-slate-500">{r.revision?'Rev '+r.revision:'Revizyonsuz'}{r.part.name?' · '+r.part.name:''}</span></td>
    <td className="py-2 pr-3">{r.customer.code}<span className="block text-xs text-slate-500">{r.customer.name}</span></td>
    <td className="py-2 pr-3">{r.has_list?<>{r.balloon_count} balon{r.key_count>0&&<span className="block text-xs text-amber-800">{r.key_count} kritik</span>}</>:<span className="text-amber-800">Liste yok</span>}</td>
    <td className="py-2 pr-3 font-mono text-xs">{r.last_work_order??'—'}</td>
    <td className="py-2 text-xs">{r.updated_by??'—'}<span className="block text-slate-500">{time(r.updated_at)}</span></td></tr>)}</tbody></table></div>}
  {page&&(page.offset>0||page.has_more)&&<div className="mt-5 flex items-center gap-3 text-sm">
   {pendingFilters&&<span role="status">Filtreler değişti. Yeniden listeleyin.</span>}
    <button className={ghost} disabled={busy||pendingFilters||page.offset===0} onClick={()=>load(filters,Math.max(page.offset-page.limit,0))}>Önceki</button>
   <span>{page.offset+1}–{page.offset+page.items.length}</span>
   <button className={ghost} disabled={busy||pendingFilters||!page.has_more} onClick={()=>load(filters,page.offset+page.limit)}>Sonraki</button></div>}
 </section>;
}

// Bir revizyonun balon listesi: satır düzenleme, sıralama, Excel'den yapıştırma ve bütün listenin kaydı (sürüm kilidiyle).
function Editor({revisionId,canEdit,onBack,onSessionExpired}) {
 const [data,setData]=useState(null),[rows,setRows]=useState([]),[notes,setNotes]=useState(''),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[importing,setImporting]=useState(false),[drawing,setDrawing]=useState(null),[ballooning,setBallooning]=useState(false);
 const keys=useRef(commandKeys());
 async function load() {
  setError('');
  try {const item=(await api('/quality/control-plans/part-revisions/'+encodeURIComponent(revisionId))).item;setData(item);setRows(item.characteristics.map(formRow));
   setNotes(item.plan?.notes??'');setDrawing(item.plan?.drawing??null);setDirty(false);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[revisionId]);// revizyon değişince
 const change=next=>{setRows(next);setDirty(true);setNotice('');};
 const set=(index,row)=>change(rows.map((x,i)=>i===index?row:x));
 const move=(index,delta)=>{const next=[...rows],target=index+delta;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];change(next);};
 // Ekranda tekrar eden balon numaraları (sunucu da reddeder).
 const duplicates=useMemo(()=>{const count=new Map();for(const r of rows){const k=balloonKey(r.balloon_no);if(k)count.set(k,(count.get(k)??0)+1);}
  return new Set([...count].filter(([,n])=>n>1).map(([k])=>k));},[rows]);
 async function save() {
  if(duplicates.size){setError('Aynı balon no birden fazla satırda var: '+[...duplicates].join(', '));return;}
  const placed=rows.some(r=>r.position);
  const body={version:data.plan?.version??null,notes:text(notes),drawing:placed?drawing:null,characteristics:rows.map(bodyRow)};
  setBusy(true);setError('');setNotice('');
  try {
   const item=(await api(`/quality/control-plans/part-revisions/${encodeURIComponent(revisionId)}/actions/save`,{method:'POST',body,idempotencyKey:keys.current.keyFor({revisionId,body})})).item;
   keys.current.reset();setData(item);setRows(item.characteristics.map(formRow));setNotes(item.plan?.notes??'');setDrawing(item.plan?.drawing??null);setDirty(false);
   setNotice('Balon listesi kaydedildi ('+item.characteristics.length+' balon). Yeni iş emirlerinde adımlara bu listeden ölçü eklenebilir; mevcut iş emirlerinin ölçüleri değişmez.');
  } catch(e){if(e.status===401)onSessionExpired();else{setError(e.message);if(e.code==='VERSION_CONFLICT')await load();}}
  finally{setBusy(false);}
 }
 const back=()=>{if(dirty&&!window.confirm('Kaydedilmemiş değişiklikler var. Çıkılsın mı?'))return;onBack();};
 if(!data) return <section className="rounded-2xl border border-stone-200 bg-white p-6"><button type="button" className={ghost} onClick={onBack}>← Balon listeleri</button>
  {error?<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>:<p role="status" className="mt-4 text-sm text-slate-500">Yükleniyor…</p>}</section>;
 const r=data.part_revision, disabled=!canEdit||busy;
 if(ballooning) return <Suspense fallback={<p className="p-6 text-sm text-slate-500">PDF araçları yükleniyor…</p>}>
  <BalloonPdfPage rows={rows} drawing={drawing} title={revisionLabel(r)} canEdit={canEdit} makeRow={formRow} onClose={()=>setBallooning(false)}
   onApply={(next,file)=>{change(next);setDrawing(file);setBallooning(false);setNotice('Balonlar listeye aktarıldı ('+next.length+' satır). Kontrol edip Kaydet düğmesine basın.');}}/></Suspense>;
 return <section aria-labelledby="cp-edit-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><button type="button" className={ghost} onClick={back}>← Balon listeleri</button>
    <h2 id="cp-edit-title" className="mt-4 font-semibold">Balon listesi — <span className="font-mono">{revisionLabel(r)}</span></h2>
    <p className="mt-1 text-sm text-slate-500">{r.part.name??''}{r.part.name?' · ':''}{r.customer.code} {r.customer.name}
     {data.plan?<> · son değişiklik {data.plan.updated_by??'—'}, {time(data.plan.updated_at)}</>:' · henüz liste yok'}</p></div>
   <div className="flex flex-wrap gap-2"><button type="button" className={ghost} disabled={busy} onClick={()=>setBallooning(true)}>PDF'ten balonla</button>
    {canEdit&&<><button type="button" className={ghost} disabled={busy} onClick={()=>setImporting(!importing)}>{importing?'Yapıştırmayı kapat':'Excel\'den yapıştır'}</button>
    <button type="button" className={button} disabled={busy||!dirty} onClick={save}>{busy?'Kaydediliyor…':'Kaydet'}</button></>}</div>
  </div>
  {!canEdit&&<p className="mt-4 rounded-xl bg-stone-50 p-3 text-sm text-slate-600">Bu listeyi yalnız görüntüleyebilirsiniz (düzenleme için "Balon listesi girme" izni gerekir).</p>}
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {importing&&canEdit&&<Import current={rows} onApply={(next,replace)=>{change(replace?next:[...rows,...next]);setImporting(false);
   setNotice((replace?'Liste yapıştırılan satırlarla değiştirildi':'Yapıştırılan satırlar listenin sonuna eklendi')+' ('+next.length+' satır). Kontrol edip Kaydet\'e basın.');}}/>}
  <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[1020px] text-left text-xs">
   <thead className="text-slate-500"><tr><th className="pr-1">Sıra</th><th className="pr-1">Balon no</th><th className="pr-1" title="Kritik ölçü ve kaç parçada bir ölçüleceği">Kritik · kaçta bir</th><th className="pr-1">Tanım</th><th className="pr-1">Tür</th><th className="pr-1">Nominal</th>
    <th className="pr-1">Alt sınır</th><th className="pr-1">Üst sınır</th><th className="pr-1">Birim</th><th className="pr-1">Ölçü aleti</th><th className="pr-1" title="Balonun resimdeki sayfası">Resim</th><th/></tr></thead>
   <tbody>{rows.map((ch,index)=>{const variable=ch.kind==='variable',dup=duplicates.has(balloonKey(ch.balloon_no));return <tr key={ch.key} className={ch.is_key?'bg-amber-50/60':''}>
    <td className="whitespace-nowrap pr-1 text-slate-500">{index+1}{canEdit&&<><button type="button" className="ml-1 px-1 disabled:opacity-30" aria-label="Yukarı taşı" disabled={disabled||index===0} onClick={()=>move(index,-1)}>↑</button>
     <button type="button" className="px-1 disabled:opacity-30" aria-label="Aşağı taşı" disabled={disabled||index===rows.length-1} onClick={()=>move(index,1)}>↓</button></>}</td>
    <td className="pr-1"><input className={small+' !w-16'+(dup?' !border-red-500':'')} value={ch.balloon_no} maxLength={20} disabled={disabled} required aria-invalid={dup} onChange={e=>set(index,{...ch,balloon_no:e.target.value})}/></td>
    <td className="whitespace-nowrap pr-1"><KeyInput row={ch} disabled={disabled} fallback={data?.default_key_interval} onChange={x=>set(index,{...ch,...x})}/></td>
    <td className="pr-1"><input className={small} value={ch.description} maxLength={200} disabled={disabled} onChange={e=>set(index,{...ch,description:e.target.value})}/></td>
    <td className="pr-1"><select className={small} value={ch.kind} disabled={disabled} onChange={e=>set(index,{...ch,kind:e.target.value})}><option value="variable">Ölçü (sayı)</option><option value="attribute">Uygun / uygun değil</option></select></td>
    {['nominal','lower_limit','upper_limit'].map(k=><td key={k} className="pr-1"><input className={small+' !w-20'} inputMode="decimal" value={variable?ch[k]:''} disabled={disabled||!variable} onChange={e=>set(index,{...ch,[k]:e.target.value})}/></td>)}
    <td className="pr-1"><input className={small+' !w-14'} value={ch.unit} maxLength={10} disabled={disabled} onChange={e=>set(index,{...ch,unit:e.target.value})}/></td>
    <td className="pr-1"><input className={small+' !w-28'} value={ch.instrument} maxLength={50} disabled={disabled} onChange={e=>set(index,{...ch,instrument:e.target.value})}/></td>
    <td className="pr-1 text-center text-slate-500">{ch.position?'s.'+ch.position.page:'—'}</td>
    <td>{canEdit&&<button type="button" className={ghost+' !px-2 !py-1'} aria-label="Satırı sil" disabled={disabled} onClick={()=>change(rows.filter((_,i)=>i!==index))}>×</button>}</td></tr>;})}</tbody></table></div>
  {!rows.length&&<p className="mt-3 text-sm text-slate-500">Listede balon yok.{canEdit?' Satır ekleyin veya Excel\'den yapıştırın.':''}</p>}
  {canEdit&&rows.length<MAX_BALLOONS&&<button type="button" className={ghost+' mt-3 !py-1'} disabled={disabled} onClick={()=>change([...rows,formRow({balloon_no:String(rows.length+1),kind:'variable',unit:'mm'})])}>+ Satır</button>}
  <label className="mt-6 block text-sm"><span className="mb-1 block font-medium">Not (ör. genel tolerans, resim notları)</span>
   <textarea className="field" rows={2} maxLength={1000} value={notes} disabled={disabled} onChange={e=>{setNotes(e.target.value.replace(/[\r\n]+/g,' '));setDirty(true);}}/></label>
  <p className="mt-4 text-xs text-slate-500">Balon no listede tekrar etmez. Ölçü (sayı) türünde nominal, alt ve üst sınır zorunlu; uygun / uygun değil türünde değer girilmez.
   Genel tolerans (ör. ISO 2768) otomatik uygulanmaz: sınırları açıkça yazın. Kritik ölçüde "kaçta bir" kutusuna kaç parçada bir ölçüleceği yazılır; boşsa {data?.default_key_interval??5} alınır. Listedeki değişiklik mevcut iş emirlerinin ölçülerini değiştirmez.</p>
 </section>;
}

// Excel'den yapıştırma: hücreler tarayıcıda ayrıştırılır, sütunlar başlıklardan tahmin edilir (değiştirilebilir), satırlar hatalarıyla önizlenir.
function Import({current,onApply}) {
 const [raw,setRaw]=useState(''),[mapping,setMapping]=useState(null);
 const cells=useMemo(()=>parseClipboard(raw),[raw]);
 useEffect(()=>{setMapping(cells.length?guessMapping(cells):null);},[cells]);
 const preview=useMemo(()=>mapping?buildRows(cells,mapping):[],[cells,mapping]);
 const bad=preview.filter(r=>r.errors.length), width=mapping?.mapping.length??0;
 const sample=i=>cells.slice(mapping?.header?1:0).map(r=>r[i]).filter(Boolean).slice(0,2).join(' · ');
 const existing=new Set(current.map(r=>balloonKey(r.balloon_no)).filter(Boolean));
 const clashes=preview.filter(r=>existing.has(balloonKey(r.value.balloon_no)));
 const apply=replace=>onApply(preview.map(r=>formRow(r.value)),replace);
 const setField=(i,value)=>setMapping({...mapping,mapping:mapping.mapping.map((f,j)=>j===i?value:(value!=='skip'&&f===value?'skip':f))});
 const blocked=!preview.length||bad.length>0||!mapping?.mapping.includes('balloon_no');
 return <div className="mt-6 rounded-xl border border-sky-200 bg-sky-50/50 p-4">
  <h3 className="text-sm font-semibold">Excel'den yapıştır</h3>
  <p className="mt-1 text-xs text-slate-600">Excel'de başlık satırıyla birlikte balon listesini seçip kopyalayın (Ctrl+C) ve aşağıya yapıştırın (Ctrl+V). Dosya yüklenmez; hücreler yalnız bu ekranda okunur.
   Tolerans ayrı alt/üst sınır, nominal + sapma (+ / −) veya tek hücrede metin (±0,05 · +0,1/−0,05) olabilir. Virgüllü ondalık kabul edilir.</p>
  <textarea className="field mt-3 font-mono text-xs" rows={5} value={raw} aria-label="Excel'den kopyalanan hücreler"
   placeholder={'Balon No\tTanım\tNominal\tAlt Sınır\tÜst Sınır\tBirim\tÖlçü Aleti\n1\tØ25 delik\t25\t24,95\t25,05\tmm\tKumpas'} onChange={e=>setRaw(e.target.value)}/>
  {mapping&&<>
   <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={mapping.header} onChange={e=>setMapping({...mapping,header:e.target.checked})}/>İlk satır başlık</label>
   <div className="mt-3 overflow-x-auto"><table className="text-left text-xs"><tbody>
    <tr><th className="pr-2 font-medium text-slate-500">Sütun</th>{Array.from({length:width},(_,i)=><td key={i} className="pr-2 pb-1">
     <span className="block max-w-40 truncate font-medium">{mapping.header?cells[0][i]||'(boş)':String.fromCharCode(65+(i%26))}</span>
     <span className="block max-w-40 truncate text-slate-500">{sample(i)||'—'}</span></td>)}</tr>
    <tr><th className="pr-2 font-medium text-slate-500">Alan</th>{Array.from({length:width},(_,i)=><td key={i} className="pr-2">
     <select className={small} value={mapping.mapping[i]} aria-label={'Sütun '+(i+1)+' alanı'} onChange={e=>setField(i,e.target.value)}>
      {Object.entries(IMPORT_FIELDS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td>)}</tr>
   </tbody></table></div>
   {!mapping.mapping.includes('balloon_no')&&<p role="alert" className="mt-3 text-sm text-red-800">"Balon no" alanını bir sütuna eşleyin.</p>}
   <p className="mt-3 text-sm">{preview.length} satır{bad.length>0?<span className="text-red-800"> · {bad.length} satırda hata var (Excel'de düzeltip yeniden yapıştırın veya sütun eşlemesini değiştirin)</span>:<span className="text-teal-800"> · hatasız</span>}
    {preview.length>MAX_BALLOONS&&<span className="text-red-800"> · en çok {MAX_BALLOONS} satır</span>}</p>
   <div className="mt-2 max-h-80 overflow-auto"><table className="w-full min-w-[760px] text-left text-xs">
    <thead className="sticky top-0 bg-sky-50 text-slate-500"><tr><th className="pr-2">Excel satırı</th><th className="pr-2">Balon</th><th className="pr-2">Tanım</th><th className="pr-2">Tür</th>
     <th className="pr-2">Nominal</th><th className="pr-2">Alt</th><th className="pr-2">Üst</th><th className="pr-2">Birim</th><th className="pr-2">Alet</th><th className="pr-2">Kritik</th><th>Durum</th></tr></thead>
    <tbody>{preview.map(r=><tr key={r.line} className={'border-t border-sky-100 '+(r.errors.length?'bg-red-50':'')}>
     <td className="pr-2 text-slate-500">{r.line}</td><td className="pr-2 font-mono">{r.value.balloon_no||'—'}</td><td className="pr-2">{r.value.description??''}</td>
     <td className="pr-2">{r.value.kind==='variable'?'Ölçü':'Uygun/değil'}</td>
     <td className="pr-2">{toInput(r.value.nominal)}</td><td className="pr-2">{toInput(r.value.lower_limit)}</td><td className="pr-2">{toInput(r.value.upper_limit)}</td>
     <td className="pr-2">{r.value.unit??''}</td><td className="pr-2">{r.value.instrument??''}</td><td className="pr-2">{r.value.is_key?'Evet':''}</td>
     <td className={r.errors.length?'text-red-800':'text-teal-800'}>{r.errors.length?r.errors.join(' '):'Tamam'}</td></tr>)}</tbody></table></div>
   <div className="mt-4 flex flex-wrap items-center gap-2">
    <button type="button" className={button} disabled={blocked||preview.length>MAX_BALLOONS} onClick={()=>apply(true)}>Listeyi bununla değiştir</button>
    <button type="button" className={ghost} disabled={blocked||clashes.length>0||current.length+preview.length>MAX_BALLOONS} onClick={()=>apply(false)}>Listenin sonuna ekle</button>
    {clashes.length>0&&<span className="text-xs text-amber-800">Listede zaten olan balon no: {clashes.slice(0,8).map(r=>r.value.balloon_no).join(', ')}{clashes.length>8?'…':''} (sona eklemek için önce çıkarın)</span>}
   </div>
  </>}
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — Balon listeleri sekmesi (K-090). Liste: parça revizyonları ve liste durumu (süzgeç, arama).
 * Düzenleyici: satır ekleme/silme/sıralama, kritik işareti, Excel'den yapıştırma (balloon-import.js; tarayıcıda, dosya yüklenmez) ve bütün listenin
 * sürüm kilidiyle kaydı (Idempotency-Key). Yetki arayüzde yalnız görünürlük içindir; asıl denetim backend'de (quality.control-plans.read/update).
 */
