// Sorgu türü.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Çizelge hesaplayıcısı (K-108).
import { buildSchedule } from './schedule-engine.js';

// Çizelgeye giren adımlar: üretimdeki iş emirlerinin içeride yapılan, bitmemiş, makineye ya da tezgâh grubuna bağlı adımları.
// Başlamış adımın tezgâhı son ayardaki tezgâhtır; elle sıralanmış adımın tezgâhı ve konumu schedule_slots'tan gelir.
const OPERATIONS_SQL=`SELECT op.id::text AS operation_id,w.id::text AS work_order_id,w.number AS work_order_number,w.is_urgent,op.step_no,op.status,
 op.machine_id::text AS plan_machine_id,ls.machine_id::text AS setup_machine_id,op.machine_group_id::text AS machine_group_id,mg.name AS machine_group_name,
 ms.machine_id::text AS slot_machine_id,sl.position AS slot_position,
 COALESCE(ot.name,pt.name) AS type_name,op.description,l.part_no,l.description AS part_name,
 COALESCE(op.planned_quantity,w.quantity)::text AS quantity,COALESCE(e.good,0)::text AS good,COALESCE(e.nc,0)::text AS nonconforming,
 sh.cycle_minutes::text AS cycle_minutes,sh.setup_minutes::text AS setup_minutes,op.started_at,ls.first_piece_status,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date
 FROM production.work_order_operations op JOIN production.work_orders w ON w.id=op.work_order_id
 JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
 LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
 LEFT JOIN system.machine_groups mg ON mg.id=op.machine_group_id LEFT JOIN production.work_order_operation_sheets sh ON sh.operation_id=op.id
 LEFT JOIN production.schedule_slots sl ON sl.operation_id=op.id LEFT JOIN production.machine_schedules ms ON ms.id=sl.schedule_id
 LEFT JOIN LATERAL (SELECT s.machine_id,s.first_piece_status FROM production.operation_setups s WHERE s.operation_id=op.id ORDER BY s.setup_no DESC LIMIT 1) ls ON true
 LEFT JOIN LATERAL (SELECT sum(x.good_quantity) FILTER (WHERE x.check_status<>'cancelled') AS good,sum(x.nonconforming_quantity) FILTER (WHERE x.check_status<>'cancelled') AS nc
  FROM production.operation_entries x WHERE x.operation_id=op.id) e ON true
 WHERE w.status='released' AND op.status IN ('planned','started') AND op.execution='in_house'
  AND (op.machine_id IS NOT NULL OR ls.machine_id IS NOT NULL OR op.machine_group_id IS NOT NULL)`;
// Son iç operasyonu seçerek aynı parçanın önceki adımlarını tekrar sayma.
export const WEEK_SQL=`WITH days AS (
 SELECT date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul')::date + n AS day FROM generate_series(0,6) n
), deadlines AS (
 SELECT COALESCE(l.due_date,o.due_date) AS day,sum(w.quantity) AS total
 FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id
 JOIN sales.orders o ON o.id=w.order_id
 WHERE w.status<>'cancelled' AND COALESCE(l.due_date,o.due_date) IN (SELECT day FROM days)
 GROUP BY 1
), outputs AS (
 SELECT (e.recorded_at AT TIME ZONE 'Europe/Istanbul')::date AS day,sum(e.good_quantity) AS total
 FROM production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id
 JOIN production.work_orders w ON w.id=op.work_order_id
 WHERE e.check_status='approved' AND w.status<>'cancelled' AND op.execution='in_house'
 AND e.recorded_at >= ((SELECT min(day) FROM days)::timestamp AT TIME ZONE 'Europe/Istanbul')
 AND e.recorded_at < (((SELECT max(day) FROM days)+1)::timestamp AT TIME ZONE 'Europe/Istanbul')
 AND NOT EXISTS(SELECT 1 FROM production.work_order_operations later
  WHERE later.work_order_id=w.id AND later.execution='in_house' AND later.step_no>op.step_no)
 GROUP BY 1
)
SELECT to_char(d.day,'YYYY-MM-DD') AS day,COALESCE(a.total,0)::text AS due,
 COALESCE(b.total,0)::text AS produced FROM days d LEFT JOIN deadlines a USING(day)
 LEFT JOIN outputs b USING(day) ORDER BY d.day`;
