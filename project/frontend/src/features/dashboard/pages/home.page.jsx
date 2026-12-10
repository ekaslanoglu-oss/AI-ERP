// React durum ve yan etki kancaları.
import { useEffect, useState } from 'react';
// Backend istek yardımcısı (oturum çerezi, hata mesajları).
import { collectPages } from '../../../lib/collect-pages.js';
import { api } from '../../../lib/api.js';
// Çizgi ikonlar (kenar menüsüyle ortak).
import { Icon } from '../../../shell/icons.jsx';

// Tarih yardımcıları (termin YYYY-MM-DD; Türkiye saatine göre bugün).
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const daysUntil=date=>Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(todayIso()+'T00:00:00Z'))/86400000);
const trDate=date=>date?new Date(date+'T00:00:00Z').toLocaleDateString('tr-TR',{timeZone:'UTC'}):'—';
const MONTHS=['OCA','ŞUB','MAR','NİS','MAY','HAZ','TEM','AĞU','EYL','EKİ','KAS','ARA'];
// Miktar: "10.0000" → "10"; ondalıklı ise Türkçe virgül.
const qty=value=>{if(value==null) return '—';const text=String(value);return (text.includes('.')?text.replace(/\.?0+$/,''):text).replace('.',',');};

// İş emri durumu → rozet. Termin riski durumdan önce gelir.
function badge(wo) {
 if(wo.due_date && daysUntil(wo.due_date)<0) return {tone:'risk',label:'Termin geçti'};
 if(wo.is_urgent) return {tone:'risk',label:'Acil'};
 if(wo.due_date && daysUntil(wo.due_date)<=3) return {tone:'risk',label:'Termin yakın'};
 if(wo.status==='released') return {tone:'ok',label:'Üretimde'};
 return {tone:'wait',label:'Hazırlıkta'};
}
const BADGE={ok:'bg-emerald-400/15 text-emerald-300',wait:'bg-slate-400/15 text-slate-300',risk:'bg-orange-400/15 text-orange-300'};

// Kart çerçevesi (tasarımdaki .card: yarı saydam cam, index.css .glass).
const Card=({title,id,children,right,className=''})=><section aria-labelledby={id} className={'glass flex min-w-0 flex-col gap-3.5 rounded-2xl p-5 '+className}>
 <div className="flex flex-wrap items-center justify-between gap-3"><h2 id={id} className="text-base font-semibold text-[var(--text)]">{title}</h2>{right}</div>
 {children}
</section>;
// Veri olmadığında dürüst boş durum (sahte sayı gösterilmez).
const Empty=({children})=><p className="rounded-xl border border-dashed border-[var(--line-2)] bg-[var(--surface-2)] px-4 py-6 text-center text-xs leading-5 text-[var(--muted)]">{children}</p>;
// Yetki yoksa veya istek düştüyse.
const Unavailable=({state})=>state?.error?<Empty>{state.error}</Empty>:<Empty>Bu bilgi için yetkiniz yok.</Empty>;

