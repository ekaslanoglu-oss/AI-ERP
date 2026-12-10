// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// BIGINT kimlik metni: 1–18 hane.
const ID=/^[1-9][0-9]{0,17}$/;
// Abone ve olay adı biçimleri (core/outbox ile aynı).
const SUBSCRIBER=/^[a-z][a-z0-9_-]*([.][a-z0-9_-]+)+$/;
const EVENT_NAME=/^[a-z][a-z0-9_]*([.][a-z][a-z0-9_]*){2,}$/;
// Kontrol karakterleri (satır sonu hariç) açıklamada kabul edilmez.
const CONTROL=/[\u0000-\u0009\u000b-\u001f\u007f]/;
// Teslim durumları.
export const DELIVERY_STATUSES=Object.freeze(['pending','processing','done','dead']);
// Hata kısayolu.
const bad=code=>new HttpError(400,code);
// Yol parametresindeki kayıt kimliği; geçersiz biçim kayıt yok sayılır (404).
export function recordId(value) {
 // Biçim uymazsa 404.
 if(typeof value!=='string' || !ID.test(value)) throw new HttpError(404,'NOT_FOUND');
 // Kimlik.
 return value;
// recordId sonu.
}
// GET /failed-deliveries sorgusu: durum (varsayılan dead), abone, olay adı, before_id, limit (1–100, varsayılan 50).
export function deliveryListQuery(query={}) {
 // İzinli parametreler; değerler tekil metin.
 const keys=['status','subscriber','event_name','before_id','limit'];
 for(const key of Object.keys(query)) if(!keys.includes(key) || typeof query[key]!=='string') throw bad('INVALID_FILTER');
 // Durum allowlist'i.
 const status=query.status??'dead'; if(!DELIVERY_STATUSES.includes(status)) throw bad('INVALID_FILTER');
 // Abone ve olay adı biçimi (boş değer süzgeç yok).
 const subscriber=query.subscriber?.trim()||null, eventName=query.event_name?.trim()||null;
 if((subscriber && (subscriber.length>100 || !SUBSCRIBER.test(subscriber))) || (eventName && (eventName.length>100 || !EVENT_NAME.test(eventName)))) throw bad('INVALID_FILTER');
 // Anahtar tabanlı sayfalama imleci.
 if(query.before_id!==undefined && !ID.test(query.before_id)) throw bad('INVALID_FILTER');
 // Limit.
 if(query.limit!==undefined && (!/^[0-9]{1,3}$/.test(query.limit) || Number(query.limit)<1 || Number(query.limit)>100)) throw bad('INVALID_FILTER');
 // Doğrulanmış süzgeç.
 return {status,subscriber,eventName,beforeId:query.before_id??null,limit:query.limit===undefined?50:Number(query.limit)};
// deliveryListQuery sonu.
}
// POST /failed-deliveries/:id/actions/retry gövdesi: sürüm ve zorunlu açıklama.
export function retryInput(body) {
 // Düz nesne olmalı; yalnız izinli alanlar.
 if(!body || typeof body!=='object' || Array.isArray(body)) throw bad('INVALID_INPUT');
 if(Object.keys(body).some(key=>!['version','reason'].includes(key))) throw bad('UNKNOWN_FIELD');
 // İyimser kilit sürümü.
 if(!Number.isInteger(body.version) || body.version<0 || body.version>2147483647) throw bad('INVALID_VERSION');
 // Açıklama zorunlu (yeniden başlatma gerekçesi).
 if(body.reason===undefined || body.reason===null || (typeof body.reason==='string' && !body.reason.trim())) throw bad('REASON_REQUIRED');
 // Metin, en çok 500 karakter, kontrol karakteri yok.
 if(typeof body.reason!=='string' || [...body.reason.trim()].length>500 || CONTROL.test(body.reason)) throw bad('INVALID_REASON');
 // Doğrulanmış girdi.
 return {version:body.version,reason:body.reason.trim()};
// retryInput sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / girdi şeması. Servise yalnız doğrulanmış veri girer.
 * Liste: parametre allowlist'i, durum allowlist'i (varsayılan 'dead'), abone/olay adı biçimi, before_id imleci, limit ≤ 100.
 * Yeniden deneme: yalnız version ve reason; açıklama zorunludur (REASON_REQUIRED), en çok 500 karakterdir. Bilinmeyen
 * alan 400 UNKNOWN_FIELD (ör. istemci status/attempts gönderemez).
 */
