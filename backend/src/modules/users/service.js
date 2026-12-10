// Geçici parolanın istek özetine güvenli parmak izi (düz SHA-256 yerine gizli anahtarlı HMAC).
import { createHmac } from 'node:crypto';
// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Tekrar istek koruması (anahtar ön denetimi) ve ortak komut çatısı: 404, sürüm (409) ve iyimser kilit yardımcıları.
import { idempotencyKey } from '../../core/idempotency/execute.js';
import { runCommand, found, sameVersion, updated } from '../../core/command.js';
// Parola özetleme auth modülüyle aynı (public index üzerinden).
import { hashPassword } from '../auth/index.js';
// Girdi doğrulayıcıları.
import { recordId, userListQuery, roleListQuery, permissionListQuery, createUserInput, updateUserInput, activationInput,
 // Parola ve rol komutları.
 resetPasswordInput, createRoleInput, updateRoleInput, deleteRoleInput, assignPermissionsInput } from './schemas.js';
// Kayıt kuralları.
import { ADMIN_ROLE, forbidSelf, ensureAdminRemains, ensureProtectedPermissions, ensureRoleMayChangeActive, ensureRoleMayBeDeleted,
 // Yetki yükseltme kuralları (K-072).
 ensureGrantable, ensureMayManage } from './policies.js';
