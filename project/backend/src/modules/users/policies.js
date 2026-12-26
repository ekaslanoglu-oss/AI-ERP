// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// users modülünün endpoint izin kodları (contract.json ve migration 20261102000100 ile aynı).
export const USERS_PERMISSIONS=Object.freeze({
 // Kullanıcılar.
 usersRead:'users.users.read',usersCreate:'users.users.create',usersUpdate:'users.users.update',
 // Pasife alma/yeniden etkinleştirme ve geçici parola.
 usersDeactivate:'users.users.deactivate',usersResetPassword:'users.users.reset-password',
 // Roller.
 rolesRead:'users.roles.read',rolesCreate:'users.roles.create',rolesUpdate:'users.roles.update',rolesAssignPermissions:'users.roles.assign-permissions',
 // İzin kataloğu.
 permissionsRead:'users.permissions.read',
// İzin kodları sonu.
});
// Personel ve görevler (Adım 10; migration 20261112000100). Korunan yönetici izinlerine dahil değildir.
export const STAFF_PERMISSIONS=Object.freeze({staffRead:'users.staff.read',staffUpdate:'users.staff.update',
 // Atölye PIN'i verme ve kilit açma (Adım 11; migration 20261114000100).
 staffPin:'users.staff.pin',
 // Personel yetkinlikleri (K-117; migration 20261218000600).
 skillsRead:'users.skills.read',skillsManage:'users.skills.manage',
 // Eğitim kayıtları (K-140; migration 20261226000300).
 trainingsRead:'users.trainings.read',trainingsManage:'users.trainings.manage'});
