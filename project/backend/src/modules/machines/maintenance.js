// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Zaman biçimi.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Etkin tanım kaydı denetimi (duruş nedeni, K-117).
import { activeReference } from '../../core/definitions.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,booleanValue,recordId,bodyId,onlyQuery,paging,activeFilter } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// --- Kurallar (K-106) ---
export const MAINTENANCE_KINDS=Object.freeze(['planned','breakdown']);
export const MAINTENANCE_STATUSES=Object.freeze(['open','in_progress','completed','approved','cancelled']);
// Plan "yaklaşıyor" eşiği (gün).
export const DUE_SOON_DAYS=7;
export const formatMaintenanceNumber=(year,value)=>`BKM-${year}-${String(value).padStart(4,'0')}`;
// Bugün (Türkiye saati), YYYY-MM-DD.
export const todayIso=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
// Tarihe gün ekler (YYYY-MM-DD; UTC gün aritmetiği, saat dilimi kayması yok).
export function addDays(date,days) {
 const [y,m,d]=date.split('-').map(Number);
 return new Date(Date.UTC(y,m-1,d)+days*86400000).toISOString().slice(0,10);
}
// Plan tarihi durumu: geçti / yaklaşıyor (7 gün içinde) / ileride.
export function dueState(nextDueOn,today=todayIso()) {
 if(nextDueOn<today) return 'overdue';
 return nextDueOn<=addDays(today,DUE_SOON_DAYS)?'due_soon':'ok';
}
// Tezgâh kilidi: açık / süren arıza emri ve süren planlı bakım tezgâhı durdurur. Açık (başlamamış) planlı bakım durdurmaz.
export const blocksMachine=({kind,status})=>status==='in_progress' || (kind==='breakdown' && status==='open');
// SQL karşılığı (tezgâh kilidi ve durum sorguları aynı kuralı kullanır).
const BLOCKING=`(o.status='in_progress' OR (o.kind='breakdown' AND o.status='open'))`;
// --- Girdi doğrulayıcıları ---
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
function dateValue(value,code='INVALID_DATE') {
 if(typeof value!=='string' || !DATE.test(value)) throw bad(code);
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad(code);
 return value;
}
function intervalValue(value) {
 if(!Number.isInteger(value) || value<1 || value>3650) throw bad('INVALID_INTERVAL_DAYS');
 return value;
}
const nameValue=value=>requiredText(value,120,'INVALID_NAME');
const instructionsValue=value=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,2000,'INVALID_INSTRUCTIONS',{multiline:true});
const descriptionValue=value=>requiredText(value,2000,'INVALID_DESCRIPTION',{multiline:true});
export function planCreateInput(body) {
 plainBody(body,['machine_id','name','interval_days','next_due_on','instructions']);
 return {machineId:bodyId(body.machine_id,'INVALID_MACHINE'),name:nameValue(body.name),intervalDays:intervalValue(body.interval_days),
  nextDueOn:dateValue(body.next_due_on),instructions:instructionsValue(body.instructions)};
}
// Güncellemede verilmeyen alan değişmez; verilen alan doğrulanır.
export function planUpdateInput(body) {
 plainBody(body,['version','name','interval_days','next_due_on','instructions','active']);
 const input={version:versionValue(body.version)};
 if(body.name!==undefined) input.name=nameValue(body.name);
 if(body.interval_days!==undefined) input.intervalDays=intervalValue(body.interval_days);
 if(body.next_due_on!==undefined) input.nextDueOn=dateValue(body.next_due_on);
 if(body.instructions!==undefined) input.instructions=instructionsValue(body.instructions);
 if(body.active!==undefined) input.active=booleanValue(body.active,'INVALID_ACTIVE');
 if(Object.keys(input).length===1) throw bad('NOTHING_TO_UPDATE');
 return input;
}
// Arıza: tezgâh + açıklama zorunlu. Planlı: plan seçilir; açıklama verilmezse plan adı.
export function orderCreateInput(body) {
 plainBody(body,['kind','machine_id','plan_id','description','downtime_reason_id']);
 if(!MAINTENANCE_KINDS.includes(body.kind)) throw bad('INVALID_KIND');
 const reason=body.downtime_reason_id===undefined||body.downtime_reason_id===null||body.downtime_reason_id===''?null:bodyId(body.downtime_reason_id,'INVALID_REASON_CODE');
 if(body.kind==='breakdown') {
  if(body.plan_id!==undefined && body.plan_id!==null) throw bad('PLAN_NOT_ALLOWED');
  // Duruş nedeni (K-117): yalnız arızada, listeden, isteğe bağlı.
  return {kind:'breakdown',machineId:bodyId(body.machine_id,'INVALID_MACHINE'),planId:null,description:descriptionValue(body.description),downtimeReasonId:reason};
 }
 if(reason) throw bad('INVALID_REASON_CODE');
 if(body.machine_id!==undefined && body.machine_id!==null) throw bad('MACHINE_FROM_PLAN');
 const description=body.description===undefined||body.description===null||(typeof body.description==='string'&&!body.description.trim())?null:descriptionValue(body.description);
 return {kind:'planned',machineId:null,planId:bodyId(body.plan_id,'INVALID_PLAN'),description};
}
export function orderCompleteInput(body) {
 plainBody(body,['version','work_done','duration_minutes']);
 const minutes=body.duration_minutes;
 if(!Number.isInteger(minutes) || minutes<1 || minutes>100000) throw bad('INVALID_DURATION');
 return {version:versionValue(body.version),workDone:requiredText(body.work_done,2000,'INVALID_WORK_DONE',{multiline:true}),durationMinutes:minutes};
}
export function orderCancelInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:requiredText(body.reason,500,'REASON_REQUIRED')};
}
function versionOnly(body) {
 plainBody(body,['version']);
 return {version:versionValue(body.version)};
}
function planListQuery(query={}) {
 onlyQuery(query,['machine_id','active','due','limit','offset']);
 if(query.due!==undefined && !['overdue','due_soon'].includes(query.due)) throw bad('INVALID_FILTER');
 return {machineId:query.machine_id===undefined?null:bodyId(query.machine_id,'INVALID_FILTER'),active:activeFilter(query.active),due:query.due??null,...paging(query)};
}
function orderListQuery(query={}) {
 onlyQuery(query,['machine_id','plan_id','kind','status','limit','offset']);
 if(query.kind!==undefined && !MAINTENANCE_KINDS.includes(query.kind)) throw bad('INVALID_FILTER');
 // 'active': açık + devam eden.
 if(query.status!==undefined && !['active',...MAINTENANCE_STATUSES].includes(query.status)) throw bad('INVALID_FILTER');
 return {machineId:query.machine_id===undefined?null:bodyId(query.machine_id,'INVALID_FILTER'),planId:query.plan_id===undefined?null:bodyId(query.plan_id,'INVALID_FILTER'),
  kind:query.kind??null,status:query.status??null,...paging(query)};
}
// --- Sunum ---
const PLAN_COLUMNS=`p.id::text AS id,p.machine_id::text AS machine_id,m.code AS machine_code,m.name AS machine_name,p.name,p.interval_days,
 to_char(p.next_due_on,'YYYY-MM-DD') AS next_due_on,p.instructions,p.active,p.created_at,p.updated_at,uu.full_name AS updated_by_name,p.version,
 ao.id::text AS open_order_id,ao.number AS open_order_number,ao.status AS open_order_status`;
