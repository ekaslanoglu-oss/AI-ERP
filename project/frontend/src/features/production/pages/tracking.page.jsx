// React kancaları.
import { useEffect, useRef, useState } from 'react';
// Takip tablosu isteği.
import { listTracking } from '../api.js';
// Süzgeç değişince eski sayfanın devamı yüklenmesin (ortak denetim).
import { filtersPending } from '../../../lib/page-data.js';

// Biçimler.
const day=value=>value?new Date(value.length===10?value+'T00:00:00Z':value).toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit',year:'2-digit',timeZone:value.length===10?'UTC':'Europe/Istanbul'}):'';
const quantity=value=>value==null?'':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const list=values=>(values??[]).filter(Boolean).join(', ');
const FILTERS={open:'Açık',completed:'Tamamlanan',all:'Tümü'};
const STATE={done:['Tamam','text-teal-700'],active:['Devam ediyor','text-amber-700'],pending:['Bekliyor','text-slate-400'],rejected:['Red','text-red-700'],partial:['Kısmi','text-amber-700'],missing:['Program yok','text-red-700'],skipped:['Atlandı','text-slate-500']};
// Adım hücresi: durum + (varsa) bitiş/başlangıç tarihi.
const stateText=cell=>!cell?'':cell.state==='done'?(cell.end?day(cell.end):'Tamam'):cell.state==='active'?`Devam ediyor${cell.start?' ('+day(cell.start)+')':''}`:STATE[cell.state]?.[0]??'';
const State=({cell})=>!cell?<Dash/>:<span className={'whitespace-nowrap '+(STATE[cell.state]?.[1]??'')}>{cell.state==='done'?'✓ ':''}{stateText(cell)}</span>;
const Dash=()=><span className="text-slate-400">—</span>;
const Text=({value})=>value?<span>{value}</span>:<Dash/>;
// Bölümdeki adımlar tek tek (ör. 1. op, 2. op): yapılan yeşil, iş emrinin bulunduğu adım sarı (devam eden; yoksa bölüm sıradaysa ilk bekleyen).
const CHIP={done:'bg-emerald-500/25 text-emerald-800',current:'bg-amber-400/40 text-amber-900',pending:'text-slate-500',skipped:'text-slate-500 line-through'};
function stepMarks(cell,current) {
 const steps=cell?.steps??[], anyActive=steps.some(s=>s.state==='active'), firstPending=steps.findIndex(s=>s.state==='pending');
 return steps.map((s,i)=>({...s,mark:s.state==='done'||s.state==='skipped'?s.state:s.state==='active'||(current&&!anyActive&&i===firstPending)?'current':'pending'}));
}
const Steps=({cell,current,label})=>!cell?<Dash/>:<span className="flex flex-nowrap gap-1">{stepMarks(cell,current).map((s,i)=>
 <span key={i} title={s.name} className={'rounded px-1.5 py-0.5 '+CHIP[s.mark]}>{s.mark==='done'?'✓ ':''}{label?label(s,i):s.name}</span>)}</span>;
const stepsText=(cell,label)=>(cell?.steps??[]).map((s,i)=>`${label?label(s,i):s.name} (${s.state==='done'?'tamam':s.state==='active'?'devam':s.state==='skipped'?'atlandı':'bekliyor'})`).join(', ');
const opLabel=(_s,i)=>`${i+1}. op`;

