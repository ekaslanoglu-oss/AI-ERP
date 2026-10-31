// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Sorgu ve yol parametresi doğrulayıcıları.
import { auditLogFilter,accessLogFilter,recordId } from './schemas.js';
// limit+1 satırı sayfaya çevirir: fazladan satır varsa sonraki sayfanın başlangıcı verilir.
function page(rows,limit) {
 // Yalnız limit kadar satır döner; fazlası varsa son gösterilen kaydın ID'si sonraki sayfa imlecidir.
 return {items:rows.slice(0,limit),nextBeforeId:rows.length>limit?rows[limit-1].id:null};
// page sonu.
}
// Audit okuma kurallarını içeren servis.
export function createAuditService(repository) {
 // Kayıt yoksa 404.
 const found=row=>{if(!row) throw new HttpError(404,'NOT_FOUND');return row;};
 // Servis fonksiyonları.
 return {
  // Denetim kayıtları listesi.
  async listAuditLogs(query) {
   // Süzgeçler DB'ye gitmeden doğrulanır.
   const filter=auditLogFilter(query);
   // Okuma transaction'ında sorgulanır ve sayfalanır.
   return page(await repository.transaction(t=>repository.listAuditLogs(filter,t)),filter.limit);
  // listAuditLogs sonu.
  },
  // Tek denetim kaydı.
  async getAuditLog(id) {
   // Kimlik doğrulanır; kayıt yoksa 404.
   const value=recordId(id); return found(await repository.transaction(t=>repository.getAuditLog(value,t)));
  // getAuditLog sonu.
  },
  // Okuma kayıtları listesi.
  async listAccessLogs(query) {
   // Süzgeçler DB'ye gitmeden doğrulanır.
   const filter=accessLogFilter(query);
   // Okuma transaction'ında sorgulanır ve sayfalanır.
   return page(await repository.transaction(t=>repository.listAccessLogs(filter,t)),filter.limit);
  // listAccessLogs sonu.
  },
  // Tek okuma kaydı.
  async getAccessLog(id) {
   // Kimlik doğrulanır; kayıt yoksa 404.
   const value=recordId(id); return found(await repository.transaction(t=>repository.getAccessLog(value,t)));
  // getAccessLog sonu.
  },
 // Servis nesnesi sonu.
 };
// createAuditService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / servis (okuma kuralları).
 * Denetim ve okuma izlerini süzgeç, sayfa ve tek kayıt olarak sunar. Girdi DB'ye gitmeden doğrulanır; bulunamayan kayıt
 * 404 döner. Sayfalama limit+1 satır okuyarak sonraki sayfanın var olup olmadığını ek COUNT sorgusu olmadan anlar.
 * Bu servis kayıt yazmaz, güncellemez, silmez: denetim izi yalnız src/core/audit/append.js ile iş transaction'larında
 * eklenir. Endpoint izinleri routes.js'te uygulanır; servis DB'yi bilmez, repository üzerinden çalışır.
 */
