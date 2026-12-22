// Sorgu türü.
import { QueryTypes } from 'sequelize';
// Girdi hataları.
import { bad,bodyId,onlyQuery } from '../../core/validation.js';
// NUMERIC adetler 1/10000 birim BigInt olarak toplanır (kayan nokta hatası yok).
import { units,unitsText } from '../../core/format.js';

// OEE raporu (Adım 41, K-127). Saklama yok: her istekte duruş kayıtlarından (mes.downtime_logs), atölye adet kayıtlarından
// (production.operation_entries; adet ayarın tezgâhına yazılır) ve föy sürelerinden (production.work_order_operation_sheets) hesaplanır.
// Kullanıcı kararları (22 Aralık 2026):
// - Planlanan süre günün tamamıdır (24 saat); firma takvimi kullanılmaz.
// - Planlı duruş (BAKIM, İş yok, Temizlik…) da plansız duruş gibi kayıptır: ikisi de kullanılabilirliği düşürür, raporda ayrı gösterilir.
// - Ne iş ne duruş kaydı olan saatler (gece, hafta sonu, işsiz bekleme) çalışma süresinde kalır: performans kaybı sayılır.
// - Ayar: her ayar için föydeki ayar süresi ideal süreye eklenir; föyü aşan ayar kayıptır.
// Hesap: kullanılabilirlik = (planlanan − duruş) ÷ planlanan; performans = ideal ÷ çalışma; kalite = sağlam ÷ (sağlam + hatalı);
// OEE = kullanılabilirlik × min(performans, 1) × kalite. Grup / firma / gün toplamı oranların ortalaması değil, süre ve adet toplamından hesaplanır.

const MINUTE=60000, DAY=24*60*MINUTE;
// İstanbul UTC+3 (yaz saati uygulanmıyor; planlama motoruyla aynı kabul).
const OFFSET=180*MINUTE;
// En uzun dönem (anlık hesap yükü sınırı).
export const MAX_DAYS=92;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
export const istanbulDay=ms=>new Date(ms+OFFSET).toISOString().slice(0,10);
export const dayStart=date=>Date.parse(date+'T00:00:00Z')-OFFSET;
export const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
function dateValue(value) {
 if(typeof value!=='string' || !DATE.test(value) || Number.isNaN(Date.parse(value+'T00:00:00Z')) || new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value) throw bad('INVALID_FILTER');
 return value;
}

// Süzgeç: İstanbul günü aralığı (varsayılan son 7 gün, bugün dahil), tezgâh grubu. Gelecek gün, ters aralık ve 92 günden uzun dönem reddedilir.
export function oeeQuery(query={},nowMs=Date.now()) {
 onlyQuery(query,['from','to','machine_group_id']);
 const today=istanbulDay(nowMs);
 const to=query.to===undefined||query.to===''?today:dateValue(query.to);
 const from=query.from===undefined||query.from===''?addDays(to,-6):dateValue(query.from);
 if(from>to || to>today) throw bad('INVALID_FILTER');
 const days=Math.round((Date.parse(to)-Date.parse(from))/DAY)+1;
 if(days>MAX_DAYS) throw bad('PERIOD_TOO_LONG');
 const machineGroupId=query.machine_group_id===undefined||query.machine_group_id===''?null:bodyId(query.machine_group_id,'INVALID_FILTER');
 return {from,to,days,machineGroupId};
}

// İki aralığın kesişimi (ms).
const overlap=(a1,a2,b1,b2)=>Math.max(0,Math.min(a2,b2)-Math.max(a1,b1));
const emptyCell=()=>({planned:0,plannedDown:0,unplannedDown:0,ideal:0,good:0n,nonconforming:0n,missingCycle:0n});
function add(target,cell) {
 target.planned+=cell.planned;target.plannedDown+=cell.plannedDown;target.unplannedDown+=cell.unplannedDown;target.ideal+=cell.ideal;
 target.good+=cell.good;target.nonconforming+=cell.nonconforming;target.missingCycle+=cell.missingCycle;
 return target;
}
const ratio=value=>value===null||!Number.isFinite(value)?null:Math.round(value*10000)/10000;
const minutes=ms=>Math.round(ms/MINUTE);
// Toplanmış süre ve adetlerden oranlar. Çalışma süresi yoksa (dönemin tamamı duruş) performans tanımsızdır; OEE yine 0 olur.
export function metrics(cell) {
 const run=Math.max(0,cell.planned-cell.plannedDown-cell.unplannedDown), total=cell.good+cell.nonconforming;
 const availability=cell.planned>0?run/cell.planned:null;
 const performance=run>0?cell.ideal/run:null;
 const quality=total>0n?Number(cell.good)/Number(total):null;
 const oee=availability===null?null:availability*Math.min(performance??0,1)*(quality??1);
 return {planned_minutes:minutes(cell.planned),planned_downtime_minutes:minutes(cell.plannedDown),unplanned_downtime_minutes:minutes(cell.unplannedDown),
  run_minutes:minutes(run),ideal_minutes:minutes(cell.ideal),good_quantity:unitsText(cell.good),nonconforming_quantity:unitsText(cell.nonconforming),
  missing_cycle_quantity:unitsText(cell.missingCycle),availability:ratio(availability),performance:ratio(performance),quality:ratio(quality),oee:ratio(oee)};
}

