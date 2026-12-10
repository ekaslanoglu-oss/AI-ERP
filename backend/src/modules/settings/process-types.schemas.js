// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,booleanValue } from '../../core/validation.js';
// Dış proses aşaması: talaşlı imalat öncesi / sonrası.
export const PROCESS_STAGES=Object.freeze(['pre','post']);
// Aşama değeri.
function stageValue(value) {
 if(!PROCESS_STAGES.includes(value)) throw bad('INVALID_STAGE');
 return value;
}
// Yeni tür: ad + varsayılan aşama.
export function processTypeCreateInput(body) {
 plainBody(body,['name','default_stage']);
 return {name:requiredText(body.name,100,'INVALID_NAME'),default_stage:stageValue(body.default_stage)};
}
// Güncelleme: tam belge + sürüm; pasife alma active=false ile.
export function processTypeUpdateInput(body) {
 plainBody(body,['version','name','default_stage','active']);
 return {version:versionValue(body.version),name:requiredText(body.name,100,'INVALID_NAME'),default_stage:stageValue(body.default_stage),
  active:booleanValue(body.active,'INVALID_ACTIVE')};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / dış proses türü girdi şeması (Adım 09).
 * Ad 1–100 karakter (büyük/küçük harf duyarsız tekil, DB indeksi); aşama 'pre' (talaşlı imalat öncesi) veya 'post' (sonrası).
 * Yalnız hiç kullanılmamış tür silinir (K-056); kullanılmış tür siparişlerde kalır, pasife alınır.
 */