const PLAN_FROM=`system.maintenance_plans p JOIN system.machines m ON m.id=p.machine_id LEFT JOIN system.users uu ON uu.id=p.updated_by
 LEFT JOIN system.maintenance_orders ao ON ao.plan_id=p.id AND ao.status IN ('open','in_progress')`;
const presentPlan=(row,today)=>({id:row.id,machine:{id:row.machine_id,code:row.machine_code,name:row.machine_name??null},name:row.name,interval_days:row.interval_days,
 next_due_on:row.next_due_on,due_state:row.active?dueState(row.next_due_on,today):null,instructions:row.instructions??null,active:row.active===true,
 open_order:row.open_order_id?{id:row.open_order_id,number:row.open_order_number,status:row.open_order_status}:null,
 created_at:iso(row.created_at),updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,version:row.version});
const ORDER_COLUMNS=`o.id::text AS id,o.number,o.kind,o.status,o.machine_id::text AS machine_id,m.code AS machine_code,m.name AS machine_name,
 o.plan_id::text AS plan_id,p.name AS plan_name,to_char(o.due_on,'YYYY-MM-DD') AS due_on,o.description,o.opened_at,cu.full_name AS opened_by_name,
 o.downtime_reason_id::text AS downtime_reason_id,(SELECT dr.code||' · '||dr.name FROM system.downtime_reasons dr WHERE dr.id=o.downtime_reason_id) AS downtime_reason_label,
 o.started_at,su.full_name AS started_by_name,o.completed_at,fu.full_name AS completed_by_name,o.work_done,o.duration_minutes,
 o.approved_at,au.full_name AS approved_by_name,o.cancelled_at,xu.full_name AS cancelled_by_name,o.cancel_reason,o.updated_at,o.version`;
