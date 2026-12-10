// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// E-posta normalleştirme ve parola kuralı auth modülüyle birebir aynı (public index üzerinden).
import { emailValue, validPassword } from '../auth/index.js';
// BIGINT kimlik metni: 1–18 hane (BIGINT sınırını aşamaz).
const ID=/^[1-9][0-9]{0,17}$/;
// Rol kodu: küçük harfle başlar; 2–64 karakter (DB CHECK: ^[a-z][a-z0-9_.-]*$).
const ROLE_CODE=/^[a-z][a-z0-9_.-]{1,63}$/;
// İzin kodu: DB CHECK ile aynı karakterler, en çok 100 karakter.
const PERMISSION_CODE=/^[a-z][a-z0-9_.-]{0,99}$/;
// Sicil no: harf/rakamla başlar; harf, rakam, boşluk, '.', '_', '/', '-' içerebilir.
const EMPLOYEE_NO=/^[\p{L}\p{N}][\p{L}\p{N} ._/-]{0,49}$/u;
// Kontrol karakterleri (satır sonu, sekme vb.) ad ve açıklama alanlarında kabul edilmez.
const CONTROL=/[\u0000-\u001f\u007f]/;
// Hata kısayolu: 400 ve alan bazlı kod.
const bad=code=>new HttpError(400,code);
// Gövde düz nesne olmalı ve yalnız izinli alanları içermeli.
function plainBody(body,keys) {
 // Dizi, null veya ilkel değer reddedilir.
 if(!body || typeof body!=='object' || Array.isArray(body)) throw bad('INVALID_INPUT');
 // Bilinmeyen alan (ör. password_hash, active, permission_version) reddedilir: kitlesel atama koruması.
 if(Object.keys(body).some(key=>!keys.includes(key))) throw bad('UNKNOWN_FIELD');
 // Doğrulanmış gövde.
 return body;
// plainBody sonu.
}
// İyimser kilit sürümü: istemcinin gördüğü sürüm (0 veya pozitif tam sayı).
function versionValue(value) {
 // Tam sayı değilse veya sınır dışıysa 400.
 if(!Number.isInteger(value) || value<0 || value>2147483647) throw bad('INVALID_VERSION');
 // Sürüm.
 return value;
// versionValue sonu.
}
// Ad soyad: kırpılır, 1–120 karakter, kontrol karakteri yok.
function fullNameValue(value) {
 // Metin değilse 400.
 if(typeof value!=='string') throw bad('INVALID_FULL_NAME');
 // Baş/son boşluk atılır.
 const text=value.trim();
 // Boş, uzun veya kontrol karakterli ad reddedilir.
 if(!text.length || [...text].length>120 || CONTROL.test(text)) throw bad('INVALID_FULL_NAME');
 // Ad soyad.
 return text;
// fullNameValue sonu.
}
// Sicil no: null/boş → null; doluysa kırpılmış ve biçimi uygun metin.
function employeeNoValue(value) {
 // Boş değer sicil numarasını kaldırır.
 if(value===null || (typeof value==='string' && !value.trim())) return null;
 // Metin değilse veya biçim uymazsa 400.
 if(typeof value!=='string' || !EMPLOYEE_NO.test(value.trim())) throw bad('INVALID_EMPLOYEE_NO');
 // Sicil no.
 return value.trim();
// employeeNoValue sonu.
}
// E-posta: auth ile aynı normalleştirme; hata kodu bu modüle özgü.
function emailField(value) {
 // auth kuralı hata fırlatırsa alan bazlı koda çevrilir.
 try { return emailValue(value); } catch { throw bad('INVALID_EMAIL'); }
// emailField sonu.
}
// Geçici parola: auth parola kuralı (12–128 karakter).
function temporaryPasswordValue(value) {
 // Metin değilse biçim hatası.
 if(typeof value!=='string') throw bad('INVALID_INPUT');
 // Kurala uymuyorsa 422 (giriş ekranındaki kuralla aynı).
 if(!validPassword(value)) throw new HttpError(422,'PASSWORD_POLICY');
 // Parola (özetlenmeden önce yalnız bellekte).
 return value;
// temporaryPasswordValue sonu.
}
// Kod listesi: tekrarsız, biçimi uygun, sınırlı sayıda; sıralı döner.
function codeList(value,pattern,max,code) {
 // Dizi olmalı ve sınırı aşmamalı.
 if(!Array.isArray(value) || value.length>max) throw bad(code);
 // Her eleman biçime uygun metin olmalı.
 if(value.some(item=>typeof item!=='string' || !pattern.test(item))) throw bad(code);
 // Aynı kod iki kez verilemez (istemci hatası gizlenmez).
 if(new Set(value).size!==value.length) throw bad(code);
 // Sıralı kopya (karşılaştırma ve audit kararlı olsun).
 return [...value].sort();
// codeList sonu.
}
// İsteğe bağlı açıklama/neden: boşsa null; en çok 500 karakter.
function reasonValue(value) {
 // Verilmemiş veya boş.
 if(value===undefined || value===null || (typeof value==='string' && !value.trim())) return null;
 // Metin değilse veya uzunsa 400.
 if(typeof value!=='string' || [...value.trim()].length>500) throw bad('INVALID_REASON');
 // Kırpılmış neden.
 return value.trim();
// reasonValue sonu.
}
// Rol adı: 1–120 karakter, kontrol karakteri yok.
function roleNameValue(value) {
 // Metin değilse 400.
 if(typeof value!=='string') throw bad('INVALID_ROLE_NAME');
 // Kırpılır.
 const text=value.trim();
 // Boş, uzun veya kontrol karakterli ad reddedilir.
 if(!text.length || [...text].length>120 || CONTROL.test(text)) throw bad('INVALID_ROLE_NAME');
 // Rol adı.
 return text;
// roleNameValue sonu.
}
// Yol parametresindeki kayıt kimliği; geçersiz biçim kayıt yok sayılır (404).
export function recordId(value) {
 // Biçim uymazsa 404 (var olmayan kayıtla aynı yanıt).
 if(typeof value!=='string' || !ID.test(value)) throw new HttpError(404,'NOT_FOUND');
 // Kimlik metni.
 return value;
// recordId sonu.
}
// Sorgu parametresi: yalnız izinli anahtarlar ve tekil metin değerler.
function onlyQuery(query,keys) {
 // Bilinmeyen parametre reddedilir.
 for(const key of Object.keys(query)) if(!keys.includes(key)) throw bad('INVALID_FILTER');
 // Dizi/nesne değer reddedilir.
 for(const key of keys) if(query[key]!==undefined && typeof query[key]!=='string') throw bad('INVALID_FILTER');
// onlyQuery sonu.
}
// Sayfalama: limit 1–100 (varsayılan 50), offset 0–100000 (varsayılan 0).
function paging(query) {
 // Limit.
 const limit=query.limit===undefined?50:Number(query.limit);
 // Offset.
 const offset=query.offset===undefined?0:Number(query.offset);
 // Yalnız rakamlardan oluşan, sınırlar içindeki değerler.
 if((query.limit!==undefined && !/^[0-9]{1,3}$/.test(query.limit)) || limit<1 || limit>100) throw bad('INVALID_FILTER');
 // Offset biçimi ve sınırı.
 if((query.offset!==undefined && !/^[0-9]{1,6}$/.test(query.offset)) || offset>100000) throw bad('INVALID_FILTER');
 // Doğrulanmış sayfalama.
 return {limit,offset};
// paging sonu.
}
// Arama metni: 1–100 karakter; boşsa süzgeç yok.
function searchText(value) {
 // Verilmemiş veya boş.
 if(value===undefined || !value.trim()) return null;
 // Uzun veya kontrol karakterli arama reddedilir.
 if([...value.trim()].length>100 || CONTROL.test(value)) throw bad('INVALID_FILTER');
 // Kırpılmış arama metni.
 return value.trim();
// searchText sonu.
}
// Etkinlik süzgeci: 'true' / 'false' / yok.
function activeFilter(value) {
 // Verilmemişse süzgeç yok.
 if(value===undefined) return null;
 // Yalnız iki değer kabul edilir.
 if(value!=='true' && value!=='false') throw bad('INVALID_FILTER');
 // Mantıksal değer.
 return value==='true';
// activeFilter sonu.
}
// Kullanıcı listesinde izinli sıralamalar (SQL'e yalnız bu anahtarlar gider; sütun adı istemciden alınmaz).
export const USER_SORTS=Object.freeze(['full_name','email','created_at']);
// GET /users sorgu parametreleri.
export function userListQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['q','active','role','sort','order','limit','offset']);
 // Sıralama allowlist'i.
 const sort=query.sort??'full_name'; if(!USER_SORTS.includes(sort)) throw bad('INVALID_FILTER');
 // Yön allowlist'i.
 const order=query.order??'asc'; if(!['asc','desc'].includes(order)) throw bad('INVALID_FILTER');
 // Rol süzgeci biçimi.
 if(query.role!==undefined && !ROLE_CODE.test(query.role)) throw bad('INVALID_FILTER');
 // Doğrulanmış süzgeçler.
 return {q:searchText(query.q),active:activeFilter(query.active),role:query.role??null,sort,order,...paging(query)};
