// Tezgâh çizelgesi grafiği (K-108): Ana Sayfa ve Üretim → Planlama. Eksen firma takviminin çalışma dakikasıdır (tatil ve mesai dışı görünmez);
// gün genişliği o günün çalışma süresiyle orantılıdır.
const PX_PER_MINUTE=128/480;
const trDate=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('tr-TR',{timeZone:'UTC'}):'—';
const dayLabel=d=>new Date(d+'T00:00:00Z').toLocaleDateString('tr-TR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'});
export const clockText=iso=>iso?new Date(iso).toLocaleString('tr-TR',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}):'ufuk dışı';
export const durationText=minutes=>minutes==null?'—':minutes<60?`${minutes} dk`:`${(minutes/60).toLocaleString('tr-TR',{maximumFractionDigits:1})} sa`;
const BLOCK_LABEL={breakdown:'Arıza',maintenance:'Bakım'};
export default function ScheduleChart({schedule,maxDays=10,highlight=null,onSelect=null}) {
 const days=schedule.calendar.days.slice(0,maxDays);
 if(!days.length) return <p className="text-sm text-[var(--muted)]">Takvimde önümüzdeki günlerde çalışma saati yok (Üretim → Planlama → Çalışma takvimi).</p>;
 const total=days.at(-1).start_offset+days.at(-1).minutes, width=Math.round(total*PX_PER_MINUTE), x=m=>Math.min(m,total)*PX_PER_MINUTE;
 const tip=b=>`${b.work_order_number} · ${b.step_no}. adım · ${b.part_no}${b.pinned?' · elle sıralı':''}\n${clockText(b.start)} → ${clockText(b.end)}`
  +`${b.estimated?'':'\nFöyde birim süre yok: süre bilinmiyor (60 dk sayıldı)'}${b.due_date?'\nTermin '+trDate(b.due_date):''}${b.late?'\nTermine yetişmiyor':''}`
  +`${b.dependency_ignored?'\nElle sıra, iş emrinin önceki adımından önce: bekleme hesaba katılmadı':''}`;
 return <div className="flex overflow-x-auto rounded-xl border border-[var(--line)]">
  <div className="sticky left-0 z-10 w-28 shrink-0 border-r border-[var(--line)] bg-[var(--surface)]">
   <div className="h-8 border-b border-[var(--line)]"/>
   {schedule.machines.map(m=><div key={m.id} className="flex h-11 flex-col justify-center border-b border-[var(--line)] px-3 last:border-b-0">
    <span className={'text-[13px] font-semibold'+(m.status==='down'?' text-red-400':'')}>{m.code}</span><span className="truncate text-[10px] text-[var(--muted)]">{m.machine_group_name??''}</span></div>)}
  </div>
  <div className="relative shrink-0" style={{width}}>
   <div className="flex h-8 border-b border-[var(--line)]">{days.map(d=><div key={d.date} className="shrink-0 overflow-hidden whitespace-nowrap border-r border-[var(--line)] px-2 py-1.5 text-[11px] text-[var(--muted)]"
    style={{width:d.minutes*PX_PER_MINUTE}} title={`${dayLabel(d.date)} · ${durationText(d.minutes)} çalışma`}>{dayLabel(d.date)}</div>)}</div>
   {schedule.machines.map(m=><div key={m.id} className="relative h-11 border-b border-[var(--line)] last:border-b-0">
    {days.map(d=><div key={d.date} aria-hidden="true" className="absolute inset-y-0 border-r border-[var(--line)]" style={{left:x(d.start_offset+d.minutes)}}/>)}
    {m.blocks.filter(b=>b.start_offset<total&&b.end_offset>b.start_offset).map((b,i)=><div key={'b'+i} title={`${BLOCK_LABEL[b.kind]} · ${b.label}\n${clockText(b.start)} → ${clockText(b.end)}`}
     className="absolute inset-y-1 rounded-md bg-[repeating-linear-gradient(45deg,rgba(248,113,113,.35)_0_6px,transparent_6px_12px)] ring-1 ring-red-400/60"
     style={{left:x(b.start_offset),width:Math.max(4,x(b.end_offset)-x(b.start_offset))}}><span className="sr-only">{BLOCK_LABEL[b.kind]}</span></div>)}
    {m.items.filter(b=>b.start_offset!==null&&b.start_offset<total).map(b=>{const end=b.end_offset??total;
     return <button type="button" key={b.operation_id} title={tip(b)} disabled={!onSelect} onClick={()=>onSelect?.(b,m)}
      className={'absolute bottom-2 top-2 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-left text-[10px] font-semibold leading-7 text-white disabled:cursor-default '
       +(!b.estimated?'border border-dashed border-white/70 bg-[var(--accent)]/30':b.started?'bg-[var(--accent)]':'bg-[var(--accent)]/55')
       +(b.late?' ring-2 ring-red-500':b.is_urgent?' ring-2 ring-orange-400':'')+(highlight&&highlight===b.work_order_id?' outline outline-2 outline-yellow-300':'')}
      style={{left:x(b.start_offset),width:Math.max(6,x(end)-x(b.start_offset))}}>{b.pinned?'📌 ':''}{b.work_order_number.replace(/^IE-\d{4}-/,'')}</button>;})}
   </div>)}
   <div aria-hidden="true" className="pointer-events-none absolute bottom-0 top-8 w-0.5 bg-orange-400" style={{left:0}}/>
  </div>
 </div>;
}
export function ScheduleLegend() {
 return <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--muted)]">
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-[var(--accent)] align-middle"/>Çalışan iş</span>
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-[var(--accent)]/55 align-middle"/>Sıradaki iş (📌 elle sıralı)</span>
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm ring-2 ring-orange-400 align-middle"/>Acil</span>
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm ring-2 ring-red-500 align-middle"/>Termine yetişmiyor</span>
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-red-400/40 align-middle"/>Bakım / arıza</span>
  <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm border border-dashed border-[var(--muted)] align-middle"/>Süre bilinmiyor (föyde birim süre yok)</span>
  <span><span className="mr-1 inline-block h-2.5 w-0.5 bg-orange-400 align-middle"/>Şimdi</span>
 </p>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — tezgâh çizelgesi grafiği (GET /production/machine-board ve /production/schedule aynı biçimi döner; K-108).
 * Satır tezgâh, çubuk adım; bakım / arıza engeli taralı; eksen çalışma dakikası. Hesap backend'dedir; grafik yalnız çizer.
 */
