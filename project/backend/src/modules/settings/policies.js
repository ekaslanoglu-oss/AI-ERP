// settings modülünün uygulanmış endpoint izin kodları (contract.json ve migration 20261103000100 ile aynı).
export const SETTINGS_PERMISSIONS=Object.freeze({
 // Olay teslimlerini görme ve başarısız teslimi yeniden başlatma.
 failedDeliveriesRead:'settings.failed-deliveries.read',failedDeliveriesRetry:'settings.failed-deliveries.retry',
// İzin kodları sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / yetki politikası.
 * Uygulanmış uçların izin kodları burada tek yerde tutulur; routes.js bunları auth modülünün requirePermission ara
 * katmanıyla uygular (zorunlu parola değişikliği de orada denetlenir). Rol adına göre kısa yol yoktur.
 * Teslim kayıtları platform verisidir; kayıt bazlı (satır) izin yoktur: okuma izni olan bütün teslimleri görür.
 * settings, definitions ve retention-policies kaynakları PLANLANDI; izinleri henüz DB'ye eklenmedi.
 */