// Makine durumu ve çizelgesi (GET /production/machine-board). Dakikalar çalışma dakikasıdır (0 = çizelgenin ilk günü 08:00).
const STATUS={running:['Çalışıyor','bg-emerald-400/15 text-emerald-300'],setup:['İlk parça bekliyor','bg-orange-400/15 text-orange-300'],idle:['Boşta','bg-slate-400/15 text-slate-300']};
const hours=minutes=>minutes==null?'—':minutes<60?`${minutes} dk`:`${(minutes/60).toLocaleString('tr-TR',{maximumFractionDigits:1})} sa`;
const job=j=>`${j.work_order_number} · ${j.step_no}. adım`;
// Durum ışığı renkleri (tasarımdaki tezgâh kartı: yeşil çalışıyor, sarı ayar, gri boşta).
const STATUS_COLOR={running:'#34d399',setup:'#fbbf24',idle:'#64748b'};
// Kart başlığındaki durum sayıları (tasarım: "Çalışıyor 6 · Ayar 1 …").
function Weekly({rows}){
 const max=Math.max(1,...rows.flatMap(r=>[Number(r.due),Number(r.produced)]));
 return <div className="space-y-2 text-xs">
  {rows.map((r,i)=><div key={r.day} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2">
   <span>{['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'][i]} {r.day.slice(8)}.{r.day.slice(5,7)}</span>
   <div className="space-y-1" aria-hidden="true">{['produced','due'].map(k=><div key={k} className="h-2 rounded" style={{width:100*Number(r[k])/max+'%',background:k==='due'?'var(--track)':'var(--accent)'}}/>)}</div>
   <span className="tabular-nums"><span className="sr-only">Onaylı iyi adet </span>{qty(r.produced)} / <span className="sr-only">Termini gelen </span>{qty(r.due)}</span>
  </div>)}
  <p className="text-[var(--muted)]">Son iç operasyonun onaylı iyi adedi / o gün terminli iş emri adedi. Terminler günlük üretim planını göstermez.</p>
 </div>;
}
function MachineLegend({board}) {
 const counts=board.machines.reduce((all,m)=>({...all,[m.status]:(all[m.status]??0)+1}),{});
 return <div className="flex flex-wrap gap-3 text-xs text-[var(--muted)]">{Object.keys(STATUS).filter(s=>counts[s]).map(s=><span key={s} className="flex items-center gap-1.5">
  <i className="inline-block h-2 w-2 rounded-full" style={{background:STATUS_COLOR[s]}}/>{STATUS[s][0]} {counts[s]}</span>)}</div>;
}
// A) Tezgâh kartları: kod + durum ışığı, grup, şu anki iş (atölyede başlamış adım), adet ilerlemesi, sıradaki iş ve toplam iş yükü.
function MachineStatus({board}) {
 return <div>
  <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr))]">{board.machines.map(m=>{const now=m.current[0], next=m.queue[0], color=STATUS_COLOR[m.status];
   const done=now?Math.min(100,Math.round(Number(now.done)/Math.max(1,Number(now.quantity))*100)):0;
   return <div key={m.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-xs">
    <div className="flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text)]">{m.code}
     <span title={STATUS[m.status][0]} className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background:color,boxShadow:`0 0 8px ${color}`}}><span className="sr-only">{STATUS[m.status][0]}</span></span></div>
    <span className="truncate text-[var(--muted)]">{m.machine_group_name??'Grupsuz'}{m.name?' · '+m.name:''}</span>
    <span className="truncate text-[var(--text-2)]" title={now?`${job(now)} · ${now.part_no}`:''}>{now?`${job(now)} · ${now.part_no}`:'—'}</span>
    <div className="h-[5px] overflow-hidden rounded-full bg-[var(--track)]"><div className="h-full rounded-full" style={{width:done+'%',background:color}}/></div>
    <span className="truncate text-[11px] text-[var(--muted-2)]">{now?`${qty(now.done)} / ${qty(now.quantity)} adet`:next?<>Sıradaki: <span className={next.is_urgent?'text-orange-300':''}>{job(next)}</span></>:'Sırada iş yok'}{m.load_minutes?` · ${hours(m.load_minutes)} iş`:''}</span>
   </div>;})}</div>
  {board.unassigned.length>0&&<p className="mt-3 text-xs text-[var(--muted)]">Makinesi seçilmemiş planlı adımlar: {board.unassigned.map(g=>`${g.machine_group_name} (${g.items.length})`).join(', ')}. İş emri planında makine seçilince çizelgeye girer.</p>}
 </div>;
}
// B) Zaman çizelgesi: her makine bir satır; gün başına sabit genişlik, çubuklar çalışma dakikasına göre yerleşir.
function MachineSchedule({board}) {
 const {days,minutesPerDay,now,startHour}=board.calendar, DAY=128, total=days.length*minutesPerDay, width=days.length*DAY, x=m=>m/minutesPerDay*DAY;
 const dayLabel=d=>new Date(d+'T00:00:00Z').toLocaleDateString('tr-TR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'});
 const clock=m=>{const day=Math.min(Math.floor(m/minutesPerDay),days.length-1), rest=m-day*minutesPerDay, h=startHour+Math.floor(rest/60);
  return `${dayLabel(days[day])} ${String(h).padStart(2,'0')}:${String(rest%60).padStart(2,'0')}`;};
 const tip=b=>`${b.work_order_number} · ${b.step_no}. adım · ${b.part_no}\n${clock(b.start)} → ${b.end>total?'çizelge dışı':clock(b.end)}${b.estimated?'':'\nFöyde birim süre yok: süre bilinmiyor'}${b.due_date?'\nTermin '+trDate(b.due_date):''}`;
 return <div>
  <div className="flex overflow-x-auto rounded-xl border border-[var(--line)]">
   <div className="sticky left-0 z-10 w-28 shrink-0 border-r border-[var(--line)] bg-[var(--surface)]">
    <div className="h-8 border-b border-[var(--line)]"/>
    {board.machines.map(m=><div key={m.id} className="flex h-11 flex-col justify-center border-b border-[var(--line)] px-3 last:border-b-0"><span className="text-[13px] font-semibold">{m.code}</span><span className="truncate text-[10px] text-[var(--muted)]">{m.machine_group_name??''}</span></div>)}
   </div>
   <div className="relative shrink-0" style={{width}}>
    <div className="flex h-8 border-b border-[var(--line)]">{days.map(d=><div key={d} className="shrink-0 border-r border-[var(--line)] px-2 py-1.5 text-[11px] text-[var(--muted)]" style={{width:DAY}}>{dayLabel(d)}</div>)}</div>
    {board.machines.map(m=><div key={m.id} className="relative h-11 border-b border-[var(--line)] last:border-b-0">
     {days.map((d,i)=><div key={d} aria-hidden="true" className="absolute inset-y-0 border-r border-[var(--line)]" style={{left:(i+1)*DAY}}/>)}
     {m.bars.filter(b=>b.start<total).map(b=><div key={b.operation_id} title={tip(b)}
      className={'absolute bottom-2 top-2 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-[10px] font-semibold leading-7 text-white '
       +(!b.estimated?'border border-dashed border-white/70 bg-[var(--accent)]/30':b.started?'bg-[var(--accent)]':'bg-[var(--accent)]/55')+(b.is_urgent?' ring-2 ring-orange-400':'')}
      style={{left:x(b.start),width:Math.max(6,x(Math.min(b.end,total))-x(b.start))}}>{b.work_order_number.replace(/^IE-\d{4}-/,'')}</div>)}
    </div>)}
    <div aria-hidden="true" className="pointer-events-none absolute bottom-0 top-8 w-0.5 bg-orange-400" style={{left:x(now)}}/>
   </div>
  </div>
  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--muted)]">
   <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-[var(--accent)] align-middle"/>Çalışan iş</span>
   <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-[var(--accent)]/55 align-middle"/>Sıradaki iş</span>
   <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm ring-2 ring-orange-400 align-middle"/>Acil</span>
   <span><span className="mr-1 inline-block h-2.5 w-4 rounded-sm border border-dashed border-[var(--muted)] align-middle"/>Süre bilinmiyor (föyde birim süre yok)</span>
   <span><span className="mr-1 inline-block h-2.5 w-0.5 bg-orange-400 align-middle"/>Şimdi</span>
  </p>
  <p className="mt-1 text-[11px] text-[var(--muted)]">Süre föydeki ayar süresi + adet × birim süreden tahmin edilir; adımlar arası bekleme ve önceki adımın bitmesi hesaba katılmaz. Çubuğun üzerine gelince ayrıntı görünür.</p>
 </div>;
}

