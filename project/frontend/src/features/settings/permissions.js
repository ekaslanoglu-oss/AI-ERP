// Ekran görünürlüğü için izin kodları (backend settings/policies.js ile aynı).
export const SETTINGS_PERMISSIONS=Object.freeze({failedDeliveriesRead:'settings.failed-deliveries.read',failedDeliveriesRetry:'settings.failed-deliveries.retry'});
// "Teslim hataları" sekmesi görünür mü? (yalnız arayüz; asıl denetim backend'de)
export const canReadFailedDeliveries=user=>user.permissions.includes(SETTINGS_PERMISSIONS.failedDeliveriesRead);
// "Yeniden dene" formu görünür mü?
// Firma profili (teklif çıktısındaki yüklenici bilgileri).
export const canReadCompanyProfile=user=>user.permissions.includes('settings.company-profile.read');
export const canUpdateCompanyProfile=user=>user.permissions.includes('settings.company-profile.update');
// Sistem ayarları (K-139).
export const canReadSettings=user=>user.permissions.includes('settings.settings.read');
export const canUpdateSettings=user=>user.permissions.includes('settings.settings.update');
// Dış proses türleri (Adım 09).
export const canReadProcessTypes=user=>user.permissions.includes('settings.process-types.read');
export const canUpdateProcessTypes=user=>user.permissions.includes('settings.process-types.update');
// "Tanımlar" sekmesi: herhangi bir tanım listesini okuma izni (Adım 10).
export const canReadDefinitions=user=>['users.staff.read','settings.machines.read','settings.operation-types.read','settings.process-types.read','settings.material-prices.read','settings.definitions.read','purchasing.orders.read'].some(code=>user.permissions.includes(code));
export const canRetryFailedDeliveries=user=>user.permissions.includes(SETTINGS_PERMISSIONS.failedDeliveriesRetry);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez; izni olmayan
 * kullanıcı adresi elle çağırsa da backend 403 döner.
 */
