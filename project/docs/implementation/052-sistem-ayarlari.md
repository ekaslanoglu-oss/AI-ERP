# Adım 52 — Sistem ayarları (K-139, 26 Aralık 2026)

- Ekran: Yönetim → Sistem ayarları. Yedi ayar: iş emri termini, tezgâh bakımı, kalibrasyon (varsayılan 7 gün), tedarikçi belgesi / proses onayı, yetkinlik, denetim (30 gün), atölye PIN'i yanlış deneme sayısı (5).
- Migration `20261226000200-app-settings`: `core.settings` ve iki izin (`settings.settings.read`, `settings.settings.update`). Kayıt yoksa varsayılan geçerlidir; başlangıç verisi yoktur.
- Liste, varsayılan ve sınırlar `backend/src/core/app-settings.js`'tedir. Yeni ayar oraya, ekran adı `features/settings/pages/settings.page.jsx`'e eklenir. SQL içinde `settingSql(anahtar)`, JS'te `readSetting(db, anahtar, t)`; önbellek yoktur, değişiklik hemen geçerlidir.
- `GET /api/v1/settings/settings`; `POST /api/v1/settings/settings/actions/update` `{items:[{key,value,version}]}` (yalnız değişenler; kaydı olmayan ayarın sürümü 0). Her değişiklik ayrı denetim kaydıdır.
- PIN üst sınırı 8: tablet oturumunun kendi sınırı 10 yanlış denemedir (K-071), kişi kilidi ondan önce devreye girmelidir. Kilit süresi (15 → 30 → 60 dk) değiştirilemez.
- Ekranlardaki "7 / 30 gün içinde" yazıları "Yaklaşıyor" / "Süresi yaklaşıyor" oldu.

Yapılmadı: saklama politikaları (501; K-117), kişisel tercihler. Testler: `tests/integration/app-settings.test.js`, ayrıca `notifications` (termin) ve `shop-floor` (PIN).