const MACHINES_SQL=`SELECT m.id::text AS id,m.code,m.name,m.machine_group_id::text AS machine_group_id,g.name AS machine_group_name,ms.version AS schedule_version
 FROM system.machines m LEFT JOIN system.machine_groups g ON g.id=m.machine_group_id LEFT JOIN production.machine_schedules ms ON ms.machine_id=m.id
 WHERE m.active AND m.kind='machine' ORDER BY g.name NULLS LAST,m.code`;

// Çizelgeyi çağıranın transaction'ında hesaplar: takvim + bakım (machines public index), tezgâhlar ve adımlar.
// Legacy pure helpers (compatibility); live board uses the calendar-aware schedule engine.
export const SHIFT=Object.freeze({startHour:8,minutesPerDay:480,workDays:[1,2,3,4,5],utcOffsetMinutes:180,horizonDays:10});
const num=value=>value===null||value===undefined?null:Number(value);
// Tahmini süre (dk): ayar + kalan adet × birim süre. Birim süre yoksa bilinmiyor (null).
function minutesOf(row,{started}) {
 const cycle=num(row.cycle_minutes), setup=num(row.setup_minutes)??0;
 if(cycle===null) return null;
 const remaining=Math.max(0,num(row.quantity)-(started?num(row.good)+num(row.nonconforming):0));
 return Math.round((started?0:setup)+remaining*cycle);
}
// Sıra: acil önce, sonra termin, iş emri no, adım no.
const byPriority=(a,b)=>(b.is_urgent===true)-(a.is_urgent===true)||String(a.due_date??'9999').localeCompare(String(b.due_date??'9999'))
 ||a.work_order_number.localeCompare(b.work_order_number)||a.step_no-b.step_no;

// Takvim: bugünden (hafta sonuysa sonraki iş gününden) itibaren horizonDays iş günü; "şimdi" çalışma dakikası olarak (0 = ilk gün 08:00).
export function calendarOf(now,shift=SHIFT) {
 const local=new Date(now.getTime()+shift.utcOffsetMinutes*60000);
 const day=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()));
 const minuteToday=(local.getUTCHours()-shift.startHour)*60+local.getUTCMinutes();
 // Bugün iş günü ve mesai bitmediyse çizelge bugünden (şu andan), değilse sonraki iş gününün başından başlar.
 let nowMinute=Math.max(0,minuteToday);
 if(!shift.workDays.includes(day.getUTCDay()) || minuteToday>=shift.minutesPerDay) {nowMinute=0;day.setUTCDate(day.getUTCDate()+1);}
 const days=[];
 while(days.length<shift.horizonDays) {
  if(shift.workDays.includes(day.getUTCDay())) days.push(day.toISOString().slice(0,10));
  day.setUTCDate(day.getUTCDate()+1);
 }
 return {days,now:nowMinute,minutesPerDay:shift.minutesPerDay,startHour:shift.startHour};
}

