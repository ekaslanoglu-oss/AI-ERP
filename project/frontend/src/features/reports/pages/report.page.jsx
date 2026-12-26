import { useEffect,useRef,useState } from 'react';
import { api } from '../../../lib/api.js';
import logo from '../../../assets/admasol-logo.png';
import { REPORTS,cellText,dayText,numeric,periods,reportSheets,visibleTables } from '../definitions.js';
import { workbook } from '../xlsx.js';
const button='rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60';
const ghost='rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50';
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const time=value=>new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'});
const range=result=>`${dayText(result.from)} – ${dayText(result.to)}`;
function download(definition,result) {
 const blob=new Blob([workbook(reportSheets(definition,result))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), link=document.createElement('a');
 link.href=URL.createObjectURL(blob);link.download=`${definition.title} ${result.from} ${result.to}.xlsx`;
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
const Cut=({table})=>table.truncated?<p role="alert" className="mt-2 text-sm font-semibold text-red-700">Liste çok uzun; yalnız ilk {table.rows.length.toLocaleString('tr-TR')} satır var. Daha kısa bir dönem seçin.</p>:null;

// Raporlar → seçilen rapor: dönem, özet sayılar, tablolar; Excel ve yazdırma ekrandaki sonuçtan hazırlanır.
export default function ReportPage({report,onSessionExpired}) {
 const definition=REPORTS.find(r=>r.key===report), presets=periods(todayIso());
 const [period,setPeriod]=useState({from:presets[0][1],to:presets[0][2]}),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[printing,setPrinting]=useState(false);
 const ticket=useRef(0);
 async function load(next) {
  const mine=++ticket.current;
  setPeriod(next);setBusy(true);setError('');setResult(null);
  try {const data=await api(`/reports/standard/${report}?${new URLSearchParams(next)}`);if(mine===ticket.current) setResult(data);}
  catch(e){if(mine!==ticket.current)return;if(e.status===401)onSessionExpired();else setError(e.message);}
  finally{if(mine===ticket.current)setBusy(false);}
 }
 useEffect(()=>{load(period);return ()=>{ticket.current++;};},[]);// ilk açılış: bu ay
 // Tarih değişti ama rapor yeniden hazırlanmadıysa eski dönemin çıktısı alınmasın.
 const stale=result&&(result.from!==period.from||result.to!==period.to);
 if(printing&&result) return <Print definition={definition} result={result} onClose={()=>setPrinting(false)}/>;
 return <section aria-labelledby="report-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="report-title" className="font-semibold">{definition.title}</h2><p className="mt-2 text-sm text-slate-500">{definition.help}</p></div>
   <div className="flex gap-2"><button type="button" className={ghost} disabled={!result||stale} onClick={()=>download(definition,result)}>Excel indir</button>
    <button type="button" className={ghost} disabled={!result||stale} onClick={()=>setPrinting(true)}>Yazdır</button></div>
  </div>
  <form onSubmit={e=>{e.preventDefault();load(period);}} className="mt-6 flex flex-wrap items-end gap-3">
   {[['from','Başlangıç'],['to','Bitiş']].map(([key,label])=><label key={key} className="text-sm"><span className="mb-1 block font-medium">{label}</span>
    <input type="date" className="field" required value={period[key]} min={key==='to'?period.from:undefined} onChange={e=>setPeriod({...period,[key]:e.target.value})}/></label>)}
   <button className={button} disabled={busy}>{busy?'Hazırlanıyor…':'Göster'}</button>
   {presets.map(([label,from,to])=><button key={label} type="button" className={ghost} disabled={busy} onClick={()=>load({from,to})}>{label}</button>)}
  </form>
  {stale&&<p role="status" className="mt-3 text-sm">Tarih değişti. Yeni sonuç için "Göster"e basın.</p>}
  {error&&<p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {result&&<>
   <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">{definition.summary.map(([key,label,type])=><div key={key} className="rounded-xl border border-stone-200 p-3">
    <dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-lg font-semibold">{cellText(type,result.summary[key])||'—'}</dd></div>)}</dl>
   {visibleTables(definition,result).map(table=>{const data=result.tables[table.key];return <div key={table.key} className="mt-8">
    <h3 className="text-sm font-semibold">{table.title} ({data.rows.length.toLocaleString('tr-TR')})</h3>{table.note&&<p className="mt-1 text-xs text-slate-500">{table.note}</p>}<Cut table={data}/>
    {data.rows.length?<div className="mt-3 max-h-[70vh] overflow-auto"><table className="w-full text-left text-sm">
     <thead className="border-b border-stone-200 text-xs text-slate-500"><tr>{table.columns.map(([key,label,type])=><th key={key} className={'whitespace-nowrap py-2 pr-4 font-semibold'+(numeric(type)?' text-right':'')}>{label}</th>)}</tr></thead>
     <tbody>{data.rows.map((row,i)=><tr key={i} className="border-b border-stone-100 align-top">{table.columns.map(([key,,type])=><td key={key} className={'py-2 pr-4 '+(numeric(type)?'whitespace-nowrap text-right tabular-nums':type==='text'?'max-w-80 break-words':'whitespace-nowrap')}>{cellText(type,row[key])||'—'}</td>)}</tr>)}</tbody>
    </table></div>:<p className="mt-3 text-sm text-slate-500">Kayıt yok.</p>}</div>;})}
  </>}
 </section>;
}

const cell='border border-stone-400 px-1 py-0.5 align-top';
// Yatay A4 çıktı (tarayıcının yazdır / PDF'i ile).
function Print({definition,result,onClose}) {
 return <div className="print-area fixed inset-0 z-50 overflow-auto bg-stone-200 p-6">
  <div className="no-print mx-auto mb-4 flex max-w-[297mm] justify-end gap-2"><button type="button" className={button} onClick={()=>window.print()}>Yazdır / PDF</button>
   <button type="button" className={ghost+' bg-white'} onClick={onClose}>Kapat</button></div>
  <article className="report-sheet mx-auto max-w-[297mm] bg-white p-[8mm] text-[9px] text-black shadow print:shadow-none">
   <header className="flex items-center justify-between border-b border-stone-500 pb-2"><img src={logo} alt="Firma logosu" className="h-[11mm] w-auto object-contain"/>
    <div className="text-center"><p className="text-base font-bold">{definition.title}</p><p className="text-[11px]">{range(result)}</p></div><p>Hazırlandı: {time(result.generated_at)}</p></header>
   <table className="mt-3 border-collapse"><tbody>{definition.summary.map(([key,label,type])=><tr key={key}><th className={cell+' bg-sky-50 text-left'}>{label}</th><td className={cell+' text-right'}>{cellText(type,result.summary[key])||'—'}</td></tr>)}</tbody></table>
   {visibleTables(definition,result).map(table=>{const data=result.tables[table.key];return <div key={table.key} className="mt-4">
    <p className="text-[11px] font-bold">{table.title} ({data.rows.length.toLocaleString('tr-TR')})</p>{table.note&&<p>{table.note}</p>}<Cut table={data}/>
    {data.rows.length?<table className="mt-1 w-full border-collapse"><thead><tr>{table.columns.map(([key,label])=><th key={key} className={cell+' bg-sky-50 text-left'}>{label}</th>)}</tr></thead>
     <tbody>{data.rows.map((row,i)=><tr key={i} className="break-inside-avoid">{table.columns.map(([key,,type])=><td key={key} className={cell+(numeric(type)?' text-right':'')+(['date','code'].includes(type)?' whitespace-nowrap':'')}>{cellText(type,row[key])}</td>)}</tr>)}</tbody></table>
    :<p>Kayıt yok.</p>}</div>;})}
  </article></div>;
}
