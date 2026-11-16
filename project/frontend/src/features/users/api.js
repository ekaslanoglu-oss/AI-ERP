// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş değerler gönderilmez.
function queryString(values) {
 // Yalnız dolu değerler parametre olur.
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 // Parametre varsa '?' ile.
 const text=params.toString(); return text?'?'+text:'';
// queryString sonu.
}
// Komut çağrısı: POST + gövde + tekrar koruması anahtarı.
const command=(path,body,key)=>api(path,{method:'POST',body,idempotencyKey:key});
// Kullanıcı listesi: {items,total,limit,offset}.
export const listUsers=filters=>api('/users/users'+queryString(filters));
// Tek kullanıcı: {item}.
export const getUser=id=>api('/users/users/'+encodeURIComponent(id));
// Yeni kullanıcı: {item}.
export const createUser=(body,key)=>command('/users/users',body,key);
// Kullanıcı güncelleme (ad, sicil, roller): {item}.
export const updateUser=(id,body,key)=>command(`/users/users/${encodeURIComponent(id)}/actions/update`,body,key);
// Pasife alma: {item}.
export const deactivateUser=(id,body,key)=>command(`/users/users/${encodeURIComponent(id)}/actions/deactivate`,body,key);
// Yeniden etkinleştirme: {item}.
export const reactivateUser=(id,body,key)=>command(`/users/users/${encodeURIComponent(id)}/actions/reactivate`,body,key);
// Geçici parola verme: {item}.
export const resetPassword=(id,body,key)=>command(`/users/users/${encodeURIComponent(id)}/actions/reset-password`,body,key);
// Rol listesi: {items,total,limit,offset}.
export const listRoles=filters=>api('/users/roles'+queryString(filters));
// Tek rol (izin kodlarıyla): {item}.
export const getRole=id=>api('/users/roles/'+encodeURIComponent(id));
// Yeni rol: {item}.
export const createRole=(body,key)=>command('/users/roles',body,key);
// Rol güncelleme (ad, etkinlik): {item}.
export const updateRole=(id,body,key)=>command(`/users/roles/${encodeURIComponent(id)}/actions/update`,body,key);
// Rol silme (yalnız kullanıcıya atanmamış rol): {deleted,id}.
export const deleteRole=(id,body,key)=>command(`/users/roles/${encodeURIComponent(id)}/actions/delete`,body,key);
// Rol izinlerini tam listeye eşitleme: {item}.
export const assignPermissions=(id,body,key)=>command(`/users/roles/${encodeURIComponent(id)}/actions/assign-permissions`,body,key);
// İzin kataloğu: {items}.
export const listPermissions=()=>api('/users/permissions');
// Tarayıcıda güçlü geçici parola üretir (16 karakter; karışık harf, rakam, işaret).
export function generateTemporaryPassword() {
 // Karışabilecek karakterler (0/O, 1/l/I) çıkarılmış alfabe.
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789-_!?';
 // Kriptografik rastgele baytlar.
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 // Her bayt alfabeye eşlenir (60 karakter; küçük sapma geçici parola için önemsiz).
 return Array.from(bytes,byte=>alphabet[byte%alphabet.length]).join('');
// generateTemporaryPassword sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — HTTP çağrıları. Backend kontrolünün yerine geçmez.
 * Kullanıcı, rol ve izin uçlarını çağırır. Veri değiştiren komutlar Idempotency-Key ile gönderilir; anahtarı ekran
 * commandKeys() ile üretir (aynı içerik tekrar gönderilirse aynı anahtar). Kimlikler URL'de kodlanır.
 * generateTemporaryPassword yöneticinin geçici parola üretmesi içindir; parola sunucuya yalnız komut gövdesinde gider,
 * tarayıcıda saklanmaz.
 */