// userListQuery sonu.
}
// GET /roles sorgu parametreleri.
export function roleListQuery(query={}) {
 // İzinli parametreler.
 onlyQuery(query,['q','active','limit','offset']);
 // Doğrulanmış süzgeçler (sıralama sabit: rol kodu).
 return {q:searchText(query.q),active:activeFilter(query.active),...paging(query)};
// roleListQuery sonu.
}
// GET /permissions sorgu parametreleri (katalog küçük; sayfalama yok, yalnız arama).
export function permissionListQuery(query={}) {
 // İzinli parametre.
 onlyQuery(query,['q']);
 // Arama metni.
 return {q:searchText(query.q)};
// permissionListQuery sonu.
}
// POST /users gövdesi.
export function createUserInput(body) {
 // İzinli alanlar.
 plainBody(body,['email','full_name','employee_no','temporary_password','role_codes']);
 // Alanlar doğrulanır; roller verilmezse boş liste.
 return {email:emailField(body.email),fullName:fullNameValue(body.full_name),employeeNo:employeeNoValue(body.employee_no??null),
  // Geçici parola ve roller.
  temporaryPassword:temporaryPasswordValue(body.temporary_password),roleCodes:codeList(body.role_codes??[],ROLE_CODE,20,'INVALID_ROLE_CODES')};
// createUserInput sonu.
}
// POST /users/:id/actions/update gövdesi: en az bir değişiklik alanı.
export function updateUserInput(body) {
 // İzinli alanlar (e-posta, etkinlik ve parola bu uçtan değişmez).
 plainBody(body,['version','full_name','employee_no','role_codes']);
 // Değişiklik alanı yoksa istek anlamsız.
 if(!['full_name','employee_no','role_codes'].some(key=>body[key]!==undefined)) throw bad('NO_CHANGES');
 // Yalnız verilen alanlar doğrulanır.
 return {version:versionValue(body.version),
  // Ad soyad.
  ...(body.full_name!==undefined?{fullName:fullNameValue(body.full_name)}:{}),
  // Sicil no (null ile kaldırılabilir).
  ...(body.employee_no!==undefined?{employeeNo:employeeNoValue(body.employee_no)}:{}),
  // Roller (tam liste; boş liste bütün rolleri kaldırır).
  ...(body.role_codes!==undefined?{roleCodes:codeList(body.role_codes,ROLE_CODE,20,'INVALID_ROLE_CODES')}:{})};
// updateUserInput sonu.
}
// Pasife alma / yeniden etkinleştirme gövdesi.
export function activationInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','reason']);
 // Sürüm ve isteğe bağlı neden.
 return {version:versionValue(body.version),reason:reasonValue(body.reason)};
