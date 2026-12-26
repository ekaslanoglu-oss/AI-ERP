// Deneme sınırı anahtarları için HMAC.
import { createHmac } from 'node:crypto';
// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Komut çatısı.
import { runCommand } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,recordId,bodyId } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Parolalarla ortak scrypt özetleme (eşzamanlılık sınırlı).
import { hashSecret,verifySecret } from '../../core/security/kdf.js';
// IP grubu (IPv6 → /64).
import { ipBucket } from '../../core/proxy-signature.js';
// Deneme sınırı (auth modülünün public arayüzü; system.login_attempts).
import { createAttemptGuard } from '../auth/index.js';
import { readSetting } from '../../core/app-settings.js';
// Yeni PIN uzunluğu (K-071; K-044'teki 4–6 hane yerine). Eski 4–5 haneli PIN'ler doğrulanır ama değiştirilmesi istenir.
export const PIN_LENGTH=6;
// Personel başına yanlış deneme sınırı sistem ayarıdır (staff_pin_attempts, varsayılan 5; K-044, K-139); kilit süresi her ardışık kilitte katlanır: 15, 30, en çok 60 dakika (K-071).
export const PIN_LOCK_MINUTES=15, PIN_LOCK_MAX_MINUTES=60;
// Terminal sınırı (K-071): aynı oturumdan 10, aynı IP'den 30 yanlış/süren PIN denemesi (15 dk). Tek tabletten bütün personeli
// kilitleme ve personeller arasında PIN tarama yavaşlar; doğru PIN kendi denemesini düşürür.
export const PIN_TERMINAL_LIMITS=Object.freeze({subjectLimit:10,ipLimit:30});
// Ardışık kilit sayısına göre kilit süresi (dakika).
export const lockMinutes=lockouts=>Math.min(PIN_LOCK_MINUTES*2**Math.max(0,lockouts),PIN_LOCK_MAX_MINUTES);
// Yeni PIN biçimi: tam 6 rakam.
export const validPin=value=>typeof value==='string' && new RegExp(`^[0-9]{${PIN_LENGTH}}$`).test(value);
// Girilen (mevcut) PIN biçimi: eski PIN'ler için 4–6 rakam.
export const enteredPin=value=>typeof value==='string' && /^[0-9]{4,6}$/.test(value);
// Zayıf PIN: tek rakam tekrarı (111111) veya ardışık dizi (123456, 987654).
export function weakPin(value) {
 if(new Set(value).size===1) return true;
 const digits=[...value].map(Number), up=digits.every((d,i)=>i===0||d===digits[i-1]+1), down=digits.every((d,i)=>i===0||d===digits[i-1]-1);
 return up||down;
}
// Girdi: yeni PIN biçimi (format hatası PIN hakkında bilgi vermez).
export function pinValue(value,code='INVALID_PIN') {
 if(!validPin(value)) throw bad(code);
 return value;
}
// PIN özeti: scrypt$N$r$p$tuz$anahtar (parolalarla aynı ayar).
export async function hashPin(pin) {
 if(!validPin(pin)) throw new Error(`PIN ${PIN_LENGTH} rakam olmalı.`);
 return hashSecret(pin);
}
// Sabit süreli doğrulama; özet yoksa sahte özetle aynı maliyet. 16 bayttan uzun girdi işlenmez.
export const verifyPin=(pin,stored)=>verifySecret(pin,stored,16);
// Personel PIN işlemleri: doğrulama (atölye), kendi PIN'ini belirleme, yönetici tarafından geçici PIN ve kilit açma.
// secret: terminal oturumu/IP deneme sınırı anahtarları için (yalnız doğrulamada gerekir).
export function createStaffPins(db,{secret=null}={}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const audit=(transaction,context,entry)=>appendAudit(transaction,{...entry,entityType:'system.staff',actorId:context.actor.id,requestId:context.requestId});
 const attempts=createAttemptGuard(db);
 // Önekli HMAC özeti (oturum kimliği ve IP düz yazılmaz).
 const key=value=>{
  if(typeof secret!=='string' || secret.length<16) throw new TypeError('PIN doğrulaması için gizli anahtar gerekli.');
  return createHmac('sha256',secret).update(value).digest('hex');
 };
 const lockRow=(id,transaction)=>query(`SELECT s.id::text AS id,s.full_name,s.active,s.pin_hash,s.pin_temporary,s.pin_failed_attempts,s.pin_lockouts,
  (s.pin_locked_until IS NOT NULL AND s.pin_locked_until>now()) AS locked,j.name AS job_title_name,j.department,j.starts_machining,j.works_machining,j.works_manual,j.works_lifecycle
  FROM system.staff s JOIN system.job_titles j ON j.id=s.job_title_id WHERE s.id=CAST(:id AS bigint) FOR UPDATE OF s`,{id},transaction).then(rows=>rows[0]??null);
 // Personeli kilitler: süre ardışık kilit sayısına göre katlanır; sayaç sıfırlanır, kilit audit'e yazılır.
 async function lockStaff(t,context,row,limit) {
  const minutes=lockMinutes(row.pin_lockouts);
  await query(`UPDATE system.staff SET pin_failed_attempts=0,pin_lockouts=LEAST(pin_lockouts+1,100),pin_locked_until=now()+make_interval(mins=>:minutes)
   WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.id,minutes},t);
  await audit(t,context,{action:'users.staff.access-locked',entityId:row.id,after:{minutes,attempts:limit,lockout:row.pin_lockouts+1}});
 }
 // PIN doğrulaması. Yavaş scrypt hesabı DB transaction'ı ve satır kilidi DIŞINDA yapılır; deneme hakkı ondan önce ayrılır:
 // 1) terminal oturumu/IP sınırı, 2) kısa transaction'da personel satırı kilitlenir, durum denetlenir ve personel sayacı ÖNCEDEN artırılır
 // (aynı anda gelen istekler doğrulama bitmeden sınırı aşamaz; süreç çökerse ayrılan hak hata sayılır), 3) PIN doğrulanır,
 // 4) kısa transaction'da sonuç yazılır: doğruysa sayaç sıfırlanır, yanlışsa ayrılan hak hata olarak kalır ve hak bittiyse kilitlenir.
 // Sayaçlar çağıranın komutundan bağımsız transaction'larda tutulur; komut geri alınsa da kalır.
 async function verify(context,staffId,pin,{allowTemporary=false}={}) {
  const id=bodyId(staffId,'INVALID_STAFF');
  const subject=key('pin-session:'+context.actor.session_id), address=key('pin-ip:'+ipBucket(context.clientIp));
  if(!await attempts.reserve(subject,address,PIN_TERMINAL_LIMITS)) throw new HttpError(429,'TOO_MANY_ATTEMPTS');
  const limit=await readSetting(db,'staff_pin_attempts');
  const reserved=await db.transaction(async t=>{
   const row=await lockRow(id,t);
   if(!row || !row.active) return {error:[422,'STAFF_NOT_AVAILABLE']};
   if(!row.pin_hash) return {error:[422,'PIN_NOT_SET']};
   if(row.locked) return {error:[423,'PIN_LOCKED']};
   // Hak süren denemelerle dolmuşsa (veya önceki bir süreç sonuç yazamadıysa) kilitlenir.
   if(row.pin_failed_attempts>=limit) {await lockStaff(t,context,row,limit);return {error:[423,'PIN_LOCKED']};}
   await query(`UPDATE system.staff SET pin_failed_attempts=pin_failed_attempts+1 WHERE id=CAST(:id AS bigint) RETURNING id`,{id},t);
   return {hash:row.pin_hash};
  });
  if(reserved.error) throw new HttpError(...reserved.error);
  const valid=await verifyPin(pin,reserved.hash);
  const outcome=await db.transaction(async t=>{
   const row=await lockRow(id,t);
   // Doğrulama sırasında PIN değiştiyse eski doğrulama geçersizdir.
   const correct=valid && row?.pin_hash===reserved.hash;
   // Terminal sayacı: doğru PIN kendi denemesini düşürür, yanlış PIN hata olarak kalır.
   await attempts.record(subject,address,correct?'success':'failure',t);
   if(!row || !row.active) return {error:[422,'STAFF_NOT_AVAILABLE']};
   if(row.locked) return {error:[423,'PIN_LOCKED']};
   if(!correct) {
    if(row.pin_failed_attempts>=limit) {await lockStaff(t,context,row,limit);return {error:[423,'PIN_LOCKED']};}
    return {error:[422,'PIN_INVALID']};
   }
   await query(`UPDATE system.staff SET pin_failed_attempts=0,pin_lockouts=0 WHERE id=CAST(:id AS bigint) RETURNING id`,{id},t);
   // Geçici PIN veya yeni kurala uymayan eski kısa PIN: kişi kendi 6 haneli PIN'ini belirlemeden işlem yapamaz.
   if((row.pin_temporary || pin.length<PIN_LENGTH) && !allowTemporary) return {error:[403,'PIN_CHANGE_REQUIRED']};
   return {staff:{id:row.id,full_name:row.full_name,job_title_name:row.job_title_name,department:row.department,starts_machining:row.starts_machining===true,
    works_machining:row.works_machining===true,works_manual:row.works_manual===true,works_lifecycle:row.works_lifecycle===true}};
  });
  if(outcome.error) throw new HttpError(...outcome.error);
  return outcome.staff;
 }
 return Object.freeze({
  verify,
  // Personel kendi PIN'ini belirler (geçici veya eski kısa PIN sonrası zorunlu). İstek özetine PIN girmez.
  async change(context,body) {
   plainBody(body,['staff_id','pin','new_pin']);
   if(!enteredPin(body.pin)) throw bad('INVALID_PIN');
   const pin=body.pin, next=pinValue(body.new_pin,'INVALID_NEW_PIN');
   if(weakPin(next)) throw new HttpError(422,'WEAK_PIN');
   if(next===pin) throw new HttpError(422,'PIN_UNCHANGED');
   const staff=await verify(context,body.staff_id,pin,{allowTemporary:true});
   const hash=await hashPin(next);
   return runCommand(work=>db.transaction(work),context,{name:'users.staff.change-pin',parts:{id:staff.id}},async t=>{
    await query(`UPDATE system.staff SET pin_hash=:hash,pin_temporary=false,pin_failed_attempts=0,pin_lockouts=0,pin_locked_until=NULL,pin_changed_at=now()
     WHERE id=CAST(:id AS bigint) AND active RETURNING id`,{id:staff.id,hash},t);
    await audit(t,context,{action:'users.staff.access-code-changed',entityId:staff.id,after:{by:'self',temporary:false}});
    return {status:200,body:{item:{id:staff.id,full_name:staff.full_name}}};
   });
  },
  // Yönetici geçici PIN verir (ilk kullanımda değiştirilir); sayaç, kilit ve ardışık kilit sayısı sıfırlanır.
  async set(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['pin']);
   const pin=pinValue(body.pin);
   if(weakPin(pin)) throw new HttpError(422,'WEAK_PIN');
   const hash=await hashPin(pin);
   return runCommand(work=>db.transaction(work),context,{name:'users.staff.set-pin',parts:{id:targetId}},async t=>{
    const row=await lockRow(targetId,t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    if(!row.active) throw new HttpError(422,'STAFF_NOT_AVAILABLE');
    await query(`UPDATE system.staff SET pin_hash=:hash,pin_temporary=true,pin_failed_attempts=0,pin_lockouts=0,pin_locked_until=NULL,pin_changed_at=now()
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,hash},t);
    await audit(t,context,{action:'users.staff.access-code-set',entityId:targetId,after:{temporary:true,replaced:Boolean(row.pin_hash)}});
    return {status:200,body:{item:{id:targetId,has_pin:true,pin_temporary:true,pin_locked:false}}};
   });
  },
  // Yönetici kilidi açar (hatalı deneme sayacı ve ardışık kilit sayısı sıfırlanır).
  async unlock(context,id,body) {
   const targetId=recordId(id);
   plainBody(body??{},[]);
   return runCommand(work=>db.transaction(work),context,{name:'users.staff.unlock-pin',parts:{id:targetId}},async t=>{
    const row=await lockRow(targetId,t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    await query(`UPDATE system.staff SET pin_failed_attempts=0,pin_lockouts=0,pin_locked_until=NULL WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId},t);
    if(row.locked || row.pin_failed_attempts) await audit(t,context,{action:'users.staff.access-unlocked',entityId:targetId,after:{was_locked:row.locked===true}});
    return {status:200,body:{item:{id:targetId,pin_locked:false}}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / personel atölye PIN'i (Adım 11, K-044; K-071 ile sıkılaştırıldı).
 * Atölye tableti ortak hesapla açık kalır; işlemi yapan kişi personel seçimi + PIN ile tanınır. Yeni PIN tam 6 rakamdır; eski 4–5
 * haneli PIN doğru girilince PIN_CHANGE_REQUIRED döner ve kişi yeni PIN belirler. PIN parolalarla aynı scrypt ayarıyla tuzlu özetlenir
 * (src/core/security/kdf.js); düz PIN hiçbir yerde (DB, log, audit, idempotency özeti) saklanmaz. Zayıf PIN (111111, 123456) reddedilir.
 * Sınırlar: personel başına 5 yanlış denemede kilit (15 → 30 → 60 dk, doğru PIN veya yönetici kilidi açınca sıfırlanır); ayrıca terminal
 * oturumu (10) ve IP (30) başına 15 dakikalık deneme sınırı (system.login_attempts, HMAC'li önekli anahtarlar). scrypt hesabı DB
 * bağlantısı ve satır kilidi tutulmadan yapılır; personel hakkı doğrulamadan önce ayrıldığı için eşzamanlı istekler sınırı aşamaz.
 * Yöneticinin verdiği PIN geçicidir; personel ilk kullanımda kendi PIN'ini belirlemeden işlem yapamaz (PIN_CHANGE_REQUIRED).
 * Audit kayıtlarında "pin" kelimesi geçen anahtarlar maskelendiği için eylem adları "access-code" ile yazılır.
 */
