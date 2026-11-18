// React durum ve yan etki kancaları.
import { useEffect, useState } from 'react';
// Backend istek yardımcısı (oturum çerezi, hata mesajları).
import { api } from '../../../lib/api.js';
// Çizgi ikonlar (kenar menüsüyle ortak).
import { Icon } from '../../../shell/icons.jsx';

// Tarih yardımcıları (termin YYYY-MM-DD; Türkiye saatine göre bugün).
const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
const daysUntil=date=>Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(todayIso()+'T00:00:00Z'))/86400000);
const trDate=date=>date?new Date(date+'T00:00:00Z').toLocaleDateString('tr-TR',{timeZone:'UTC'}):'—';
const MONTHS=['OCA','ŞUB','MAR','NİS','MAY','HAZ','TEM','AĞU','EYL','EKİ','KAS','ARA'];
// Miktar: "10.0000" → "10"; ondalıklı ise Türkçe virgül.
const qty=value=>value==null?'—':String(value).replace(/\.?0+$/,'').replace('.',',');

// İş emri durumu → rozet. Termin riski durumdan önce gelir.
function badge(wo) {
 if(wo.due_date && daysUntil(wo.due_date)<0) return {tone:'risk',label:'Termin geçti'};
 if(wo.is_urgent) return {tone:'risk',label:'Acil'};
 if(wo.due_date && daysUntil(wo.due_date)<=3) return {tone:'risk',label:'Termin yakın'};
 if(wo.status==='released') return {tone:'ok',label:'Üretimde'};
 return {tone:'wait',label:'Hazırlıkta'};
}
const BADGE={ok:'bg-emerald-400/15 text-emerald-300',wait:'bg-slate-400/15 text-slate-300',risk:'bg-orange-400/15 text-orange-300'};

// Kart çerçevesi (tasarımdaki .card).
const Card=({title,id,children,right,className=''})=><section aria-labelledby={id} className={'flex min-w-0 flex-col gap-3.5 rounded-2xl border border-[#1b2b55] bg-[rgba(14,26,58,0.78)] p-5 '+className}>
 <div className="flex flex-wrap items-center justify-between gap-3"><h2 id={id} className="text-base font-semibold text-[#e6ecff]">{title}</h2>{right}</div>
 {children}
</section>;
// Veri olmadığında dürüst boş durum (sahte sayı gösterilmez).
const Empty=({children})=><p className="rounded-xl border border-dashed border-[#22335f] bg-[rgba(5,11,28,0.6)] px-4 py-6 text-center text-xs leading-5 text-[#8fa0c8]">{children}</p>;
// Yetki yoksa veya istek düştüyse.
const Unavailable=({state})=>state?.error?<Empty>{state.error}</Empty>:<Empty>Bu bilgi için yetkiniz yok.</Empty>;

