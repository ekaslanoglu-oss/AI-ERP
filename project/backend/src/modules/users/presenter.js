// Tarihleri ISO metnine çevirir (sürücü Date döndürür).
const iso=value=>value instanceof Date?value.toISOString():value??null;
// Rol özetini izinli alanlarla döndürür.
const roleSummary=role=>({id:String(role.id),code:role.code,name:role.name,active:role.active===true});
// Kullanıcıyı API yanıtına uygun alanlarla döndürür (parola özeti, PIN, izin sürümü asla çıkmaz).
export function presentUser(row) {
 // Kimlik, e-posta, ad, sicil, durumlar, roller, sürüm ve zamanlar.
 return {id:String(row.id),email:row.email,full_name:row.full_name,employee_no:row.employee_no??null,active:row.active===true,
  // Zorunlu parola değişikliği bekleniyor mu (yönetici ekranında gösterilir).
  must_change_password:row.must_change_password===true,
  // Roller koda göre sıralı gelir.
  roles:(row.roles??[]).map(roleSummary),
  // İyimser kilit sürümü ve zamanlar.
  version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
// presentUser sonu.
}
// Rolü API yanıtına uygun alanlarla döndürür; ayrıntıda izin kodları da bulunur.
export function presentRole(row) {
 // Temel alanlar ve sayılar.
 const role={id:String(row.id),code:row.code,name:row.name,active:row.active===true,version:row.version,
  // İzin ve kullanıcı sayıları.
  permission_count:row.permission_count??0,user_count:row.user_count??0,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
 // Ayrıntı okumasında izin kodları eklenir.
 return row.permission_codes?{...role,permission_codes:[...row.permission_codes]}:role;
// presentRole sonu.
}
// İzni API yanıtına uygun alanlarla döndürür; ayrıntıda onu içeren roller de bulunur.
export function presentPermission(row) {
 // Temel alanlar.
 const permission={id:String(row.id),code:row.code,description:row.description,role_count:row.role_count??0};
 // Ayrıntı okumasında roller eklenir.
 return row.roles?{...permission,roles:row.roles.map(roleSummary)}:permission;
// presentPermission sonu.
}
// Sayfalı liste yanıtı.
export const presentPage=(page,present,filter)=>({items:page.items.map(present),total:page.total,limit:filter.limit,offset:filter.offset});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / presenter (yanıt alan filtresi). Mimari kural: "yanıt alan filtresi presenter".
 * İzin listesi yaklaşımı: yanıta yalnız burada sayılan alanlar girer. password_hash, pin_hash, permission_version, locked_until
 * ve notice_* alanları hiçbir yanıtta yoktur; yeni bir DB sütunu buraya eklenmedikçe istemciye sızmaz.
 * Komut yanıtları core.idempotency_records'a da yazıldığı için bu filtre saklanan yanıtı da korur.
 * BIGINT kimlikler string, zamanlar ISO metnidir. version, istemcinin sonraki güncellemede göndermesi gereken sürümdür.
 */
