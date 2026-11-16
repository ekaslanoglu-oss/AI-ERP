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
 staffPin:'users.staff.pin'});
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
 * "Sistem yöneticisi" = etkin kullanıcı + etkin system_admin rolü. Rol matrisi (Q13) açık olduğundan başka hazır rol yoktur.
 */
