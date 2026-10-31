// Salt-ekleme tablolar için model kancaları: güncelleme ve silme denemesi DB'ye gitmeden reddedilir.
export function appendOnlyHooks(table) {
 // Her denemede aynı hata fırlatılır.
 const reject=()=>{throw new Error(table+' salt-ekleme tablosudur; güncelleme veya silme yapılamaz.');};
 // Tekil ve toplu güncelleme/silme ile upsert kapatılır.
 return {beforeUpdate:reject,beforeBulkUpdate:reject,beforeDestroy:reject,beforeBulkDestroy:reject,beforeUpsert:reject};
// appendOnlyHooks sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Veri modeli / ortak kanca tanımı.
 * Değişmez kayıt tutan tablolarda (core.audit_logs, core.access_logs) uygulama içinden yanlışlıkla yapılacak güncelleme
 * veya silmeyi model seviyesinde erken durdurur. Asıl güvence DB trigger'ıdır (ham SQL'i de reddeder); bu kanca ikinci
 * savunma hattıdır. Düzeltme gerekirse eski kayıt değiştirilmez, yeni bir düzeltme kaydı eklenir (K-012).
 */
