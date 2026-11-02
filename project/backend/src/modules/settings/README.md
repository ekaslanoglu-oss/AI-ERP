# Platform ayar ve işletim görünümü

Durum:
- `failed-deliveries` **UYGULANDI** (Adım 06, 3 Kasım 2026).
- `settings`, `definitions`, `retention-policies` **PLANLANDI**; uçları 501 döner.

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

## Genel
İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
