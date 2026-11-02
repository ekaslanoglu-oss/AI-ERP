// Ekran görünürlüğü için izin kodları (backend settings/policies.js ile aynı).
export const SETTINGS_PERMISSIONS=Object.freeze({failedDeliveriesRead:'settings.failed-deliveries.read',failedDeliveriesRetry:'settings.failed-deliveries.retry'});
// "Teslim hataları" sekmesi görünür mü? (yalnız arayüz; asıl denetim backend'de)
export const canReadFailedDeliveries=user=>user.permissions.includes(SETTINGS_PERMISSIONS.failedDeliveriesRead);
// "Yeniden dene" formu görünür mü?
export const canRetryFailedDeliveries=user=>user.permissions.includes(SETTINGS_PERMISSIONS.failedDeliveriesRetry);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez; izni olmayan
 * kullanıcı adresi elle çağırsa da backend 403 döner.
 */
