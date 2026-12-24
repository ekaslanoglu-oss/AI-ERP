// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı (çağıranın transaction'ında).
import { appendAudit } from '../../core/audit/append.js';
// Etkin transaction zorunluluğu (yazma fonksiyonları).
import { requireTransaction } from '../../core/transaction.js';
// Kullanıcı listesinde izinli sıralama → SQL ifadesi (istemciden sütun adı alınmaz).
const USER_ORDER=Object.freeze({full_name:'u.full_name',email:'u.email',created_at:'u.created_at'});
// LIKE özel karakterleri ('\', '%', '_') kaçışlanır; arama metni desen olarak yorumlanmaz (ortak yardımcı).
import { likePattern } from '../../core/validation.js';
// Kullanıcı satırının ortak sütunları ve rolleri (JSON dizi, koda göre sıralı).
const USER_COLUMNS=`u.id::text AS id,u.email,u.full_name,u.employee_no,u.active,u.must_change_password,u.version,u.created_at,u.updated_at,
 COALESCE((SELECT json_agg(json_build_object('id',r.id::text,'code',r.code,'name',r.name,'active',r.active) ORDER BY r.code)
  FROM system.user_roles ur JOIN system.roles r ON r.id=ur.role_id WHERE ur.user_id=u.id),'[]'::json) AS roles`;
// Rol satırının ortak sütunları: izin ve kullanıcı sayıları.
const ROLE_COLUMNS=`r.id::text AS id,r.code,r.name,r.active,r.version,r.created_at,r.updated_at,
 (SELECT count(*)::int FROM system.role_permissions rp WHERE rp.role_id=r.id) AS permission_count,
 (SELECT count(*)::int FROM system.user_roles ur WHERE ur.role_id=r.id) AS user_count`;
