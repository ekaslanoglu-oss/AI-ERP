# Adım 06 — Outbox (PLAN — onay bekliyor)
2 Kasım 2026 • Durum: plan hazır; kod yazılmadı. Uygulama bitince bu belge adım belgesine dönüşür.

## Verilen kararlar (2 Kasım 2026)
- **Kapsam: altyapı şimdi kurulacak.** Canlıda henüz gerçek abone yok:
  - Olay kataloğundaki 30 olayın hepsi henüz yazılmamış production/stock/quality/mes modüllerine ait.
  - E-posta sağlayıcısı belli değil (Q11).
  - Altyapı testlerdeki deneme aboneleriyle doğrulanır; ilk gerçek abone, ilgili modül yazılınca bağlanır.
- **İşleyici API sürecinde çalışacak.** Render'da ayrı arka plan worker'ı ücretli. Ücretsiz web servisi boştayken uyur; bu sürede olaylar bekler, kaybolmaz. Aynı kod ileride `worker.js` ile ayrı sürece taşınabilir.
- **Redis/BullMQ yok.** PostgreSQL tabanlı kuyruk kullanılacak; DB tek gerçek kaynak (`event-contract.md` §9, `deployment.md`).

## Kaynaklar
- `docs/v3/event-contract.md` §9 (outbox ve worker sözleşmesi)
- `findings.md` B08, B09, B10 ve kabul maddeleri
- `acceptance-tests.md` AT02
- `data-dictionary.md`: `core.outbox_events`, `core.event_deliveries`, `core.processed_events`
- `constraints.md`: `event_id + subscriber unique`
- Katalog yönetim yüzü: `settings` modülü `failed-deliveries` kaynağı
  - Uçlar: `GET /api/v1/settings/failed-deliveries`, `GET /:id`, `POST /:id/actions/retry`
  - İzinler: `settings.failed-deliveries.read` ve `settings.failed-deliveries.retry`
- Taslak dosyalar:
  - `backend/src/core/outbox/{append,consumer,dispatcher}.js`
  - `backend/src/jobs/outbox-dispatch.job.js`, `backend/src/worker.js`
  - `backend/src/modules/settings/*`
  - `core-outbox-events`, `core-event-deliveries` ve `core-processed-events` model dosyaları

## Plan
1. **Migration `20261103000100-core-outbox.js`**
   - `core.outbox_events`:
     - Salt-ekleme; audit'teki trigger ile UPDATE/DELETE/TRUNCATE reddedilir.
     - Alanlar: `event_id` (UUID, tekil), `event_name`, `schema_version`, `aggregate_type`, `aggregate_id`, `aggregate_version`, `payload` (en çok 64 KB), `correlation_id` (istek kimliği), `actor_id`, `occurred_at`.
   - `core.event_deliveries`:
     - Her olay ve abone için bir satır, `UNIQUE (event_id, subscriber)`.
     - Alanlar: `status` (`pending` / `processing` / `done` / `dead`), `attempts`, `next_attempt_at`, `lease_until`, `last_error_code`, `processed_at`, `version`.
     - Bekleyen teslimler için kısmi indeks.
   - `core.processed_events`: salt-ekleme, `UNIQUE (event_id, subscriber)`.
   - `settings.failed-deliveries.read/retry` izinleri yalnız `system_admin` rolü varsa eklenir ve audit'e yazılır; `auth/bootstrap.js` `ADMIN_PERMISSIONS` listesine de eklenir.
   - Modeller, `associations.js`, `model-registry.json` ve `foundation.json` aynı değişiklikte güncellenir.
2. **`core/outbox/append.js` — `appendEvent(transaction, …)`**
   - Transaction zorunlu; olay iş verisiyle aynı transaction'da yazılır.
   - Olaya kayıtlı her abone için teslim satırı da aynı transaction'da oluşturulur. Ayrı bir dağıtım adımı yoktur; sonradan eklenen abone geçmiş olayları kendiliğinden işlemez.
   - Payload'da hassas anahtar (`password`, `token`, `secret`…) varsa olay **reddedilir**, maskelenmez.
3. **`registry.js` (abone kaydı), `consumer.js` (tek teslimi işler), `dispatcher.js` (teslimleri alır)**
   - **Teslim alma:** `FOR UPDATE SKIP LOCKED` ile toplu alınır ve 60 sn kiralama (lease) konur. Süresi dolan kiralama yeniden alınabilir.
   - **İşleme:** Her teslim kendi transaction'ında işlenir; abonenin DB etkisi ve `processed_events` kaydı birlikte commit edilir. Kanıt kaydı zaten varsa etki tekrarlanmaz.
   - **Hata:** Artan aralıklarla yeniden denenir; 8 denemeden sonra durum `dead` olur. Yalnız hata kodu kaydedilir; ham hata mesajı yazılmaz.
   - **Sıra (B10):** Aynı nesnenin daha eski sürümlü olayı aynı abone için `done` olmadan yenisi alınmaz. Eski olay `dead` ise yeni olay bekler; bu durum ekranda gösterilir.
   - **Dış gönderim** (e-posta, e-belge) transaction içinde yapılmaz (B08). `external_deliveries` bu adımda yok.
4. **`core/outbox/runner.js`**
   - API sürecinde birkaç saniyede bir çalışır; turlar üst üste binmez; sunucu kapanırken düzgün durur.
   - `OUTBOX_RUNNER=off` ile kapatılabilir.
   - `server.js` başlatır; `worker.js` ileride aynı çalıştırıcıyı kullanabilir.
5. **`settings` modülü — başarısız teslimler**
   - Liste: durum süzgeci var, varsayılan `dead`.
   - Ayrıntı: olay bilgisi ve payload.
   - Yeniden dene:
     - `Idempotency-Key` ile çalışır, **açıklama zorunludur** (tekrar başlatma gerekçesi) ve işlem audit'e yazılır.
     - Yalnız `dead` teslim yeniden denenebilir; zaten işlenmiş olayda çift etki oluşmaz.
6. **Frontend:** "Teslim hataları" sekmesi (liste, ayrıntı, açıklamalı yeniden deneme).
7. **Testler**
   - Birim: olay doğrulama, abone kaydı, tekrar deneme aralığı.
   - Entegrasyon (`neondb_test`):
     - İş geri alınırsa olay ve teslim de geri alınır (AT02).
     - Salt-ekleme trigger'ları değişikliği reddeder.
     - İki işleyici aynı anda 50 olayı işlediğinde her olay tam bir kez işlenir.
     - Kiralama süresi dolan teslim yeniden alınır.
     - Etki yazıldıktan sonra hata çıkarsa her şey geri alınır.
     - 8 hatadan sonra durum `dead` olur; yeniden deneme çalışır ve zaten işlenmiş olayda çift etki oluşmaz.
     - Sıra koruması çalışır.
     - Yeni abone eski olayları almaz.
     - Hassas anahtar içeren payload reddedilir.
   - Testlerde yalnız test DB'sinde oluşturulan geçici bir tablo ve deneme abonesi kullanılır.
8. **Belgeler:** `settings` README, bu belge, `implementation-status.md`, `CLAUDE.md` Durum bölümü.

## Kapsam dışı
- `external_deliveries`: ilk dış sağlayıcı (Q11) belli olunca eklenecek.
- `users` modülü olay yayınlamıyor: katalogda bu modüle ait olay yok, abonesi olmayan olay yalnız veri biriktirir.
- Canlıda kayıtlı gerçek abone olmayacak.
- Ayrı worker süreci ve Redis.

## Canlıya alma sırası
Önceki adımlardaki gibi: önce Neon migration (onayla), sonra push.