// Ana sayfa: giriş sonrası açılan üretim özeti. Yalnız gerçek API verisi; izni olmayan bölüm istek atmaz.
export default function HomePage({user,onNavigate,onSessionExpired}) {
 const can=code=>user.permissions.includes(code);
 const access={workOrders:can('production.work-orders.read'),quotes:can('sales.quotes.read'),ncr:can('quality.nonconformances.read'),
  ready:can('sales.shipments.manage'),orders:can('sales.orders.read'),shipments:can('sales.shipments.read')||can('quality.inspections.decide')};
 // Her kaynak ayrı: {loading, data, error}; biri düşerse diğerleri gösterilir.
 const [state,setState]=useState({});
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true;
  const jobs=[
   ['workOrders',access.workOrders,()=>api('/production/work-orders?status=open&limit=100')],
   ['quotes',access.quotes,()=>api('/sales/quotes?status=sent&limit=1')],
   ['ncr',access.ncr,()=>api('/quality/nonconformances?status=open&limit=5')],
   ['ready',access.ready,()=>api('/sales/shipments/ready')],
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
 const workOrders=(state.workOrders?.data?.items??[]).flatMap(group=>group.work_orders.map(wo=>({...wo,customer:group.order.customer})))
  .sort((a,b)=>(b.is_urgent-a.is_urgent)||String(a.due_date??'9999').localeCompare(String(b.due_date??'9999')));
 const moreGroups=(state.workOrders?.data?.total??0)>(state.workOrders?.data?.items?.length??0);
 const overdue=workOrders.filter(wo=>wo.due_date&&daysUntil(wo.due_date)<0);
 const ncrs=state.ncr?.data?.items??[];
 // Sevke hazır iş emirleri (sevk edilebilir adedi olan; termine göre sıralı gelir).
 const ready=state.ready?.data?.items??[];

 // Gösterge kartları (yalnız sunucudan gelen sayılar).
 const value=(key,pick)=>state[key]?.loading?'…':state[key]?.data?pick(state[key].data):'—';
 const kpis=[
  {label:'Aktif iş emri',icon:'orders',show:access.workOrders,value:value('workOrders',()=>String(workOrders.length)+(moreGroups?'+':'')),
   note:overdue.length?`${overdue.length} iş emrinin termini geçti`:'Termini geçen iş emri yok',tone:overdue.length?'down':'up',go:'work-orders'},
  {label:'Müşteri kararı bekleyen teklif',icon:'sales',show:access.quotes,value:value('quotes',d=>String(d.total)),note:'Gönderilmiş, kabul/ret bekliyor',tone:'muted',go:'quotes'},
  {label:'Sevke hazır iş emri',icon:'ship',show:access.ready,value:value('ready',d=>String(d.items.length)),note:'Sevk edilebilir adedi olan',tone:'muted',go:'shipments'},
  {label:'Açık uygunsuzluk (NCR)',icon:'alert',show:access.ncr,value:value('ncr',d=>String(d.total)),note:(state.ncr?.data?.total??0)>0?'Kalite kararı bekleyen kayıt var':'Açık kayıt yok',
   tone:(state.ncr?.data?.total??0)>0?'down':'up',go:'nonconformances'},
 ].filter(k=>k.show);

 // Uyarılar: termin ve uygunsuzluk (gerçek kayıtlardan).
 const alerts=[
  ...overdue.slice(0,3).map(wo=>({level:'danger',title:`${wo.number} termini geçti`,text:`${wo.part_no} · ${wo.customer?.code??''} · termin ${trDate(wo.due_date)}`})),
  ...ncrs.slice(0,3).map(n=>({level:'warn',title:`${n.number} · ${qty(n.quantity)} adet bloke`,text:`${n.work_order.number} · ${n.work_order.part_no}${n.operation?.name?' · '+n.operation.name:''}`})),
 ];
 const ALERT_TONE={danger:'shadow-[inset_3px_0_0_#f87171]',warn:'shadow-[inset_3px_0_0_#fbbf24]'};

 // Selamlama (Türkiye saati).
 const hour=Number(new Date().toLocaleString('en-GB',{hour:'2-digit',hour12:false,timeZone:'Europe/Istanbul'}));
 const hello=hour<12?'Günaydın':hour<18?'İyi günler':'İyi akşamlar';
 const firstName=(user.full_name||'').trim().split(/\s+/)[0];
 const today=new Date().toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',weekday:'long',timeZone:'Europe/Istanbul'});

 // Hızlı işlemler: yalnız kullanıcının açabildiği ekranlar.
 const quick=[['quotes','Teklif oluştur',access.quotes],['orders','Siparişler',access.orders],['shipments','Sevkiyat',access.shipments],
  ['nonconformances','Kalite raporu',access.ncr]].filter(([, ,allowed])=>allowed);
 const anyLoading=Object.values(state).some(s=>s.loading);

 return <div className="flex flex-col gap-6 text-[#e6ecff]">
  <header className="flex flex-wrap items-end justify-between gap-4">
   <div>
    <h1 className="font-[Space_Grotesk,Inter,'Segoe_UI',sans-serif] text-[28px] font-semibold leading-tight tracking-tight">{hello}{firstName?`, ${firstName}`:''}</h1>
    <p className="mt-1 text-sm text-[#a9b7da]">{today} · Üretim genel görünümü</p>
   </div>
   <button type="button" disabled={anyLoading} onClick={()=>setReload(n=>n+1)} className="h-10 rounded-xl border border-[#1f2f58] bg-white/5 px-4 text-[13px] text-[#c7d8ff] transition hover:bg-white/10 disabled:opacity-60">{anyLoading?'Yükleniyor…':'Yenile'}</button>
  </header>

  {kpis.length>0&&<section aria-label="Temel göstergeler" className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(13.75rem,1fr))]">
   {kpis.map(k=><button key={k.label} type="button" onClick={()=>onNavigate(k.go)} className="flex flex-col gap-2.5 rounded-2xl border border-[#1b2b55] bg-[rgba(14,26,58,0.78)] p-5 text-left transition hover:border-[#2a4fa8]">
    <span className="flex items-center justify-between text-[13px] text-[#a9b7da]">{k.label}<span className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-[#3b7bff]/15 text-[#7aa5ff]"><Icon name={k.icon}/></span></span>
    <span className="text-[32px] font-semibold">{k.value}</span>
    <span className={'text-xs '+(k.tone==='down'?'text-orange-400':k.tone==='up'?'text-green-400':'text-[#8fa0c8]')}>{k.note}</span>
   </button>)}
  </section>}

  <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(26rem,100%),1fr))]">
   <Card id="home-machines" title="Tezgâh durumu">
    <Empty>Canlı tezgâh durumu ve verimlilik (OEE), tezgâh/MES bağlantısı kurulunca burada gösterilecek (açık karar Q07). Şu an tezgâhlardan veri alınmıyor.</Empty>
   </Card>
   <Card id="home-production" title="Haftalık üretim (adet)">
    <Empty>Planlanan / üretilen adet grafiği, atölye adet kayıtlarından rapor hazırlanınca eklenecek.</Empty>
   </Card>
  </div>

  <div className="flex flex-wrap items-start gap-4">
   <Card id="home-orders" title="Aktif iş emirleri" className="min-w-0 flex-[999_1_35rem]"
    right={access.workOrders&&<button type="button" onClick={()=>onNavigate('work-orders')} className="h-9 rounded-[10px] bg-[#2f6bff] px-3.5 text-[13px] font-semibold text-white hover:bg-[#3b7bff]">Tüm iş emirleri</button>}>
    {!access.workOrders||state.workOrders?.error?<Unavailable state={state.workOrders}/>:state.workOrders?.loading?<Empty>Yükleniyor…</Empty>:!workOrders.length?<Empty>Açık iş emri yok.</Empty>:
     <div className="overflow-x-auto"><table className="w-full min-w-[42rem] border-collapse text-[13px]">
      <thead><tr className="text-left text-xs text-[#8fa0c8]">{['İş emri','Parça','Malzeme','Adet','Adım','Termin','Durum'].map(h=><th key={h} scope="col" className="border-b border-[#22335f] px-2 py-2.5 font-medium">{h}</th>)}</tr></thead>
      <tbody>{workOrders.slice(0,8).map(wo=>{const b=badge(wo);return <tr key={wo.id} className="text-[#c7d8ff]">
       <td className="border-b border-[#16244a] px-2 py-3 font-semibold text-[#8fb4ff]">{wo.number}</td>
       <td className="border-b border-[#16244a] px-2 py-3"><span className="text-[#e6ecff]">{wo.description||wo.part_no}</span><small className="block text-[11px] text-[#8fa0c8]">{wo.part_no}{wo.drawing_revision?` · Rev ${wo.drawing_revision}`:''} · {wo.customer?.code}</small></td>
       <td className="border-b border-[#16244a] px-2 py-3">{wo.material_grade||'—'}</td>
       <td className="border-b border-[#16244a] px-2 py-3">{qty(wo.quantity)}</td>
       <td className="border-b border-[#16244a] px-2 py-3">{wo.current_step?`${wo.current_step.step_no}. ${wo.current_step.name??''}`:wo.status==='released'?'—':'Plan hazırlanıyor'}</td>
       <td className="border-b border-[#16244a] px-2 py-3">{trDate(wo.due_date)}</td>
       <td className="border-b border-[#16244a] px-2 py-3"><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold '+BADGE[b.tone]}>{b.label}</span></td>
      </tr>;})}</tbody>
     </table>{workOrders.length>8&&<p className="mt-3 text-xs text-[#8fa0c8]">İlk 8 iş emri gösteriliyor ({workOrders.length}{moreGroups?'+':''} açık).</p>}</div>}
   </Card>

   <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
    <Card id="home-alerts" title="Uyarılar">
     {!Object.keys(state).length?<Unavailable/>:anyLoading?<Empty>Yükleniyor…</Empty>:alerts.length?<div className="flex flex-col gap-3">{alerts.map(a=><div key={a.title} className={'flex flex-col gap-1 rounded-xl border border-[#1b2b55] bg-[rgba(5,11,28,0.6)] px-3.5 py-3 text-xs text-[#a9b7da] '+ALERT_TONE[a.level]}><strong className="text-[13px] text-[#e6ecff]">{a.title}</strong>{a.text}</div>)}</div>:<Empty>Bekleyen uyarı yok.</Empty>}
    </Card>
    <Card id="home-ship" title="Yaklaşan sevkiyatlar"
     right={access.shipments&&<button type="button" onClick={()=>onNavigate('shipments')} className="text-xs text-[#8fb4ff] hover:underline">Sevkiyat</button>}>
     {!access.ready||state.ready?.error?<Unavailable state={state.ready}/>:state.ready?.loading?<Empty>Yükleniyor…</Empty>:ready.length?<div className="flex flex-col gap-3">{ready.slice(0,4).map(w=><div key={w.id} className="flex items-center gap-3 text-xs text-[#a9b7da]">
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#22335f] bg-[#10204a]">{w.due_date?<><b className="text-base text-[#e6ecff]">{Number(w.due_date.slice(8,10))}</b><small className="text-[10px] text-[#8fa0c8]">{MONTHS[Number(w.due_date.slice(5,7))-1]}</small></>:<small>—</small>}</div>
      <div><strong className="block text-[13px] text-[#e6ecff]">{w.part_name||w.part_no} · {qty(w.available_quantity)} adet hazır</strong>{w.number} · {w.customer_code} · PO {w.customer_po}</div>
     </div>)}</div>:<Empty>Sevke hazır iş emri yok.</Empty>}
    </Card>
    {quick.length>0&&<Card id="home-quick" title="Hızlı işlemler">
     <div className="grid grid-cols-2 gap-2.5">{quick.map(([key,label])=><button key={key} type="button" onClick={()=>onNavigate(key)} className="min-h-11 rounded-[10px] border border-[#22396e] bg-[#3b7bff]/10 px-3 text-[13px] text-[#c7d8ff] transition hover:bg-[#3b7bff]/20">{label}</button>)}</div>
    </Card>}
   </div>
  </div>
 </div>;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / dashboard özelliği — giriş sonrası açılan "Ana Sayfa" (tasarım: indirilenlerdeki admasol-erp, 17 Kasım 2026).
 * Yalnız mevcut API'lerden okur: açık iş emirleri, gönderilmiş teklifler, açık uygunsuzluklar, sevke hazır iş emirleri.
 * Her istek kullanıcının izniyle sınırlıdır (asıl denetim backend'de); izni olmayan bölüm istek atmaz.
 * Tasarımdaki tezgâh canlı durumu, OEE, zamanında teslim, haftalık üretim ve vardiya verileri için backend yoktur: sahte sayı
 * gösterilmez, boş durum açıklaması yazılır. Arama ve bildirim ilgili modüller yazılınca eklenecek.
 */