// Pano: makine başına şu anki iş (başlamış adım), sıradaki işler ve tahmini çizelge çubukları (çalışma dakikası).
export function buildBoard(machines,rows,now=new Date(),shift=SHIFT) {
 const calendar=calendarOf(now,shift);
 const item=row=>({operation_id:row.operation_id,work_order_id:row.work_order_id,work_order_number:row.work_order_number,step_no:row.step_no,
  operation:[row.type_name,row.description].filter(Boolean).join(' / ')||null,part_no:row.part_no,part_name:row.part_name??null,
  quantity:row.quantity,done:String(num(row.good)+num(row.nonconforming)),due_date:row.due_date??null,is_urgent:row.is_urgent===true});
 const byMachine=new Map(machines.map(m=>[m.id,[]]));
 const unassigned=new Map();
 for(const row of rows) {
  if(row.machine_id && byMachine.has(row.machine_id)) byMachine.get(row.machine_id).push(row);
  else if(row.status==='planned' && row.machine_group_id) {
   const key=row.machine_group_id;
   if(!unassigned.has(key)) unassigned.set(key,{machine_group_id:key,machine_group_name:row.machine_group_name,items:[]});
   unassigned.get(key).items.push(item(row));
  }
 }
 const result=machines.map(m=>{
  const list=byMachine.get(m.id), current=list.filter(r=>r.status==='started').sort(byPriority), queue=list.filter(r=>r.status==='planned').sort(byPriority);
  let cursor=calendar.now; const bars=[];
  const place=(row,started)=>{
   const minutes=minutesOf(row,{started});
   const start=cursor, end=cursor+(minutes??60);
   cursor=end;
   bars.push({operation_id:row.operation_id,work_order_number:row.work_order_number,step_no:row.step_no,part_no:row.part_no,started,
    start,end,estimated:minutes!==null,is_urgent:row.is_urgent===true,due_date:row.due_date??null});
   return {minutes,start,end};
  };
  const currentItems=current.map(r=>({...item(r),started_at:r.started_at?new Date(r.started_at).toISOString():null,first_piece_status:r.first_piece_status??null,...place(r,true)}));
  const queueItems=queue.map(r=>({...item(r),...place(r,false)}));
  const status=!current.length?'idle':current.some(r=>r.first_piece_status==='pending')?'setup':'running';
  return {id:m.id,code:m.code,name:m.name??null,machine_group_id:m.machine_group_id??null,machine_group_name:m.machine_group_name??null,status,
   current:currentItems,queue:queueItems,bars,load_minutes:cursor-calendar.now};
 });
 return {generated_at:now.toISOString(),calendar,machines:result,unassigned:[...unassigned.values()]};
}


export async function loadSchedule(db,t,inputs,now) {
 requireTransaction(t);
 const query=sql=>db.query(sql,{transaction:t,type:QueryTypes.SELECT});
 const source=await inputs.read(t);
 const machines=await query(MACHINES_SQL), rows=await query(OPERATIONS_SQL);
 return {...buildSchedule({calendar:source.calendar,machines,rows,maintenance:source.maintenance,now}),calendar_version:source.calendarVersion};
}

// Makine panosu (Ana Sayfa): aynı çizelge, salt okuma.
// Tezgâh duruşu (K-123): açık duruş her tezgâha "downtime" olarak eklenir. Durum önceliği: arıza / bakım (down) > duruş (stopped) > ayar > çalışıyor > boşta.
// Mevcut durum adları değişmez; yalnız açık duruşu olan ve arızada olmayan tezgâh 'stopped' olur.
export function withDowntime(board,open) {
 return {...board,machines:board.machines.map(m=>{
  const d=open.get(m.id)??null;
  return {...m,status:d&&m.status!=='down'?'stopped':m.status,
   downtime:d?{id:d.id,reason:d.reason,note:d.note,started_at:d.started_at,minutes:d.minutes,source:d.source,maintenance_order:d.maintenance_order}:null};
 })};
}
export function createMachineBoard(db,{inputs,downtime,clock=()=>new Date()}) {
 return {board:()=>db.transaction(async t=>{
  const board=withDowntime(await loadSchedule(db,t,inputs,clock()),await downtime.openByMachine(t));
  const weekly=await db.query(WEEK_SQL,{transaction:t,type:QueryTypes.SELECT});
  return {...board,weekly};
 })};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / makine panosu ve çizelge verisi (Ana Sayfa "Makine durumu" ve "Makine çizelgesi", Planlama ekranı, atölye sırası).
 * GET /production/machine-board (production.work-orders.read): etkin tezgâhlar; her birinde başlamış adım, sıradaki adımlar (elle sıra, sonra otomatik),
 * bakım / arıza engelleri ve çizelge çubukları (schedule-engine.js, K-108). Takvim ve bakım machines modülünden (buildScheduleInputs).
 */
