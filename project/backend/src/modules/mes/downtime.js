// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı: Idempotency-Key + tek transaction (iş + audit + idempotency), kayıt / sürüm denetimleri.
import { runCommand,found,sameVersion,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,bodyId,recordId,onlyQuery,paging,versionValue,requiredText } from '../../core/validation.js';
// Etkin transaction denetimi (çağıranın transaction'ında çalışan işlemler için).
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// ISO zaman biçimi.
import { iso } from '../../core/format.js';

// --- Girdi kuralları ---
// Açıklama: boşsa null; doluysa en çok 1000 karakter (çok satırlı).
export function noteValue(value,code='INVALID_NOTE') {
 if(value===undefined || value===null || (typeof value==='string' && !value.trim())) return null;
 return requiredText(value,1000,code,{multiline:true});
}
// Zaman: saat dilimli ISO 8601 (ör. 2026-12-22T08:30:00+03:00 veya ...Z). Saat dilimsiz değer reddedilir (tarayıcı ile sunucu farklı dilimde olabilir).
const INSTANT=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
export function instantValue(value,code) {
 if(typeof value!=='string' || !INSTANT.test(value.trim())) throw bad(code);
 const date=new Date(value.trim());
 if(Number.isNaN(date.getTime())) throw bad(code);
 return date.toISOString();
}
const optionalInstant=(value,code)=>value===undefined||value===null||value===''?null:instantValue(value,code);
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const dayValue=(value,code)=>{
 if(value===undefined) return null;
 if(!DAY.test(value) || Number.isNaN(new Date(value+'T00:00:00Z').getTime())) throw bad(code);
 return value;
};
// Ofisten geçmişe kayıt (unutulmuş duruş): tezgâh, neden, başlangıç ve bitiş zorunlu.
export function recordInput(body) {
 plainBody(body,['machine_id','reason_id','started_at','ended_at','note']);
 return {machineId:bodyId(body.machine_id,'INVALID_MACHINE'),reasonId:bodyId(body.reason_id,'INVALID_REASON'),
  startedAt:instantValue(body.started_at,'INVALID_STARTED_AT'),endedAt:instantValue(body.ended_at,'INVALID_ENDED_AT'),note:noteValue(body.note)};
}
// Ofis düzeltmesi: tam belge (neden, başlangıç, bitiş, açıklama) + sürüm + düzeltme gerekçesi.
// Bitiş boş: duruş açık kalır (yalnız açık duruşta); dolu: açık duruş ofisten kapatılır.
export function correctInput(body) {
 plainBody(body,['version','reason_id','started_at','ended_at','note','correction_reason']);
 return {version:versionValue(body.version),reasonId:bodyId(body.reason_id,'INVALID_REASON'),startedAt:instantValue(body.started_at,'INVALID_STARTED_AT'),
  endedAt:optionalInstant(body.ended_at,'INVALID_ENDED_AT'),note:noteValue(body.note),
  correctionReason:requiredText(body.correction_reason,500,'INVALID_CORRECTION_REASON')};
}
// Liste süzgeci: tezgâh, neden, tarih aralığı (İstanbul günü; aralıkla kesişen duruşlar), yalnız açıklar.
export function listQuery(query={}) {
 onlyQuery(query,['machine_id','reason_id','from','to','open','limit','offset']);
 if(query.open!==undefined && !['true','false'].includes(query.open)) throw bad('INVALID_FILTER');
 const from=dayValue(query.from,'INVALID_FILTER'), to=dayValue(query.to,'INVALID_FILTER');
 if(from && to && from>to) throw bad('INVALID_FILTER');
 return {machineId:query.machine_id===undefined?null:bodyId(query.machine_id,'INVALID_FILTER'),reasonId:query.reason_id===undefined?null:bodyId(query.reason_id,'INVALID_FILTER'),
  from,to,open:query.open===undefined?null:query.open==='true',...paging(query)};
}

