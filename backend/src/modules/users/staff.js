// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak tanım listesi servisi ve alan ayrıştırıcıları.
import { createDefinitionService,activeReference,text,choice,reference,pattern,flag } from '../../core/definitions.js';
// Bölümler.
export const DEPARTMENTS=Object.freeze(['production','quality','planning','sales','warehouse','purchasing','management','other']);
// Görevler (system.job_titles).
export const buildJobTitles=db=>createDefinitionService(db,{name:'users.job-titles',action:'users.job-title',table:'system.job_titles',entityType:'system.job_titles',
 from:'system.job_titles t',order:`t.active DESC,array_position(ARRAY['production','quality','planning','sales','warehouse','purchasing','management','other'],t.department),lower(t.name)`,
 select:`t.id::text AS id,t.name,t.department,t.starts_machining,t.works_machining,t.works_manual,t.works_lifecycle,t.active,t.version`,
 // Atölye adım yetkileri (K-062): PIN sahibinin görevi hangi adımda ne yapabileceğini belirler.
 fields:{name:text(100,'INVALID_NAME'),department:choice(DEPARTMENTS,'INVALID_DEPARTMENT'),starts_machining:flag('INVALID_STEP_ROLE'),works_machining:flag('INVALID_STEP_ROLE'),
  works_manual:flag('INVALID_STEP_ROLE'),works_lifecycle:flag('INVALID_STEP_ROLE')},
 conflicts:{job_titles_name_unique:'DUPLICATE_NAME'}});
// Personel (system.staff): ad, sicil no, görev, isteğe bağlı giriş hesabı. Kişisel veri en azda.
export const buildStaff=db=>createDefinitionService(db,{name:'users.staff',action:'users.staff',table:'system.staff',entityType:'system.staff',
 from:'system.staff t JOIN system.job_titles j ON j.id=t.job_title_id LEFT JOIN system.users u ON u.id=t.user_id',order:'t.active DESC,lower(t.full_name)',
 select:`t.id::text AS id,t.full_name,t.employee_no,t.job_title_id::text AS job_title_id,j.name AS job_title_name,j.department,j.starts_machining,j.works_machining,j.works_manual,j.works_lifecycle,
  t.user_id::text AS user_id,u.email AS user_email,t.active,t.version,
  (t.pin_hash IS NOT NULL) AS has_pin,t.pin_temporary,(t.pin_locked_until IS NOT NULL AND t.pin_locked_until>now()) AS pin_locked`,
 fields:{full_name:text(120,'INVALID_NAME'),employee_no:pattern(/^[A-Za-z0-9/._-]{1,30}$/,'INVALID_EMPLOYEE_NO',{nullable:true}),
  job_title_id:{...reference('INVALID_JOB_TITLE'),parse:value=>{const id=reference('INVALID_JOB_TITLE').parse(value);if(!id) throw new HttpError(400,'INVALID_JOB_TITLE');return id;}},
  user_id:reference('INVALID_USER')},
 conflicts:{staff_employee_no_unique:'DUPLICATE_EMPLOYEE_NO',staff_user_unique:'USER_ALREADY_LINKED'},
 check:async(transaction,values,current)=>{
  await activeReference(transaction,'system.job_titles',values.job_title_id,'INVALID_JOB_TITLE',{allowInactiveId:current?.job_title_id});
  if(values.user_id) {
   const [user]=await transaction.sequelize.query('SELECT id FROM system.users WHERE id=CAST(:id AS bigint)',{replacements:{id:values.user_id},transaction,type:'SELECT'});
   if(!user) throw new HttpError(422,'INVALID_USER');
  }
 }});
// Diğer modüller için: etkin personel seçim listesi ve kimlik doğrulaması (çağıranın transaction'ında).
export function createStaffReader(staff) {
 return Object.freeze({
  listActive:transaction=>staff.list(transaction,{activeOnly:true}),
  // Tek personel (bölüm ve PIN durumu ile).
  get:(transaction,id)=>staff.get(id,transaction),
  // Sorumlu alanı: personel var ve etkin olmalı (mevcut değer pasif olsa da korunabilir).
  check:(transaction,id,current=null)=>activeReference(transaction,'system.staff',id,'INVALID_STAFF',{allowInactiveId:current}),
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / personel ve görevler (Adım 10). Personel, giriş hesabı olsun olmasın her çalışanın kaydıdır: ad,
 * sicil no, görev (bölümüyle) ve isteğe bağlı kullanıcı hesabı. Telefon, adres gibi kişisel veri tutulmaz. Silme yok; pasife
 * alınır. İş emri kapağındaki sorumlular ve (Adım 11) işlemi gerçekleştiren/kontrol eden bu listeden seçilir. Atölye PIN'i
 * ayrı dosyada (pin.js); listede yalnız durumu (has_pin, pin_temporary, pin_locked) görünür, özet hiçbir yanıta girmez.
 */