// users modülünün tüm DB erişimi; SQL yalnız bu katmanda bulunur.
export function createUsersRepository(db) {
 // Parametreli sorgu yardımcısı: değerler :ad yer tutucularına güvenli şekilde konur, satırlar döner.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Yazma sorgusu: transaction zorunlu.
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 // Repository fonksiyonları.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Kullanıcı/rol yönetimi komutlarını sıraya sokar (son yönetici denetimi yarışsız olsun). Transaction sonunda bırakılır.
  async lockAdministration(transaction) {
   // Sabit anahtarlı danışma kilidi.
   await write("SELECT pg_advisory_xact_lock(hashtextextended('users.administration',0))",{},transaction);
  // lockAdministration sonu.
  },
  // Süzgeçli kullanıcı sayfası ve toplam sayı.
  async listUsers(filter,transaction) {
   // Koşullar ve parametreler.
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   // Arama: e-posta, ad veya sicil no içinde (büyük/küçük harf duyarsız).
   if(filter.q){where.push(`(u.email ILIKE :q OR u.full_name ILIKE :q OR u.employee_no ILIKE :q)`);replacements.q=likePattern(filter.q);}
   // Etkinlik süzgeci.
   if(filter.active!==null){where.push('u.active=:active');replacements.active=filter.active;}
   // Rol süzgeci: bu koda sahip rolü olan kullanıcılar.
   if(filter.role){where.push(`EXISTS (SELECT 1 FROM system.user_roles fr JOIN system.roles frr ON frr.id=fr.role_id WHERE fr.user_id=u.id AND frr.code=:role)`);replacements.role=filter.role;}
   // WHERE metni.
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Sıralama yalnız allowlist'ten; eşitlikte kimliğe göre (kararlı sayfalama).
   const order=`${USER_ORDER[filter.sort]} ${filter.order==='desc'?'DESC':'ASC'}, u.id ${filter.order==='desc'?'DESC':'ASC'}`;
   // Sayfa satırları.
   const items=await query(`SELECT ${USER_COLUMNS} FROM system.users u ${sql} ORDER BY ${order} LIMIT :limit OFFSET :offset`,replacements,transaction);
   // Toplam (aynı süzgeç).
   const [{total}]=await query(`SELECT count(*)::int AS total FROM system.users u ${sql}`,replacements,transaction);
   // Sayfa ve toplam.
   return {items,total};
  // listUsers sonu.
  },
  // Tek kullanıcı (rolleriyle); lock verilirse satır kilitlenir.
  async getUser(id,transaction,{lock=false}={}) {
   // Kilitli okumada önce satır kilitlenir (rol alt sorgusu kilitlenmez).
   // NO KEY: tekrar istek kaydı (created_by) kişinin kendi satırını paylaşımlı tutar; tam kilit, birbirini aynı anda değiştiren iki yöneticide kilitlenme (500) yapar.
   if(lock) await write('SELECT id FROM system.users WHERE id=CAST(:id AS bigint) FOR NO KEY UPDATE',{id},transaction);
   // Kullanıcı satırı.
   const rows=await query(`SELECT ${USER_COLUMNS} FROM system.users u WHERE u.id=CAST(:id AS bigint)`,{id},transaction);
   // Satır veya null.
   return rows[0]??null;
  // getUser sonu.
  },
  // E-posta başka bir kullanıcıda var mı?
  async emailTaken(email,transaction) {
   // Var olan satır sayısı.
   return (await query('SELECT 1 FROM system.users WHERE email=:email',{email},transaction)).length>0;
  // emailTaken sonu.
  },
  // Sicil no başka bir kullanıcıda var mı? (excludeId: kendisi hariç)
  async employeeNoTaken(employeeNo,excludeId,transaction) {
   // Kendisi hariç eşleşen satır.
   return (await query(`SELECT 1 FROM system.users WHERE employee_no=:employeeNo AND (CAST(:excludeId AS bigint) IS NULL OR id<>CAST(:excludeId AS bigint))`,
    // Parametreler.
    {employeeNo,excludeId:excludeId??null},transaction)).length>0;
  // employeeNoTaken sonu.
  },
  // Kodlara göre roller.
  async rolesByCodes(codes,transaction) {
   // Boş listede sorgu yok.
   if(!codes.length) return [];
   // Eşleşen roller.
   return query('SELECT id::text AS id,code,name,active FROM system.roles WHERE code IN (:codes) ORDER BY code',{codes},transaction);
  // rolesByCodes sonu.
  },
  // Etkin sistem yöneticileri: etkin kullanıcı + etkin system_admin rolü (kimlik listesi).
  async activeAdminIds(roleCode,transaction) {
   // Kimlikler metin olarak.
   const rows=await query(`SELECT u.id::text AS id FROM system.users u JOIN system.user_roles ur ON ur.user_id=u.id
    JOIN system.roles r ON r.id=ur.role_id WHERE u.active=true AND r.active=true AND r.code=:roleCode ORDER BY u.id`,{roleCode},transaction);
   // Kimlik listesi.
   return rows.map(row=>row.id);
  // activeAdminIds sonu.
  },
  // Rollerin (etkin veya pasif) izin kodları: yetki devri denetimi (sahip olunmayan izin verilemez).
  async permissionsOfRoles(roleIds,transaction) {
   // Rol yoksa izin yok.
   if(!roleIds.length) return [];
   // Tekrarsız kod listesi.
   return (await query(`SELECT DISTINCT p.code FROM system.role_permissions rp JOIN system.permissions p ON p.id=rp.permission_id
    WHERE rp.role_id IN (:roleIds) ORDER BY p.code`,{roleIds},transaction)).map(row=>row.code);
  // permissionsOfRoles sonu.
  },
  // Kullanıcıya atanmış bütün rollerin (pasifler dahil; yeniden etkinleştirilebilirler) izin kodları: daha yetkili hesap denetimi.
  async userPermissionCodes(userId,transaction) {
   // Tekrarsız kod listesi.
   return (await query(`SELECT DISTINCT p.code FROM system.user_roles ur JOIN system.role_permissions rp ON rp.role_id=ur.role_id
    JOIN system.permissions p ON p.id=rp.permission_id WHERE ur.user_id=CAST(:userId AS bigint) ORDER BY p.code`,{userId},transaction)).map(row=>row.code);
  // userPermissionCodes sonu.
  },
  // Yeni kullanıcı (geçici parolayla, zorunlu parola değişikliği açık).
  async insertUser({email,fullName,employeeNo,passwordHash,actorId},transaction) {
   // Satırlar: (1) sütunlar, (2) değerler, (3) yeni kimlik.
   const [row]=await write(`INSERT INTO system.users(created_by,updated_by,email,password_hash,full_name,employee_no,must_change_password)
    VALUES(:actorId,:actorId,:email,:passwordHash,:fullName,:employeeNo,true) RETURNING id::text AS id`,{actorId,email,passwordHash,fullName,employeeNo},transaction);
   // Yeni kimlik.
   return row.id;
  // insertUser sonu.
  },
  // Kullanıcının rollerini verilen listeye eşitler; eklenen ve kaldırılan bağları döndürür.
  async setUserRoles(userId,roleIds,actorId,transaction) {
   // Mevcut bağlar kilitlenerek okunur.
   const current=await write(`SELECT ur.id::text AS id,ur.role_id::text AS role_id,r.code FROM system.user_roles ur JOIN system.roles r ON r.id=ur.role_id
    WHERE ur.user_id=CAST(:userId AS bigint) ORDER BY r.code FOR UPDATE OF ur`,{userId},transaction);
   // Kaldırılacak bağlar: yeni listede olmayanlar.
   const removed=current.filter(link=>!roleIds.includes(link.role_id));
   // Eklenecek roller: mevcutta olmayanlar.
   const existing=new Set(current.map(link=>link.role_id)), added=[];
   // Kaldırma.
   for(const link of removed) await write('DELETE FROM system.user_roles WHERE id=CAST(:id AS bigint) RETURNING id',{id:link.id},transaction);
   // Ekleme.
   for(const roleId of roleIds) if(!existing.has(roleId)) {
    // Yeni bağ.
    const [row]=await write(`INSERT INTO system.user_roles(created_by,updated_by,user_id,role_id) VALUES(:actorId,:actorId,CAST(:userId AS bigint),CAST(:roleId AS bigint))
     RETURNING id::text AS id,role_id::text AS role_id`,{actorId,userId,roleId},transaction);
    // Eklenenler listesine.
    added.push(row);
   // Ekleme döngüsü sonu.
   }
   // Değişiklikler.
   return {added,removed};
  // setUserRoles sonu.
  },
  // Kullanıcı alanlarını iyimser kilitle günceller; sürüm uymazsa null.
  async updateUser(id,version,fields,actorId,transaction) {
   // Güncellenebilir alanlar (allowlist) ve parametreleri.
   const sets=[],replacements={id,version,actorId};
   // Ad soyad.
   if(fields.fullName!==undefined){sets.push('full_name=:fullName');replacements.fullName=fields.fullName;}
   // Sicil no.
   if(fields.employeeNo!==undefined){sets.push('employee_no=:employeeNo');replacements.employeeNo=fields.employeeNo;}
   // Etkinlik.
   if(fields.active!==undefined){sets.push('active=:active');replacements.active=fields.active;}
   // Geçici parola: özet yazılır ve zorunlu değişiklik açılır.
   if(fields.passwordHash!==undefined){sets.push('password_hash=:passwordHash','must_change_password=true');replacements.passwordHash=fields.passwordHash;}
   // Rol/etkinlik değiştiyse izin sürümü artar (eski oturumlar düşer).
   if(fields.bumpPermissionVersion) sets.push('permission_version=permission_version+1');
   // Ortak alanlar: sürüm, zaman, güncelleyen.
   sets.push('version=version+1','updated_at=now()','updated_by=:actorId');
   // Sürüm eşleşmezse satır güncellenmez.
   const rows=await write(`UPDATE system.users SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,replacements,transaction);
   // Güncellenen satır veya null.
   return rows[0]??null;
  // updateUser sonu.
  },
  // Kullanıcının bütün açık oturumlarını kapatır; kapatılan sayıyı döndürür.
  async revokeUserSessions(userId,transaction) {
   // Açık oturumlar iptal edilir.
   const rows=await write(`UPDATE system.sessions SET revoked_at=now(),updated_at=now() WHERE user_id=CAST(:userId AS bigint) AND revoked_at IS NULL RETURNING id`,{userId},transaction);
   // Sayı.
   return rows.length;
  // revokeUserSessions sonu.
  },
  // Rolün bütün üyelerinin izin sürümünü artırır (eski izinlerle açılmış oturumlar düşer); etkilenen kimlikleri döndürür.
  async bumpRoleMembers(roleId,transaction) {
   // Üyelerin sürümü artar.
   const rows=await write(`UPDATE system.users SET permission_version=permission_version+1,updated_at=now()
    WHERE id IN (SELECT user_id FROM system.user_roles WHERE role_id=CAST(:roleId AS bigint)) RETURNING id::text AS id`,{roleId},transaction);
   // Kimlikler.
   return rows.map(row=>row.id);
  // bumpRoleMembers sonu.
  },
  // İşlemi yapan kişinin bu oturumunu güncel izin sürümüne taşır (kendi rolünü değiştiren yönetici çıkış yapmasın).
  async keepSession(sessionId,transaction) {
   // Yalnız açık oturum güncellenir.
   await write(`UPDATE system.sessions s SET permission_version=u.permission_version,updated_at=now() FROM system.users u
    WHERE s.id=CAST(:sessionId AS bigint) AND u.id=s.user_id AND s.revoked_at IS NULL RETURNING s.id`,{sessionId},transaction);
  // keepSession sonu.
  },
  // Süzgeçli rol sayfası ve toplam.
  async listRoles(filter,transaction) {
   // Koşullar ve parametreler.
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   // Arama: kod veya ad.
   if(filter.q){where.push('(r.code ILIKE :q OR r.name ILIKE :q)');replacements.q=likePattern(filter.q);}
   // Etkinlik süzgeci.
   if(filter.active!==null){where.push('r.active=:active');replacements.active=filter.active;}
   // WHERE metni.
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Sayfa (koda göre sıralı).
   const items=await query(`SELECT ${ROLE_COLUMNS} FROM system.roles r ${sql} ORDER BY r.code,r.id LIMIT :limit OFFSET :offset`,replacements,transaction);
   // Toplam.
   const [{total}]=await query(`SELECT count(*)::int AS total FROM system.roles r ${sql}`,replacements,transaction);
   // Sayfa ve toplam.
   return {items,total};
  // listRoles sonu.
  },
  // Tek rol ve izin kodları; lock verilirse satır kilitlenir.
  async getRole(id,transaction,{lock=false}={}) {
   // Kilitli okuma.
   if(lock) await write('SELECT id FROM system.roles WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   // Rol satırı.
   const [role]=await query(`SELECT ${ROLE_COLUMNS} FROM system.roles r WHERE r.id=CAST(:id AS bigint)`,{id},transaction);
   // Yoksa null.
   if(!role) return null;
   // İzin kodları (sıralı).
   const permissions=await query(`SELECT p.code FROM system.role_permissions rp JOIN system.permissions p ON p.id=rp.permission_id
    WHERE rp.role_id=CAST(:id AS bigint) ORDER BY p.code`,{id},transaction);
   // Rol + izin kodları.
   return {...role,permission_codes:permissions.map(row=>row.code)};
  // getRole sonu.
  },
  // Rol kodu kullanılıyor mu?
  async roleCodeTaken(code,transaction) {
   // Eşleşen satır.
   return (await query('SELECT 1 FROM system.roles WHERE code=:code',{code},transaction)).length>0;
  // roleCodeTaken sonu.
  },
  // Yeni rol.
  async insertRole({code,name,actorId},transaction) {
   // Satırlar: (1) sütunlar, (2) değerler, (3) yeni kimlik.
   const [row]=await write(`INSERT INTO system.roles(created_by,updated_by,code,name,active) VALUES(:actorId,:actorId,:code,:name,true)
    RETURNING id::text AS id`,{actorId,code,name},transaction);
   // Yeni kimlik.
   return row.id;
  // insertRole sonu.
  },
  // Rolü izin bağlarıyla siler (kullanıcı bağı varsa FK reddeder; servis önceden denetler). Silinen satır veya null.
  async deleteRole(id,version,transaction) {
   const [role]=await write('SELECT id FROM system.roles WHERE id=CAST(:id AS bigint) AND version=:version FOR UPDATE',{id,version},transaction);
   if(!role) return null;
   await write('DELETE FROM system.role_permissions WHERE role_id=CAST(:id AS bigint) RETURNING id',{id},transaction);
   const rows=await write('DELETE FROM system.roles WHERE id=CAST(:id AS bigint) RETURNING id::text AS id',{id},transaction);
   return rows[0]??null;
  },
  // Rol alanlarını iyimser kilitle günceller; sürüm uymazsa null.
  async updateRole(id,version,fields,actorId,transaction) {
   // Güncellenebilir alanlar (allowlist).
   const sets=[],replacements={id,version,actorId};
   // Ad.
   if(fields.name!==undefined){sets.push('name=:name');replacements.name=fields.name;}
   // Etkinlik.
   if(fields.active!==undefined){sets.push('active=:active');replacements.active=fields.active;}
   // Ortak alanlar.
   sets.push('version=version+1','updated_at=now()','updated_by=:actorId');
   // Sürüm eşleşmezse güncellenmez.
   const rows=await write(`UPDATE system.roles SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,replacements,transaction);
   // Güncellenen satır veya null.
   return rows[0]??null;
  // updateRole sonu.
  },
  // Kodlara göre izinler.
  async permissionsByCodes(codes,transaction) {
   // Boş listede sorgu yok.
   if(!codes.length) return [];
   // Eşleşen izinler.
   return query('SELECT id::text AS id,code FROM system.permissions WHERE code IN (:codes) ORDER BY code',{codes},transaction);
  // permissionsByCodes sonu.
  },
  // Rolün izinlerini verilen listeye eşitler; eklenen/kaldırılan bağları döndürür.
  async setRolePermissions(roleId,permissionIds,actorId,transaction) {
   // Mevcut bağlar kilitlenerek okunur.
   const current=await write(`SELECT id::text AS id,permission_id::text AS permission_id FROM system.role_permissions WHERE role_id=CAST(:roleId AS bigint) FOR UPDATE`,{roleId},transaction);
   // Kaldırılacaklar.
   const removed=current.filter(link=>!permissionIds.includes(link.permission_id));
   // Mevcut izin kimlikleri.
   const existing=new Set(current.map(link=>link.permission_id)), added=[];
   // Kaldırma.
   for(const link of removed) await write('DELETE FROM system.role_permissions WHERE id=CAST(:id AS bigint) RETURNING id',{id:link.id},transaction);
   // Ekleme.
   for(const permissionId of permissionIds) if(!existing.has(permissionId)) {
    // Yeni bağ.
    const [row]=await write(`INSERT INTO system.role_permissions(created_by,updated_by,role_id,permission_id) VALUES(:actorId,:actorId,CAST(:roleId AS bigint),CAST(:permissionId AS bigint))
     RETURNING id::text AS id,permission_id::text AS permission_id`,{actorId,roleId,permissionId},transaction);
    // Eklenenler.
    added.push(row);
   // Ekleme döngüsü sonu.
   }
   // Değişiklikler.
   return {added,removed};
  // setRolePermissions sonu.
  },
  // İzin kataloğu (arama isteğe bağlı) ve her iznin kaç rolde olduğu.
  async listPermissions(filter,transaction) {
   // Arama koşulu.
   const sql=filter.q?'WHERE (p.code ILIKE :q OR p.description ILIKE :q)':'';
   // Koda göre sıralı katalog.
   return query(`SELECT p.id::text AS id,p.code,p.description,(SELECT count(*)::int FROM system.role_permissions rp WHERE rp.permission_id=p.id) AS role_count
    FROM system.permissions p ${sql} ORDER BY p.code`,filter.q?{q:likePattern(filter.q)}:{},transaction);
  // listPermissions sonu.
  },
  // Tek izin ve onu içeren roller.
  async getPermission(id,transaction) {
   // İzin satırı.
   const [permission]=await query('SELECT p.id::text AS id,p.code,p.description FROM system.permissions p WHERE p.id=CAST(:id AS bigint)',{id},transaction);
   // Yoksa null.
   if(!permission) return null;
   // Bu izni içeren roller.
   const roles=await query(`SELECT r.id::text AS id,r.code,r.name,r.active FROM system.role_permissions rp JOIN system.roles r ON r.id=rp.role_id
    WHERE rp.permission_id=CAST(:id AS bigint) ORDER BY r.code`,{id},transaction);
   // İzin + roller.
   return {...permission,roles,role_count:roles.length};
  // getPermission sonu.
  },
  // Denetim izine kayıt ekler (iş transaction'ında).
  audit:(entry,transaction)=>appendAudit(transaction,entry),
 // Repository nesnesi sonu.
 };
// createUsersRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / repository (veri erişimi). Mimari kural: "SQL repository"; servis SQL bilmez.
 * Tüm sorgular parametrelidir; sıralama yalnız USER_ORDER allowlist'inden gelir; LIKE araması kaçışlanır (desen enjeksiyonu yok).
 * Yazma fonksiyonları etkin transaction olmadan çalışmaz (requireTransaction). lockAdministration, kullanıcı/rol komutlarını
 * pg_advisory_xact_lock ile sıraya sokar: "son yönetici" gibi birden çok satıra bakan kurallar eşzamanlı iki komutla aşılamaz.
 * İyimser kilit: updateUser/updateRole yalnız istemcinin gördüğü version eşleşirse yazar ve version'ı artırır; aksi halde null
 * döner (servis 409 VERSION_CONFLICT üretir). Auth'un parola değişikliği de users.version'ı artırır.
 * İzin sürümü (permission_version): rol/izin/etkinlik değişince artırılır; auth'un oturum sorgusu eski sürümlü oturumu reddeder
 * (B17). keepSession, işlemi yapan kişinin kendi oturumunu yeni sürüme taşır.
 * Rol ve izin bağları (user_roles, role_permissions) tam liste olarak eşitlenir; eklenen/kaldırılan bağlar audit için döner.
 */
