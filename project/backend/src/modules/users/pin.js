// Rastgele tuz, scrypt anahtar türetme ve sabit süreli karşılaştırma.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
// Geri çağrılı fonksiyonu Promise'e çevirir.
import { promisify } from 'node:util';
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
const derive=promisify(scrypt);
// Parolalarla aynı scrypt ayarları (auth/password.js).
const options={N:32768,r:8,p:3,maxmem:64*1024*1024};
const FORMAT=/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/;
const dummy='scrypt$32768$8$3$'+'0'.repeat(32)+'$'+'0'.repeat(128);
// 5 yanlış denemede 15 dakika kilit (K-044).
export const PIN_MAX_ATTEMPTS=5, PIN_LOCK_MINUTES=15;
// PIN biçimi: 4–6 rakam.
export const validPin=value=>typeof value==='string' && /^[0-9]{4,6}$/.test(value);
// Zayıf PIN: tek rakam tekrarı (1111) veya ardışık dizi (1234, 9876).
export function weakPin(value) {
 if(new Set(value).size===1) return true;
 const digits=[...value].map(Number), up=digits.every((d,i)=>i===0||d===digits[i-1]+1), down=digits.every((d,i)=>i===0||d===digits[i-1]-1);
 return up||down;
}
// Girdi: PIN biçimi (format hatası PIN hakkında bilgi vermez).
export function pinValue(value,code='INVALID_PIN') {
 if(!validPin(value)) throw bad(code);
 return value;
}
// PIN özeti: scrypt$N$r$p$tuz$anahtar.
export async function hashPin(pin) {
 if(!validPin(pin)) throw new Error('PIN 4–6 rakam olmalı.');
 const salt=randomBytes(16).toString('hex'), key=await derive(pin,salt,64,options);
 return `scrypt$32768$8$3$${salt}$${key.toString('hex')}`;
}
// Sabit süreli doğrulama; özet yoksa sahte özetle aynı maliyet.
export async function verifyPin(pin,stored) {
 const usable=typeof stored==='string' && FORMAT.test(stored), parts=(usable?stored:dummy).split('$');
 const input=typeof pin==='string' && pin.length<=16?pin:'';
 const actual=await derive(input,parts[4],64,options);
 return usable && timingSafeEqual(actual,Buffer.from(parts[5],'hex'));
}
// Personel PIN işlemleri: doğrulama (atölye), kendi PIN'ini belirleme, yönetici tarafından geçici PIN ve kilit açma.
export function createStaffPins(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const audit=(transaction,context,entry)=>appendAudit(transaction,{...entry,entityType:'system.staff',actorId:context.actor.id,requestId:context.requestId});
 const lockRow=(id,transaction)=>query(`SELECT s.id::text AS id,s.full_name,s.active,s.pin_hash,s.pin_temporary,s.pin_failed_attempts,
  (s.pin_locked_until IS NOT NULL AND s.pin_locked_until>now()) AS locked,j.name AS job_title_name,j.department,j.starts_machining,j.works_machining,j.works_manual,j.works_lifecycle
  FROM system.staff s JOIN system.job_titles j ON j.id=s.job_title_id WHERE s.id=CAST(:id AS bigint) FOR UPDATE OF s`,{id},transaction).then(rows=>rows[0]??null);
 // PIN doğrulaması kendi transaction'ında: hatalı deneme sayacı, çağıran komut geri alınsa da kalır.
 async function verify(context,staffId,pin,{allowTemporary=false}={}) {
  const id=bodyId(staffId,'INVALID_STAFF');
  const outcome=await db.transaction(async t=>{
   const row=await lockRow(id,t);
   if(!row || !row.active) return {error:[422,'STAFF_NOT_AVAILABLE']};
   if(!row.pin_hash) return {error:[422,'PIN_NOT_SET']};
   if(row.locked) return {error:[423,'PIN_LOCKED']};
   if(!await verifyPin(pin,row.pin_hash)) {
    const attempts=row.pin_failed_attempts+1, lock=attempts>=PIN_MAX_ATTEMPTS;
    await query(`UPDATE system.staff SET pin_failed_attempts=:attempts,pin_locked_until=${lock?`now()+interval '${PIN_LOCK_MINUTES} minutes'`:'pin_locked_until'}
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id,attempts:lock?0:attempts},t);
    if(lock) await audit(t,context,{action:'users.staff.access-locked',entityId:id,after:{minutes:PIN_LOCK_MINUTES,attempts:PIN_MAX_ATTEMPTS}});
    return {error:lock?[423,'PIN_LOCKED']:[422,'PIN_INVALID']};
   }
   if(row.pin_failed_attempts) await query(`UPDATE system.staff SET pin_failed_attempts=0 WHERE id=CAST(:id AS bigint) RETURNING id`,{id},t);
   if(row.pin_temporary && !allowTemporary) return {error:[403,'PIN_CHANGE_REQUIRED']};
   return {staff:{id:row.id,full_name:row.full_name,job_title_name:row.job_title_name,department:row.department,starts_machining:row.starts_machining===true,
    works_machining:row.works_machining===true,works_manual:row.works_manual===true,works_lifecycle:row.works_lifecycle===true}};
  });
  if(outcome.error) throw new HttpError(...outcome.error);
  return outcome.staff;
 }
 return Object.freeze({
  verify,
  // Personel kendi PIN'ini belirler (geçici PIN sonrası zorunlu). İstek özetine PIN girmez.
  async change(context,body) {
   plainBody(body,['staff_id','pin','new_pin']);
   const pin=pinValue(body.pin), next=pinValue(body.new_pin,'INVALID_NEW_PIN');
   if(weakPin(next)) throw new HttpError(422,'WEAK_PIN');
   if(next===pin) throw new HttpError(422,'PIN_UNCHANGED');
   const staff=await verify(context,body.staff_id,pin,{allowTemporary:true});
   const hash=await hashPin(next);
   return runCommand(work=>db.transaction(work),context,{name:'users.staff.change-pin',parts:{id:staff.id}},async t=>{
    await query(`UPDATE system.staff SET pin_hash=:hash,pin_temporary=false,pin_failed_attempts=0,pin_locked_until=NULL,pin_changed_at=now()
     WHERE id=CAST(:id AS bigint) AND active RETURNING id`,{id:staff.id,hash},t);
    await audit(t,context,{action:'users.staff.access-code-changed',entityId:staff.id,after:{by:'self',temporary:false}});
    return {status:200,body:{item:{id:staff.id,full_name:staff.full_name}}};
   });
  },
  // Yönetici geçici PIN verir (ilk kullanımda değiştirilir); sayaç ve kilit sıfırlanır.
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
    await query(`UPDATE system.staff SET pin_hash=:hash,pin_temporary=true,pin_failed_attempts=0,pin_locked_until=NULL,pin_changed_at=now()
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId,hash},t);
    await audit(t,context,{action:'users.staff.access-code-set',entityId:targetId,after:{temporary:true,replaced:Boolean(row.pin_hash)}});
    return {status:200,body:{item:{id:targetId,has_pin:true,pin_temporary:true,pin_locked:false}}};
   });
  },
  // Yönetici kilidi açar (hatalı deneme sayacı sıfırlanır).
  async unlock(context,id,body) {
   const targetId=recordId(id);
   plainBody(body??{},[]);
   return runCommand(work=>db.transaction(work),context,{name:'users.staff.unlock-pin',parts:{id:targetId}},async t=>{
    const row=await lockRow(targetId,t);
    if(!row) throw new HttpError(404,'NOT_FOUND');
    await query(`UPDATE system.staff SET pin_failed_attempts=0,pin_locked_until=NULL WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId},t);
    if(row.locked || row.pin_failed_attempts) await audit(t,context,{action:'users.staff.access-unlocked',entityId:targetId,after:{was_locked:row.locked===true}});
    return {status:200,body:{item:{id:targetId,pin_locked:false}}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / personel atölye PIN'i (Adım 11, K-044).
 * Atölye tableti ortak hesapla açık kalır; işlemi yapan kişi personel seçimi + PIN ile tanınır. PIN 4–6 rakam, parolalarla aynı
 * scrypt ayarlarıyla tuzlu özetlenir; düz PIN hiçbir yerde (DB, log, audit, idempotency özeti) saklanmaz. Zayıf PIN (1111, 1234)
 * reddedilir. 5 hatalı denemede 15 dakika kilit; sayaç doğrulamanın kendi transaction'ında tutulur, çağıran komut geri alınsa da
 * kalır. Yöneticinin verdiği PIN geçicidir; personel ilk kullanımda kendi PIN'ini belirlemeden işlem yapamaz (PIN_CHANGE_REQUIRED).
 * Audit kayıtlarında "pin" kelimesi geçen anahtarlar maskelendiği için eylem adları "access-code" ile yazılır.
 */
