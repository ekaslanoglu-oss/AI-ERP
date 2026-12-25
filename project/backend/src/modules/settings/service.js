// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Tekrar istek koruması.
import { executeIdempotent,idempotencyKey,requestHash } from '../../core/idempotency/execute.js';
// Uygulamanın abone kaydı (sırayı korumayan aboneler için).
import { outboxRegistry } from '../../core/outbox/index.js';
// Girdi doğrulayıcıları.
import { recordId,deliveryListQuery,retryInput } from './schemas.js';
// Yanıt alan filtreleri.
import { presentDelivery,presentDeliveryPage } from './presenter.js';
// Kayıt yoksa 404 (ortak yardımcı).
import { found } from '../../core/command.js';
// Platform ayar ve işletim görünümü iş kuralları (şimdilik olay teslimleri).
export function createSettingsService(repository,{registry=outboxRegistry}={}) {
 // Sırayı korumayan aboneler (blocked_by hesabı için).
 const unordered=()=>registry.unorderedNames();
 // Servis fonksiyonları.
 return {
  // GET /failed-deliveries: süzgeçli teslim sayfası (varsayılan 'dead').
  async listFailedDeliveries(query) {
   // Sorgu doğrulanır, sayfa okunur.
   const filter=deliveryListQuery(query);
   return presentDeliveryPage(await repository.transaction(t=>repository.listDeliveries(filter,unordered(),t)),filter.limit);
  // listFailedDeliveries sonu.
  },
  // GET /failed-deliveries/:id: teslim ve olay payload'ı.
  async getFailedDelivery(id) {
   // Kimlik doğrulanır, kayıt okunur.
   const value=recordId(id); return {item:presentDelivery(found(await repository.transaction(t=>repository.getDelivery(value,unordered(),t))))};
  // getFailedDelivery sonu.
  },
  // POST /failed-deliveries/:id/actions/retry: 'dead' teslimi açıklamayla yeniden başlatır.
  async retryFailedDelivery(context,id,body) {
   // Kimlik, gövde ve anahtar doğrulanır.
   const targetId=recordId(id), input=retryInput(body), key=idempotencyKey(context.idempotencyKey), name='settings.failed-deliveries.retry';
   // Tek transaction: idempotency kaydı → kilitli okuma → kurallar → güncelleme → audit → yanıt.
   return repository.transaction(transaction=>executeIdempotent(transaction,{scope:`user:${context.actor.id}:${name}`,key,
    // İstek özeti: komut + hedef + gövde.
    requestHash:requestHash({command:name,id:targetId,body:input}),actorId:context.actor.id},async inner=>{
    // Teslim satırı kilitlenir.
    const current=found(await repository.getDelivery(targetId,unordered(),inner,{lock:true}));
    // Sürüm kontrolü (ekranda gördüğü durum hâlâ geçerli mi?).
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    // Yalnız 'dead' teslim yeniden başlatılabilir (pending/processing zaten denenecek, done bitmiş).
    if(current.status!=='dead') throw new HttpError(409,'DELIVERY_NOT_DEAD');
    // Bekleyen yapılır; deneme sayısı sıfırlanır.
    const updated=await repository.retryDelivery(targetId,input.version,context.actor.id,inner);
    if(!updated) throw new HttpError(409,'VERSION_CONFLICT');
    // Audit: önceki/sonraki durum ve zorunlu gerekçe.
    await repository.audit({action:'settings.failed-delivery.retried',entityType:'core.event_deliveries',entityId:targetId,reason:input.reason,
     // Önce: son hata ve deneme; sonra: bekleyen.
     before:{status:'dead',attempts:current.attempts,last_error_code:current.last_error_code??null,subscriber:current.subscriber,event_id:current.event_id},
     after:{status:'pending',attempts:0},actorId:context.actor.id,requestId:context.requestId},inner);
    // Güncel teslim.
    return {status:200,body:{item:presentDelivery(await repository.getDelivery(targetId,unordered(),inner))}};
   // executeIdempotent sonu.
   }));
  // retryFailedDelivery sonu.
  },
 // Servis nesnesi sonu.
 };
// createSettingsService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / servis (iş kuralları). Uygulanan kaynak: failed-deliveries (olay teslimleri, Adım 06).
 * Yeniden deneme komutu tek transaction'dır: Idempotency-Key kaydı → teslim satırı kilidi → sürüm (409 VERSION_CONFLICT)
 * → yalnız 'dead' (409 DELIVERY_NOT_DEAD) → pending + attempts=0 → audit (zorunlu gerekçeyle) → yanıtın saklanması.
 * Çift etki yok: olay bu abone için daha önce işlendiyse (processed_events kanıtı) tüketici etkiyi tekrarlamaz, yalnız
 * teslimi 'done' yapar. Tanım listeleri definitions.js dosyasındadır; settings ve retention-policies yapılmadı (routes.js 501 döner).
 */
