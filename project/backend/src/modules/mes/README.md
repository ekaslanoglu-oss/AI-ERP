# Operatör vardiya ve canlı üretim

Durum: KISMEN UYGULANDI. **Tezgâh duruşu uygulandı** (Adım 40, K-126): `downtime.js` (işlemler + ofis servisi), `routes.js` / `controller.js` / `policies.js`, `/api/v1/mes/downtime` (liste, seçenekler, ayrıntı, `actions/record`, `:id/actions/correct`). Tablet duruş komutları production modülünde (`/production/shop-floor/machines/...`), bakım emri bağlantısı machines modülünde; ikisi de `buildDowntimeOperations` (index.js) kullanır. mes başka modülü içe aktarmaz.

**OEE raporu uygulandı** (Adım 41, K-127): `oee.js`, `GET /api/v1/mes/oee` (salt okuma, anlık hesap).

Diğer kaynaklar (`shifts`, `assignments`, `operation-runs`, `production-reports`, `machine-state`, `sync-conflicts`) ve `service.js`, `repository.js`, `schemas.js`, `presenter.js`, `events.js`, `subscribers.js` PLANLANDI taslağıdır; canlı endpoint yoktur (404). Duruş nedenleri `system.downtime_reasons` (Tanımlar), `mes.downtime_reasons` kullanılmaz.

Schema: `mes`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `shifts`, `assignments`, `operation-runs`, `production-reports`, `downtime`, `machine-state`, `oee`, `sync-conflicts`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
