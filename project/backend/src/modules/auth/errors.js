// Ortak HTTP hata sınıfı; app.js hata işleyicisi bunu tanır.
import { HttpError } from '../../core/http-error.js';
// Auth modülünün HTTP durum kodu ve makine okunur hata kodu taşıyan hata sınıfı.
export class AuthError extends HttpError {
 // status: HTTP kodu (401, 403, 429...), code: istemciye dönen hata kodu (ör. INVALID_CREDENTIALS).
 constructor(status, code) { super(status, code); this.name='AuthError'; }
// AuthError sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / hata tipi.
 * Auth katmanlarının fırlattığı, HTTP durum kodu ve makine okunur kod taşıyan hata sınıfıdır.
 * app.js'teki genel hata işleyici bu sınıfı tanır ve yalnız kodu (INVALID_CREDENTIALS, SESSION_EXPIRED, FORBIDDEN,
 * CSRF_REJECTED, TOO_MANY_ATTEMPTS...) istemciye döner. Frontend (lib/api.js) bu kodları Türkçe mesajlara çevirir.
 * Ayrıntılı neden istemciye söylenmez (ör. "kullanıcı yok" ile "parola yanlış" ayırt edilemez).
 */