// --- Okuma ---
const COLUMNS=`d.id::text AS id,d.machine_id::text AS machine_id,m.code AS machine_code,m.name AS machine_name,d.reason_id::text AS reason_id,r.code AS reason_code,
 r.name AS reason_name,r.category,r.system_role,d.source,d.note,d.started_at,d.started_by_staff_id::text AS started_by_staff_id,ss.full_name AS started_by_name,
 d.ended_at,d.ended_by_staff_id::text AS ended_by_staff_id,es.full_name AS ended_by_name,d.end_source,d.maintenance_order_id::text AS maintenance_order_id,
 mo.number AS maintenance_order_number,mo.kind AS maintenance_kind,d.version,
 floor(extract(epoch FROM (COALESCE(d.ended_at,now())-d.started_at))/60)::int AS minutes`;
const FROM=`mes.downtime_logs d JOIN system.machines m ON m.id=d.machine_id JOIN system.downtime_reasons r ON r.id=d.reason_id
 LEFT JOIN system.staff ss ON ss.id=d.started_by_staff_id LEFT JOIN system.staff es ON es.id=d.ended_by_staff_id
 LEFT JOIN system.maintenance_orders mo ON mo.id=d.maintenance_order_id`;
// İstemciye giden biçim: kimlikler metin, zamanlar ISO, süre dakika (açık duruşta şimdiye kadar).
export const presentDowntime=row=>({id:row.id,machine:{id:row.machine_id,code:row.machine_code,name:row.machine_name??null},
 reason:{id:row.reason_id,code:row.reason_code,name:row.reason_name,category:row.category,system_role:row.system_role??null},
 source:row.source,note:row.note??null,started_at:iso(row.started_at),started_by:row.started_by_name??null,
 ended_at:iso(row.ended_at),ended_by:row.ended_by_name??null,end_source:row.end_source??null,open:row.ended_at===null,minutes:row.minutes,
 maintenance_order:row.maintenance_order_id?{id:row.maintenance_order_id,number:row.maintenance_order_number,kind:row.maintenance_kind}:null,version:row.version});
// Audit özeti (kimlik yerine okunur kod).
const auditView=row=>({machine:row.machine_code,reason:row.reason_code,started_at:iso(row.started_at),ended_at:iso(row.ended_at),note:row.note??null,
 source:row.source,end_source:row.end_source??null,maintenance_order:row.maintenance_order_number??null});
// Şimdiki an milisaniyeye yuvarlanır: JavaScript Date mikrosaniye taşımaz; ofis düzeltmesinde gidip gelen değer aynı kalmalı.
// Başlangıç, tezgâhın son kapanmış duruşunun bitişinden önce olamaz (ardışık duruşlar aynı anda birleşir, üst üste binmez);
// bitiş, başlangıçtan en az 1 ms sonradır (aynı milisaniyede açılıp kapanan duruş).
const NOW_MS="date_trunc('milliseconds',statement_timestamp())";
const START_NOW=`GREATEST(${NOW_MS},COALESCE((SELECT max(x.ended_at) FROM mes.downtime_logs x WHERE x.machine_id=CAST(:machineId AS bigint)),'-infinity'::timestamptz))`;
const END_NOW=`GREATEST(${NOW_MS},started_at+interval '1 millisecond')`;
// Dışlama kısıtı ihlali (aynı tezgâhta üst üste binen aralık; eşzamanlı yarışta servis denetimini geçen yazma).
const exclusionViolation=error=>(error?.original?.code??error?.parent?.code)==='23P01';