// Ana sayfa: giriş sonrası açılan üretim özeti. Yalnız gerçek API verisi; izni olmayan bölüm istek atmaz.
export default function HomePage({user,onNavigate,onSessionExpired}) {
 const can=code=>user.permissions.includes(code);
 const access={workOrders:can('production.work-orders.read'),quotes:can('sales.quotes.read'),ncr:can('quality.nonconformances.read'),
  ready:can('sales.shipments.manage'),orders:can('sales.orders.read'),shipments:can('sales.shipments.read')||can('quality.inspections.decide'),
  stock:can('stock.items.read'),instruments:can('stock.instruments.read'),dispatches:can('external.dispatches.read')||can('external.receipts.decide-quality')};
 // Her kaynak ayrı: {loading, data, error}; biri düşerse diğerleri gösterilir.
 const [state,setState]=useState({});
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true;
  const jobs=[
   ['workOrders',access.workOrders,()=>api('/production/work-orders?status=open&limit=100')],
   ['machines',access.workOrders,()=>api('/production/machine-board')],
   ['quotes',access.quotes,()=>api('/sales/quotes?status=sent&limit=1')],
   ['ncr',access.ncr,()=>api('/quality/nonconformances?status=open&limit=5')],
   ['ready',access.ready,()=>collectPages(offset=>api('/sales/shipments/ready?offset='+offset))],
   // Depo ve dış proses uyarıları: kritik stok, kalibrasyon (7 gün kala / süresi geçmiş), dönüşü geciken gönderim.
   ['lowStock',access.stock,()=>collectPages(offset=>api('/stock/items?below_min=true&limit=100&offset='+offset))],
   ['instruments',access.instruments,()=>api('/stock/instruments?state=due')],
   ['lateDispatches',access.dispatches,()=>api('/external/dispatches?status=open&overdue=true&limit=20')],
  ].filter(([, allowed])=>allowed);
  setState(Object.fromEntries(jobs.map(([key])=>[key,{loading:true}])));
  Promise.allSettled(jobs.map(([, ,load])=>load())).then(results=>{
   if(!active) return;
   if(results.some(r=>r.status==='rejected'&&r.reason?.status===401)) { onSessionExpired(); return; }
   setState(Object.fromEntries(jobs.map(([key],i)=>[key,results[i].status==='fulfilled'?{data:results[i].value}:{error:results[i].reason?.message||'Yüklenemedi.'}])));
  });
  return ()=>{active=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[reload]);

 // Açık iş emirleri: gruplu listeden düz satırlar; acil önce, sonra termin.
 const workOrders=(state.workOrders?.data?.items??[]).flatMap(group=>group.work_orders.filter(wo=>['planned','released'].includes(wo.status)).map(wo=>({...wo,customer:group.order.customer})))
  .sort((a,b)=>(b.is_urgent-a.is_urgent)||String(a.due_date??'9999').localeCompare(String(b.due_date??'9999')));
 const activeCount=state.workOrders?.data?.active_count, overdueCount=state.workOrders?.data?.overdue_count;
 const overdue=workOrders.filter(wo=>wo.due_date&&daysUntil(wo.due_date)<0);
 const ncrs=state.ncr?.data?.items??[];
 // Sevke hazır iş emirleri (sevk edilebilir adedi olan; termine göre sıralı gelir).
 const ready=state.ready?.data?.items??[];

 // Gösterge kartları (yalnız sunucudan gelen sayılar).
 const value=(key,pick)=>state[key]?.loading?'…':state[key]?.data?pick(state[key].data):'—';
 const kpis=[
  {label:'Aktif iş emri',icon:'orders',show:access.workOrders,value:value('workOrders',()=>String(activeCount??'—')),
   note:overdueCount==null?'Gecikme sayısı alınamadı':overdueCount?`${overdueCount} iş emrinin termini geçti`:'Termini geçen iş emri yok',tone:overdueCount?'down':'up',go:'work-orders'},
  {label:'Müşteri kararı bekleyen teklif',icon:'sales',show:access.quotes,value:value('quotes',d=>String(d.total)),note:'Gönderilmiş, kabul/ret bekliyor',tone:'muted',go:'quotes'},
  {label:'Sevke hazır iş emri',icon:'ship',show:access.ready,value:value('ready',d=>String(d.items.length)),note:'Sevk edilebilir adedi olan',tone:'muted',go:'shipments'},
  {label:'Açık uygunsuzluk (NCR)',icon:'alert',show:access.ncr,value:value('ncr',d=>String(d.total)),note:!state.ncr?.data?'Kayıt sayısı alınamadı':state.ncr.data.total>0?'Kalite kararı bekleyen kayıt var':'Açık kayıt yok',
   tone:(state.ncr?.data?.total??0)>0?'down':'up',go:'nonconformances'},
 ].filter(k=>k.show);

 // Uyarılar: termin ve uygunsuzluk (gerçek kayıtlardan).
 const alerts=[
  ...(Object.values(state).some(source=>source.error)?[{level:'warn',title:'Bazı veriler alınamadı',text:'Uyarı listesi eksik olabilir. Yenileyerek tekrar deneyin.'}]:[]),
  ...(overdueCount>overdue.length?[{level:'danger',title:'Diğer geciken işler',text:'Tüm gecikmeler için iş emirlerini inceleyin.'}]:[]),
  ...overdue.slice(0,3).map(wo=>({level:'danger',title:`${wo.number} termini geçti`,text:`${wo.part_no} · ${wo.customer?.code??''} · termin ${trDate(wo.due_date)}`})),
  ...(state.lateDispatches?.data?.items??[]).slice(0,3).map(d=>({level:'danger',title:`${d.number} dönüşü gecikti`,text:`${d.work_order.part_no} · ${d.operation.name} · ${d.supplier.code} · beklenen ${trDate(d.expected_return_on)}`})),
  ...(state.instruments?.data?.items??[]).filter(i=>['expired','failed'].includes(i.calibration_state)).slice(0,3).map(i=>({level:'danger',title:`${i.code} kalibrasyonu ${i.calibration_state==='failed'?'uygun değil':'geçti'}`,text:`${i.name}${i.last_calibration?' · geçerlilik '+trDate(i.last_calibration.valid_until):''}`})),
  ...(state.instruments?.data?.items??[]).filter(i=>i.calibration_state==='due_soon').slice(0,3).map(i=>({level:'warn',title:`${i.code} kalibrasyonu ${i.days_left} gün içinde doluyor`,text:`${i.name} · geçerlilik ${trDate(i.last_calibration.valid_until)}`})),
  ...(state.lowStock?.data?.items??[]).slice(0,3).map(i=>({level:'warn',title:`${i.code} kritik stok altında`,text:`${i.name}${i.dimensions?' · '+i.dimensions:''} · ${qty(i.stock.available)} kullanılabilir (min. ${qty(i.min_quantity)})`})),
  ...ncrs.slice(0,3).map(n=>({level:'warn',title:`${n.number} · ${qty(n.quantity)} adet bloke`,text:`${n.work_order.number} · ${n.work_order.part_no}${n.operation?.name?' · '+n.operation.name:''}`})),
 ];
 const ALERT_TONE={danger:'shadow-[inset_3px_0_0_#f87171]',warn:'shadow-[inset_3px_0_0_#fbbf24]'};

 // Hızlı işlemler: yalnız kullanıcının açabildiği ekranlar.
 const quick=[['quotes','Teklif oluştur',access.quotes],['orders','Siparişler',access.orders],['shipments','Sevkiyat',access.shipments],
  ['nonconformances','Kalite raporu',access.ncr]].filter(([, ,allowed])=>allowed);
 const anyLoading=Object.values(state).some(s=>s.loading);

 return <div className="flex flex-col gap-6 text-[var(--text)]">
  {kpis.length>0&&<section aria-label="Temel göstergeler" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(13.75rem,1fr))]">
   {kpis.map(k=><button key={k.label} type="button" onClick={()=>onNavigate(k.go)} className="glass flex flex-col gap-2.5 rounded-2xl p-5 text-left transition hover:border-[var(--line-2)]">
    <span className="flex items-center justify-between gap-2 text-[13px] text-[var(--muted)]">{k.label}<span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[var(--accent)]/15 text-[var(--link)]"><Icon name={k.icon}/></span></span>
    <span className="font-display text-[32px] font-semibold leading-none">{k.value}</span>
    <span className={'text-xs '+(k.tone==='down'?'text-orange-400':k.tone==='up'?'text-green-400':'text-[var(--muted)]')}>{k.tone==='down'?'▼ ':k.tone==='up'?'▲ ':''}{k.note}</span>
   </button>)}
  </section>}

  {/* Tasarımdaki iki sütun: tezgâh durumu ve haftalık üretim. */}
  <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(26rem,100%),1fr))]">
   {access.workOrders&&<Card id="home-machines" title="Tezgâh durumu"
    right={state.machines?.data?.machines?.length?<MachineLegend board={state.machines.data}/>:<span className="text-xs text-[var(--muted)]">Atölyede başlatılan adımlardan</span>}>
    {state.machines?.error?<Unavailable state={state.machines}/>:state.machines?.loading||!state.machines?<Empty>Yükleniyor…</Empty>
     :!state.machines.data.machines.length?<Empty>Tanımlı tezgâh yok. Tanımlar → Makine ve ekipman ekranından tezgâh ekleyin.</Empty>
     :<MachineStatus board={state.machines.data}/>}
   </Card>}
   <Card id="home-production" title="Haftalık üretim (adet)"
    right={<div className="flex gap-3 text-xs text-[var(--muted)]"><span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--accent)]"/>Onaylı iyi adet</span>
     <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--track)]"/>Termini gelen</span></div>}>
    {state.machines?.loading?<Empty>Yükleniyor…</Empty>:state.machines?.data?.weekly?.length?<Weekly rows={state.machines.data.weekly}/>:state.machines?.data?<Empty>Haftalık veri alınamadı.</Empty>:<Unavailable state={state.machines}/>}
   </Card>
  </div>

  {access.workOrders&&<Card id="home-schedule" title="Makine çizelgesi"
   right={<span className="text-xs text-[var(--muted)]">Tahmini · hafta içi 08:00 başlangıç, günde 8 saat</span>}>
   {state.machines?.error?<Unavailable state={state.machines}/>:state.machines?.loading||!state.machines?<Empty>Yükleniyor…</Empty>
    :!state.machines.data.machines.length?<Empty>Tanımlı tezgâh yok.</Empty>
    :<MachineSchedule board={state.machines.data}/>}
  </Card>}

  {/* Tasarımdaki alt bölüm: solda geniş iş emri tablosu, sağda uyarılar / sevkiyatlar / hızlı işlemler. */}
  <div className="flex flex-wrap items-start gap-4">
   <Card id="home-orders" title="Aktif iş emirleri" className="min-w-0 flex-[999_1_35rem]"
    right={<div className="flex flex-wrap gap-2">
     {/* Ana sayfa verilerini yeniden yükler (selamlama ve tarih üst çubukta). */}
     <button type="button" disabled={anyLoading} onClick={()=>setReload(n=>n+1)} className="glass-control h-9 rounded-[10px] px-3.5 text-[13px] transition hover:text-[var(--text)] disabled:opacity-60">{anyLoading?'Yükleniyor…':'Yenile'}</button>
     {access.workOrders&&<button type="button" onClick={()=>onNavigate('work-orders')} className="h-9 rounded-[10px] bg-[var(--accent-strong)] px-3.5 text-[13px] font-semibold text-white hover:brightness-110">Tüm iş emirleri</button>}</div>}>
    {!access.workOrders||state.workOrders?.error?<Unavailable state={state.workOrders}/>:state.workOrders?.loading?<Empty>Yükleniyor…</Empty>:!workOrders.length?<Empty>Açık iş emri yok.</Empty>:
     <div className="overflow-x-auto"><table className="w-full min-w-[52rem] border-collapse text-[13px]">
      <thead><tr className="text-left text-xs text-[var(--muted)]">{['Sıra','İş emri','Yüklenici','Parça','Rev.','Adet','Termin','Anlık durum','Sevkiyat'].map(h=><th key={h} scope="col" className="border-b border-[var(--line-2)] px-2 py-2.5 font-medium">{h}</th>)}</tr></thead>
      <tbody>{workOrders.slice(0,8).map((wo,index)=>{const b=badge(wo), shipped=Number(wo.shipped_quantity??0);return <tr key={wo.id} className="text-[var(--text-2)]">
       <td className="border-b border-[var(--line)] px-2 py-3 text-[var(--muted)]">{index+1}</td>
       <td className="border-b border-[var(--line)] px-2 py-3 font-semibold text-[var(--link)]">{wo.number}</td>
       <td className="border-b border-[var(--line)] px-2 py-3"><span className="text-[var(--text)]">{wo.customer?.name??wo.customer?.code??'—'}</span><small className="block text-[11px] text-[var(--muted)]">{wo.customer?.code}</small></td>
       <td className="border-b border-[var(--line)] px-2 py-3"><span className="text-[var(--text)]">{wo.description||wo.part_no}</span><small className="block text-[11px] text-[var(--muted)]">{wo.part_no}</small></td>
       <td className="border-b border-[var(--line)] px-2 py-3">{wo.drawing_revision||'—'}</td>
       <td className="border-b border-[var(--line)] px-2 py-3">{qty(wo.quantity)}</td>
       <td className="border-b border-[var(--line)] px-2 py-3">{trDate(wo.due_date)}</td>
       <td className="border-b border-[var(--line)] px-2 py-3"><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+BADGE[b.tone]}>{b.label}</span>
        <small className="mt-1 block text-[11px] text-[var(--muted)]">{wo.current_step?`${wo.current_step.step_no}. ${wo.current_step.name??''}`:wo.status==='released'?'—':'Plan hazırlanıyor'}</small></td>
       <td className="border-b border-[var(--line)] px-2 py-3">{shipped<=0?<span className="text-[var(--muted)]">Sevk edilmedi</span>:shipped>=Number(wo.quantity)?<span className="text-emerald-300">Sevk edildi</span>:<span className="text-orange-300">Kısmi {qty(wo.shipped_quantity)}/{qty(wo.quantity)}</span>}</td>
      </tr>;})}</tbody>
     </table>{workOrders.length>8&&<p className="mt-3 text-xs text-[var(--muted)]">İlk 8 iş emri gösteriliyor ({activeCount??'—'} açık).</p>}</div>}
   </Card>

   <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
    <Card id="home-alerts" title="Uyarılar">
     {!Object.keys(state).length?<Unavailable/>:anyLoading?<Empty>Yükleniyor…</Empty>:alerts.length?<div className="flex flex-col gap-3">{alerts.map(a=><div key={a.title} className={'flex flex-col gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3 text-xs text-[var(--muted)] '+ALERT_TONE[a.level]}><strong className="text-[13px] text-[var(--text)]">{a.title}</strong>{a.text}</div>)}</div>:<Empty>Bekleyen uyarı yok.</Empty>}
    </Card>
    <Card id="home-ship" title="Yaklaşan sevkiyatlar"
     right={access.shipments&&<button type="button" onClick={()=>onNavigate('shipments')} className="text-xs text-[var(--link)] hover:underline">Sevkiyat</button>}>
     {!access.ready||state.ready?.error?<Unavailable state={state.ready}/>:state.ready?.loading?<Empty>Yükleniyor…</Empty>:ready.length?<div className="flex flex-col gap-3">{ready.slice(0,4).map(w=><div key={w.id} className="flex items-center gap-3 text-xs text-[var(--muted)]">
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--line-2)] bg-[var(--surface-2)]">{w.due_date?<><b className="text-base text-[var(--text)]">{Number(w.due_date.slice(8,10))}</b><small className="text-[10px] text-[var(--muted)]">{MONTHS[Number(w.due_date.slice(5,7))-1]}</small></>:<small>—</small>}</div>
      <div><strong className="block text-[13px] text-[var(--text)]">{w.part_name||w.part_no} · {qty(w.available_quantity)} adet hazır</strong>{w.number} · {w.customer_code} · PO {w.customer_po??'bekleniyor'}</div>
     </div>)}</div>:<Empty>Sevke hazır iş emri yok.</Empty>}
    </Card>
    {quick.length>0&&<Card id="home-quick" title="Hızlı işlemler">
     <div className="grid grid-cols-2 gap-2.5">{quick.map(([key,label])=><button key={key} type="button" onClick={()=>onNavigate(key)} className="min-h-11 rounded-[10px] border border-[var(--line-2)] bg-[var(--accent)]/10 px-3 text-[13px] text-[var(--text-2)] transition hover:bg-[var(--accent)]/20">{label}</button>)}</div>
    </Card>}
   </div>
  </div>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / dashboard özelliği — giriş sonrası açılan "Ana Sayfa" (tasarım: indirilenlerdeki admasol-erp, 24 Kasım 2026; selamlama
 * ve tarih App.jsx üst çubuğunda; kartlar index.css .glass).
 * Yalnız mevcut API'lerden okur: açık iş emirleri, gönderilmiş teklifler, açık uygunsuzluklar, sevke hazır iş emirleri.
 * Her istek kullanıcının izniyle sınırlıdır (asıl denetim backend'de); izni olmayan bölüm istek atmaz.
 * Tasarımdaki tezgâh canlı durumu, OEE, zamanında teslim ve vardiya verileri için backend yoktur: sahte sayı
 * gösterilmez, boş durum açıklaması yazılır. Üst çubuktaki arama yalnız ekran bulur; kayıt araması ve bildirim ilgili modüller yazılınca eklenecek.
 */
