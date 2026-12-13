// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Zaman biçimi.
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,optionalText,bodyId } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// --- Kurallar (K-108) ---
export const MAX_SHIFTS=50;
// Yalnız tam dakika: 'HH:MM'; 24:00 yalnız bitiş olabilir.
const TIME=/^([01][0-9]|2[0-3]):([0-5][0-9])$|^24:00$/;
const minutes=value=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
function timeValue(value,code) {
 if(typeof value!=='string' || !TIME.test(value)) throw bad(code);
 return value;
}
const DATE=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
function dateValue(value) {
 if(typeof value!=='string' || !DATE.test(value)) throw bad('INVALID_DATE');
 const [y,m,d]=value.split('-').map(Number), date=new Date(Date.UTC(y,m-1,d));
 if(y<2000 || y>2999 || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw bad('INVALID_DATE');
 return value;
}
// Aralık: başlangıç < bitiş; başlangıç 24:00 olamaz.
function rangeValue(start,end) {
 timeValue(start,'INVALID_SHIFT_TIME');timeValue(end,'INVALID_SHIFT_TIME');
 if(start==='24:00' || minutes(end)<=minutes(start)) throw bad('INVALID_SHIFT_TIME');
 return [start,end];
}
// Haftalık vardiyalar: aynı günde çakışan aralık yok. Boş liste: hiç çalışılmaz (izin verilir; çizelge boş kalır).
export function weekInput(body) {
 plainBody(body,['version','shifts']);
 if(!Array.isArray(body.shifts) || body.shifts.length>MAX_SHIFTS) throw bad('INVALID_SHIFTS');
 const shifts=body.shifts.map(item=>{
  if(!item || typeof item!=='object' || Array.isArray(item)) throw bad('INVALID_SHIFTS');
  plainBody(item,['weekday','start_local','end_local']);
  if(!Number.isInteger(item.weekday) || item.weekday<1 || item.weekday>7) throw bad('INVALID_WEEKDAY');
  const [start,end]=rangeValue(item.start_local,item.end_local);
  return {weekday:item.weekday,start,end};
 }).sort((a,b)=>a.weekday-b.weekday||minutes(a.start)-minutes(b.start));
 for(let i=1;i<shifts.length;i++) if(shifts[i].weekday===shifts[i-1].weekday && minutes(shifts[i].start)<minutes(shifts[i-1].end)) throw bad('SHIFTS_OVERLAP');
 return {version:versionValue(body.version),shifts};
}
// Özel gün: saat yoksa kapalı (tatil); saat varsa o gün yalnız bu aralıkta çalışılır.
export function exceptionInput(body) {
 plainBody(body,['version','day','start_local','end_local','note']);
 const closed=(body.start_local===undefined||body.start_local===null) && (body.end_local===undefined||body.end_local===null);
 const [start,end]=closed?[null,null]:rangeValue(body.start_local,body.end_local);
 return {version:versionValue(body.version),day:dateValue(body.day),start,end,note:optionalText(body.note,200,'INVALID_NOTE')};
}
export function exceptionRemoveInput(body) {
 plainBody(body,['version','exception_id']);
 return {version:versionValue(body.version),exceptionId:bodyId(body.exception_id,'INVALID_EXCEPTION')};
}
const hm=value=>value==null?null:String(value).slice(0,5)==='24:00'?'24:00':String(value).slice(0,5);
// Takvim okuyucu (çağıranın transaction'ında): varsayılan takvim, vardiyalar ve bugünden önceki 31. günden sonraki özel günler.
async function readCalendar(query,t) {
 const [calendar]=await query(`SELECT c.id::text AS id,c.name,c.timezone,c.version,c.updated_at,u.full_name AS updated_by_name
  FROM system.work_calendars c LEFT JOIN system.users u ON u.id=c.updated_by WHERE c.is_default`,{},t);
 if(!calendar) throw new HttpError(500,'CALENDAR_MISSING');
 const shifts=await query(`SELECT weekday,start_local::text AS start,end_local::text AS end FROM system.calendar_shifts WHERE calendar_id=CAST(:id AS bigint)
  ORDER BY weekday,start_local`,{id:calendar.id},t);
 const exceptions=await query(`SELECT id::text AS id,to_char(day,'YYYY-MM-DD') AS day,start_local::text AS start,end_local::text AS end,note
  FROM system.calendar_exceptions WHERE calendar_id=CAST(:id AS bigint) AND day>=(now() AT TIME ZONE 'Europe/Istanbul')::date-31 ORDER BY day`,{id:calendar.id},t);
 return {...calendar,shifts:shifts.map(s=>({weekday:s.weekday,start:hm(s.start),end:hm(s.end)})),
  exceptions:exceptions.map(e=>({id:e.id,day:e.day,start:hm(e.start),end:hm(e.end),note:e.note??null}))};
}
const present=c=>({id:c.id,name:c.name,timezone:c.timezone,shifts:c.shifts,exceptions:c.exceptions,updated_at:iso(c.updated_at),updated_by:c.updated_by_name??null,version:c.version});
// Takvim servisi.
export function createCalendars(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 // Kilitli takvim + sürüm denetimi; değişiklikten sonra sürüm artar.
 async function locked(t,version) {
  await write('SELECT id FROM system.work_calendars WHERE is_default FOR UPDATE',{},t);
  const calendar=found(await readCalendar(query,t)); sameVersion(calendar,version);
  return calendar;
 }
 async function bump(t,context,calendar) {
  const [row]=await write(`UPDATE system.work_calendars SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version
   RETURNING id::text AS id,version`,{actorId:context.actor.id,id:calendar.id,version:calendar.version},t);
  return updated(row);
 }
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'system.work_calendars',...entry,actorId:context.actor.id,requestId:context.requestId});
 return Object.freeze({
  async get() {return {item:present(await transaction(t=>readCalendar(query,t)))};},
  // Haftalık vardiyalar bütün olarak değiştirilir.
  async updateWeek(context,body) {
   const input=weekInput(body);
   return runCommand(transaction,context,{name:'machines.calendars.update-week',parts:{body:input}},async t=>{
    const calendar=await locked(t,input.version);
    await write('DELETE FROM system.calendar_shifts WHERE calendar_id=CAST(:id AS bigint)',{id:calendar.id},t);
    for(const s of input.shifts) await write(`INSERT INTO system.calendar_shifts(created_by,calendar_id,weekday,start_local,end_local)
     VALUES(:actorId,CAST(:id AS bigint),:weekday,CAST(:start AS time),CAST(:end AS time)) RETURNING id`,{actorId:context.actor.id,id:calendar.id,...s},t);
    const saved=await bump(t,context,calendar);
    await audit(t,context,{action:'system.work-calendar.week-updated',entityId:calendar.id,before:{shifts:calendar.shifts},after:{shifts:input.shifts}});
    return {status:200,body:{id:saved.id,version:saved.version}};
   });
  },
  // Tatil / özel gün ekleme. Aynı güne ikinci kayıt 409.
  async addException(context,body) {
   const input=exceptionInput(body);
   return runCommand(transaction,context,{name:'machines.calendars.add-exception',parts:{body:input},conflicts:{calendar_exceptions_day_unique:'CALENDAR_EXCEPTION_EXISTS'}},async t=>{
    const calendar=await locked(t,input.version);
    const [row]=await write(`INSERT INTO system.calendar_exceptions(created_by,calendar_id,day,start_local,end_local,note)
     VALUES(:actorId,CAST(:id AS bigint),CAST(:day AS date),CAST(:start AS time),CAST(:end AS time),:note) RETURNING id::text AS id`,
     {actorId:context.actor.id,id:calendar.id,day:input.day,start:input.start,end:input.end,note:input.note},t);
    const saved=await bump(t,context,calendar);
    await audit(t,context,{action:'system.work-calendar.exception-added',entityId:calendar.id,after:{exception_id:row.id,day:input.day,start:input.start,end:input.end,note:input.note}});
    return {status:201,body:{id:saved.id,exception_id:row.id,version:saved.version}};
   });
  },
  async removeException(context,body) {
   const input=exceptionRemoveInput(body);
   return runCommand(transaction,context,{name:'machines.calendars.remove-exception',parts:{body:input}},async t=>{
    const calendar=await locked(t,input.version);
    const [row]=await write(`DELETE FROM system.calendar_exceptions WHERE id=CAST(:exceptionId AS bigint) AND calendar_id=CAST(:id AS bigint)
     RETURNING id::text AS id,to_char(day,'YYYY-MM-DD') AS day,start_local::text AS start,end_local::text AS end,note`,{exceptionId:input.exceptionId,id:calendar.id},t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    const saved=await bump(t,context,calendar);
    await audit(t,context,{action:'system.work-calendar.exception-removed',entityId:calendar.id,before:{exception_id:row.id,day:row.day,start:hm(row.start),end:hm(row.end),note:row.note}});
    return {status:200,body:{id:saved.id,version:saved.version}};
   });
  },
 });
}
// production modülü için çizelge girdisi (çağıranın transaction'ında): takvim ve bakım.
// Etkin bakım: açık / süren arıza ve süren planlı bakım (tezgâhı durduranlar). Planlar: etkin plan, sıradaki tarih, süren emri var mı ve son 5 tamamlanan emrin ortalama süresi.
export function createScheduleInputs(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return Object.freeze({
  async read(t) {
   requireTransaction(t);
   const calendar=await readCalendar(query,t);
   const active=await query(`SELECT o.machine_id::text AS machine_id,o.kind,o.number FROM system.maintenance_orders o
    WHERE o.status='in_progress' OR (o.kind='breakdown' AND o.status='open') ORDER BY o.id`,{},t);
   const plans=await query(`SELECT p.machine_id::text AS machine_id,p.name,to_char(p.next_due_on,'YYYY-MM-DD') AS next_due_on,p.interval_days,
     EXISTS (SELECT 1 FROM system.maintenance_orders o WHERE o.plan_id=p.id AND o.status='in_progress') AS in_progress,
     (SELECT round(avg(x.duration_minutes))::int FROM (SELECT o.duration_minutes FROM system.maintenance_orders o WHERE o.plan_id=p.id AND o.status IN ('completed','approved')
      ORDER BY o.completed_at DESC LIMIT 5) x) AS duration_minutes
    FROM system.maintenance_plans p JOIN system.machines m ON m.id=p.machine_id WHERE p.active AND m.active ORDER BY p.id`,{},t);
   return {calendar:{shifts:calendar.shifts,exceptions:calendar.exceptions},calendarVersion:calendar.version,maintenance:{active,plans}};
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / çalışma takvimi (Adım 25, K-108). Tablolar system.work_calendars (tek varsayılan "Firma takvimi"), system.calendar_shifts
 * (haftalık aralıklar), system.calendar_exceptions (tatil / özel gün). Her değişiklik takvim sürümünü artırır (iyimser kilit), Idempotency-Key ve audit'lidir.
 * createScheduleInputs: production çizelgesine takvim ve bakım engellerini verir (public index: buildScheduleInputs).
 */
