// settings modülünün uygulanmış endpoint izin kodları (contract.json ve migration 20261103000100 ile aynı).
export const SETTINGS_PERMISSIONS=Object.freeze({
 // Olay teslimlerini görme ve başarısız teslimi yeniden başlatma.
 failedDeliveriesRead:'settings.failed-deliveries.read',failedDeliveriesRetry:'settings.failed-deliveries.retry',
 // Firma profili (teklif çıktısındaki yüklenici bilgileri; migration 20261105000100).
 companyProfileRead:'settings.company-profile.read',companyProfileUpdate:'settings.company-profile.update',
 // Dış proses türleri (migration 20261109000100).
 processTypesRead:'settings.process-types.read',processTypesUpdate:'settings.process-types.update',
 // Tezgâh grupları, makineler ve işlem türleri (migration 20261112000100).
 machinesRead:'settings.machines.read',machinesUpdate:'settings.machines.update',operationTypesRead:'settings.operation-types.read',operationTypesUpdate:'settings.operation-types.update',
 // Malzeme fiyat listesi (migration 20261201000200).
 materialPricesRead:'settings.material-prices.read',materialPricesUpdate:'settings.material-prices.update',
 // Duruş ve hurda nedeni listeleri (K-117; migration 20261218000600).
 definitionsRead:'settings.definitions.read',definitionsUpdate:'settings.definitions.update',
 // Sistem ayarları (K-139; migration 20261226000200).
 settingsRead:'settings.settings.read',settingsUpdate:'settings.settings.update',
// İzin kodları sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / yetki politikası.
 * Uygulanmış uçların izin kodları burada tek yerde tutulur; routes.js bunları auth modülünün requirePermission ara
 * katmanıyla uygular (zorunlu parola değişikliği de orada denetlenir). Rol adına göre kısa yol yoktur.
 * Teslim kayıtları platform verisidir; kayıt bazlı (satır) izin yoktur: okuma izni olan bütün teslimleri görür.
 * definitions: duruş / hurda nedenleri (K-117). settings: sistem ayarları (K-139). retention-policies bilinçli olarak 501 (K-117: gerek görülmedi).
 */
