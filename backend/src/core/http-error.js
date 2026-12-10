// HTTP durum kodu ve makine okunur hata kodu taşıyan ortak hata sınıfı.
export class HttpError extends Error {
 // status: HTTP kodu (400, 401, 403, 404...), code: istemciye dönen hata kodu (ör. NOT_FOUND).
 constructor(status, code) { super(code); this.name='HttpError'; this.status=status; this.code=code; }
// HttpError sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / modüller arası ortak hata tipi.
 * Modüllerin istemciye gösterilebilir hatalarını (geçersiz girdi, kayıt yok, yetki yok) tek tipte taşır. app.js'teki genel
 * hata işleyici bu sınıfı tanır ve yalnız HTTP kodunu ve hata kodunu döner; ham ayrıntı (SQL, adres) asla dönmez.
 * Auth modülünün AuthError sınıfı bundan türetilir; yeni modüller de kendi hatalarını bu sınıfla üretir.
 */