const ORDER_FROM=`system.maintenance_orders o JOIN system.machines m ON m.id=o.machine_id LEFT JOIN system.maintenance_plans p ON p.id=o.plan_id
 LEFT JOIN system.users cu ON cu.id=o.created_by LEFT JOIN system.users su ON su.id=o.started_by LEFT JOIN system.users fu ON fu.id=o.completed_by
 LEFT JOIN system.users au ON au.id=o.approved_by LEFT JOIN system.users xu ON xu.id=o.cancelled_by`;
const presentOrder=row=>({id:row.id,number:row.number,kind:row.kind,status:row.status,blocks_machine:blocksMachine(row),
 machine:{id:row.machine_id,code:row.machine_code,name:row.machine_name??null},plan:row.plan_id?{id:row.plan_id,name:row.plan_name}:null,due_on:row.due_on??null,
 description:row.description,downtime_reason:row.downtime_reason_id?{id:row.downtime_reason_id,label:row.downtime_reason_label}:null,opened_at:iso(row.opened_at),opened_by:row.opened_by_name??null,started_at:iso(row.started_at),started_by:row.started_by_name??null,
 completed_at:iso(row.completed_at),completed_by:row.completed_by_name??null,work_done:row.work_done??null,duration_minutes:row.duration_minutes??null,
 approved_at:iso(row.approved_at),approved_by:row.approved_by_name??null,cancelled_at:iso(row.cancelled_at),cancelled_by:row.cancelled_by_name??null,
 cancel_reason:row.cancel_reason??null,updated_at:iso(row.updated_at),version:row.version});
