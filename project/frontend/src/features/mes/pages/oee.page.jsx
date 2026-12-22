// React kancaları.
import { useEffect, useRef, useState } from 'react';
// OEE isteği.
import { oeeReport } from '../api.js';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const field='field';
// Eğilim çizgisi rengi: dataviz doğrulayıcısından geçen tek seri rengi (açık zemin, 3:1 kontrast).
const LINE='#257de0';
const percent=value=>value===null||value===undefined?'—':`%${(value*100).toLocaleString('tr-TR',{maximumFractionDigits:1})}`;
const hours=value=>value===null||value===undefined?'—':value<60?`${value} dk`:`${(value/60).toLocaleString('tr-TR',{maximumFractionDigits:1})} sa`;
const qty=value=>Number(value??0).toLocaleString('tr-TR',{maximumFractionDigits:4});
const dayLabel=date=>date.slice(8,10)+'.'+date.slice(5,7);
const istanbulDay=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
function Field({label,children}) {
 return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
// Firma toplamı kartı: OEE ve üç oran; yanında kayıp dökümü.
function Totals({totals}) {
 const tile=(label,value,note)=><div className="rounded-xl bg-stone-50 p-3"><p className="text-xs uppercase text-slate-500">{label}</p>
  <p className="text-2xl font-semibold tabular-nums">{percent(value)}</p>{note&&<p className="text-xs text-slate-500">{note}</p>}</div>;
 return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
  {tile('OEE',totals.oee,`${totals.machines} tezgâh`)}
  {tile('Kullanılabilirlik',totals.availability,`çalışma ${hours(totals.run_minutes)} / ${hours(totals.planned_minutes)}`)}
  {tile('Performans',totals.performance,`ideal ${hours(totals.ideal_minutes)}`)}
  {tile('Kalite',totals.quality,`${qty(totals.good_quantity)} sağlam · ${qty(totals.nonconforming_quantity)} hatalı`)}
  <div className="rounded-xl bg-stone-50 p-3"><p className="text-xs uppercase text-slate-500">Duruş kaybı</p>
   <p className="text-sm">Plansız <span className="font-semibold tabular-nums">{hours(totals.unplanned_downtime_minutes)}</span></p>
   <p className="text-sm">Planlı <span className="font-semibold tabular-nums">{hours(totals.planned_downtime_minutes)}</span></p></div>
 </div>;
}
// Günlük OEE eğilimi: tek seri çizgi (2 px), 8 px işaretler, artı imleç + ipucu; ipucu üç oranı da gösterir. Lejant yok (tek seri).
function Trend({daily}) {
 const [hover,setHover]=useState(null);
 const width=720,height=220,pad={left:44,right:16,top:16,bottom:28};
 const plotW=width-pad.left-pad.right, plotH=height-pad.top-pad.bottom;
 const x=i=>pad.left+(daily.length===1?plotW/2:i*plotW/(daily.length-1));
 const y=v=>pad.top+(1-v)*plotH;
 const points=daily.map((d,i)=>d.oee===null?null:[x(i),y(d.oee)]);
 // Tanımsız gün (planlanan süre yok) çizgiyi böler.
 const segments=[];let current=[];
 for(const p of points){if(p) current.push(p);else if(current.length){segments.push(current);current=[];}}
 if(current.length) segments.push(current);
 const step=Math.max(1,Math.ceil(daily.length/12));
 const move=event=>{const box=event.currentTarget.getBoundingClientRect(), px=(event.clientX-box.left)*width/box.width;
  const i=daily.length===1?0:Math.round((px-pad.left)/plotW*(daily.length-1));setHover(Math.max(0,Math.min(daily.length-1,i)));};
 const h=hover===null?null:daily[hover];
 return <div className="relative">
  <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Günlük OEE eğilimi" onPointerMove={move} onPointerLeave={()=>setHover(null)}>
   {[0,0.25,0.5,0.75,1].map(v=><g key={v}><line x1={pad.left} x2={width-pad.right} y1={y(v)} y2={y(v)} stroke="#e7e5e4" strokeWidth="1"/>
    <text x={pad.left-6} y={y(v)+4} textAnchor="end" fontSize="11" fill="#64748b">%{v*100}</text></g>)}
   {daily.map((d,i)=>i%step===0||i===daily.length-1?<text key={d.date} x={x(i)} y={height-8} textAnchor="middle" fontSize="11" fill="#64748b">{dayLabel(d.date)}</text>:null)}
   {segments.map((seg,i)=><polyline key={i} points={seg.map(p=>p.join(',')).join(' ')} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>)}
   {points.map((p,i)=>p&&<circle key={i} cx={p[0]} cy={p[1]} r={hover===i?5:4} fill={LINE} stroke="#ffffff" strokeWidth="2"/>)}
   {h&&<line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top+plotH} stroke="#94a3b8" strokeWidth="1"/>}
  </svg>
  {h&&<div role="status" className="pointer-events-none absolute top-2 rounded-lg border border-stone-200 bg-white p-2 text-xs shadow-sm"
   style={{left:`min(calc(${x(hover)/width*100}% + 8px), calc(100% - 11rem))`}}>
   <p className="font-semibold">{h.date.split('-').reverse().join('.')}</p>
   <p>OEE <strong className="tabular-nums">{percent(h.oee)}</strong></p>
   <p>Kullanılabilirlik {percent(h.availability)} · Performans {percent(h.performance)} · Kalite {percent(h.quality)}</p>
   <p>Duruş: plansız {hours(h.unplanned_downtime_minutes)}, planlı {hours(h.planned_downtime_minutes)}</p>
  </div>}
 </div>;
}
// Grup / tezgâh tablosu: üç oran, OEE, kayıp dökümü (plansız / planlı duruş), adetler.
function MetricsTable({rows,kind}) {
 return <div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm">
  <thead className="border-b border-stone-200 text-xs uppercase tracking-wide text-slate-500"><tr>
   <th className="py-2 pr-2">{kind==='group'?'Tezgâh grubu':'Tezgâh'}</th><th className="py-2 pr-2 text-right">OEE</th><th className="py-2 pr-2 text-right">Kullanılabilirlik</th>
   <th className="py-2 pr-2 text-right">Performans</th><th className="py-2 pr-2 text-right">Kalite</th><th className="py-2 pr-2 text-right">Plansız duruş</th>
   <th className="py-2 pr-2 text-right">Planlı duruş</th><th className="py-2 pr-2 text-right">Sağlam / hatalı</th></tr></thead>
  <tbody>{rows.map(r=><tr key={r.id??'none'} className="border-b border-stone-100">
   <td className="py-2 pr-2">{kind==='group'?<>{r.name??'Grupsuz'} <span className="text-xs text-slate-500">({r.machines})</span></>
    :<><span className="font-mono">{r.code}</span>{r.machine_group_name&&<span className="ml-2 text-xs text-slate-500">{r.machine_group_name}</span>}</>}
    {Number(r.missing_cycle_quantity)>0&&<span className="block text-xs text-amber-800">Föy süresi eksik: {qty(r.missing_cycle_quantity)} adet</span>}</td>
   <td className="py-2 pr-2 text-right font-semibold tabular-nums">{percent(r.oee)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{percent(r.availability)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{percent(r.performance)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{percent(r.quality)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{hours(r.unplanned_downtime_minutes)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{hours(r.planned_downtime_minutes)}</td>
   <td className="py-2 pr-2 text-right tabular-nums">{qty(r.good_quantity)} / {qty(r.nonconforming_quantity)}</td>
  </tr>)}</tbody></table></div>;
}
// Üretim → OEE (K-127): firma toplamı, günlük eğilim, grup ve tezgâh tabloları. Anlık hesap (sunucu her istekte yeniden hesaplar).
export default function OeePage({onSessionExpired}) {
 const [filters,setFilters]=useState({from:istanbulDay(-6),to:istanbulDay(0),machine_group_id:''});
 const [data,setData]=useState(null),[groups,setGroups]=useState([]),[error,setError]=useState('');
 const latest=useRef(0);
 async function load(next=filters) {
  const token=++latest.current;setError('');
  try {const result=await oeeReport(next);if(token!==latest.current) return;setData(result);
   if(!next.machine_group_id) setGroups(result.groups.filter(g=>g.id).map(g=>[g.id,g.name]));}
  catch(e){if(token!==latest.current) return;if(e.status===401)onSessionExpired();else setError(e.message);}
 }
 useEffect(()=>{load();},[]);// ilk yükleme
 const filter=(key,value)=>{const next={...filters,[key]:value};setFilters(next);load(next);};
 const missing=data?Number(data.totals.missing_cycle_quantity):0;
 return <section aria-labelledby="oee-title" className="space-y-5 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
  <div><h2 id="oee-title" className="text-xl font-semibold">OEE</h2>
   <p className="text-sm text-slate-500">Toplam ekipman etkinliği = kullanılabilirlik × performans × kalite. Planlanan süre günün tamamıdır (24 saat); planlı ve plansız duruş kayıptır.</p></div>
  <div className="flex flex-wrap items-end gap-3">
   <Field label="Başlangıç günü"><input type="date" className={field} value={filters.from} max={filters.to} onChange={e=>filter('from',e.target.value)}/></Field>
   <Field label="Bitiş günü"><input type="date" className={field} value={filters.to} max={istanbulDay(0)} onChange={e=>filter('to',e.target.value)}/></Field>
   <Field label="Tezgâh grubu"><select className={field} value={filters.machine_group_id} onChange={e=>filter('machine_group_id',e.target.value)}>
    <option value="">Tümü</option>{groups.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
   <button type="button" className={ghost} onClick={()=>load()}>Yenile</button>
  </div>
  {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {!data?<p className="text-sm text-slate-500">Hesaplanıyor…</p>:<>
   <Totals totals={data.totals}/>
   <div className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
    <p>Performans, tezgâhta iş olmayan saatleri (gece, hafta sonu, işsiz bekleme) de içerir; düşük performans yavaş çalışma kadar işsizlikten de gelebilir.</p>
    {missing>0&&<p>Föyünde çevrim süresi olmayan {qty(data.totals.missing_cycle_quantity)} adet performansa giremedi; föylere süre girildikçe performans gerçeğe yaklaşır.</p>}
    <p>Adet, kaydın girildiği güne yazılır. Föy süresi uzun tutulmuşsa performans %100'ü aşabilir; OEE hesabında %100 alınır.</p>
   </div>
   <div><h3 className="mb-2 font-semibold">Günlük eğilim</h3><Trend daily={data.daily}/>
    <details className="mt-2 text-sm"><summary className="cursor-pointer text-slate-600">Günlük değerler (tablo)</summary>
     <table className="mt-2 w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-1 pr-2">Gün</th><th className="py-1 pr-2 text-right">OEE</th>
      <th className="py-1 pr-2 text-right">Kullanılabilirlik</th><th className="py-1 pr-2 text-right">Performans</th><th className="py-1 pr-2 text-right">Kalite</th></tr></thead>
      <tbody>{data.daily.map(d=><tr key={d.date} className="border-t border-stone-100"><td className="py-1 pr-2">{d.date.split('-').reverse().join('.')}</td>
       <td className="py-1 pr-2 text-right tabular-nums">{percent(d.oee)}</td><td className="py-1 pr-2 text-right tabular-nums">{percent(d.availability)}</td>
       <td className="py-1 pr-2 text-right tabular-nums">{percent(d.performance)}</td><td className="py-1 pr-2 text-right tabular-nums">{percent(d.quality)}</td></tr>)}</tbody></table></details></div>
   {data.groups.length>0&&<div><h3 className="mb-2 font-semibold">Tezgâh grupları</h3><MetricsTable rows={data.groups} kind="group"/></div>}
   <div><h3 className="mb-2 font-semibold">Tezgâhlar</h3>{data.machines.length?<MetricsTable rows={data.machines} kind="machine"/>:<p className="text-sm text-slate-500">Etkin tezgâh yok.</p>}</div>
  </>}
 </section>;
}
