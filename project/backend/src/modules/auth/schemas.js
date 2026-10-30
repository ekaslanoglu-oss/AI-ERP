// HTTP kodlu hata sınıfı.
import { AuthError } from './errors.js';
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

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / girdi şeması (doğrulama).
 * İstek gövdesi servis katmanına girmeden önce burada doğrulanır ve normalleştirilir.
 * loginInput yalnız email ve password alanlarını kabul eder; fazladan alan (ör. role, is_admin) gelirse istek reddedilir
 * (kitlesel atama / yetki yükseltme koruması). E-posta kırpılıp küçük harfe çevrilir; DB'deki CHECK kısıtıyla aynı kural.
 * Parola 512 baytla sınırlıdır (scrypt'e aşırı yük bindirme saldırısı önlenir).
 * Not: hedef mimaride şemalar Ajv/JSON Schema ile yazılacaktır; şimdilik elle doğrulama.
 */