// Sütunlar: [grup, başlık, ekran değeri (satır, şu anki adımlar), Excel değeri, adım (renk için)]. Fatura sütunu muhasebe yapılmadığı için boş gelir.
const C=(label,show,text,step=null)=>({label,show,text,step});
const GROUPS=[
 ['İş emri',[
  C('İş emri no',r=><span className="font-semibold text-teal-800">{r.number}{r.is_urgent&&<span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">ACİL</span>}</span>,r=>r.number+(r.is_urgent?' (ACİL)':'')),
  C('Firma / yüklenici',r=><Text value={r.customer?.name}/>,r=>r.customer?.name),
  C('Sipariş no',r=><Text value={r.customer_po??'PO bekleniyor'}/>,r=>r.customer_po??''),
  C('Parça no',r=><Text value={r.part_no}/>,r=>r.part_no),
  C('Parça adı',r=><Text value={r.part_name}/>,r=>r.part_name),
  C('Revizyon no',r=><Text value={r.revision}/>,r=>r.revision),
  C('Adet',r=>quantity(r.quantity),r=>quantity(r.quantity)),
  C('Termin',r=><Text value={day(r.due_date)}/>,r=>day(r.due_date))]],
 ['Malzeme',[
  C('Malzeme',r=><Text value={[r.material?.grade,r.material?.standard].filter(Boolean).join(' · ')}/>,r=>[r.material?.grade,r.material?.standard].filter(Boolean).join(' · ')),
  C('Malzeme ölçüsü',r=><Text value={r.material?.size}/>,r=>r.material?.size),
  C('Alınan firma',r=><Text value={r.material_supply?.supplier}/>,r=>r.material_supply?.supplier,'material_supply'),
  C('Sipariş tarihi',r=><Text value={day(r.material_supply?.start)}/>,r=>day(r.material_supply?.start),'material_supply'),
  C('Geldiği tarih',r=><Text value={day(r.material_supply?.end)}/>,r=>day(r.material_supply?.end),'material_supply')]],
 ['GKK',[
  C('GKK',r=><State cell={r.gkk}/>,r=>stateText(r.gkk),'gkk'),
  C('GKK no',r=><Text value={r.gkk?.number}/>,r=>r.gkk?.number,'gkk')]],
 ['Talaşlı imalat öncesi dış proses',[
  C('Proses',(r,cur)=><Steps cell={r.pre_process} current={cur.has('pre_process')}/>,r=>stepsText(r.pre_process),'pre_process'),
  C('Gittiği firma',r=><Text value={r.pre_process?.supplier}/>,r=>r.pre_process?.supplier,'pre_process'),
  C('Gittiği tarih',r=><Text value={day(r.pre_process?.start)}/>,r=>day(r.pre_process?.start),'pre_process'),
  C('Geldiği tarih',r=><Text value={day(r.pre_process?.end)}/>,r=>day(r.pre_process?.end),'pre_process')]],
 ['Tezgâh',[
  C('İşlem',(r,cur)=><Steps cell={r.machining} current={cur.has('machining')} label={opLabel}/>,r=>stepsText(r.machining,opLabel),'machining'),
  C('Tezgâh',r=><Text value={list(r.machining?.machines)}/>,r=>list(r.machining?.machines),'machining'),
  C('Operatör',r=><Text value={list(r.machining?.by)}/>,r=>list(r.machining?.by),'machining'),
  C('Giriş tarihi',r=><Text value={day(r.machining?.start)}/>,r=>day(r.machining?.start),'machining'),
  C('Çıkış tarihi',r=><Text value={day(r.machining?.end)}/>,r=>day(r.machining?.end),'machining')]],
 ['Kontrol',[
  C('İlk kontrol',r=><State cell={r.first_check}/>,r=>stateText(r.first_check),'first_check'),
  C('Ara kontrol',r=><State cell={r.mid_check}/>,r=>stateText(r.mid_check),'mid_check')]],
 ['Tesviye',[
  C('Giriş',r=><Text value={day(r.deburring?.start)}/>,r=>day(r.deburring?.start),'deburring'),
  C('Çıkış',r=><Text value={day(r.deburring?.end)}/>,r=>day(r.deburring?.end),'deburring')]],
 ['Talaşlı imalat sonrası dış proses',[
  C('Proses',(r,cur)=><Steps cell={r.post_process} current={cur.has('post_process')}/>,r=>stepsText(r.post_process),'post_process'),
  C('Gittiği firma',r=><Text value={r.post_process?.supplier}/>,r=>r.post_process?.supplier,'post_process'),
  C('Gittiği tarih',r=><Text value={day(r.post_process?.start)}/>,r=>day(r.post_process?.start),'post_process'),
  C('Geldiği tarih',r=><Text value={day(r.post_process?.end)}/>,r=>day(r.post_process?.end),'post_process')]],
 ['Kalite',[
  C('Son kontrol',r=><State cell={r.final_check}/>,r=>stateText(r.final_check),'final_check'),
  // CMM programı (K-119): geçerli programların adı + revizyonu; CMM adımı olup programı olmayanda "Program yok".
  C('CMM programlama',r=>r.cmm_programming?.state==='done'?<span className="text-teal-700">✓ {r.cmm_programming.names.join(', ')}</span>:<State cell={r.cmm_programming}/>,
   r=>r.cmm_programming?.state==='done'?r.cmm_programming.names.join(', '):stateText(r.cmm_programming),'cmm_programming'),
  C('CMM ölçümü',r=><State cell={r.cmm}/>,r=>stateText(r.cmm),'cmm'),
  C('Manuel ölçüm',r=>r.manual_measurement?<span className="text-teal-700">✓ {r.manual_measurement.count} ölçüm</span>:<Dash/>,r=>r.manual_measurement?`${r.manual_measurement.count} ölçüm`:'','manual_measurement'),
  C('Denetim',r=><State cell={r.inspection}/>,r=>stateText(r.inspection),'inspection')]],
 ['Sevk / fatura',[
  C('Sevk durumu',r=>{const s=r.shipping;return s.state==='done'?<span className="text-teal-700">✓ Sevk edildi {day(s.end)}</span>:s.state==='partial'?<span className="text-amber-700">Kısmi {quantity(s.shipped)}/{quantity(r.quantity)}</span>
   :s.state==='active'?<span className="text-amber-700">Hazırlanıyor</span>:<span className="text-slate-400">Sevk edilmedi</span>;},
   r=>{const s=r.shipping;return s.state==='done'?`Sevk edildi ${day(s.end)}`:s.state==='partial'?`Kısmi ${quantity(s.shipped)}/${quantity(r.quantity)}`:s.state==='active'?'Hazırlanıyor':'Sevk edilmedi';},'shipping'),
  C('Fatura durumu',r=><State cell={r.invoice}/>,r=>stateText(r.invoice),'invoice')]],
];
const COLUMNS=GROUPS.flatMap(([group,cols])=>cols.map(c=>({...c,group})));
// Adım renkleri: yapılan adım yeşil, iş emrinin o an bulunduğu adım sarı. Sıra iş akışına göre; devam eden adım yoksa
// sıradaki (henüz başlamamış) ilk adım "şu an burada" sayılır. Tamamlanan / iptal iş emrinde sarı yok.
const FLOW=['material_supply','gkk','pre_process','machining','first_check','mid_check','deburring','post_process','final_check','cmm','inspection','shipping'];
const DONE_BG='bg-emerald-500/20', CURRENT_BG='bg-amber-400/30';
// Birden çok adımlı bölüm (ör. 1. op, 2. op) bitmemişse hücre zemini boyanmaz; her adım kendi rengiyle gösterilir.
function stepColors(r) {
 const colors={}, current=new Set();
 for(const key of [...FLOW,'cmm_programming','manual_measurement','invoice']) if(r[key]?.state==='done') colors[key]=DONE_BG;
 if(r.status==='completed'||r.status==='cancelled') return {colors,current};
 const active=FLOW.filter(key=>['active','partial'].includes(r[key]?.state));
 for(const key of active.length?active:[FLOW.find(key=>r[key]&&r[key].state==='pending')].filter(Boolean)) current.add(key);
 for(const key of current) if(!((r[key]?.steps?.length??0)>1)) colors[key]=CURRENT_BG;
 return {colors,current};
}

// Excel (CSV, noktalı virgül, UTF-8 BOM): ekrandaki süzgeçle gelen satırlar.
function exportCsv(items) {
 const cell=value=>{const text=String(value??'');return /[;"\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;};
 const lines=[['Sıra',...COLUMNS.map(c=>c.group==='İş emri'?c.label:`${c.group} - ${c.label}`)].map(cell).join(';'),
  ...items.map((r,i)=>[i+1,...COLUMNS.map(c=>c.text(r))].map(cell).join(';'))];
 const blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`takip-tablosu-${new Date().toISOString().slice(0,10)}.csv`;
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

// Üretim / Parça Takip Tablosu: her iş emri bir satır; sola kaydırınca sıra ve iş emri sütunları sabit kalır.
export default function TrackingPage({onSessionExpired}) {
 const [filters,setFilters]=useState({q:'',status:'open',urgent:false}),[page,setPage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef(0);
 const changed=filtersPending(page,filters);
 async function load(current=filters,offset=0) {
  const token=++request.current;
  setBusy(true);setError('');
  try {
   const result=await listTracking({q:current.q.trim()||undefined,status:current.status,urgent:current.urgent?'true':undefined,offset:offset||undefined});
   if(token!==request.current) return;
   setPage(prev=>({...result,applied:current,items:offset&&prev?[...prev.items,...result.items]:result.items}));
  } catch(e){if(token!==request.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(token===request.current)setBusy(false);}
 }
 useEffect(()=>{load();return ()=>{request.current++;};},[]);// ilk yükleme
 const head='border-b border-r border-stone-200 px-2 py-1.5 text-left text-[11px] font-semibold whitespace-nowrap';
 const cell='border-b border-r border-stone-100 px-2 py-2 whitespace-nowrap';
 // Sabit sütunlar opak zemin ister (kayan hücreler altından görünmesin); tema rengi index.css'ten.
 const sticky='sticky z-10 !bg-[var(--surface-solid)]';
 return <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 className="text-xl font-semibold text-slate-900">Üretim / Parça Takip Tablosu</h2>
    <p className="mt-1 text-sm text-slate-600">Her iş emri bir satır. Bilgiler iş emri adımlarından, kalite kayıtlarından ve sevkiyatlardan otomatik dolar.
     <span className="ml-1 inline-block rounded bg-emerald-500/20 px-1.5">yeşil</span> yapılan adım, <span className="inline-block rounded bg-amber-400/30 px-1.5">sarı</span> iş emrinin şu an bulunduğu adım.
     Bir bölümde birden çok adım varsa (ör. 1. op, 2. op) her adım kendi rengiyle gösterilir.
     Fatura sütunu şimdilik boş kalır.</p></div>
   <button type="button" disabled={!page?.items.length} onClick={()=>exportCsv(page.items)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Excel'e aktar</button>
  </div>
  <form onSubmit={e=>{e.preventDefault();load(filters);}} className="mt-5 flex flex-wrap items-end gap-3">
   <label className="text-sm"><span className="mb-1 block font-medium">Ara (iş emri, parça, müşteri, sipariş no)</span>
    <input className="field w-72" value={filters.q} maxLength={100} onChange={e=>setFilters({...filters,q:e.target.value})}/></label>
   <label className="text-sm"><span className="mb-1 block font-medium">Durum</span>
    <select className="field" value={filters.status} onChange={e=>setFilters({...filters,status:e.target.value})}>{Object.entries(FILTERS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" checked={filters.urgent} onChange={e=>setFilters({...filters,urgent:e.target.checked})}/>Yalnız acil</label>
   <button className="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy}>Listele</button>
  </form>
  {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {changed&&<p role="status">Yeni filtreleri uygulamak için Listele düğmesine basın.</p>}
  {page&&!page.items.length&&!busy&&<p role="status" className="mt-6 text-sm text-slate-500">Süzgeçlere uyan iş emri yok.</p>}
  {page&&page.items.length>0&&<div className="mt-5 max-h-[70vh] overflow-auto rounded-xl border border-stone-200">
   <table className="border-separate border-spacing-0 text-[12px] text-slate-700">
    <thead className="sticky top-0 z-20">
     <tr className="bg-[var(--surface-2-solid)] text-slate-700">
      <th rowSpan={2} className={head+' sticky left-0 z-30 w-10 min-w-10 !bg-[var(--surface-2-solid)]'}>Sıra</th>
      {GROUPS.map(([group,cols])=><th key={group} colSpan={cols.length} className={head+' text-center'}>{group}</th>)}
     </tr>
     <tr className="bg-[var(--surface-2-solid)] text-slate-600">{COLUMNS.map((c,i)=><th key={c.group+c.label} className={head+' font-medium '+(i===0?'sticky left-10 z-30 !bg-[var(--surface-2-solid)]':'')}>{c.label}</th>)}</tr>
    </thead>
    <tbody>{page.items.map((r,index)=>{const {colors,current}=stepColors(r);return <tr key={r.id} className="hover:bg-stone-50">
     <td className={cell+' '+sticky+' left-0 w-10 min-w-10 text-slate-500'}>{index+1}</td>
     {COLUMNS.map((c,i)=><td key={c.group+c.label} className={cell+(i===0?' '+sticky+' left-10':'')+(c.step&&colors[c.step]?' '+colors[c.step]:'')}>{c.show(r,current)}</td>)}
    </tr>;})}</tbody>
   </table>
  </div>}
  {page&&page.items.length>0&&<div className="mt-3 flex items-center justify-between text-xs text-slate-500">
   <span>{page.items.length} / {page.total} iş emri</span>
   {page.items.length<page.total&&<button type="button" disabled={busy||changed} onClick={()=>load(page.applied,page.items.length)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50">Daha fazla</button>}
  </div>}
 </section>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / Üretim → Takip tablosu (firma "Üretim / Parça Takip Tablosu"). GET /production/tracking ile her iş emrinin satırını gösterir;
 * sütunlar başlık gruplarına ayrılır (iş emri, malzeme, GKK, dış prosesler, tezgâh, kontrol, tesviye, kalite, sevk/fatura). Excel için CSV indirir.
 * Yalnız okuma; düzeltme ilgili ekranlardan (iş emri planı, atölye, sevkiyat) yapılır.
 */
