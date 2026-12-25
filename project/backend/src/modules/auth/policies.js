// HTTP kodlu auth hata sınıfı.
import { AuthError } from './errors.js';
// Belirli bir izin kodu gerektiren Express ara katmanı üretir.
export function requirePermission(code) {
 // Route'tan önce çalışan fonksiyon.
 return (req,_res,next)=>{
  // Oturum doğrulanmamışsa 401.
  if(!req.auth) return next(new AuthError(401,'SESSION_REQUIRED'));
  // Geçici parolayla giren kullanıcı parolasını değiştirmeden hiçbir izinli işlem yapamaz (fail-closed).
  if(req.auth.must_change_password!==false) return next(new AuthError(403,'PASSWORD_CHANGE_REQUIRED'));
  // Kullanıcının izin listesinde bu kod yoksa 403.
  if(!req.auth.permissions.includes(code)) return next(new AuthError(403,'FORBIDDEN'));
  // İzin var; bir sonraki işleyiciye geç.
  next();
 // Ara katman sonu.
 };
// requirePermission sonu.
}
// Belirli izin istemeyen ama geçerli oturum isteyen uçlar (ör. bildirimler; içerik kişinin izinlerine göre süzülür).
export function requireSession(req,_res,next) {
 if(!req.auth) return next(new AuthError(401,'SESSION_REQUIRED'));
 // Geçici parolayla giren kullanıcıya kapalı (requirePermission ile aynı kural).
 if(req.auth.must_change_password!==false) return next(new AuthError(403,'PASSWORD_CHANGE_REQUIRED'));
 next();
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / yetki politikası (endpoint izni).
 * Mimari kural: "satır izni policies". requirePermission, route seviyesinde izin kodu denetler: oturum yoksa 401,
 * izin yoksa 403. Rol adına göre kısa yol yoktur; yönetici de olsa izin kodu gerekir.
 * Zorunlu parola değişikliği: req.auth.must_change_password açıkça false değilse (true veya bilinmiyor) 403
 * PASSWORD_CHANGE_REQUIRED döner. Bu yüzden izin gerektiren her uç, kullanıcı geçici parolasını değiştirene kadar kapalıdır;
 * yalnız /auth/me ve /auth/password/change (izin gerektirmez) açık kalır.
 * İzinler req.auth'tan okunur; req.auth her istekte DB'den taze doldurulduğu için rol/izin değişikliği hemen etkilidir.
 * İleride kayıt bazlı (satır) yetki kuralları da bu katmana eklenecektir.
 */
