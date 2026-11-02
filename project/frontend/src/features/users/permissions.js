// Ekran görünürlüğü için izin kodları (backend users/policies.js ile aynı).
export const USERS_PERMISSIONS=Object.freeze({
 usersRead:'users.users.read',usersCreate:'users.users.create',usersUpdate:'users.users.update',
 usersDeactivate:'users.users.deactivate',usersResetPassword:'users.users.reset-password',
 rolesRead:'users.roles.read',rolesCreate:'users.roles.create',rolesUpdate:'users.roles.update',rolesAssignPermissions:'users.roles.assign-permissions',
 permissionsRead:'users.permissions.read',
// İzin kodları sonu.
});
// Sistem yöneticisi rolü ve ondan kaldırılamayan izinler (backend kuralının ekrandaki yansıması).
export const ADMIN_ROLE='system_admin';
export const PROTECTED_ADMIN_PERMISSIONS=Object.freeze(Object.values(USERS_PERMISSIONS));
// Kullanıcının izni var mı? (yalnız arayüz; asıl denetim backend'de)
export const can=(user,code)=>user.permissions.includes(code);
// Kullanıcılar sekmesi görünür mü?
export const canReadUsers=user=>can(user,USERS_PERMISSIONS.usersRead);
// Roller sekmesi görünür mü?
export const canReadRoles=user=>can(user,USERS_PERMISSIONS.rolesRead);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez.
 * Düğme ve sekmeleri izne göre göstermek içindir; izni olmayan kullanıcı adresi elle çağırsa da backend 403 döner.
 */