const brief=row=>({id:row.id,number:row.number,status:row.status,version:row.version});
const planBrief=row=>({id:row.id,version:row.version,next_due_on:row.next_due_on,active:row.active});
// Tezgâh bakımı servisi.
// downtime: mes modülünün duruş işlemleri (K-126). Arıza bildirimi ve planlı bakımın başlaması tezgâha bakım duruşu açar,
// emrin tamamlanması / iptali kapatır (aynı transaction; tezgâh satırı bu modülde FOR UPDATE kilitli).
export function createMaintenance(db,{downtime}) {
 if(!downtime) throw new Error('createMaintenance: downtime (mes) işlemleri gerekli.');
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'system.maintenance_orders',...entry,actorId:context.actor.id,requestId:context.requestId});
 const today=async t=>(await query(`SELECT to_char(now() AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS today`,{},t))[0].today;
 // Tezgâh satırı kilitlenir: tezgâh kilidini değiştiren komutlar atölyenin başlatma denetimiyle (FOR SHARE) sıralanır.
 async function lockMachine(t,id) {
  const [machine]=await write(`SELECT id::text AS id,code,active FROM system.machines WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t);
  return machine??null;
 }
 async function plan(t,id,{lock=false}={}) {
  if(lock) await write('SELECT id FROM system.maintenance_plans WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  const [row]=await query(`SELECT ${PLAN_COLUMNS} FROM ${PLAN_FROM} WHERE p.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 async function order(t,id,{lock=false}={}) {
  if(lock) {
   // Önce tezgâh, sonra emir kilitlenir (her komutta aynı sıra).
   const [head]=await query('SELECT machine_id::text AS machine_id FROM system.maintenance_orders WHERE id=CAST(:id AS bigint)',{id},t);
   if(!head) return null;
   await lockMachine(t,head.machine_id);
   await write('SELECT id FROM system.maintenance_orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},t);
  }
  const [row]=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // Emir kaydı (tezgâh kilitli). Arıza emri tezgâhı hemen durdurur: aynı transaction'da bakım duruşu açılır (K-126).
 // staff: tabletten bildiren personel (PIN'li; audit'e ve duruşa yazılır), ofiste null.
 async function insertOrder(t,context,{input,machine,machineId,source,staff=null}) {
  const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},t);
  const number=formatMaintenanceNumber(year,await nextNumber(t,{kind:'machines.maintenance-order',year,actorId:context.actor.id}));
  const description=input.description??source.name;
  const reasonRow=await activeReference(t,'system.downtime_reasons',input.downtimeReasonId??null,'INVALID_REASON_CODE');
  // Planlı bakım sistem nedeni arıza bildiriminde seçilemez (planlı bakım duruşu emrin başlamasıyla açılır).
  if(reasonRow) {
   const [role]=await query('SELECT system_role FROM system.downtime_reasons WHERE id=CAST(:id AS bigint)',{id:reasonRow.id},t);
   if(role?.system_role==='maintenance') throw new HttpError(422,'INVALID_REASON_CODE');
  }
  const [row]=await write(`INSERT INTO system.maintenance_orders(created_by,updated_by,number,kind,machine_id,plan_id,due_on,description,downtime_reason_id)
   VALUES(:actorId,:actorId,:number,:kind,CAST(:machineId AS bigint),CAST(:planId AS bigint),CAST(:due AS date),:description,CAST(:reasonId AS bigint))
   RETURNING id::text AS id,number,status,version`,
   {actorId:context.actor.id,number,kind:input.kind,machineId,planId:input.planId,due:source?.next_due_on??null,description,reasonId:input.downtimeReasonId??null},t);
  await audit(t,context,{action:input.kind==='breakdown'?'machines.maintenance-order.breakdown-reported':'machines.maintenance-order.opened',entityId:row.id,
   after:{number,kind:input.kind,status:'open',machine:machine.code,plan:source?.name??null,due_on:source?.next_due_on??null,description,blocks_machine:blocksMachine({kind:input.kind,status:'open'}),
   downtime_reason_id:input.downtimeReasonId??null,...(staff?{reported_by_staff_id:staff.id,reported_by_staff_name:staff.full_name,source:'shop_floor'}:{})}});
  if(input.kind==='breakdown') await downtime.maintenanceStarted(t,context,{machineId,order:{id:row.id,kind:'breakdown'},reasonId:input.downtimeReasonId??null,staff});
  return row;
 }
 // Emir tezgâhı serbest bıraktı (tamamlandı / iptal): bağlı duruş kapanır; tezgâhı durduran başka emir kaldıysa onun duruşu açılır.
 async function released(t,context,current) {
  const [next]=await query(`SELECT o.id::text AS id,o.kind,o.downtime_reason_id::text AS downtime_reason_id FROM system.maintenance_orders o
   WHERE o.machine_id=CAST(:machineId AS bigint) AND o.id<>CAST(:id AS bigint) AND ${BLOCKING} ORDER BY o.opened_at,o.id LIMIT 1`,{machineId:current.machine_id,id:current.id},t);
  await downtime.maintenanceEnded(t,context,{machineId:current.machine_id,orderId:current.id,next:next??null});
 }
 const orderAudit=row=>({number:row.number,kind:row.kind,status:row.status,machine:row.machine_code,plan:row.plan_name??null});
 // Durum geçişi: kilit, sürüm, izinli önceki durum, güncelleme, audit.
 async function transition(t,context,id,input,{from,to,set,values={},action,extra=()=>({}),reason=null}) {
  const current=found(await order(t,id,{lock:true})); sameVersion(current,input.version);
  if(!from.includes(current.status)) throw new HttpError(409,'INVALID_MAINTENANCE_STATUS');
  const [row]=await write(`UPDATE system.maintenance_orders SET status=:to,${set}version=version+1,updated_at=now(),updated_by=:actorId
   WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,number,status,version`,{...values,to,actorId:context.actor.id,id,version:input.version},t);
  updated(row);
  await audit(t,context,{action,entityId:id,reason,before:orderAudit(current),after:{...orderAudit(current),status:to,...extra(current)}});
  return {current,row};
 }
 return Object.freeze({
  // --- Planlar ---
  async listPlans(rawQuery) {
   const filter=planListQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.machineId){where.push('p.machine_id=CAST(:machineId AS bigint)');values.machineId=filter.machineId;}
   if(filter.active!==null){where.push('p.active=:active');values.active=filter.active;}
   return transaction(async t=>{
    const now=await today(t);
    if(filter.due==='overdue'){where.push('p.active AND p.next_due_on<CAST(:today AS date)');values.today=now;}
    if(filter.due==='due_soon'){where.push('p.active AND p.next_due_on<=CAST(:soon AS date)');values.soon=addDays(now,DUE_SOON_DAYS);}
    const sql=where.length?'WHERE '+where.join(' AND '):'';
    const rows=await query(`SELECT ${PLAN_COLUMNS} FROM ${PLAN_FROM} ${sql} ORDER BY p.active DESC,p.next_due_on,m.code,p.name LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${PLAN_FROM} ${sql}`,values,t);
    return {items:rows.map(row=>presentPlan(row,now)),total,limit:filter.limit,offset:filter.offset,today:now};
   });
  },
  // Ayrıntı: plan ve son 20 emri.
  async planDetail(id) {
   const value=recordId(id);
   return transaction(async t=>{
    const row=found(await plan(t,value)), now=await today(t);
    const orders=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.plan_id=CAST(:id AS bigint) ORDER BY o.opened_at DESC,o.id DESC LIMIT 20`,{id:value},t);
    return {item:{...presentPlan(row,now),orders:orders.map(presentOrder)}};
   });
  },
  async createPlan(context,body) {
   const input=planCreateInput(body);
   return runCommand(transaction,context,{name:'machines.maintenance-plans.create',parts:{body:input},conflicts:{maintenance_plans_name_unique:'PLAN_NAME_TAKEN'}},async t=>{
    const machine=await lockMachine(t,input.machineId);
    if(!machine || !machine.active) throw new HttpError(422,'INVALID_MACHINE');
    const [row]=await write(`INSERT INTO system.maintenance_plans(created_by,updated_by,machine_id,name,interval_days,next_due_on,instructions)
     VALUES(:actorId,:actorId,CAST(:machineId AS bigint),:name,:interval,CAST(:due AS date),:instructions)
     RETURNING id::text AS id,version,to_char(next_due_on,'YYYY-MM-DD') AS next_due_on,active`,
     {actorId:context.actor.id,machineId:input.machineId,name:input.name,interval:input.intervalDays,due:input.nextDueOn,instructions:input.instructions},t);
    await audit(t,context,{action:'machines.maintenance-plan.created',entityType:'system.maintenance_plans',entityId:row.id,
     after:{machine:machine.code,name:input.name,interval_days:input.intervalDays,next_due_on:input.nextDueOn,instructions:input.instructions,active:true}});
    return {status:201,body:planBrief(row)};
   });
  },
  // Güncelleme: ad, aralık, sıradaki tarih, talimat, etkinlik. Açık emri olan plan pasife alınamaz.
  async updatePlan(context,id,body) {
   const targetId=recordId(id), input=planUpdateInput(body);
   return runCommand(transaction,context,{name:'machines.maintenance-plans.update',parts:{id:targetId,body:input},conflicts:{maintenance_plans_name_unique:'PLAN_NAME_TAKEN'}},async t=>{
    const current=found(await plan(t,targetId,{lock:true})); sameVersion(current,input.version);
    if(input.active===false && current.open_order_id) throw new HttpError(409,'PLAN_HAS_OPEN_ORDER');
    const next={name:input.name??current.name,interval_days:input.intervalDays??current.interval_days,next_due_on:input.nextDueOn??current.next_due_on,
     instructions:input.instructions!==undefined?input.instructions:current.instructions??null,active:input.active??current.active};
    const [row]=await write(`UPDATE system.maintenance_plans SET name=:name,interval_days=:interval,next_due_on=CAST(:due AS date),instructions=:instructions,active=:active,
     version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version
     RETURNING id::text AS id,version,to_char(next_due_on,'YYYY-MM-DD') AS next_due_on,active`,
     {name:next.name,interval:next.interval_days,due:next.next_due_on,instructions:next.instructions,active:next.active,actorId:context.actor.id,id:targetId,version:input.version},t);
    updated(row);
    const keys=['name','interval_days','next_due_on','instructions','active'];
    await audit(t,context,{action:'machines.maintenance-plan.updated',entityType:'system.maintenance_plans',entityId:targetId,
     before:{machine:current.machine_code,...Object.fromEntries(keys.map(key=>[key,current[key]??null]))},after:{machine:current.machine_code,...next}});
    return {status:200,body:planBrief(row)};
   });
  },
  // --- Emirler ---
  async listOrders(rawQuery) {
   const filter=orderListQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset};
   if(filter.machineId){where.push('o.machine_id=CAST(:machineId AS bigint)');values.machineId=filter.machineId;}
   if(filter.planId){where.push('o.plan_id=CAST(:planId AS bigint)');values.planId=filter.planId;}
   if(filter.kind){where.push('o.kind=:kind');values.kind=filter.kind;}
   if(filter.status==='active') where.push(`o.status IN ('open','in_progress')`);
   else if(filter.status){where.push('o.status=:status');values.status=filter.status;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return transaction(async t=>{
    // Tezgâhı durduran emirler önce, sonra yeni açılan.
    const rows=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} ${sql} ORDER BY ${BLOCKING} DESC,o.opened_at DESC,o.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${ORDER_FROM} ${sql}`,values,t);
    return {items:rows.map(presentOrder),total,limit:filter.limit,offset:filter.offset};
   });
  },
  async orderDetail(id) {
   const value=recordId(id);
   return {item:await transaction(async t=>presentOrder(found(await order(t,value))))};
  },
  // Arıza bildirimi (tezgâh hemen durur) veya plandan planlı bakım emri (başlayınca durur).
  async createOrder(context,body) {
   const input=orderCreateInput(body);
   return runCommand(transaction,context,{name:'machines.maintenance-orders.create',parts:{body:input},conflicts:{maintenance_orders_plan_active_unique:'PLAN_HAS_OPEN_ORDER'}},async t=>{
    let machineId=input.machineId, source=null;
    if(input.kind==='planned') {
     const [head]=await query('SELECT machine_id::text AS machine_id FROM system.maintenance_plans WHERE id=CAST(:id AS bigint)',{id:input.planId},t);
     if(!head) throw new HttpError(422,'INVALID_PLAN');
     machineId=head.machine_id;
    }
    const machine=await lockMachine(t,machineId);
    if(!machine || !machine.active) throw new HttpError(422,'INVALID_MACHINE');
    if(input.kind==='planned') {
     source=await plan(t,input.planId,{lock:true});
     if(!source.active) throw new HttpError(422,'PLAN_INACTIVE');
     if(source.open_order_id) throw new HttpError(409,'PLAN_HAS_OPEN_ORDER');
    }
    const row=await insertOrder(t,context,{input,machine,machineId,source});
    return {status:201,body:brief(row)};
   });
  },
  // Başla: açık → devam ediyor. Planlı bakımda tezgâh bu andan itibaren durur.
  async start(context,id,body) {
   const targetId=recordId(id), input=versionOnly(body);
   return runCommand(transaction,context,{name:'machines.maintenance-orders.start',parts:{id:targetId,body:input}},async t=>{
    const {current,row}=await transition(t,context,targetId,input,{from:['open'],to:'in_progress',set:'started_at=now(),started_by=:actorId,',
     action:'machines.maintenance-order.started',extra:()=>({blocks_machine:true})});
    // Planlı bakım bu andan itibaren tezgâhı durdurur: bakım duruşu açılır (arızanın duruşu bildirimde açıldı; tekrar açılmaz).
    await downtime.maintenanceStarted(t,context,{machineId:current.machine_id,order:{id:current.id,kind:current.kind},reasonId:current.downtime_reason_id??null});
    return {status:200,body:brief(row)};
   });
  },
  // Tamamla: yapılan iş ve süre zorunlu; tezgâh serbest kalır. Planlı bakımda plan tarihi tamamlanma günü + aralık olur.
  async complete(context,id,body) {
   const targetId=recordId(id), input=orderCompleteInput(body);
   return runCommand(transaction,context,{name:'machines.maintenance-orders.complete',parts:{id:targetId,body:input}},async t=>{
    const {current,row}=await transition(t,context,targetId,input,{from:['in_progress'],to:'completed',
     set:'completed_at=now(),completed_by=:actorId,work_done=:workDone,duration_minutes=:minutes,',values:{workDone:input.workDone,minutes:input.durationMinutes},
     action:'machines.maintenance-order.completed',extra:()=>({work_done:input.workDone,duration_minutes:input.durationMinutes,blocks_machine:false})});
    await released(t,context,current);
    if(current.plan_id) {
     const source=found(await plan(t,current.plan_id,{lock:true})), next=addDays(await today(t),source.interval_days);
     await write(`UPDATE system.maintenance_plans SET next_due_on=CAST(:next AS date),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint)`,
      {next,actorId:context.actor.id,id:current.plan_id},t);
     await audit(t,context,{action:'machines.maintenance-plan.rescheduled',entityType:'system.maintenance_plans',entityId:current.plan_id,
      before:{machine:source.machine_code,name:source.name,next_due_on:source.next_due_on},after:{machine:source.machine_code,name:source.name,next_due_on:next,order:current.number}});
    }
    return {status:200,body:brief(row)};
   });
  },
  // Onay: tamamlanan emrin kaydı sorumluca onaylanır (kayıt kanıtı); tezgâh durumunu değiştirmez.
  async approve(context,id,body) {
   const targetId=recordId(id), input=versionOnly(body);
   return runCommand(transaction,context,{name:'machines.maintenance-orders.approve',parts:{id:targetId,body:input}},async t=>{
    const {row}=await transition(t,context,targetId,input,{from:['completed'],to:'approved',set:'approved_at=now(),approved_by=:actorId,',
     action:'machines.maintenance-order.approved'});
    return {status:200,body:brief(row)};
   });
  },
  // İptal: açık veya süren emir, gerekçeyle. Tezgâh serbest kalır; plan tarihi değişmez.
  async cancel(context,id,body) {
   const targetId=recordId(id), input=orderCancelInput(body);
   return runCommand(transaction,context,{name:'machines.maintenance-orders.cancel',parts:{id:targetId,body:input}},async t=>{
    const {current,row}=await transition(t,context,targetId,input,{from:['open','in_progress'],to:'cancelled',
     set:'cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,',values:{reason:input.reason},reason:input.reason,
     action:'machines.maintenance-order.cancelled',extra:()=>({blocks_machine:false})});
    await released(t,context,current);
    return {status:200,body:brief(row)};
   });
  },
  // Tabletten arıza bildirimi (K-126; production modülü çağırır, çağıranın transaction'ında; PIN'i production doğruladı).
  // Ofisteki arıza bildirimiyle aynı kayıt: BKM numarası, tezgâh kilidi, bakım duruşu. Tezgâhta açık başka duruş varsa arızaya devredilir.
  async reportBreakdown(t,context,{machineId,description,downtimeReasonId=null,staff}) {
   requireTransaction(t);
   const machine=await lockMachine(t,machineId);
   if(!machine || !machine.active) throw new HttpError(422,'INVALID_MACHINE');
   const row=await insertOrder(t,context,{input:{kind:'breakdown',planId:null,description,downtimeReasonId},machine,machineId,source:null,staff});
   return brief(row);
  },
  // Tezgâh durumu: etkin tezgâhlar; durduran emir, açık emir sayısı ve en yakın plan tarihi.
  async machineStatus(rawQuery={}) {
   onlyQuery(rawQuery,[]);
   return transaction(async t=>{
    const now=await today(t);
    const rows=await query(`SELECT m.id::text AS id,m.code,m.name,m.kind,g.name AS group_name,
      (SELECT json_build_object('id',o.id::text,'number',o.number,'kind',o.kind,'status',o.status) FROM system.maintenance_orders o
       WHERE o.machine_id=m.id AND ${BLOCKING} ORDER BY o.opened_at LIMIT 1) AS blocking_order,
      (SELECT count(*)::int FROM system.maintenance_orders o WHERE o.machine_id=m.id AND o.status IN ('open','in_progress')) AS active_orders,
      (SELECT count(*)::int FROM system.maintenance_orders o WHERE o.machine_id=m.id AND o.status='completed') AS awaiting_approval,
      (SELECT to_char(min(p.next_due_on),'YYYY-MM-DD') FROM system.maintenance_plans p WHERE p.machine_id=m.id AND p.active) AS next_due_on
     FROM system.machines m LEFT JOIN system.machine_groups g ON g.id=m.machine_group_id WHERE m.active ORDER BY m.kind,m.code`,{},t);
    return {today:now,items:rows.map(row=>({id:row.id,code:row.code,name:row.name??null,kind:row.kind,group:row.group_name??null,
     available:!row.blocking_order,blocking_order:row.blocking_order??null,active_orders:row.active_orders,awaiting_approval:row.awaiting_approval,
     next_due_on:row.next_due_on??null,due_state:row.next_due_on?dueState(row.next_due_on,now):null}))};
   });
  },
 });
}
// production modülü için tezgâh kilidi (çağıranın transaction'ında). Tezgâh satırı FOR SHARE kilitlenir: arıza bildirimi / bakım başlangıcı
// (FOR UPDATE) ile atölye başlatması sıralanır, eşzamanlı istekte bakımı görmeden başlatma olmaz.
export function createMaintenanceGuard(db) {
 return Object.freeze({
  async assertMachineAvailable(machineId,transaction) {
   requireTransaction(transaction);
   await db.query('SELECT id FROM system.machines WHERE id=CAST(:id AS bigint) FOR SHARE',{replacements:{id:machineId},transaction,type:QueryTypes.SELECT});
   const [row]=await db.query(`SELECT o.number FROM system.maintenance_orders o WHERE o.machine_id=CAST(:id AS bigint) AND ${BLOCKING} LIMIT 1`,
    {replacements:{id:machineId},transaction,type:QueryTypes.SELECT});
   if(row) throw new HttpError(409,'MACHINE_UNDER_MAINTENANCE');
  },
  // Tablet tezgâh listesi için (salt okuma): tezgâhı durduran emir, tezgâh kimliği → {number, kind, status}.
  async blockingByMachine(transaction) {
   requireTransaction(transaction);
   const rows=await db.query(`SELECT DISTINCT ON (o.machine_id) o.machine_id::text AS machine_id,o.id::text AS id,o.number,o.kind,o.status FROM system.maintenance_orders o
    WHERE ${BLOCKING} ORDER BY o.machine_id,o.opened_at,o.id`,{transaction,type:QueryTypes.SELECT});
   return new Map(rows.map(({machine_id,...order})=>[machine_id,order]));
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / tezgâh bakımı (Adım 23, K-106; admasol-erp-mes "maintenance" aktarımı). Tablolar system.maintenance_plans, system.maintenance_orders.
 * Plan: tezgâh başına gün aralıklı; planlı emir tamamlanınca sıradaki tarih tamamlanma günü + aralık. Emir: açık → devam ediyor → tamamlandı (yapılan iş + süre)
 * → onaylandı; açık / sürerken gerekçeli iptal. Arıza emri açıldığı anda, planlı bakım başladığında tezgâhı durdurur (atölyede başlatma ve yeni ayar 409).
 * Her komut Idempotency-Key, sürüm kilidi, tek transaction ve audit'lidir. Kilit sırası: önce tezgâh, sonra emir ve plan.
 */