// Yanıt alan filtreleri.
import { presentUser, presentRole, presentPermission, presentPage } from './presenter.js';
// Kullanıcının etkin sistem yöneticisi rolü var mı?
const hasActiveAdminRole=user=>user.roles.some(role=>role.code===ADMIN_ROLE && role.active);
// Kullanıcı, rol ve izin yönetimi iş kuralları.
export function createUsersService(repository,{secret,hash=hashPassword}={}) {
 // Gizli anahtar zorunlu (geçici parola parmak izi için).
 if(typeof secret!=='string' || secret.length<16) throw new TypeError('users servisi için gizli anahtar gerekli.');
 // Geçici parolanın HMAC parmak izi: idempotency özetinde düz parola veya düz SHA-256 tutulmaz.
 const fingerprint=value=>createHmac('sha256',secret).update('users.temporary-password:'+value).digest('hex');
 // Audit kaydı: aktör ve istek kimliği bağlamdan gelir.
 const audit=(transaction,context,entry)=>repository.audit({...entry,actorId:context.actor.id,requestId:context.requestId},transaction);
 // İzin sürümü artan kullanıcılar arasında işlemi yapan kişi varsa onun bu oturumu açık tutulur.
 async function keepActorSession(affectedIds,context,transaction) {
  // Yalnız kendisi etkilendiyse.
  if(affectedIds.includes(String(context.actor.id))) await repository.keepSession(context.actor.session_id,transaction);
 // keepActorSession sonu.
 }
 // Rol kodlarını doğrular: hepsi var olmalı; yeni eklenen roller etkin olmalı (kullanıcıda zaten olan pasif rol kalabilir).
 async function resolveRoles(codes,currentRoleIds,transaction) {
  // Kodlara göre roller.
  const roles=await repository.rolesByCodes(codes,transaction);
  // Bilinmeyen kod varsa 422.
  if(roles.length!==codes.length) throw new HttpError(422,'UNKNOWN_ROLE');
  // Yeni eklenen pasif rol varsa 422.
  if(roles.some(role=>!role.active && !currentRoleIds.includes(role.id))) throw new HttpError(422,'ROLE_INACTIVE');
  // Roller.
  return roles;
 // resolveRoles sonu.
 }
 // Kullanıcı rol bağlarındaki her ekleme/kaldırmayı audit'e yazar.
 async function auditRoleLinks(transaction,context,userId,links,roles,removedFrom) {
  // Rol kimliği → kod eşlemesi.
  const codeOf=new Map(roles.map(role=>[role.id,role.code]));
  // Eklenen bağlar.
  for(const link of links.added) await audit(transaction,context,{action:'users.user-role.assigned',entityType:'system.user_roles',entityId:link.id,
   // Kullanıcı, rol ve rol kodu.
   after:{user_id:userId,role_id:link.role_id,role_code:codeOf.get(link.role_id)}});
  // Kaldırılan bağlar.
  for(const link of links.removed) await audit(transaction,context,{action:'users.user-role.removed',entityType:'system.user_roles',entityId:link.id,
   // Önceki durum.
   before:{user_id:userId,role_id:link.role_id,role_code:link.code},reason:removedFrom});
 // auditRoleLinks sonu.
 }
 // Komut çatısı (core/command.js): Idempotency-Key + tek transaction (idempotency kaydı → yönetim kilidi → iş → audit → yanıt).
 // İstek özeti: komut adı + hedef + gövde (parola yerine parmak izi). Beklenmeyen tekillik ihlali 409 DUPLICATE_VALUE döner.
 // Kullanıcı/rol yönetimi komutları danışma kilidiyle sıraya girer (son yönetici ve yetki denetimleri yarışsız).
 const command=(context,name,parts,work)=>runCommand(repository.transaction,context,{name,parts},async inner=>{
  await repository.lockAdministration(inner);
  return work(inner);
 });
 // Hedef kullanıcıyı yönetebilir mi? Kendinden fazla yetkili hesap yönetilemez (K-072). Kendi hesabı bu kuraldan muaftır
 // (kendi rollerini değiştirme ayrıca yasaktır; pasife alma ve parola sıfırlama kendine zaten kapalıdır).
 async function ensureManagesUser(context,targetId,transaction) {
  if(String(context.actor.id)===String(targetId)) return;
  ensureMayManage(context.actor,await repository.userPermissionCodes(targetId,transaction));
 // ensureManagesUser sonu.
 }
 // Servis fonksiyonları.
 return {
  // GET /users: süzgeçli kullanıcı sayfası.
  async listUsers(query) {
   // Sorgu doğrulanır.
   const filter=userListQuery(query);
   // Okuma transaction'ı.
   return presentPage(await repository.transaction(t=>repository.listUsers(filter,t)),presentUser,filter);
  // listUsers sonu.
  },
  // GET /users/:id.
  async getUser(id) {
   // Kimlik doğrulanır, kullanıcı okunur.
   const value=recordId(id); return {item:presentUser(found(await repository.transaction(t=>repository.getUser(value,t))))};
  // getUser sonu.
  },
  // POST /users: geçici parolalı yeni kullanıcı.
  async createUser(context,body) {
   // Gövde ve anahtar önce doğrulanır (yavaş özetlemeden önce).
   const input=createUserInput(body); idempotencyKey(context.idempotencyKey);
   // Parola özeti transaction dışında (scrypt yavaş; kilidi uzun tutmasın).
   const passwordHash=await hash(input.temporaryPassword);
   // İstek özeti parçaları: geçici parola yerine HMAC parmak izi.
   const parts={body:{email:input.email,full_name:input.fullName,employee_no:input.employeeNo,role_codes:input.roleCodes,
    // Parola parmak izi.
    temporary_password:fingerprint(input.temporaryPassword)}};
   // Komut.
   return command(context,'users.users.create',parts,async transaction=>{
    // E-posta tekil olmalı.
    if(await repository.emailTaken(input.email,transaction)) throw new HttpError(409,'EMAIL_TAKEN');
    // Sicil no tekil olmalı.
    if(input.employeeNo && await repository.employeeNoTaken(input.employeeNo,null,transaction)) throw new HttpError(409,'EMPLOYEE_NO_TAKEN');
    // Roller doğrulanır (yeni kullanıcıya pasif rol verilemez).
    const roles=await resolveRoles(input.roleCodes,[],transaction);
    // Kimse sahip olmadığı izni veremez: atanan rollerin bütün izinleri işlemi yapanda olmalı (K-072).
    ensureGrantable(context.actor,await repository.permissionsOfRoles(roles.map(role=>role.id),transaction));
    // Kullanıcı eklenir (must_change_password=true).
    const id=await repository.insertUser({email:input.email,fullName:input.fullName,employeeNo:input.employeeNo,passwordHash,actorId:context.actor.id},transaction);
    // Rol bağları kurulur.
    const links=await repository.setUserRoles(id,roles.map(role=>role.id),context.actor.id,transaction);
    // Kullanıcı oluşturma audit'e yazılır; parola/özet yazılmaz.
    await audit(transaction,context,{action:'users.user.created',entityType:'system.users',entityId:id,
     // Yeni durum.
     after:{email:input.email,full_name:input.fullName,employee_no:input.employeeNo,active:true,change_on_next_login:true,role_codes:input.roleCodes}});
    // Rol bağları ayrı ayrı yazılır.
    await auditRoleLinks(transaction,context,id,links,roles,null);
    // 201 ve yeni kullanıcı.
    return {status:201,body:{item:presentUser(await repository.getUser(id,transaction))}};
   // Komut sonu.
   });
  // createUser sonu.
  },
  // POST /users/:id/actions/update: ad, sicil no, roller.
  async updateUser(context,id,body) {
   // Kimlik, gövde ve anahtar doğrulanır.
   const targetId=recordId(id), input=updateUserInput(body);
   // Komut.
   return command(context,'users.users.update',{id:targetId,body:input},async transaction=>{
    // Kullanıcı satırı kilitlenerek okunur.
    const current=found(await repository.getUser(targetId,transaction,{lock:true}));
    // Sürüm kontrolü.
    sameVersion(current,input.version);
    // Kendinden fazla yetkili hesap düzenlenemez (K-072).
    await ensureManagesUser(context,targetId,transaction);
    // Değişen alanlar ve audit önce/sonra.
    const fields={},before={},after={};
    // Ad soyad değiştiyse.
    if(input.fullName!==undefined && input.fullName!==current.full_name){fields.fullName=input.fullName;before.full_name=current.full_name;after.full_name=input.fullName;}
    // Sicil no değiştiyse.
    if(input.employeeNo!==undefined && input.employeeNo!==(current.employee_no??null)) {
     // Başka kullanıcıda olmamalı.
     if(input.employeeNo && await repository.employeeNoTaken(input.employeeNo,targetId,transaction)) throw new HttpError(409,'EMPLOYEE_NO_TAKEN');
     // Değişiklik.
     fields.employeeNo=input.employeeNo;before.employee_no=current.employee_no??null;after.employee_no=input.employeeNo;
    // Sicil no dalı sonu.
    }
    // Rol değişikliği (tam liste).
    let roles=null;
    // Rol listesi verildi ve mevcuttan farklıysa.
    const currentCodes=current.roles.map(role=>role.code).sort();
    // Karşılaştırma sıralı listelerle.
    if(input.roleCodes && currentCodes.join('\n')!==input.roleCodes.join('\n')) {
     // Kişi kendi rollerini değiştiremez; başka bir yönetici değiştirir (K-072).
     forbidSelf(context.actor.id,targetId,'SELF_ROLE_CHANGE');
     // Roller doğrulanır.
     roles=await resolveRoles(input.roleCodes,current.roles.map(role=>role.id),transaction);
     // Yeni eklenen rollerin izinleri işlemi yapanda olmalı (sahip olunmayan izin verilemez).
     const added=roles.filter(role=>!current.roles.some(item=>String(item.id)===String(role.id)));
     ensureGrantable(context.actor,await repository.permissionsOfRoles(added.map(role=>role.id),transaction));
     // Etkin yöneticiden yönetici rolü kaldırılıyorsa başka etkin yönetici kalmalı.
     if(current.active && hasActiveAdminRole(current) && !roles.some(role=>role.code===ADMIN_ROLE && role.active))
      // Bu kullanıcı hariç yöneticiler.
      ensureAdminRemains((await repository.activeAdminIds(ADMIN_ROLE,transaction)).filter(adminId=>adminId!==targetId));
     // Audit önce/sonra.
     before.role_codes=currentCodes;after.role_codes=input.roleCodes;
    // Rol dalı sonu.
    }
    // Hiçbir şey değişmiyorsa kayıt ve sürüm değişmez (tekrar gönderilen aynı düzenleme zararsız).
    if(!Object.keys(fields).length && !roles) return {status:200,body:{item:presentUser(current)}};
    // Kullanıcı satırı güncellenir; rol değiştiyse izin sürümü artar.
    updated(await repository.updateUser(targetId,input.version,{...fields,bumpPermissionVersion:Boolean(roles)},context.actor.id,transaction));
    // Rol bağları eşitlenir ve yazılır.
    if(roles) {
     // Bağlar.
     const links=await repository.setUserRoles(targetId,roles.map(role=>role.id),context.actor.id,transaction);
     // Her bağ audit'e.
     await auditRoleLinks(transaction,context,targetId,links,roles,'Kullanıcı rolleri güncellendi');
     // Kendi rolünü değiştiren yöneticinin bu oturumu açık kalır (diğer oturumları düşer).
     await keepActorSession([targetId],context,transaction);
    // Rol bağları sonu.
    }
    // Güncelleme audit'e yazılır.
    await audit(transaction,context,{action:'users.user.updated',entityType:'system.users',entityId:targetId,before,after});
    // Güncel kullanıcı.
    return {status:200,body:{item:presentUser(await repository.getUser(targetId,transaction))}};
   // Komut sonu.
   });
  // updateUser sonu.
  },
  // POST /users/:id/actions/deactivate: pasife alma; açık oturumlar kapanır.
  async deactivateUser(context,id,body) {
   // Kimlik ve gövde doğrulanır.
   const targetId=recordId(id), input=activationInput(body);
   // Kişi kendini pasife alamaz.
   forbidSelf(context.actor.id,targetId,'SELF_DEACTIVATION');
   // Komut.
   return command(context,'users.users.deactivate',{id:targetId,body:input},async transaction=>{
    // Kilitli okuma ve sürüm kontrolü.
    const current=found(await repository.getUser(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Kendinden fazla yetkili hesap pasife alınamaz (K-072).
    await ensureManagesUser(context,targetId,transaction);
    // Zaten pasifse durum çakışması.
    if(!current.active) throw new HttpError(409,'USER_ALREADY_INACTIVE');
    // Etkin yöneticiyse başka etkin yönetici kalmalı.
    if(hasActiveAdminRole(current)) ensureAdminRemains((await repository.activeAdminIds(ADMIN_ROLE,transaction)).filter(adminId=>adminId!==targetId));
    // Pasife alınır ve izin sürümü artar.
    updated(await repository.updateUser(targetId,input.version,{active:false,bumpPermissionVersion:true},context.actor.id,transaction));
    // Açık oturumlar kapatılır.
    const revoked=await repository.revokeUserSessions(targetId,transaction);
    // Audit: önce/sonra ve neden.
    await audit(transaction,context,{action:'users.user.deactivated',entityType:'system.users',entityId:targetId,reason:input.reason,
     // Durum ve kapatılan oturum sayısı.
     before:{active:true},after:{active:false,sessions_revoked:revoked}});
    // Güncel kullanıcı.
    return {status:200,body:{item:presentUser(await repository.getUser(targetId,transaction))}};
   // Komut sonu.
   });
  // deactivateUser sonu.
  },
  // POST /users/:id/actions/reactivate: pasif kullanıcıyı yeniden etkinleştirme.
  async reactivateUser(context,id,body) {
   // Kimlik ve gövde doğrulanır.
   const targetId=recordId(id), input=activationInput(body);
   // Komut.
   return command(context,'users.users.reactivate',{id:targetId,body:input},async transaction=>{
    // Kilitli okuma ve sürüm kontrolü.
    const current=found(await repository.getUser(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Kendinden fazla yetkili (ör. eski yönetici) hesap yeniden etkinleştirilemez (K-072).
    await ensureManagesUser(context,targetId,transaction);
    // Zaten etkinse durum çakışması.
    if(current.active) throw new HttpError(409,'USER_ALREADY_ACTIVE');
    // Etkinleştirilir; izin sürümü artar (pasifken kalmış eski oturum geri gelmez).
    updated(await repository.updateUser(targetId,input.version,{active:true,bumpPermissionVersion:true},context.actor.id,transaction));
    // Audit.
    await audit(transaction,context,{action:'users.user.reactivated',entityType:'system.users',entityId:targetId,reason:input.reason,before:{active:false},after:{active:true}});
    // Güncel kullanıcı.
    return {status:200,body:{item:presentUser(await repository.getUser(targetId,transaction))}};
   // Komut sonu.
   });
  // reactivateUser sonu.
  },
  // POST /users/:id/actions/reset-password: yönetici geçici parola verir; kullanıcı ilk girişte değiştirmek zorunda.
  async resetPassword(context,id,body) {
   // Kimlik ve gövde doğrulanır.
   const targetId=recordId(id), input=resetPasswordInput(body);
   // Kişi kendine geçici parola veremez (kendi parolası için /auth/password/change).
   forbidSelf(context.actor.id,targetId,'SELF_PASSWORD_RESET'); idempotencyKey(context.idempotencyKey);
   // Özet transaction dışında.
   const passwordHash=await hash(input.temporaryPassword);
   // Komut (özet parçasında parola yerine parmak izi).
   return command(context,'users.users.reset-password',{id:targetId,body:{version:input.version,temporary_password:fingerprint(input.temporaryPassword)}},async transaction=>{
    // Kilitli okuma ve sürüm kontrolü.
    const current=found(await repository.getUser(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Kendinden fazla yetkili hesabın parolası sıfırlanamaz (hesabı ele geçirme yolu; K-072).
    await ensureManagesUser(context,targetId,transaction);
    // Yeni özet ve zorunlu değişiklik.
    updated(await repository.updateUser(targetId,input.version,{passwordHash},context.actor.id,transaction));
    // Eski parolayla açılmış oturumlar kapanır.
    const revoked=await repository.revokeUserSessions(targetId,transaction);
    // Audit: parola veya özet yazılmaz.
    await audit(transaction,context,{action:'users.user.password-reset',entityType:'system.users',entityId:targetId,
     // Bayrak ve kapatılan oturum sayısı.
     before:{change_on_next_login:current.must_change_password===true},after:{change_on_next_login:true,sessions_revoked:revoked}});
    // Güncel kullanıcı.
    return {status:200,body:{item:presentUser(await repository.getUser(targetId,transaction))}};
   // Komut sonu.
   });
  // resetPassword sonu.
  },
  // GET /roles.
  async listRoles(query) {
   // Sorgu doğrulanır.
   const filter=roleListQuery(query);
   // Sayfa.
   return presentPage(await repository.transaction(t=>repository.listRoles(filter,t)),presentRole,filter);
  // listRoles sonu.
  },
  // GET /roles/:id (izin kodlarıyla).
  async getRole(id) {
   // Kimlik doğrulanır, rol okunur.
   const value=recordId(id); return {item:presentRole(found(await repository.transaction(t=>repository.getRole(value,t))))};
  // getRole sonu.
  },
  // POST /roles: izinsiz yeni rol (izinler assign-permissions ile).
  async createRole(context,body) {
   // Gövde doğrulanır.
   const input=createRoleInput(body);
   // Komut.
   return command(context,'users.roles.create',{body:input},async transaction=>{
    // Rol kodu tekil olmalı.
    if(await repository.roleCodeTaken(input.code,transaction)) throw new HttpError(409,'ROLE_CODE_TAKEN');
    // Rol eklenir.
    const id=await repository.insertRole({...input,actorId:context.actor.id},transaction);
    // Audit.
    await audit(transaction,context,{action:'users.role.created',entityType:'system.roles',entityId:id,after:{code:input.code,name:input.name,active:true}});
    // 201 ve yeni rol.
    return {status:201,body:{item:presentRole(await repository.getRole(id,transaction))}};
   // Komut sonu.
   });
  // createRole sonu.
  },
  // POST /roles/:id/actions/update: ad ve etkinlik (kod değişmez).
  async updateRole(context,id,body) {
   // Kimlik ve gövde doğrulanır.
   const targetId=recordId(id), input=updateRoleInput(body);
   // Komut.
   return command(context,'users.roles.update',{id:targetId,body:input},async transaction=>{
    // Kilitli okuma ve sürüm kontrolü.
    const current=found(await repository.getRole(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Kendinden fazla yetki taşıyan rol düzenlenemez: pasif yetkili rolü (üyesi olarak) yeniden etkinleştirme yolu kapanır (K-072).
    ensureMayManage(context.actor,current.permission_codes);
    // Değişen alanlar.
    const fields={},before={},after={};
    // Ad.
    if(input.name!==undefined && input.name!==current.name){fields.name=input.name;before.name=current.name;after.name=input.name;}
    // Etkinlik.
    if(input.active!==undefined && input.active!==current.active) {
     // system_admin pasife alınamaz.
     ensureRoleMayChangeActive(current.code,input.active);
     // Değişiklik.
     fields.active=input.active;before.active=current.active;after.active=input.active;
    // Etkinlik dalı sonu.
    }
    // Değişiklik yoksa kayıt aynen döner.
    if(!Object.keys(fields).length) return {status:200,body:{item:presentRole(current)}};
    // Rol güncellenir.
    updated(await repository.updateRole(targetId,input.version,fields,context.actor.id,transaction));
    // Etkinlik değiştiyse üyelerin izinleri değişti: izin sürümü artar.
    if(fields.active!==undefined) {
     // Etkilenen üyeler.
     const affected=await repository.bumpRoleMembers(targetId,transaction);
     // İşlemi yapan kişi etkilendiyse bu oturumu açık kalır.
     await keepActorSession(affected,context,transaction); after.affected_users=affected.length;
    // Etkinlik sonu.
    }
    // Audit.
    await audit(transaction,context,{action:'users.role.updated',entityType:'system.roles',entityId:targetId,before,after});
    // Güncel rol.
    return {status:200,body:{item:presentRole(await repository.getRole(targetId,transaction))}};
   // Komut sonu.
   });
  // updateRole sonu.
  },
  // Rol silme (K-057): atanmamış rol izin bağlarıyla silinir; kod, ad ve izinleri audit'te kalır.
  async deleteRole(context,id,body) {
   const targetId=recordId(id), input=deleteRoleInput(body);
   return command(context,'users.roles.delete',{id:targetId,body:input},async transaction=>{
    const current=found(await repository.getRole(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // Kendinden fazla yetki taşıyan rol silinemez (K-072).
    ensureMayManage(context.actor,current.permission_codes);
    ensureRoleMayBeDeleted(current.code,current.user_count??0);
    updated(await repository.deleteRole(targetId,input.version,transaction));
    await audit(transaction,context,{action:'users.role.deleted',entityType:'system.roles',entityId:targetId,
     before:{code:current.code,name:current.name,active:current.active,permission_codes:[...current.permission_codes].sort()}});
    return {status:200,body:{deleted:true,id:targetId}};
   });
  },
  // POST /roles/:id/actions/assign-permissions: rolün izinlerini verilen tam listeye eşitler.
  async assignPermissions(context,id,body) {
   // Kimlik ve gövde doğrulanır.
   const targetId=recordId(id), input=assignPermissionsInput(body);
   // Komut.
   return command(context,'users.roles.assign-permissions',{id:targetId,body:input},async transaction=>{
    // Kilitli okuma ve sürüm kontrolü.
    const current=found(await repository.getRole(targetId,transaction,{lock:true})); sameVersion(current,input.version);
    // İzinler var olmalı.
    const permissions=await repository.permissionsByCodes(input.permissionCodes,transaction);
    // Bilinmeyen kod varsa 422.
    if(permissions.length!==input.permissionCodes.length) throw new HttpError(422,'UNKNOWN_PERMISSION');
    // Kendinden fazla yetki taşıyan rol düzenlenemez; role yeni eklenen izinler işlemi yapanda olmalı (K-072).
    ensureMayManage(context.actor,current.permission_codes);
    ensureGrantable(context.actor,input.permissionCodes.filter(code=>!current.permission_codes.includes(code)));
    // system_admin'den yönetim izinleri kaldırılamaz.
    ensureProtectedPermissions(current.code,input.permissionCodes);
    // Liste aynıysa değişiklik yok (DB sıralaması collation'a bağlı; iki liste de JS'te sıralanıp karşılaştırılır).
    if([...current.permission_codes].sort().join('\n')===input.permissionCodes.join('\n')) return {status:200,body:{item:presentRole(current)}};
    // Rol sürümü artar (sürüm kontrolü DB'de de yapılır).
    updated(await repository.updateRole(targetId,input.version,{},context.actor.id,transaction));
    // Bağlar eşitlenir.
    await repository.setRolePermissions(targetId,permissions.map(permission=>permission.id),context.actor.id,transaction);
    // Üyelerin izin sürümü artar; işlemi yapan kişi etkilendiyse bu oturumu açık kalır.
    const affected=await repository.bumpRoleMembers(targetId,transaction); await keepActorSession(affected,context,transaction);
    // Audit: önceki ve yeni izin listesi.
    await audit(transaction,context,{action:'users.role.permissions-assigned',entityType:'system.roles',entityId:targetId,
     // Önce/sonra.
     before:{permission_codes:[...current.permission_codes].sort()},after:{permission_codes:input.permissionCodes,affected_users:affected.length}});
    // Güncel rol.
    return {status:200,body:{item:presentRole(await repository.getRole(targetId,transaction))}};
   // Komut sonu.
   });
  // assignPermissions sonu.
  },
  // GET /permissions: izin kataloğu.
  async listPermissions(query) {
   // Sorgu doğrulanır.
   const filter=permissionListQuery(query);
   // Katalog.
   return {items:(await repository.transaction(t=>repository.listPermissions(filter,t))).map(presentPermission)};
  // listPermissions sonu.
  },
  // GET /permissions/:id (izni içeren rollerle).
  async getPermission(id) {
   // Kimlik doğrulanır, izin okunur.
   const value=recordId(id); return {item:presentPermission(found(await repository.transaction(t=>repository.getPermission(value,t))))};
  // getPermission sonu.
  },
 // Servis nesnesi sonu.
 };
// createUsersService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / servis (iş kuralları). Kullanıcı, rol ve izin yönetimi.
 * Her yazma komutu tek transaction'dır: Idempotency-Key kaydı → yönetim kilidi (pg_advisory_xact_lock) → kilitli okuma →
 * sürüm kontrolü (409 VERSION_CONFLICT) → kayıt kuralları (policies.js) → yazma → audit → yanıtın saklanması. Herhangi bir adım
 * hata verirse hepsi geri alınır; audit ve iş verisi birbirinden ayrılamaz. Aynı anahtarla tekrar edilen komut işi tekrarlamaz.
 * Geçici parola: scrypt özeti transaction dışında hesaplanır; idempotency özetine düz parola yerine HMAC parmak izi girer;
 * audit'e parola/özet yazılmaz. Yeni kullanıcı ve parolası sıfırlanan kullanıcı must_change_password=true olur; audit'te bu
 * bayrak 'change_on_next_login' adıyla yazılır (adında 'password' geçen anahtarların değeri audit maskeleyicisince gizlenir).
 * B17: rol bağı, rol etkinliği veya rol izinleri değişince etkilenen kullanıcıların permission_version'ı artar ve açık
 * oturumları bir sonraki istekte düşer; pasife alma ve parola sıfırlama oturumları doğrudan kapatır. İşlemi yapan
 * yöneticinin kendi oturumu keepSession ile açık tutulur.
 * Yetki yükseltme yok (K-072): kullanıcı/rol yönetimi izni olan biri yalnız kendi sahip olduğu izinleri dağıtabilir; kendinden
 * fazla yetkili hesabı (parola sıfırlama, pasife alma/etkinleştirme, düzenleme) veya rolü yönetemez; kendi rollerini değiştiremez.
 * Etkin system_admin ilk iki kuraldan muaftır (kendi rolünden çıkardığı izni geri verebilir).
 * Hedefin yetkisi pasif rolleri de sayar (yeniden etkinleştirilebilirler).
 * Değişiklik içermeyen güncelleme (aynı değerler) kayıt, sürüm ve audit üretmez. Outbox henüz yok; bu komutlar gecikebilen yan
 * etki (bildirim/e-posta) üretmez.
 */
