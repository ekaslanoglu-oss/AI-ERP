# Platform ayar ve işletim görünümü

Durum:
- `failed-deliveries` **UYGULANDI** (Adım 06, 3 Kasım 2026).
- `company-profile` **UYGULANDI** (Adım 08, 5 Kasım 2026).
- `process-types` **UYGULANDI** (Adım 09, 9 Kasım 2026): `external.process_types` (dış proses türleri); liste `settings.process-types.read`, ekleme/güncelleme `settings.process-types.update`. sales sipariş kalemleri `buildProcessTypeReader` ile okur.
- `machine-groups`, `machines`, `operation-types` **UYGULANDI** (Adım 10): tanım listeleri (`core/definitions.js`); izinler `settings.machines.*`, `settings.operation-types.*`.
- `definitions` **UYGULANDI** (duruş ve hurda nedenleri K-117, malzeme fiyatları K-098).
- `settings`, `retention-policies` yapılmadı (gerek görülmedi); uçları 501 döner.

Schema: `core`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

## failed-deliveries (olay teslimleri)
Outbox teslimlerinin (`core.event_deliveries` + `core.outbox_events`) yönetim yüzü. Yazıcı ve işleyici `src/core/outbox/` altındadır; bu modül yalnız okur ve başarısız teslimi yeniden başlatır.

| Uç | İzin | Not |
|---|---|---|
| `GET /api/v1/settings/failed-deliveries` | `settings.failed-deliveries.read` | Süzgeç: `status` (`dead` varsayılan, `pending`, `processing`, `done`), `subscriber`, `event_name`; sayfa: `before_id`, `limit` (≤ 100). Yanıt `{items, next_before_id}`. |
| `GET /api/v1/settings/failed-deliveries/:id` | `settings.failed-deliveries.read` | Olay payload'ı, istek kimliği ve olayı üreten kullanıcı dahil. |
| `POST /api/v1/settings/failed-deliveries/:id/actions/retry` | `settings.failed-deliveries.retry` | `Idempotency-Key` zorunlu. Gövde `{version, reason}`; gerekçe zorunlu (≤ 500). |

Kurallar:
- Yalnız `dead` teslim yeniden başlatılabilir (aksi 409 `DELIVERY_NOT_DEAD`). Eski sürüm 409 `VERSION_CONFLICT`.
- Yeniden başlatma: `status=pending`, `attempts=0`, hemen alınabilir. Son hata kodu tarih için kalır.
- Audit: `settings.failed-delivery.retried`, gerekçeyle birlikte. İş, audit ve idempotency kaydı tek transaction'da.
- Çift etki yok: olay bu abone için zaten işlendiyse (`core.processed_events`), işleyici etkiyi tekrarlamaz; teslimi yalnız `done` yapar.
- `blocked_by`: sıralı abonenin bekleyen teslimi, aynı kaydın daha eski bir olayı `done` olmadığı için bekliyorsa önündeki teslimin kimliği (B10).
- Yanıtta `lease_token` yoktur. Teslim silinmez, düzenlenmez (DELETE/PATCH 404).

## company-profile (firma bilgileri)
Teklif çıktısındaki (FRM-04) yüklenici bilgileri. `core.company_profile` tek satırdır (id = 1); `core.company_bank_accounts` para birimi (TRY/USD/EUR) başına bir hesaptır.

| Uç | İzin |
|---|---|
| `GET /api/v1/settings/company-profile` (profil yoksa `item: null`) | `settings.company-profile.read` |
| `POST /api/v1/settings/company-profile/actions/update` | `settings.company-profile.update` |

Kurallar:
- Gövde tam belgedir (gönderilmeyen isteğe bağlı alan boşaltılır); banka hesapları tam liste olarak eşitlenir. İlk kayıt `version: 0` ile yapılır.
- IBAN boşluksuz saklanır ve mod-97 ile denetlenir (TR 26 karakter). Aynı para biriminde ikinci hesap 400 `DUPLICATE_CURRENCY`.
- Profil ve her hesap değişikliği ayrı audit kaydıdır; yalnız hesap değişse de profil sürümü artar.
- sales modülü teklifi gönderirken profili `index.js` → `buildCompanyProfileReader(db)` ile kendi transaction'ında okur ve teklife kopyalar.

## Genel
İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