// Saf hesap (DB'siz; birim testi). Girdi zamanları ms. output: tezgâh × İstanbul günü adet özeti (adetler NUMERIC metin, ideal dakika metin/sayı);
// setups: tezgâh × gün föy ayar dakikası; downtime: duruş aralıkları (category: planned / unplanned; açık duruşun bitişi şimdi).
// Tezgâhın planlanan süresi tanımlandığı andan ve şimdiden kırpılır (henüz gelmemiş saat ve tezgâhın olmadığı zaman sayılmaz).
export function computeOee({from,days,nowMs,machines,downtime=[],output=[],setups=[]}) {
 const dates=Array.from({length:days},(_,i)=>addDays(from,i));
 const cells=new Map(machines.map(m=>[m.id,new Map(dates.map(d=>[d,emptyCell()]))]));
 for(const m of machines) for(const date of dates) {
  const start=dayStart(date);
  cells.get(m.id).get(date).planned=overlap(start,start+DAY,m.created_at??-Infinity,nowMs);
 }
 for(const d of downtime) {
  const byDay=cells.get(d.machine_id); if(!byDay) continue;
  const machine=machines.find(m=>m.id===d.machine_id), end=d.ended_at??nowMs;
  for(const date of dates) {
   const start=dayStart(date), length=overlap(Math.max(start,machine.created_at??-Infinity),Math.min(start+DAY,nowMs),d.started_at,end);
   if(!length) continue;
   const cell=byDay.get(date);
   if(d.category==='planned') cell.plannedDown+=length; else cell.unplannedDown+=length;
  }
 }
 for(const row of output) {
  const cell=cells.get(row.machine_id)?.get(row.day); if(!cell) continue;
  cell.good+=units(row.good);cell.nonconforming+=units(row.nonconforming);cell.missingCycle+=units(row.missing_cycle_quantity??'0');
  cell.ideal+=Number(row.ideal_minutes??0)*MINUTE;
 }
 for(const row of setups) {
  const cell=cells.get(row.machine_id)?.get(row.day); if(!cell) continue;
  cell.ideal+=Number(row.setup_minutes??0)*MINUTE;
 }
 // Duruş, planlanan süreyi aşamaz (aynı tezgâhta aralıklar çakışmaz; yine de üst sınır).
 for(const byDay of cells.values()) for(const cell of byDay.values()) {
  const down=cell.plannedDown+cell.unplannedDown;
  if(down>cell.planned) {const scale=cell.planned/down;cell.plannedDown*=scale;cell.unplannedDown*=scale;}
 }
 const machineTotals=new Map(machines.map(m=>[m.id,[...cells.get(m.id).values()].reduce(add,emptyCell())]));
 const groups=new Map();
 for(const m of machines) {
  const key=m.machine_group_id??'';
  if(!groups.has(key)) groups.set(key,{id:m.machine_group_id??null,name:m.machine_group_name??null,machines:0,cell:emptyCell()});
  const group=groups.get(key);group.machines++;add(group.cell,machineTotals.get(m.id));
 }
 const total=[...machineTotals.values()].reduce(add,emptyCell());
 const daily=dates.map(date=>({date,...metrics(machines.reduce((sum,m)=>add(sum,cells.get(m.id).get(date)),emptyCell()))}));
 return {
  totals:{machines:machines.length,...metrics(total)},
  groups:[...groups.values()].sort((a,b)=>(a.name===null)-(b.name===null)||String(a.name??'').localeCompare(String(b.name??''),'tr')).map(g=>({id:g.id,name:g.name,machines:g.machines,...metrics(g.cell)})),
  machines:machines.map(m=>({id:m.id,code:m.code,name:m.name??null,machine_group_id:m.machine_group_id??null,machine_group_name:m.machine_group_name??null,...metrics(machineTotals.get(m.id))})),
  daily,
 };
}

