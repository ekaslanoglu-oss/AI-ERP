// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Backend'e istek atan ortak yardımcı ve tekrar koruması anahtarları.
import { api,commandKeys } from '../../../lib/api.js';
// Rapor okuma ve eşleme (deneme alanı için).
import { parseDelimited,readReport } from '../cmm-import.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const DELIMITERS={auto:'Otomatik',tab:'Sekme (Excel yapıştırma)',semicolon:'Noktalı virgül (;)',comma:'Virgül (,)'};
const DECIMALS={comma:'Virgül (20,012)',dot:'Nokta (20.012)'};
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const canManage=user=>user.permissions.includes('quality.column-mappings.manage');
const empty={name:'',software:'',delimiter:'auto',decimal_separator:'comma',has_header:true,header_row:'1',balloon_column:'',value_column:'',balloon_prefix:'',notes:'',active:true};

// Tanımlar → CMM rapor ayarı (K-120): rapor biçimi başına şablon. Tablette CMM raporu bu şablonla okunur ve ölçü alanlarına dolar.
export default function ColumnMappingsPage({user,onSessionExpired}) {
 const [items,setItems]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[editing,setEditing]=useState(null);
 async function load() {
  setError('');
  try {setItems((await api('/quality/column-mappings')).items);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 if(editing) return <section className="rounded-2xl border border-stone-200 bg-white p-6">
  <button type="button" className={ghost} onClick={()=>setEditing(null)}>← Şablonlar</button>
  <h2 className="mt-4 font-semibold">{editing.id?editing.name:'Yeni şablon'}</h2>
  <MappingForm item={editing.id?editing:null} onSessionExpired={onSessionExpired} onCancel={()=>setEditing(null)}
   onDone={async item=>{setEditing(null);setNotice(`"${item.name}" kaydedildi.`);await load();}}/></section>;
 return <section aria-labelledby="mappings-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="mappings-title" className="font-semibold">CMM rapor ayarı</h2>
    <p className="mt-2 text-sm text-slate-500">CMM raporundaki değerlerin atölyede ölçü alanlarına kendiliğinden dolması için. Raporun hangi sütununda balon no, hangisinde ölçülen değer olduğunu bir kez tanıtın
     (ör. "No" → balon no, "Actual" → ölçülen değer); aynı biçimdeki raporlarda yeniden gerekmez.
     Atölyede ilk parça ölçümü ve adet kaydında "CMM raporundan doldur" ile rapor (CSV / TXT dosyası ya da Excel'den yapıştırma) okunur. Rapor sisteme kaydedilmez.</p></div>
   {canManage(user)&&<button type="button" className={button} onClick={()=>setEditing({})}>Yeni şablon</button>}
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">{notice}</p>}
  {items&&!items.length&&<p role="status" className="mt-6 text-sm text-slate-500">Henüz şablon yok.</p>}
  {items&&items.length>0&&<div className="mt-6 overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm">
   <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Ad</th><th className="py-2 pr-3">Yazılım</th>
    <th className="py-2 pr-3">Balon no / değer sütunu</th><th className="py-2 pr-3">Ayırıcı / ondalık</th><th className="py-2 pr-3">Güncelleyen</th><th className="py-2">Durum</th></tr></thead>
   <tbody>{items.map(m=><tr key={m.id} className="border-b border-stone-100 align-top">
    <td className="py-2 pr-3">{canManage(user)?<button type="button" className="text-teal-800 underline underline-offset-4" onClick={()=>setEditing(m)}>{m.name}</button>:m.name}</td>
    <td className="py-2 pr-3">{m.software??'—'}</td>
    <td className="py-2 pr-3">{m.header_row?<>"{m.balloon_column}" / "{m.value_column}" <span className="block text-xs text-slate-500">başlık {m.header_row}. satırda</span></>
     :<>{m.balloon_column}. / {m.value_column}. sütun</>}{m.balloon_prefix&&<span className="block text-xs text-slate-500">balon öneki "{m.balloon_prefix}" atılır</span>}</td>
    <td className="py-2 pr-3">{DELIMITERS[m.delimiter]} · {DECIMALS[m.decimal_separator]}</td>
    <td className="py-2 pr-3">{m.updated_by??'—'}<span className="block text-xs text-slate-500">{time(m.updated_at)}</span></td>
    <td className="py-2">{m.active?'Etkin':'Pasif'}</td></tr>)}</tbody></table></div>}
 </section>;
}

function MappingForm({item,onDone,onCancel,onSessionExpired}) {
 const [form,setForm]=useState(()=>item?{name:item.name,software:item.software??'',delimiter:item.delimiter,decimal_separator:item.decimal_separator,has_header:item.header_row!==null,
  header_row:String(item.header_row??'1'),balloon_column:item.balloon_column,value_column:item.value_column,balloon_prefix:item.balloon_prefix??'',notes:item.notes??'',active:item.active}:empty);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sample,setSample]=useState(''),[trial,setTrial]=useState(null);
 const keys=useRef(commandKeys());
 const set=patch=>{setForm(f=>({...f,...patch}));setTrial(null);};
 const body=()=>({name:form.name.trim(),software:form.software.trim()||null,delimiter:form.delimiter,decimal_separator:form.decimal_separator,
  header_row:form.has_header?Number(form.header_row):null,balloon_column:form.balloon_column.trim(),value_column:form.value_column.trim(),
  balloon_prefix:form.balloon_prefix.trim()||null,notes:form.notes.trim()||null,active:form.active});
 // Deneme: örnek raporla ilk satırların nasıl okunduğunu gösterir (balon listesi olmadan; her balon kabul edilir).
 function tryIt() {
  const mapping=body(), report=readReport(parseDelimited(sample,mapping.delimiter),mapping);
  if(report.error) return setTrial({error:report.error});
  setTrial({rows:report.rows});
 }
 async function submit(event) {
  event.preventDefault();setBusy(true);setError('');
  const payload=item?{version:item.version,...body()}:body(), path=item?`/quality/column-mappings/${encodeURIComponent(item.id)}/actions/update`:'/quality/column-mappings';
  try {const next=(await api(path,{method:'POST',body:payload,idempotencyKey:keys.current.keyFor(payload)})).item;keys.current.reset();onDone(next);}
  catch(e){if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 const columnLabel=form.has_header?'sütun başlığı (raporda yazdığı gibi)':'sütun numarası (1, 2, 3…)';
 return <form onSubmit={submit} className="mt-4 grid gap-4 rounded-xl border border-stone-200 p-4 sm:grid-cols-4">
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Şablon adı</span><input className="field" required maxLength={100} value={form.name} placeholder="ör. Calypso tablo raporu" onChange={e=>set({name:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Yazılım (isteğe bağlı)</span><input className="field" maxLength={60} value={form.software} onChange={e=>set({software:e.target.value})}/></label>
  <label className="flex items-end gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e=>set({active:e.target.checked})}/>Etkin (tablette görünür)</label>
  <label className="text-sm"><span className="mb-1 block font-medium">Ayırıcı</span><select className="field" value={form.delimiter} onChange={e=>set({delimiter:e.target.value})}>
   {Object.entries(DELIMITERS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Ondalık işareti</span><select className="field" value={form.decimal_separator} onChange={e=>set({decimal_separator:e.target.value})}>
   {Object.entries(DECIMALS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
  <label className="flex items-end gap-2 text-sm"><input type="checkbox" checked={form.has_header} onChange={e=>set({has_header:e.target.checked})}/>Raporda başlık satırı var</label>
  {form.has_header&&<label className="text-sm"><span className="mb-1 block font-medium">Başlık kaçıncı satırda</span>
   <input className="field" inputMode="numeric" required value={form.header_row} onChange={e=>set({header_row:e.target.value.replace(/\D/g,'').slice(0,2)})}/></label>}
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Balon no: {columnLabel}</span>
   <input className="field" required maxLength={100} value={form.balloon_column} onChange={e=>set({balloon_column:e.target.value})}/></label>
  <label className="text-sm sm:col-span-2"><span className="mb-1 block font-medium">Ölçülen değer: {columnLabel}</span>
   <input className="field" required maxLength={100} value={form.value_column} onChange={e=>set({value_column:e.target.value})}/></label>
  <label className="text-sm"><span className="mb-1 block font-medium">Balon no öneki (isteğe bağlı)</span>
   <input className="field" maxLength={20} value={form.balloon_prefix} placeholder='ör. "B" → B12 = 12' onChange={e=>set({balloon_prefix:e.target.value})}/></label>
  <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Not (isteğe bağlı)</span><input className="field" maxLength={1000} value={form.notes} onChange={e=>set({notes:e.target.value})}/></label>
  <details className="text-sm sm:col-span-4"><summary className="cursor-pointer font-medium">Örnek raporla dene</summary>
   <textarea className="field mt-2 text-xs" rows={5} value={sample} placeholder="Raporun birkaç satırını buraya yapıştırın" onChange={e=>{setSample(e.target.value);setTrial(null);}}/>
   <button type="button" className={ghost+' mt-2'} disabled={!sample.trim()||!form.balloon_column.trim()||!form.value_column.trim()} onClick={tryIt}>Dene</button>
   {trial?.error&&<p role="alert" className="mt-2 text-red-800">{trial.error}</p>}
   {trial?.rows&&<div className="mt-2"><p>{trial.rows.length} satır okundu{trial.rows.length>10?' (ilk 10)':''}:</p>
    <table className="mt-1 text-xs"><thead><tr><th className="pr-4">Balon</th><th className="pr-4">Rapordaki</th><th>Okunan sayı</th></tr></thead>
     <tbody>{trial.rows.slice(0,10).map((r,i)=><tr key={i}><td className="pr-4 font-semibold">{r.balloon}</td><td className="pr-4">{r.raw}</td>
      <td className={r.value===null?'text-red-700':''}>{r.value??'sayı değil'}</td></tr>)}</tbody></table></div>}
  </details>
  {error&&<p role="alert" className="text-sm text-red-800 sm:col-span-4">{error}</p>}
  <div className="flex gap-2 sm:col-span-4"><button className={button} disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button><button type="button" className={ghost} onClick={onCancel}>Vazgeç</button></div>
 </form>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality — "CMM rapor ayarı" ekranı (K-120; menüde Tanımlar altında). Şablon listesi, ekle / düzenle (pasife alma), örnek raporla deneme (tarayıcıda).
 * Düğmeler izne göre görünür; asıl denetim backend'de (quality.column-mappings.*). Tablette kullanımı: features/quality/cmm-import-panel.jsx.
 */
