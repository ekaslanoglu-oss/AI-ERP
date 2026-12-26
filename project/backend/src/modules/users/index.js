// DB erişim katmanı.
import { createUsersRepository } from './repository.js';
// İş kuralları.
import { createUsersService } from './service.js';
// HTTP işleyicileri.
import { createUsersController } from './controller.js';
// Route tanımları.
import { createUsersRouter } from './routes.js';
// Endpoint izin kodları ve korunan yönetici rolü.
export { USERS_PERMISSIONS, ADMIN_ROLE, PROTECTED_ADMIN_PERMISSIONS } from './policies.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Personel ve görevler (Adım 10); diğer modüller için etkin personel okuyucusu.
import { buildJobTitles,buildStaff,createStaffReader } from './staff.js';
export { STAFF_PERMISSIONS } from './policies.js';
export const buildStaffReader=db=>createStaffReader(buildStaff(db));
// Giriş hesabına bağlı etkin personel (bölümüyle): ofis ekranından verilen kalite kararlarında (GKK) kararı veren kişi (çağıranın transaction'ında).
export const buildStaffAccountReader=db=>Object.freeze({
 forUser:async(transaction,userId)=>(await db.query(`SELECT t.id::text AS id,t.full_name,j.department FROM system.staff t JOIN system.job_titles j ON j.id=t.job_title_id
  WHERE t.user_id=CAST(:userId AS bigint) AND t.active`,{replacements:{userId},transaction,type:'SELECT'}))[0]??null,
});
// Atölye PIN'i (Adım 11): doğrulama ve kendi PIN'ini belirleme production atölye uçlarında kullanılır.
import { createStaffPins } from './pin.js';
export const buildStaffPins=(db,options)=>createStaffPins(db,options);
// Personel yetkinlikleri (K-117): atölye personel listesine uyarı verisi (production).
import { createSkills } from './skills.js';
export { SKILL_LEVELS,SKILL_STATES,skillCreateInput,skillUpdateInput,skillRevokeInput } from './skills.js';
export const buildSkillReader=db=>{const skills=createSkills(db);return Object.freeze({forStaff:skills.forStaff});};
// Eğitim kayıtları (K-140): atölye uyarısı (production) ve zil (notifications).
import { createTrainings } from './trainings.js';
export { topicInput,trainingInput,completeInput,evaluateInput } from './trainings.js';
export { createTrainingAlerts as buildTrainingAlerts } from './alerts.js';
export const buildTrainingReader=db=>{const trainings=createTrainings(db);return Object.freeze({forStaff:trainings.forStaff});};
// Katmanları birbirine bağlayıp hazır bir Express router döndürür: repository → service → controller → router.
export function buildUsersRouter({db,secret,guard,authenticate,requirePermission}) {
 // CSRF, oturum ve izin ara katmanları auth modülünden enjekte edilir.
 return createUsersRouter(createUsersController(createUsersService(createUsersRepository(db),{secret})),{guard,authenticate,requirePermission},
  {staff:buildStaff(db),jobTitles:buildJobTitles(db),pins:createStaffPins(db,{secret}),skills:createSkills(db),trainings:createTrainings(db)});
// buildUsersRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / public arayüz (modülün tek giriş kapısı) — Kullanıcı, rol ve izin yönetimi.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden. app.js buildUsersRouter ile /api/v1/users'ı kurar.
 * Durum: UYGULANDI (2 Kasım 2026, Adım 05) — users, roles, permissions. skills (personel yetkinlikleri) K-117.
 * Tablolar "system" şemasındadır (sahibi bu modül); yazma komutları core.idempotency_records ve core.audit_logs'u aynı
 * transaction'da kullanır. secret: geçici parola parmak izi için auth gizli anahtarı.
 */
