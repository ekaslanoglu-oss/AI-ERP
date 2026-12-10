// API yanıtında kullanıcı için yalnız izin verilen alanları döndürür (parola özeti vb. asla çıkmaz).
export function presentUser(user) {
 // ID string'e çevrilir (BIGINT hassasiyeti); e-posta, ad, roller ve izinler eklenir.
 return {id:String(user.id),email:user.email,full_name:user.full_name,must_change_password:user.must_change_password===true,
  // Roller ve izinler.
  roles:user.roles,permissions:user.permissions};
// presentUser sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / presenter (yanıt alan filtresi).
 * Mimari kural: "yanıt alan filtresi presenter". API'ye dönen kullanıcı nesnesinde hangi alanların bulunacağı yalnız
 * burada belirlenir (izin listesi yaklaşımı): id, email, full_name, must_change_password, roles, permissions. Yeni bir DB sütunu eklense bile
 * burada eklenmedikçe istemciye sızmaz. ID BIGINT hassasiyeti için string'e çevrilir.
 */
