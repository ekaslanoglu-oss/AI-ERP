// Tezgâh çizelgesi hesaplayıcısı (Adım 25, K-108): DB'ye dokunmaz; takvim, bakım, adımlar ve elle sıradan çizelge üretir.
// Saat dilimi: Türkiye (UTC+3, yaz saati yok). Zamanlar ms (UTC); "offset" firma takviminde ufuk başından itibaren çalışma dakikasıdır (grafik ekseni).
export const OFFSET_MINUTES=180;
export const HORIZON_DAYS=90;
export const PLACEHOLDER_MINUTES=60;
const MINUTE=60000, DAY=86400000;
// 'HH:MM' veya 'HH:MM:SS' → dakika (24:00 = 1440).
export function minutesOfTime(value) {
 const match=/^([01][0-9]|2[0-4]):([0-5][0-9])(:00)?$/.exec(String(value??''));
 if(!match) return null;
 const total=Number(match[1])*60+Number(match[2]);
 return total>1440?null:total;
}
export const timeText=minutes=>`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
// Yerel gün başı (ms) ve tarih metni.
export const localDay=ms=>new Date(ms+OFFSET_MINUTES*MINUTE).toISOString().slice(0,10);
const dayStart=date=>Date.parse(date+'T00:00:00Z')-OFFSET_MINUTES*MINUTE;
const isoWeekday=date=>new Date(date+'T00:00:00Z').getUTCDay()||7;
export const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
// Çakışan / bitişik aralıkları birleştirir.
function merge(list) {
 const sorted=[...list].sort((a,b)=>a.start-b.start), out=[];
 for(const item of sorted) {
  const last=out.at(-1);
  if(last && item.start<=last.end) last.end=Math.max(last.end,item.end); else out.push({...item});
 }
 return out;
}
// Gün başına çalışma aralıkları: özel gün varsa o (kapalı = boş), yoksa haftanın günü vardiyaları.
export function dayIntervals(calendar,date) {
 const exception=calendar.exceptions.find(e=>e.day===date);
 const ranges=exception?(exception.start==null?[]:[[exception.start,exception.end]])
  :calendar.shifts.filter(s=>s.weekday===isoWeekday(date)).map(s=>[s.start,s.end]);
 const base=dayStart(date);
 return merge(ranges.map(([a,b])=>({start:base+minutesOfTime(a)*MINUTE,end:base+minutesOfTime(b)*MINUTE,day:date})));
}
// Ufuk: "şimdi"den itibaren HORIZON_DAYS takvim günü; geçmiş kısım kırpılır.
export function workingIntervals(calendar,now,days=HORIZON_DAYS) {
 const first=localDay(now), out=[];
 for(let i=0;i<days;i++) for(const iv of dayIntervals(calendar,addDays(first,i))) if(iv.end>now) out.push({...iv,start:Math.max(iv.start,now)});
 return out;
}
// Aralıklardan engelleri çıkarır (bakım / arıza).
export function subtract(intervals,blocks) {
 let out=intervals.map(iv=>({...iv}));
 for(const block of blocks) {
  const next=[];
  for(const iv of out) {
   if(block.end<=iv.start || block.start>=iv.end) {next.push(iv);continue;}
   if(block.start>iv.start) next.push({...iv,end:block.start});
   if(block.end<iv.end) next.push({...iv,start:block.end});
  }
  out=next;
 }
 return out;
}
// from'dan sonra ilk çalışma anından başlayıp minutes çalışma dakikası tüketir. Ufku aşarsa end null.
export function place(intervals,from,minutes) {
 let start=null, left=minutes*MINUTE;
 for(const iv of intervals) {
  if(iv.end<=from) continue;
  const begin=Math.max(iv.start,from);
  if(start===null) start=begin;
  if(left===0) return {start,end:start};
  const take=Math.min(left,iv.end-begin);
  left-=take;
  if(left===0) return {start,end:begin+take};
 }
 return {start,end:null};
}
// Firma takviminde ufuk başından ms'ye kadar geçen çalışma dakikası (grafik ekseni).
export function offsetOf(intervals,ms) {
 if(ms===null) return null;
 let total=0;
 for(const iv of intervals) {
  if(ms<=iv.start) break;
  total+=Math.min(ms,iv.end)-iv.start;
 }
 return Math.round(total/MINUTE);
}
// Bakım engelleri. Açık / süren arıza ve süren bakım: şimdiden o (ya da sıradaki) çalışma gününün sonuna kadar (onarım süresi bilinmez; her okumada yenilenir).
// Etkin planın tarihi (geçmişse bugün) ve aralıkla tekrarları: o günün başından itibaren planın ortalama süresi kadar (geçmiş yoksa bütün gün).
export function maintenanceBlocks(calendar,now,{active=[],plans=[]},days=HORIZON_DAYS) {
 const today=localDay(now), last=addDays(today,days-1), blocks=[];
 const firstWorkDay=()=>{for(let i=0;i<days;i++){const list=dayIntervals(calendar,addDays(today,i)).filter(iv=>iv.end>now);if(list.length) return list;}return [];};
 for(const order of active) {
  const list=firstWorkDay();
  if(list.length) blocks.push({machine_id:order.machine_id,kind:order.kind==='breakdown'?'breakdown':'maintenance',label:order.number,start:now,end:list.at(-1).end});
 }
 for(const plan of plans) {
  let due=plan.next_due_on<today?today:plan.next_due_on;
  if(plan.in_progress) due=addDays(due,plan.interval_days);
  for(;due<=last;due=addDays(due,plan.interval_days)) {
   const list=dayIntervals(calendar,due);
   if(!list.length) continue;
   const span=plan.duration_minutes?place(list,list[0].start,plan.duration_minutes):{start:list[0].start,end:list.at(-1).end};
   blocks.push({machine_id:plan.machine_id,kind:'maintenance',label:plan.name,start:span.start,end:span.end??list.at(-1).end});
  }
 }
 return blocks;
}
const num=value=>value===null||value===undefined?null:Number(value);
// Tahmini süre (dk): ayar + kalan adet × birim süre (başlamış adımda ayar yok). Birim süre yoksa bilinmiyor (null).
export function minutesOf(row) {
 const cycle=num(row.cycle_minutes), setup=num(row.setup_minutes)??0, started=row.status==='started';
 if(cycle===null) return null;
 const remaining=Math.max(0,num(row.quantity)-(started?num(row.good)+num(row.nonconforming):0));
 return Math.round((started?0:setup)+remaining*cycle);
}
// Öncelik: acil, termin, iş emri no, adım no.
export const byPriority=(a,b)=>(b.is_urgent===true)-(a.is_urgent===true)||String(a.due_date??'9999').localeCompare(String(b.due_date??'9999'))
 ||a.work_order_number.localeCompare(b.work_order_number)||a.step_no-b.step_no;
// Çizelge.
// machines: [{id,code,name,machine_group_id,machine_group_name,schedule_version}]
// rows: adımlar [{operation_id,work_order_id,work_order_number,step_no,status,plan_machine_id,setup_machine_id,machine_group_id,machine_group_name,slot_machine_id,slot_position,
//  type_name,description,part_no,part_name,quantity,good,nonconforming,cycle_minutes,setup_minutes,started_at,first_piece_status,due_date,is_urgent}]
export function buildSchedule({calendar,machines,rows,maintenance={},now=new Date(),days=HORIZON_DAYS}) {
 const nowMs=now.getTime(), company=workingIntervals(calendar,nowMs,days), blocks=maintenanceBlocks(calendar,nowMs,maintenance,days);
 const ids=new Set(machines.map(m=>m.id));
 const lanes=new Map(machines.map(m=>[m.id,{machine:m,started:[],pinned:[],auto:[],load:0,
  intervals:subtract(company,blocks.filter(b=>b.machine_id===m.id)),blocks:blocks.filter(b=>b.machine_id===m.id)}]));
 const unassigned=new Map();
 const minutes=new Map(rows.map(r=>[r.operation_id,minutesOf(r)]));
 const cost=r=>minutes.get(r.operation_id)??PLACEHOLDER_MINUTES;
 // 1) Tezgâh ataması: başlamış adım son ayarın (yoksa planın) tezgâhında; elle sıralanan kendi tezgâhında; kalan planlı adım planın tezgâhında,
 //    tezgâh seçilmemişse grubunda işin en erken bitebileceği tezgâhta (öncelik sırasıyla).
 const auto=[];
 for(const row of rows) {
  if(row.status==='started') {
   const id=[row.setup_machine_id,row.plan_machine_id,row.slot_machine_id].find(x=>x&&ids.has(x));
   if(id){const lane=lanes.get(id);lane.started.push(row);lane.load+=cost(row);}
   continue;
  }
  if(row.slot_machine_id && ids.has(row.slot_machine_id)) {const lane=lanes.get(row.slot_machine_id);lane.pinned.push(row);lane.load+=cost(row);continue;}
  auto.push(row);
 }
 for(const row of [...auto].sort(byPriority)) {
  let lane=row.plan_machine_id&&ids.has(row.plan_machine_id)?lanes.get(row.plan_machine_id):null;
  // Grup: işin en erken bitebileceği tezgâh (doluluk + bakım / arıza düşülmüş çalışma aralığı).
  const finish=l=>place(l.intervals,nowMs,l.load+cost(row)).end??Infinity;
  if(!lane && row.machine_group_id) lane=[...lanes.values()].filter(l=>l.machine.machine_group_id===row.machine_group_id)
   .map(l=>[l,finish(l)]).sort((a,b)=>a[1]-b[1]||a[0].machine.code.localeCompare(b[0].machine.code))[0]?.[0]??null;
  if(!lane) {
   const key=row.machine_group_id??'none';
   if(!unassigned.has(key)) unassigned.set(key,{machine_group_id:row.machine_group_id??null,machine_group_name:row.machine_group_name??null,items:[]});
   unassigned.get(key).items.push(row);
   continue;
  }
  lane.auto.push(row);lane.load+=cost(row);
 }
 // 2) Sıra: başlamış → elle sıralanan (konum) → otomatik (öncelik).
 for(const lane of lanes.values()) lane.queue=[...lane.started.sort(byPriority),...lane.pinned.sort((a,b)=>a.slot_position-b.slot_position),...lane.auto.sort(byPriority)];
 // 3) Zaman: her adım tezgâhında öncekinden ve iş emrinde önceki adımdan sonra başlar. Elle sıra bağımlılıkla çelişirse (sonraki adım önce sıralanmışsa)
 //    bağımlılık o adım için yok sayılır ve işaretlenir.
 const placed=new Map(), lanePos=new Map([...lanes.keys()].map(id=>[id,0])), free=new Map([...lanes.keys()].map(id=>[id,nowMs]));
 const scheduled=new Set([...lanes.values()].flatMap(l=>l.queue.map(r=>r.operation_id)));
 const steps=new Map();
 for(const row of rows) if(scheduled.has(row.operation_id)) {if(!steps.has(row.work_order_id)) steps.set(row.work_order_id,[]);steps.get(row.work_order_id).push(row);}
 const pred=new Map();
 for(const list of steps.values()) {list.sort((a,b)=>a.step_no-b.step_no);list.forEach((r,i)=>pred.set(r.operation_id,i?list[i-1].operation_id:null));}
 const order=[...rows].sort(byPriority).map(r=>r.operation_id);
 let remaining=scheduled.size;
 while(remaining>0) {
  let progressed=false;
  for(const [id,lane] of lanes) {
   while(lanePos.get(id)<lane.queue.length) {
    const row=lane.queue[lanePos.get(id)], before=pred.get(row.operation_id);
    if(before && !placed.has(before)) break;
    placeRow(id,lane,row,false);progressed=true;
   }
  }
  if(!progressed) {
   // Kilitlenme: en öncelikli bekleyen baş adım bağımlılık yok sayılarak yerleştirilir.
   const heads=[...lanes].filter(([id,l])=>lanePos.get(id)<l.queue.length).map(([id,l])=>[id,l,l.queue[lanePos.get(id)]]);
   heads.sort((a,b)=>order.indexOf(a[2].operation_id)-order.indexOf(b[2].operation_id));
   const [id,lane,row]=heads[0];
   placeRow(id,lane,row,true);
  }
 }
 function placeRow(id,lane,row,ignored) {
  const before=pred.get(row.operation_id), after=!ignored&&before?placed.get(before).end:null;
  const from=Math.max(free.get(id),after===null?nowMs:(after===Infinity?Infinity:after));
  const span=from===Infinity?{start:null,end:null}:place(lane.intervals,from,cost(row));
  free.set(id,span.end===null?Infinity:span.end);
  placed.set(row.operation_id,{start:span.start,end:span.end===null?Infinity:span.end,ignored});
  lanePos.set(id,lanePos.get(id)+1);remaining--;
 }
 const iso=ms=>ms===null||ms===Infinity?null:new Date(ms).toISOString();
 const item=(row,position)=>{
  const p=placed.get(row.operation_id), end=p.end===Infinity?null:p.end, late=end!==null&&row.due_date?localDay(end)>row.due_date:false;
  return {operation_id:row.operation_id,work_order_id:row.work_order_id,work_order_number:row.work_order_number,step_no:row.step_no,
   operation:[row.type_name,row.description].filter(Boolean).join(' / ')||null,part_no:row.part_no,part_name:row.part_name??null,quantity:row.quantity,
   done:String(num(row.good)+num(row.nonconforming)),due_date:row.due_date??null,is_urgent:row.is_urgent===true,machine_group_id:row.machine_group_id??null,
   started:row.status==='started',started_at:row.started_at?new Date(row.started_at).toISOString():null,first_piece_status:row.first_piece_status??null,
   pinned:row.status!=='started'&&Boolean(row.slot_machine_id),position,minutes:minutes.get(row.operation_id),estimated:minutes.get(row.operation_id)!==null,
   start:iso(p.start),end:iso(end),start_offset:offsetOf(company,p.start),end_offset:offsetOf(company,end),beyond_horizon:end===null,dependency_ignored:p.ignored,late};
 };
 const blockItem=b=>({kind:b.kind,label:b.label,start:iso(b.start),end:iso(b.end),start_offset:offsetOf(company,b.start),end_offset:offsetOf(company,b.end)});
 const result=[...lanes.values()].map(lane=>{
  const items=lane.queue.map((row,i)=>item(row,i+1)), current=items.filter(i=>i.started);
  const down=lane.blocks.some(b=>b.kind==='breakdown'&&b.start<=nowMs);
  const status=down?'down':!current.length?'idle':current.some(r=>r.first_piece_status==='pending')?'setup':'running';
  return {id:lane.machine.id,code:lane.machine.code,name:lane.machine.name??null,machine_group_id:lane.machine.machine_group_id??null,
   machine_group_name:lane.machine.machine_group_name??null,schedule_version:lane.machine.schedule_version??null,status,
   items,current,queue:items.filter(i=>!i.started),blocks:lane.blocks.map(blockItem),load_minutes:items.reduce((s,i)=>s+(i.minutes??PLACEHOLDER_MINUTES),0)};
 });
 // İş emri bitişi: çizelgedeki son adımın bitişi; ufku aşan adım varsa bilinmiyor. Termin geçiyorsa gecikme riski.
 const workOrders=[...steps.entries()].map(([id,list])=>{
  const ends=list.map(r=>placed.get(r.operation_id).end), unknown=ends.some(e=>e===Infinity), finish=unknown?null:Math.max(...ends), head=list[0];
  return {id,number:head.work_order_number,part_no:head.part_no,due_date:head.due_date??null,is_urgent:head.is_urgent===true,finish:iso(finish),
   late:finish!==null&&head.due_date?localDay(finish)>head.due_date:false,unknown,estimated:list.every(r=>minutes.get(r.operation_id)!==null)};
 }).sort((a,b)=>(b.late-a.late)||(b.unknown-a.unknown)||String(a.due_date??'9999').localeCompare(String(b.due_date??'9999'))||a.number.localeCompare(b.number));
 const daysList=[];
 for(const iv of company) {
  const last=daysList.at(-1), length=Math.round((iv.end-iv.start)/MINUTE);
  if(last&&last.date===iv.day) last.minutes+=length; else daysList.push({date:iv.day,minutes:length,start_offset:(last?last.start_offset+last.minutes:0)});
 }
 return {generated_at:now.toISOString(),calendar:{days:daysList,now_offset:0,horizon_days:days},machines:result,
  unassigned:[...unassigned.values()].map(g=>({...g,items:g.items.sort(byPriority).map(r=>({operation_id:r.operation_id,work_order_id:r.work_order_id,
   work_order_number:r.work_order_number,step_no:r.step_no,operation:[r.type_name,r.description].filter(Boolean).join(' / ')||null,part_no:r.part_no,due_date:r.due_date??null,
   is_urgent:r.is_urgent===true}))})),work_orders:workOrders};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / çizelge hesaplayıcısı (saf fonksiyonlar; Adım 25, K-108). Planlama ekranı, Ana Sayfa makine panosu ve atölye tableti kullanır.
 * Takvim: haftalık vardiyalar + özel günler (machines modülü). Bakım: açık / süren arıza ve süren bakım o çalışma günü, etkin planlar tarihlerinde (ortalama süre
 * ya da bütün gün) tezgâhın çalışma aralığından düşülür. Süre föyden (ayar + kalan adet × birim süre; birim süre yoksa 60 dk yer tutucu).
 * Sıra: başlamış → elle sıralanan → otomatik (acil → termin → iş emri → adım). Adım, tezgâhındaki öncekinden ve iş emrindeki önceki tezgâh adımından sonra başlar.
 * Tezgâhsız adımlar (tesviye, kontrol, dış proses) süre almaz. Termin riski: iş emrinin son tezgâh adımının bitişi termin gününden sonra.
 */