// Tezgâh duruş işlemleri. Hepsi çağıranın transaction'ında çalışır; çağıran tezgâhı uygun kipte kilitlemiş olmalıdır:
// - Duruş açma / kapatma / bakım geçişi: tezgâh FOR UPDATE (bakım modülü kendi kilidiyle, atölye duruş komutu lockMachine ile).
// - İş başlatma / yeni ayarda açık duruşun kapatılması: atölye tezgâhı FOR SHARE tutar (bakım kilidi denetimi); yalnız açık satır güncellenir.
// Kilit sırası her yolda aynı: (iş emri) → tezgâh → duruş satırı. Duruş işlemleri iş emri kilitlemez.
export function createDowntimeOperations(db) {
 const query=(sql,replacements,transaction)=>{requireTransaction(transaction);return db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});};
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'mes.downtime_logs',...entry,actorId:context.actor.id,requestId:context.requestId});
 const one=async(t,where,values)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE ${where} LIMIT 1`,values,t))[0]??null;
 // Tezgâh satırı kilidi (bakım modülüyle aynı satır ve kip): duruş açma / kapama ve bakım geçişleri sıraya girer.
 async function lockMachine(t,machineId) {
  const [machine]=await query(`SELECT id::text AS id,code,kind,active FROM system.machines WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:machineId},t);
  return machine??null;
 }
 const openOn=(t,machineId)=>one(t,'d.machine_id=CAST(:id AS bigint) AND d.ended_at IS NULL',{id:machineId});
 const byId=(t,id)=>one(t,'d.id=CAST(:id AS bigint)',{id});
 async function reason(t,id) {
  const [row]=await query(`SELECT id::text AS id,code,name,category,note_required,system_role,active FROM system.downtime_reasons WHERE id=CAST(:id AS bigint)`,{id},t);
  return row??null;
 }
 // Sistem nedeni (ARIZA: breakdown, BAKIM: maintenance). Migration ekler, silinmez; yoksa kurulum bozuktur (fail-closed).
 async function systemReason(t,role) {
  const [row]=await query(`SELECT id::text AS id,code,name,category,note_required,system_role,active FROM system.downtime_reasons WHERE system_role=:role`,{role},t);
  if(!row) throw new HttpError(409,'DOWNTIME_REASON_MISSING');
  return row;
 }
 // Seçilebilir neden: var, etkin; açıklama zorunluysa açıklama verilmiş.
 async function usableReason(t,id,note,{allowInactiveId=null}={}) {
  const row=await reason(t,id);
  if(!row || (!row.active && row.id!==allowInactiveId)) throw new HttpError(422,'INVALID_REASON');
  if(row.note_required && !note) throw new HttpError(422,'DOWNTIME_NOTE_REQUIRED');
  return row;
 }
 // Yeni açık duruş (başlangıç = şimdi). Tezgâhta açık duruş varsa 409 (tekil indeks de eşzamanlı yarışı yakalar).
 // afterId: devir (bakım emri tezgâhı durdurdu / serbest bıraktı). Yeni duruş, aynı transaction'da az önce kapanan duruşun bitiş anında başlar.
 // Her SQL deyiminin statement_timestamp'ı ayrıdır (Neon gidiş-dönüşü ~1 sn): "şimdi" ile başlatmak iki kayıt arasında boşluk bırakırdı.
 async function insertOpen(t,context,{machineId,reasonRow,source,note,staffId=null,staffName=null,maintenanceOrderId=null,afterId=null}) {
  if(await openOn(t,machineId)) throw new HttpError(409,'DOWNTIME_ALREADY_OPEN');
  const [row]=await query(`INSERT INTO mes.downtime_logs(created_by,updated_by,machine_id,reason_id,source,note,started_at,started_by_staff_id,maintenance_order_id)
   VALUES(:actorId,:actorId,CAST(:machineId AS bigint),CAST(:reasonId AS bigint),:source,:note,
    ${afterId?'(SELECT x.ended_at FROM mes.downtime_logs x WHERE x.id=CAST(:afterId AS bigint))':START_NOW},CAST(:staffId AS bigint),CAST(:orderId AS bigint))
   RETURNING id::text AS id,version`,{actorId:context.actor.id,machineId,reasonId:reasonRow.id,source,note,staffId,orderId:maintenanceOrderId,afterId},t);
  const current=await byId(t,row.id);
  await audit(t,context,{action:'mes.downtime.started',entityId:row.id,after:{...auditView(current),staff_id:staffId,staff_name:staffName}});
  return {id:row.id,version:row.version};
 }
 // Açık duruşu şimdi kapatır. Satır başka bir işlemle kapanmışsa (eşzamanlı yarış) null döner: çağıran "zaten kapalı" sayar.
 async function closeOpen(t,context,open,{endSource,staffId=null,staffName=null}) {
  const [row]=await query(`UPDATE mes.downtime_logs SET ended_at=${END_NOW},end_source=:endSource,ended_by_staff_id=CAST(:staffId AS bigint),version=version+1,
   updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND ended_at IS NULL RETURNING id::text AS id,version`,
   {endSource,staffId,actorId:context.actor.id,id:open.id},t);
  if(!row) return null;
  const current=await byId(t,row.id);
  await audit(t,context,{action:'mes.downtime.ended',entityId:row.id,before:{ended_at:null},
   after:{...auditView(current),minutes:current.minutes,staff_id:staffId,staff_name:staffName}});
  return {id:row.id,version:row.version,minutes:current.minutes};
 }
 async function maintenanceStarted(t,context,{machineId,order,reasonId=null,staff=null,afterId=null}) {
  const open=await openOn(t,machineId);
  if(open && open.maintenance_order_id===order.id) return {id:open.id,version:open.version};
  // Açık duruş kapanır; bakım duruşu onun bitişinde başlar. Satır eşzamanlı kapandıysa (null) başlangıç "şimdi"dir.
  const closed=open?await closeOpen(t,context,open,{endSource:'maintenance'}):null;
  // Arızada bildirimdeki neden (K-117) seçilmişse o, yoksa sistem nedeni; planlı bakımda BAKIM.
  const chosen=reasonId?await reason(t,reasonId):null;
  const reasonRow=chosen??await systemReason(t,order.kind==='breakdown'?'breakdown':'maintenance');
  return insertOpen(t,context,{machineId,reasonRow,source:'maintenance',note:null,staffId:staff?.id??null,staffName:staff?.full_name??null,maintenanceOrderId:order.id,afterId:closed?.id??afterId});
 }
 return Object.freeze({
  lockMachine,
  openOn,
  // Açık duruşlar (pano ve tablet): tezgâh kimliği → sunum.
  async openByMachine(t) {
   const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE d.ended_at IS NULL`,{},t);
   return new Map(rows.map(row=>[row.machine_id,presentDowntime(row)]));
  },
  // Etkin nedenler (tablet ve ofis seçim listesi). Sistem rolü olanlar da listelenir (ARIZA tabletten arıza emri açar).
  activeReasons:t=>query(`SELECT id::text AS id,code,name,category,note_required,system_role FROM system.downtime_reasons WHERE active
   ORDER BY array_position(ARRAY['unplanned','planned'],category),system_role IS NULL,code`,{},t),
  usableReason,
  // Tezgâhta açık duruş var mı (tezgâhı pasife alma denetimi).
  hasOpen:async(t,machineId)=>Boolean(await openOn(t,machineId)),
  // Atölyeden duruş başlatma (çağıran tezgâhı lockMachine ile kilitledi, PIN'i doğruladı). Sistem nedenleri buradan açılmaz:
  // ARIZA arıza emriyle (bakım modülü), BAKIM planlı bakım başlayınca açılır.
  async startFromShopFloor(t,context,{machineId,reasonRow,note,staff}) {
   if(reasonRow.system_role) throw new HttpError(422,'SYSTEM_REASON_FROM_MAINTENANCE');
   return insertOpen(t,context,{machineId,reasonRow,source:'shop_floor',note,staffId:staff.id,staffName:staff.full_name});
  },
  // Atölyeden duruş bitirme. Bakım emrine bağlı duruş emirle kapanır (tamamlama / iptal), tabletten kapanmaz.
  async endFromShopFloor(t,context,{machineId,staff}) {
   const open=await openOn(t,machineId);
   if(!open) throw new HttpError(409,'NO_OPEN_DOWNTIME');
   if(open.maintenance_order_id) throw new HttpError(409,'DOWNTIME_LINKED_TO_MAINTENANCE');
   const result=await closeOpen(t,context,open,{endSource:'shop_floor',staffId:staff.id,staffName:staff.full_name});
   if(!result) throw new HttpError(409,'NO_OPEN_DOWNTIME');
   return result;
  },
  // İş başlatma / yeni ayar (atölye, tezgâh FOR SHARE altında): tezgâhta açık duruş varsa onaysız 409 MACHINE_DOWNTIME_OPEN;
  // onaylıysa duruş aynı transaction'da kapanır. Bakıma bağlı duruş bu yoldan kapanmaz (bakım kilidi zaten başlatmayı durdurur).
  async closeForWork(t,context,{machineId,confirm,staff}) {
   const open=await openOn(t,machineId);
   if(!open) return null;
   if(open.maintenance_order_id) throw new HttpError(409,'MACHINE_UNDER_MAINTENANCE');
   if(!confirm) throw new HttpError(409,'MACHINE_DOWNTIME_OPEN');
   // Eşzamanlı başka bir başlatma aynı duruşu kapattıysa sonuç null: duruş zaten kapalı, iş devam eder.
   return closeOpen(t,context,open,{endSource:'operation_start',staffId:staff.id,staffName:staff.full_name});
  },
  // Bakım emri tezgâhı durdurdu (arıza bildirimi veya planlı bakımın başlaması; bakım modülü tezgâhı FOR UPDATE kilitledi).
  // Açık başka bir duruş varsa şimdi kapanır, bakım duruşu hemen arkasından başlar: zaman çizgisinde boşluk ve üst üste binme olmaz.
  maintenanceStarted,
  // Bakım emri tezgâhı serbest bıraktı (tamamlandı / iptal). Bağlı duruş kapanır; tezgâhı durduran başka emir kaldıysa (ör. arıza sürerken
  // planlı bakım tamamlandı) onun duruşu hemen açılır.
  async maintenanceEnded(t,context,{machineId,orderId,next=null}) {
   const open=await openOn(t,machineId);
   const closed=open && open.maintenance_order_id===orderId?await closeOpen(t,context,open,{endSource:'maintenance'}):null;
   if(next && !(await openOn(t,machineId))) await maintenanceStarted(t,context,{machineId,order:next,reasonId:next.downtime_reason_id??null,afterId:closed?.id??null});
  },
 });
}

// Ofis ekranı (Üretim → Duruşlar): liste, ayrıntı, geçmişe kayıt, düzeltme. Her komut kendi transaction'ında, Idempotency-Key ve audit'li.
export function createDowntimeOffice(db,operations) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const transaction=work=>db.transaction(work);
 const audit=(t,context,entry)=>appendAudit(t,{entityType:'mes.downtime_logs',...entry,actorId:context.actor.id,requestId:context.requestId});
 const conflicts={downtime_logs_open_unique:'DOWNTIME_ALREADY_OPEN'};
 // Tarih aralığı (İstanbul günleri): [from 00:00, to+1 00:00).
 const period=filter=>({from:filter.from?`(CAST(:from AS date))::timestamp AT TIME ZONE 'Europe/Istanbul'`:null,
  to:filter.to?`(CAST(:to AS date)+1)::timestamp AT TIME ZONE 'Europe/Istanbul'`:null});
 // Aynı tezgâhta [start, end) ile kesişen başka duruş var mı (kendisi hariç).
 async function overlaps(t,{machineId,startedAt,endedAt,exceptId=null}) {
  const [row]=await query(`SELECT 1 AS hit FROM mes.downtime_logs WHERE machine_id=CAST(:machineId AS bigint) AND (CAST(:exceptId AS bigint) IS NULL OR id<>CAST(:exceptId AS bigint))
   AND tstzrange(started_at,ended_at,'[)') && tstzrange(CAST(:startedAt AS timestamptz),CAST(:endedAt AS timestamptz),'[)') LIMIT 1`,
   {machineId,startedAt,endedAt,exceptId},t);
  return Boolean(row);
 }
 const now=async t=>(await query('SELECT now() AS now',{},t))[0].now.toISOString();
 // Zaman kuralı: başlangıç < bitiş, ikisi de şimdiden sonra olamaz.
 // Ofis zamanları gelecekte olamaz. Tarayıcı saati sunucudan biraz ileri olabilir (ör. "şimdi" ile kapatma):
 // en çok CLOCK_SKEW_MS ilerideki zaman sunucunun şimdisine çekilir, daha ilerisi reddedilir. Düzeltilmiş aralık döner.
 const CLOCK_SKEW_MS=2*60*1000;
 function checkPeriod(startedAt,endedAt,current) {
  const limit=Date.parse(current)+CLOCK_SKEW_MS;
  const clamp=value=>{if(value===null) return null;if(Date.parse(value)>limit) throw new HttpError(422,'DOWNTIME_IN_FUTURE');return value>current?current:value;};
  const period={startedAt:clamp(startedAt),endedAt:clamp(endedAt)};
  if(period.endedAt!==null && period.endedAt<=period.startedAt) throw new HttpError(422,'INVALID_PERIOD');
  return period;
 }
 async function write(work) {
  try { return await work(); }
  catch(error) { if(exclusionViolation(error)) throw new HttpError(409,'DOWNTIME_OVERLAP'); throw error; }
 }
 const detailRow=(t,id)=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE d.id=CAST(:id AS bigint)`,{id},t).then(rows=>rows[0]??null);
 return Object.freeze({
  async list(rawQuery) {
   const filter=listQuery(rawQuery), where=[], values={limit:filter.limit,offset:filter.offset,from:filter.from,to:filter.to};
   if(filter.machineId){where.push('d.machine_id=CAST(:machineId AS bigint)');values.machineId=filter.machineId;}
   if(filter.reasonId){where.push('d.reason_id=CAST(:reasonId AS bigint)');values.reasonId=filter.reasonId;}
   if(filter.open!==null) where.push(filter.open?'d.ended_at IS NULL':'d.ended_at IS NOT NULL');
   const span=period(filter);
   if(span.from) where.push(`COALESCE(d.ended_at,now())>${span.from}`);
   if(span.to) where.push(`d.started_at<${span.to}`);
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Toplam süre aralıkla kırpılır (ör. dünden süren duruşun yalnız bugüne düşen kısmı); neden bazında dağılım.
   const clipped=`extract(epoch FROM (LEAST(COALESCE(d.ended_at,now()),${span.to??'now()'})-GREATEST(d.started_at,${span.from??'d.started_at'})))`;
   return transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY d.ended_at IS NULL DESC,d.started_at DESC,d.id DESC LIMIT :limit OFFSET :offset`,values,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,values,t);
    const byReason=await query(`SELECT r.id::text AS id,r.code,r.name,r.category,count(*)::int AS count,floor(GREATEST(sum(${clipped}),0)/60)::int AS minutes
     FROM ${FROM} ${sql} GROUP BY r.id,r.code,r.name,r.category ORDER BY minutes DESC,r.code`,values,t);
    return {items:rows.map(presentDowntime),total,limit:filter.limit,offset:filter.offset,
     summary:{minutes:byReason.reduce((sum,row)=>sum+row.minutes,0),by_reason:byReason}};
   });
  },
  async detail(id) {
   const value=recordId(id);
   return {item:presentDowntime(found(await transaction(t=>detailRow(t,value))))};
  },
  // Seçim listeleri: etkin tezgâhlar ve nedenler.
  async options() {
   return transaction(async t=>({machines:await query(`SELECT id::text AS id,code,name FROM system.machines WHERE active AND kind='machine' ORDER BY code`,{},t),
    reasons:await operations.activeReasons(t)}));
  },
  // Geçmişe kayıt: kapanmış duruş; tezgâh kilidi altında çakışma denetimi.
  async record(context,body) {
   const input=recordInput(body);
   return runCommand(transaction,context,{name:'mes.downtime.record',parts:{body:input},conflicts},async t=>write(async()=>{
    const machine=await operations.lockMachine(t,input.machineId);
    if(!machine || !machine.active || machine.kind!=='machine') throw new HttpError(422,'INVALID_MACHINE');
    const reasonRow=await operations.usableReason(t,input.reasonId,input.note);
    if(reasonRow.system_role) throw new HttpError(422,'SYSTEM_REASON_FROM_MAINTENANCE');
    const period=checkPeriod(input.startedAt,input.endedAt,await now(t));
    if(await overlaps(t,{machineId:input.machineId,...period})) throw new HttpError(409,'DOWNTIME_OVERLAP');
    const [row]=await query(`INSERT INTO mes.downtime_logs(created_by,updated_by,machine_id,reason_id,source,note,started_at,ended_at,end_source)
     VALUES(:actorId,:actorId,CAST(:machineId AS bigint),CAST(:reasonId AS bigint),'office',:note,CAST(:startedAt AS timestamptz),CAST(:endedAt AS timestamptz),'office')
     RETURNING id::text AS id,version`,{actorId:context.actor.id,...input,...period},t);
    const current=await detailRow(t,row.id);
    await audit(t,context,{action:'mes.downtime.recorded',entityId:row.id,after:{...auditView(current),minutes:current.minutes}});
    return {status:201,body:{id:row.id,version:row.version}};
   }));
  },
  // Düzeltme: neden, zamanlar, açıklama (gerekçeli, sürüm kilitli). Bakım emrine bağlı duruşun yalnız açıklaması değişir (zaman ve neden emirden gelir).
  async correct(context,id,body) {
   const targetId=recordId(id), input=correctInput(body);
   return runCommand(transaction,context,{name:'mes.downtime.correct',parts:{id:targetId,body:input},conflicts},async t=>write(async()=>{
    const [head]=await query('SELECT machine_id::text AS machine_id FROM mes.downtime_logs WHERE id=CAST(:id AS bigint)',{id:targetId},t);
    if(!head) throw new HttpError(404,'NOT_FOUND');
    // Kilit sırası: tezgâh → duruş satırı.
    await operations.lockMachine(t,head.machine_id);
    await query('SELECT id FROM mes.downtime_logs WHERE id=CAST(:id AS bigint) FOR UPDATE',{id:targetId},t);
    const current=found(await detailRow(t,targetId)); sameVersion(current,input.version);
    const open=current.ended_at===null, startedAt=iso(current.started_at), endedAt=iso(current.ended_at);
    if(current.maintenance_order_id && (input.reasonId!==current.reason_id || input.startedAt!==startedAt || input.endedAt!==endedAt))
     throw new HttpError(409,'DOWNTIME_LINKED_TO_MAINTENANCE');
    if(!open && input.endedAt===null) throw new HttpError(422,'DOWNTIME_CANNOT_REOPEN');
    const reasonRow=await operations.usableReason(t,input.reasonId,input.note,{allowInactiveId:current.reason_id});
    if(reasonRow.system_role && reasonRow.id!==current.reason_id) throw new HttpError(422,'SYSTEM_REASON_FROM_MAINTENANCE');
    const period=checkPeriod(input.startedAt,input.endedAt,await now(t));
    if(await overlaps(t,{machineId:head.machine_id,...period,exceptId:targetId})) throw new HttpError(409,'DOWNTIME_OVERLAP');
    // Açık duruşa bitiş verilirse ofisten kapanmış olur.
    const closing=open && period.endedAt!==null;
    const [row]=await query(`UPDATE mes.downtime_logs SET reason_id=CAST(:reasonId AS bigint),started_at=CAST(:startedAt AS timestamptz),ended_at=CAST(:endedAt AS timestamptz),
     note=:note,end_source=CASE WHEN :closing THEN 'office' ELSE end_source END,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,
     {reasonId:input.reasonId,startedAt:period.startedAt,endedAt:period.endedAt,note:input.note,closing,actorId:context.actor.id,id:targetId,version:input.version},t);
    updated(row);
    const after=await detailRow(t,targetId);
    await audit(t,context,{action:'mes.downtime.corrected',entityId:targetId,reason:input.correctionReason,before:auditView(current),after:{...auditView(after),minutes:after.minutes}});
    return {status:200,body:{id:row.id,version:row.version}};
   }));
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / tezgâh duruş kaydı (Adım 40, K-126; MES'in ilk parçası). Tablo mes.downtime_logs, nedenler system.downtime_reasons (K-117).
 * Duruş tezgâha yazılır, işleme değil: bir tezgâhta aynı anda birden fazla açık işlem olabilir; OEE işlemi ayar zamanlarıyla eşler.
 * Açanlar: atölye tableti (production modülü, PIN'li personel), bakım emri (machines modülü: arıza bildirimi, planlı bakım başlangıcı), ofis (geçmişe kayıt).
 * Kapatanlar: tablet, ofis düzeltmesi, bakım emrinin tamamlanması / iptali, tezgâhta onaylı iş başlatma / yeni ayar.
 * Tutarlılık: tezgâh başına tek açık duruş (tekil indeks), aralıklar üst üste binmez (EXCLUDE gist).
 * Kilit sırası: (iş emri) → tezgâh → duruş satırı; duruş işlemleri iş emri kilitlemez, bu yüzden atölye komutlarıyla kilitlenme (deadlock) olmaz.
 * Bağımlılık yönü: production → machines → mes; mes başka modülü içe aktarmaz.
 */