// Sistem yöneticisi rolünün kodu (ilk yönetici kurulumu bu kodla oluşturur).
export const ADMIN_ROLE='system_admin';
// system_admin rolünden kaldırılamayan izinler: kaldırılırsa kimse kullanıcı/rol yönetemez (kilitlenme).
export const PROTECTED_ADMIN_PERMISSIONS=Object.freeze(Object.values(USERS_PERMISSIONS));
// Kişi kendi hesabında bu işlemi yapamaz (ör. kendini pasife alma); kod istemciye döner.
export function forbidSelf(actorId,targetId,code) {
 // Kimlikler metin olarak karşılaştırılır (BIGINT string).
 if(String(actorId)===String(targetId)) throw new HttpError(422,code);
// forbidSelf sonu.
}
// İşlemden sonra en az bir etkin sistem yöneticisi kalmalı.
export function ensureAdminRemains(remainingAdminIds) {
 // Kalan yönetici yoksa işlem reddedilir.
 if(!remainingAdminIds.length) throw new HttpError(422,'LAST_ADMIN');
// ensureAdminRemains sonu.
}
// system_admin rolünün yeni izin kümesi koruma altındaki izinleri içermeli.
export function ensureProtectedPermissions(roleCode,nextCodes) {
 // Yalnız yönetici rolü için geçerli.
 if(roleCode!==ADMIN_ROLE) return;
 // Eksik koruma izni varsa reddedilir.
 if(PROTECTED_ADMIN_PERMISSIONS.some(code=>!nextCodes.includes(code))) throw new HttpError(422,'PROTECTED_PERMISSIONS');
// ensureProtectedPermissions sonu.
}
// system_admin rolü pasife alınamaz.
// Rol silme (K-057): sistem yöneticisi rolü silinmez; bir kullanıcıya atanmış rol silinmez (önce kullanıcılardan kaldırılır).
export function ensureRoleMayBeDeleted(roleCode,userCount) {
 if(roleCode===ADMIN_ROLE) throw new HttpError(422,'PROTECTED_ROLE');
 if(userCount>0) throw new HttpError(409,'ROLE_IN_USE');
}
export function ensureRoleMayChangeActive(roleCode,nextActive) {
 // Yönetici rolünü kapatmak herkesi kilitler.
 if(roleCode===ADMIN_ROLE && nextActive===false) throw new HttpError(422,'PROTECTED_ROLE');
// ensureRoleMayChangeActive sonu.
}
// Yetki devrinde kök: etkin system_admin rolündeki kişi (oturumdaki etkin roller). Yönetici, kendi rolünden çıkardığı bir izni
// (artık kimsede olmasa da) geri verebilmeli; aksi hâlde izin kalıcı olarak kaybolurdu. Uç izinleri (requirePermission) için rol adı
// kısa yolu yine yoktur; bu istisna yalnız aşağıdaki iki yetki devri kuralı içindir.
const isRoot=actor=>Array.isArray(actor?.roles) && actor.roles.includes(ADMIN_ROLE);
// Yetki devri (K-072): kimse sahip olmadığı izni veremez. Verilen izinler (atanan rollerin izinleri veya role eklenen izinler)
// işlemi yapanın etkin izinleri içinde olmalı; yoksa 403 PERMISSION_NOT_HELD. Böylece kullanıcı/rol yönetimi izni tek başına
// tam yönetici yetkisine dönüşemez (ör. kendine veya yeni hesaba system_admin verme, kendi rolüne izin ekleme).
export function ensureGrantable(actor,grantedCodes) {
 // Etkin sistem yöneticisi her izni verebilir.
 if(isRoot(actor)) return;
 // İşlemi yapanın izinleri.
 const held=new Set(actor?.permissions??[]);
 // Eksik izin varsa reddedilir.
 if(grantedCodes.some(code=>!held.has(code))) throw new HttpError(403,'PERMISSION_NOT_HELD');
// ensureGrantable sonu.
}
// Kendinden fazla yetkili hesap veya rol yönetilemez (K-072): hedefin bütün izinleri (pasif rolleri dahil) işlemi yapanda olmalı;
// yoksa 403 TARGET_MORE_PRIVILEGED. Yönetici hesabının parolasını sıfırlama, onu pasife alma/etkinleştirme, rollerini değiştirme
// veya yönetici rolünü düzenleme yalnız en az onun kadar yetkili biri (veya etkin sistem yöneticisi) tarafından yapılabilir.
export function ensureMayManage(actor,targetCodes) {
 // Etkin sistem yöneticisi her hesabı ve rolü yönetebilir (son yönetici ve koruma kuralları ayrıca geçerlidir).
 if(isRoot(actor)) return;
 // İşlemi yapanın izinleri.
 const held=new Set(actor?.permissions??[]);
 // Hedefte işlemi yapanda olmayan izin varsa reddedilir.
 if(targetCodes.some(code=>!held.has(code))) throw new HttpError(403,'TARGET_MORE_PRIVILEGED');
// ensureMayManage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / yetki politikası (endpoint izni + kayıt kuralları).
 * Endpoint izin kodları burada tek yerde tutulur; routes.js bunları auth modülünün requirePermission ara katmanıyla uygular.
 * Rol adına göre kısa yol yoktur: system_admin dahil herkes ilgili izin koduna sahip olmalıdır.
 * Kayıt kuralları (servis bunları advisory kilit altında, güncel DB durumuyla çağırır):
 *  - Kişi kendini pasife alamaz (SELF_DEACTIVATION) ve kendine geçici parola veremez (SELF_PASSWORD_RESET; /auth/password/change kullanılır).
 *  - Son etkin sistem yöneticisi pasife alınamaz ve system_admin rolü ondan kaldırılamaz (LAST_ADMIN).
 *  - system_admin rolü pasife alınamaz (PROTECTED_ROLE); kullanıcı/rol yönetimi izinleri bu rolden kaldırılamaz
 *    (PROTECTED_PERMISSIONS). Böylece sistem yönetilemez hâle getirilemez.
 *  - Yetki yükseltme yok (K-072): sahip olunmayan izin/rol verilemez (PERMISSION_NOT_HELD); kendinden fazla yetkili hesap
 *    veya rol yönetilemez (TARGET_MORE_PRIVILEGED); kişi kendi rollerini değiştiremez (SELF_ROLE_CHANGE). Etkin system_admin
 *    ilk iki kuraldan muaftır (kök yetki: kendi rolünden çıkardığı izni geri verebilir).
 * "Sistem yöneticisi" = etkin kullanıcı + etkin system_admin rolü. Rol matrisi (Q13) açık olduğundan başka hazır rol yoktur.
 */