// Rapor okuyucusu: tek transaction'da (tutarlı görünüm) dört salt okuma sorgusu, sonra saf hesap.
// Tezgâhlar: etkin tezgâhlar (grup süzgeciyle). Pasife alınmış tezgâhın pasif olduğu an kayıtlı olmadığı için rapora girmez.
export function createOeeReport(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return Object.freeze({
  async report(rawQuery={}) {
   return db.transaction(async t=>{
    const [{now}]=await query('SELECT now() AS now',{},t);
    const nowMs=now.getTime(), filter=oeeQuery(rawQuery,nowMs);
    const window={from:new Date(dayStart(filter.from)).toISOString(),to:new Date(Math.min(dayStart(addDays(filter.to,1)),nowMs)).toISOString(),groupId:filter.machineGroupId};
    const machines=(await query(`SELECT m.id::text AS id,m.code,m.name,m.machine_group_id::text AS machine_group_id,g.name AS machine_group_name,m.created_at
     FROM system.machines m LEFT JOIN system.machine_groups g ON g.id=m.machine_group_id
     WHERE m.active AND m.kind='machine' ${filter.machineGroupId?'AND m.machine_group_id=CAST(:groupId AS bigint)':''} ORDER BY m.code`,window,t))
     .map(m=>({...m,created_at:m.created_at.getTime()}));
    const ids=machines.map(m=>m.id);
    if(!ids.length) return {period:{from:filter.from,to:filter.to,days:filter.days},generated_at:now.toISOString(),...computeOee({from:filter.from,days:filter.days,nowMs,machines})};
    const values={...window,ids};
    const downtime=(await query(`SELECT d.machine_id::text AS machine_id,r.category,d.started_at,d.ended_at FROM mes.downtime_logs d
     JOIN system.downtime_reasons r ON r.id=d.reason_id
     WHERE d.machine_id IN (:ids) AND d.started_at<CAST(:to AS timestamptz) AND COALESCE(d.ended_at,now())>CAST(:from AS timestamptz)`,values,t))
     .map(d=>({machine_id:d.machine_id,category:d.category,started_at:d.started_at.getTime(),ended_at:d.ended_at?d.ended_at.getTime():null}));
    // Adet kayıtları ayarın tezgâhına yazılır; iptal edilen kayıt sayılmaz. Föyünde çevrim süresi olmayan adımın adedi ideal süreye giremez (ayrıca sayılır).
    const output=await query(`SELECT s.machine_id::text AS machine_id,to_char(e.recorded_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS day,
      sum(e.good_quantity)::text AS good,sum(e.nonconforming_quantity)::text AS nonconforming,
      COALESCE(sum((e.good_quantity+e.nonconforming_quantity)*sh.cycle_minutes) FILTER (WHERE sh.cycle_minutes IS NOT NULL),0)::text AS ideal_minutes,
      COALESCE(sum(e.good_quantity+e.nonconforming_quantity) FILTER (WHERE sh.cycle_minutes IS NULL),0)::text AS missing_cycle_quantity
     FROM production.operation_entries e JOIN production.operation_setups s ON s.id=e.setup_id
     LEFT JOIN production.work_order_operation_sheets sh ON sh.operation_id=e.operation_id
     WHERE e.check_status<>'cancelled' AND s.machine_id IN (:ids) AND e.recorded_at>=CAST(:from AS timestamptz) AND e.recorded_at<CAST(:to AS timestamptz)
     GROUP BY 1,2`,values,t);
    // Ayar: başladığı gün ve tezgâh; föydeki ayar süresi (yoksa 0) ideal süreye eklenir.
    const setups=await query(`SELECT s.machine_id::text AS machine_id,to_char(s.started_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS day,
      COALESCE(sum(sh.setup_minutes),0)::text AS setup_minutes
     FROM production.operation_setups s LEFT JOIN production.work_order_operation_sheets sh ON sh.operation_id=s.operation_id
     WHERE s.machine_id IN (:ids) AND s.started_at>=CAST(:from AS timestamptz) AND s.started_at<CAST(:to AS timestamptz)
     GROUP BY 1,2`,values,t);
    return {period:{from:filter.from,to:filter.to,days:filter.days},generated_at:now.toISOString(),
     ...computeOee({from:filter.from,days:filter.days,nowMs,machines,downtime,output,setups})};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / OEE raporu (salt okuma). GET /api/v1/mes/oee (izin mes.oee.read). Komut, tablo ve audit yok.
 * Diğer modüllerin tabloları (production, system) yalnız okunur; mes hiçbir modülü içe aktarmaz.
 */