// activationInput sonu.
}
// Geçici parola verme gövdesi.
export function resetPasswordInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','temporary_password']);
 // Sürüm ve geçici parola.
 return {version:versionValue(body.version),temporaryPassword:temporaryPasswordValue(body.temporary_password)};
// resetPasswordInput sonu.
}
// POST /roles gövdesi.
export function createRoleInput(body) {
 // İzinli alanlar.
 plainBody(body,['code','name']);
 // Rol kodu biçimi.
 if(typeof body.code!=='string' || !ROLE_CODE.test(body.code)) throw bad('INVALID_ROLE_CODE');
 // Kod ve ad.
 return {code:body.code,name:roleNameValue(body.name)};
// createRoleInput sonu.
}
// POST /roles/:id/actions/update gövdesi (rol kodu değişmez).
export function updateRoleInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','name','active']);
 // Değişiklik alanı yoksa istek anlamsız.
 if(body.name===undefined && body.active===undefined) throw bad('NO_CHANGES');
 // Etkinlik yalnız true/false.
 if(body.active!==undefined && typeof body.active!=='boolean') throw bad('INVALID_ACTIVE');
 // Doğrulanmış alanlar.
 return {version:versionValue(body.version),...(body.name!==undefined?{name:roleNameValue(body.name)}:{}),...(body.active!==undefined?{active:body.active}:{})};
// updateRoleInput sonu.
}
// POST /roles/:id/actions/delete gövdesi: yalnız sürüm.
export function deleteRoleInput(body) {
 plainBody(body,['version']);
 return {version:versionValue(body.version)};
}
// POST /roles/:id/actions/assign-permissions gövdesi: rolün izinlerinin tam listesi.
export function assignPermissionsInput(body) {
 // İzinli alanlar.
 plainBody(body,['version','permission_codes']);
 // Sürüm ve tam izin listesi.
 return {version:versionValue(body.version),permissionCodes:codeList(body.permission_codes,PERMISSION_CODE,500,'INVALID_PERMISSION_CODES')};
// assignPermissionsInput sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: users modülü / girdi şeması (gövde ve sorgu doğrulama). Servis katmanına yalnız doğrulanmış veri girer.
 * Kitlesel atama koruması: her komut yalnız kendi alanlarını kabul eder; bilinmeyen alan (password_hash, active,
 * permission_version vb.) 400 UNKNOWN_FIELD döner. E-posta ve parola kuralı auth modülüyle aynıdır (public index üzerinden).
 * Biçim hataları 400 ve alan bazlı koddur (INVALID_EMAIL, INVALID_FULL_NAME...); parola kuralı 422 PASSWORD_POLICY.
 * Güncelleme komutları istemcinin gördüğü "version" değerini zorunlu ister (iyimser kilit; farklıysa servis 409 döner).
 * Listeler: parametre allowlist'i, sıralama allowlist'i (USER_SORTS; SQL sütun adı istemciden alınmaz), limit en çok 100.
 * Rol ve izin listeleri tam liste olarak verilir ve sıralanır; tekrar eden kod 400'dür.
 */
