import {visibleQueues,qualityData} from '../../../lib/page-data.js';
// React kancaları.
import { useEffect, useState, useRef } from 'react';
// Backend istek yardımcısı.
import { api } from '../../../lib/api.js';
import { AUDIT_TYPES } from './audits.page.jsx';
import { COMPLAINT_TOPICS } from './complaints.page.jsx';
import { amountText,targetText } from './objectives.page.jsx';
import { RefreshButton } from '../../../shared/refresh-button.jsx';
const ghost='rounded-lg border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50';
const qty=value=>value===null||value===undefined?'—':Number(value).toLocaleString('tr-TR',{maximumFractionDigits:4});
const day=value=>value?new Date(value+'T00:00:00').toLocaleDateString('tr-TR'):'—';
const time=value=>value?new Date(value).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'}):'—';
const CAL={expired:'Süresi geçti',due_soon:'Süresi yaklaşıyor',none:'Kalibrasyon yok',failed:'Uygun değil'};
const SOURCE={production:'Üretim',first_piece:'İlk parça',inspection:'Kontrol',incoming:'Girdi kontrol',customer_return:'Müşteri iadesi',quality_hold:'Kalite blokajı',customer_inspection:'Müşteri muayenesi'};
// Kalite ana ekranı: kalite bölümünün bekleyen işleri tek yerde. Her bölüm yalnız yetkisi olan kullanıcıya görünür; veri ilgili modülün kendi ucundan
// okunur (salt okuma; karar ve onaylar kendi ekranlarında verilir).
export default function QualityDashboardPage({user,onSessionExpired,onOpen}) {
 const [data,setData]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const seq=useRef(0);
 const rights=JSON.stringify(user.permissions);
 const sources=visibleQueues(user.permissions);
 async function load(){
  const id=++seq.current;
  setBusy(true);setData({});setError('');
  try{
   const result=await qualityData(api,sources);
   if(id!==seq.current)return;
   setData(result.data);
   if(result.failed.length)setError('Yüklenemeyen bölümler · '+result.failed.join(', ')+'. Yenile düğmesini kullanın.');
  }catch(e){
   if(id===seq.current){if(e.status===401)onSessionExpired();else setError('Kalite bilgileri yüklenemedi.');}
  }finally{if(id===seq.current)setBusy(false);}
 }
 useEffect(()=>{load();return ()=>{seq.current++;};},[rights,user.id]);
 const nc=data.nonconformances?.items??data.inbox?.nonconformances??null;
 const entries=data.inbox?.entries??null, setups=data.inbox?.setups??null, receipts=data.receipts?.items??null, lots=data.lots?.items??null;
 const instruments=data.instruments?.items?.filter(i=>CAL[i.calibration_state])??null;
 const documents=data.documents?.items??null, audits=data.audits?.items??null, objectives=data.objectives?.items??null, complaints=data.complaints?.items??null, finished=data.finished?.items??null;
 const shipments=data.shipments?.items?.filter(s=>s.status==='draft'||(s.status==='approved'&&!s.inspection))??null;
 const cards=[['İlk parça onayı bekleyen',setups],['Kontrol onayı bekleyen kayıt',entries],['Dış proses GKK bekleyen',receipts],['Mal kabul GKK bekleyen',lots],['Onay bekleyen bitmiş ürün çekme',finished],
  ['Açık uygunsuzluk',nc],['Kalite onayı / denetim bekleyen sevkiyat',shipments],['Kalibrasyon uyarısı',instruments],['İşlem bekleyen doküman',documents],['Yaklaşan / açık denetim',audits],['Cevap bekleyen şikâyet',complaints],['Açıklama bekleyen hedef',objectives]].filter(([,list])=>list!==null);
 return <section aria-labelledby="quality-home-title" className="rounded-2xl border border-stone-200 bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0 flex-[1_1_16rem]"><h2 id="quality-home-title" className="font-semibold">Kalite ana ekranı</h2>
    <p className="mt-2 max-w-3xl text-sm text-slate-500">Kalite bölümünü bekleyen işler: ilk parça ve kontrol onayları, GKK kararları, açık uygunsuzluklar, sevkiyat kalite onayı ve kalibrasyonu
     yaklaşan ölçüm aletleri, onay bekleyen dokümanlar, yaklaşan ve kapanmamış denetimler, cevap bekleyen müşteri şikâyetleri, tutmayan kalite hedefleri. Kararlar ilgili ekranda (atölye tableti, Dış proses, Depo, Uygunsuzluklar, Sevkiyat) verilir.</p></div>
   <RefreshButton before className={ghost} disabled={busy} onRefresh={load}/>
  </div>
  {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {!sources.length&&<p className="mt-6 text-sm text-slate-500">Bu ekrandaki bilgiler için yetkiniz yok.</p>}
  <div className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">{cards.map(([label,list])=><div key={label} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
   <p className="text-xs text-slate-500">{label}</p><p className={'font-display mt-1 text-2xl font-semibold '+(list?.length?'text-amber-400':'')}>{list?list.length:'…'}</p></div>)}</div>
  <div className="mt-6 grid gap-6 xl:grid-cols-2">
   {setups!==null&&<Block title="İlk parça onayı bekleyen ayarlar" empty="Onay bekleyen ilk parça yok." rows={setups} open={()=>onOpen?.('shop-floor')} openLabel="Atölye"
    render={s=><><span className="font-mono">{s.work_order_number}</span> · {s.step_no}. {s.operation_name} · Ayar {s.setup_no}<Sub>{s.part_no} · {s.machine_code??s.planned_machine_code??'—'} · {s.started_by_name??''} · {time(s.started_at)}{s.failed_count?` · ${s.failed_count} ölçü uygun değil`:''}</Sub></>}/>}
   {entries!==null&&<Block title="Kontrol onayı bekleyen adet kayıtları" empty="Onay bekleyen kayıt yok." rows={entries} open={()=>onOpen?.('shop-floor')} openLabel="Atölye"
    render={e=><><span className="font-mono">{e.work_order_number}</span> · {e.step_no}. {e.operation_name} · Kayıt {e.entry_no}<Sub>{e.part_no} · {qty(e.good_quantity)} sağlam{Number(e.nonconforming_quantity)?` · ${qty(e.nonconforming_quantity)} hatalı`:''} · {e.performed_by_name} · {time(e.recorded_at)}</Sub></>}/>}
   {receipts!==null&&<Block title="Dış proses dönüşü — GKK kararı bekleyen" empty="GKK bekleyen dönüş yok." rows={receipts} open={()=>onOpen?.('external')} openLabel="Dış proses"
    render={r=><><span className="font-mono">{r.number}</span> · {qty(r.quantity)} adet<Sub>{[r.dispatch?.number,r.dispatch?.work_order?.number,r.dispatch?.work_order?.part_no,r.dispatch?.operation?.name,r.dispatch?.supplier?.code,'Dönüş '+day(r.received_on)].filter(Boolean).join(' · ')}</Sub></>}/>}
   {lots!==null&&<Block title="Mal kabul — GKK kararı bekleyen lotlar" empty="Karantinada lot yok." rows={lots} open={()=>onOpen?.('stock')} openLabel="Depo"
    render={l=><><span className="font-mono">{l.gkk_number}</span> · {l.item.code} · {qty(l.received_quantity)} adet<Sub>Lot {l.lot_no}{l.heat_no?' · Heat '+l.heat_no:''} · {l.certificate_no?'Sert. '+l.certificate_no:'Sertifika yok'} · {day(l.received_on)}</Sub></>}/>}
   {finished!==null&&<Block title="Bitmiş ürün deposu — çekme onayı bekleyen" empty="Onay bekleyen çekme isteği yok." rows={finished} open={()=>onOpen?.('stock')} openLabel="Depo"
    render={r=><><span className="font-mono">{r.lot.work_order.part_no}</span> · {qty(r.quantity)} adet → <span className="font-mono">{r.work_order.number}</span><Sub>{r.lot.number} · raf {r.lot.location_code} · {r.lot.work_order.number} iş emrinden · isteyen {r.requested_by??'—'}</Sub></>}/>}
   {nc!==null&&<Block title="Açık uygunsuzluklar" empty="Açık uygunsuzluk yok." rows={nc} open={()=>onOpen?.('nonconformances')} openLabel="Uygunsuzluklar"
    render={n=><><span className="font-mono">{n.number}</span> · {SOURCE[n.source]??n.source} · {qty(n.quantity)} adet<Sub>{[n.work_order?.number??n.work_order_number,n.part_no??n.work_order?.part_no,n.description].filter(Boolean).join(' · ')}</Sub></>}/>}
   {shipments!==null&&<Block title="Sevkiyat — kalite onayı / ana yüklenici denetimi bekleyen" empty="Kalite onayı bekleyen sevkiyat yok." rows={shipments} open={()=>onOpen?.('shipments')} openLabel="Sevkiyat"
    render={s=><><span className="font-mono">{s.number}</span> · {s.status==='draft'?'Kalite onayı (COC) bekliyor':'Denetim bekliyor'} · {qty(s.quantity)} adet<Sub>{[s.work_order?.number,s.line?.part_no,s.coc_number].filter(Boolean).join(' · ')}</Sub></>}/>}
   {documents!==null&&<Block title="Dokümanlar — onay veya gözden geçirme bekleyen" empty="İşlem bekleyen doküman yok." rows={documents} open={()=>onOpen?.('documents')} openLabel="Dokümanlar"
    render={d=><><span className="font-mono">{d.code}</span> · {d.title}<Sub>{[d.pending&&`rev. ${d.pending.revision} onay bekliyor`,d.review.overdue&&'gözden geçirme süresi geçti '+day(d.review.due)].filter(Boolean).join(' · ')}</Sub></>}/>}
   {audits!==null&&<Block title="Denetimler — yaklaşan, geciken veya kapanmamış" empty="Yaklaşan ya da kapanmamış denetim yok." rows={audits} open={()=>onOpen?.('audits')} openLabel="Denetimler"
    render={a=><><span className="font-mono">{a.number}</span> · {AUDIT_TYPES[a.audit_type]}{a.organization?' · '+a.organization:''}{a.overdue&&<span className="text-orange-400"> · Gecikti</span>}
     <Sub>{a.status==='planned'?'Plan '+day(a.planned_on)+' · denetçi '+a.auditor.name:a.findings.open?`${a.findings.open} açık bulgu`:'Bulgular tamam, kapatılmayı bekliyor'}</Sub></>}/>}
   {complaints!==null&&<Block title="Müşteri şikâyetleri — cevap bekleyen" empty="Cevap bekleyen şikâyet yok." rows={complaints} open={()=>onOpen?.('complaints')} openLabel="Müşteri şikâyetleri"
    render={k=><><span className="font-mono">{k.number}</span> · {k.customer.code} · {COMPLAINT_TOPICS[k.topic]}{k.late&&<span className="text-red-700"> · Gecikti</span>}<Sub>son cevap günü {day(k.due_date)} · sorumlu {k.owner.name}</Sub></>}/>}
   {objectives!==null&&<Block title="Tutmayan kalite hedefleri — açıklama bekleyen" empty="Açıklama bekleyen hedef yok." rows={objectives} open={()=>onOpen?.('objectives')} openLabel="Kalite hedefleri"
    render={o=><><span className="font-mono">{o.number}</span> · {o.title}<Sub>hedef {targetText(o)} · sonuç <span className={o.result.outcome==='missed'?'text-red-700':''}>{amountText(o.result.value,o.unit)}</span> · sorumlu {o.owner.name}</Sub></>}/>}
   {instruments!==null&&<Block title="Kalibrasyon uyarıları" empty="Kalibrasyonu yaklaşan veya geçen alet yok." rows={instruments} open={()=>onOpen?.('stock')} openLabel="Depo"
    render={i=><><span className="font-mono">{i.code}</span> · {i.name} · <span className="text-orange-400">{CAL[i.calibration_state]}</span><Sub>{i.last_calibration?'Geçerlilik '+day(i.last_calibration.valid_until):'Kalibrasyon kaydı yok'}{i.serial_no?' · Seri '+i.serial_no:''}</Sub></>}/>}
  </div>
 </section>;
}
const Sub=({children})=><span className="block text-xs text-slate-500">{children}</span>;
// Liste bloğu: başlık, sayısı, ilk 8 satır ve ilgili ekrana geçiş.
function Block({title,rows,render,empty,open,openLabel}) {
 const list=Array.isArray(rows)?rows:[];
 return <div className="rounded-2xl border border-stone-200 p-4">
  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{title} <span className="ml-1 rounded-full bg-stone-200 px-2 py-0.5 text-xs">{list.length}</span></h3>
   {open&&<button type="button" className="text-xs text-teal-800 underline" onClick={open}>{openLabel} ekranına git</button>}</div>
  {!list.length?<p className="mt-3 text-sm text-slate-500">{empty}</p>:<ul className="mt-3 space-y-2 text-sm">{list.slice(0,8).map(row=><li key={row.id} className="border-b border-stone-100 pb-2 last:border-b-0">{render(row)}</li>)}
   {list.length>8&&<li className="text-xs text-slate-500">… ve {list.length-8} kayıt daha</li>}</ul>}
 </div>;
}
