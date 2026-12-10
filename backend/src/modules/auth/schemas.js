// HTTP kodlu hata sınıfı.
import { AuthError } from './errors.js';
// Parola kuralı (12–128 karakter, en çok 512 bayt).
import { validPassword } from './password.js';
// E-postayı doğrular ve normalleştirir (kırpma + küçük harf).
export function emailValue(value) {
 // Metin değilse geçersiz girdi.
 if(typeof value!=='string') throw new AuthError(400,'INVALID_INPUT');
 // Baş/son boşluklar atılır, küçük harfe çevrilir.
 const email=value.trim().toLowerCase();
 // En çok 254 karakter ve basit 'x@y.z' biçimi; aksi halde 400.
 if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError(400,'INVALID_INPUT');
 // Normalleştirilmiş e-posta döner.
 return email;
// emailValue sonu.
}
// Giriş isteği gövdesini doğrular.
export function loginInput(body) {
 // Gövde düz bir nesne olmalı ve yalnız email/password alanlarını içermeli (fazla alan reddedilir).
 if(!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).some(k=>!['email','password'].includes(k)))
  // Biçim hatalıysa 400.
  throw new AuthError(400,'INVALID_INPUT');
 // E-posta doğrulanır.
 const email=emailValue(body.email);
 // Parola boş olmayan metin olmalı; 512 karakter/bayt üstü reddedilir (scrypt'e aşırı yük binmesin).
 if(typeof body.password!=='string' || !body.password.length || body.password.length>512 || Buffer.byteLength(body.password)>512)
  // Geçersiz parola girdisi 400.
  throw new AuthError(400,'INVALID_INPUT');
 // Yalnız doğrulanmış iki alan döner.
 return {email,password:body.password};
// loginInput sonu.
}
// Kendi parolasını değiştirme isteği gövdesini doğrular.
export function passwordChangeInput(body) {
 // Gövde düz nesne olmalı ve yalnız current_password/new_password içermeli.
 if(!body || Array.isArray(body) || typeof body!=='object' || Object.keys(body).some(k=>!['current_password','new_password'].includes(k)))
  // Biçim hatalıysa 400.
  throw new AuthError(400,'INVALID_INPUT');
 // Mevcut parola: boş olmayan metin, en çok 512 bayt (scrypt'e aşırı yük binmesin).
 const current=body.current_password, next=body.new_password;
 // Biçim denetimi.
 if(typeof current!=='string' || !current.length || Buffer.byteLength(current)>512 || typeof next!=='string') throw new AuthError(400,'INVALID_INPUT');
 // Yeni parola kurala uymuyorsa 422 (iş kuralı).
 if(!validPassword(next)) throw new AuthError(422,'PASSWORD_POLICY');
 // Yeni parola eskisiyle aynı olamaz (geçici parola kalıcı hâle gelmesin).
 if(next===current) throw new AuthError(422,'PASSWORD_REUSED');
 // Doğrulanmış iki alan.
 return {currentPassword:current,newPassword:next};
// passwordChangeInput sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / girdi şeması (doğrulama).
 * İstek gövdesi servis katmanına girmeden önce burada doğrulanır ve normalleştirilir.
 * loginInput yalnız email ve password alanlarını kabul eder; fazladan alan (ör. role, is_admin) gelirse istek reddedilir
 * (kitlesel atama / yetki yükseltme koruması). E-posta kırpılıp küçük harfe çevrilir; DB'deki CHECK kısıtıyla aynı kural.
 * Parola 512 baytla sınırlıdır (scrypt'e aşırı yük bindirme saldırısı önlenir).
 * passwordChangeInput yalnız current_password/new_password kabul eder; yeni parola kurala uymazsa 422 PASSWORD_POLICY,
 * mevcut parolayla aynıysa 422 PASSWORD_REUSED (yönetici geçici parolası kalıcı hâle getirilemez).
 * Not: hedef mimaride şemalar Ajv/JSON Schema ile yazılacaktır; şimdilik elle doğrulama.
 */
