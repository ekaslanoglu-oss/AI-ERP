# Adım 06 — Outbox
3 Kasım 2026 • Durum: uygulandı; Neon'a migration ve push yapılmadı (onay bekliyor).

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
- `settings` modülü `failed-deliveries` kaynağı (`contract.json`)

## Plan gözden geçirmesi: düzeltmeler (3 Kasım 2026)
Plan kaynak belgeler ve mevcut kodla karşılaştırıldı. Uygulamada şu düzeltmeler yapıldı:
1. **Kiralama sahipliği eksikti.** Süresi dolan kiralama başka işleyiciye geçtiğinde eski işleyici geç biterse durumu ezebilirdi. Bunun için `lease_token` (UUID) eklendi:
   - Bitirme ve hata kaydı yalnız belirteç eşleşirse yazılır.
   - İşleme transaction'ı teslim satırını `FOR UPDATE` ile kilitler. Bu yüzden işlem sürerken satır yeniden alınamaz.
2. **Deneme ne zaman sayılır?** Belirsizdi. Deneme, teslim alındığında sayılır. İşlerken çöken süreç de bir deneme harcar; zehirli olay sonsuz döngü yaratmaz. Hakkı bitmiş ve kiralaması dolmuş teslim `dead` (`LEASE_EXPIRED`) olur.
3. **Sıra koruması (B10) her aboneye zorunlu olmamalı.** B10 "global sıra gerektirmeyen olaylar bağımsızdır" diyor. Abone kaydına `ordered` bayrağı eklendi:
   - Varsayılan `true` (güvenli taraf).
   - Karşılaştırma `(aggregate_version, id)` çiftiyle yapılır; aynı sürümde önce yazılan önce işlenir.
4. **Kayıttan kaldırılmış abone** tanımlı değildi. Teslim satırı olup kodda bulunmayan abone `SUBSCRIBER_NOT_REGISTERED` ile yeniden denenir, sonunda `dead` olur ve ekranda görünür.
5. **FK hedefi:** Teslim ve kanıt tabloları olaya dışa açık `event_id` (UUID) ile bağlandı.
6. **Kapanış sırası** tanımlı değildi. `server.js` önce outbox turunu bitirir, sonra DB havuzunu kapatır. Alınıp işlenmemiş teslimler deneme sayılmadan bırakılır.
7. **`OUTBOX_RUNNER`** `values.cjs`'te doğrulanır. Yalnız `on`/`off` kabul edilir; yanlış yazım sessizce geçmez.
8. **Planda olmayan ama gerekli kısıtlar:**
   - `processing` ise kiralama dolu olmalı; `pending` ise sonraki deneme zamanı dolu olmalı; `done` ise işlenme zamanı dolu olmalı.
   - Hata kodu yalnız `^[A-Z][A-Z0-9_]{0,63}$` biçiminde olabilir.

Plandan bilinçli fark: `jobs/outbox-dispatch.job.js` (DB → kuyruk aktarımı) Redis olmadığı için gereksiz; PLANLANDI olarak kaldı. `worker.js` de PLANLANDI.

## Kapsam
- **Migration `20261103000100-core-outbox.js`:**
  - `core.outbox_events`: salt-ekleme (trigger). Payload JSON nesnesi, en çok 64 KB; `UNIQUE (event_id)`; nesne indeksi.
  - `core.event_deliveries`: `UNIQUE (event_id, subscriber)`, durum kısıtları, bekleyen ve kiralanmış teslimler için kısmi indeksler.
  - `core.processed_events`: salt-ekleme (trigger), `UNIQUE (event_id, subscriber)`.
  - `settings.failed-deliveries.read/retry` izinleri yalnız `system_admin` varsa eklenir ve audit'e yazılır; `ADMIN_PERMISSIONS`'a da eklendi.
  - Modeller, `associations.js`, `model-registry.json`, `foundation.json` güncellendi.
- **`src/core/outbox/`:**

  | Dosya | Görev |
  |---|---|
  | `append.js` | `appendEvent(transaction, …)`. Olay ve her abone için teslim satırını iş transaction'ında yazar. Payload'da hassas anahtar varsa olayı reddeder (maskelemez). |
  | `registry.js` | Abone kaydı. Sonradan eklenen abone geçmiş olayları almaz. |
  | `dispatcher.js` | `FOR UPDATE SKIP LOCKED` ile toplu alma, 60 sn kiralama, sıra koruması, dolmuş kiralamaların `dead` yapılması, kapanışta bırakma. |
  | `consumer.js` | Teslim başına tek transaction: kilit, belirteç denetimi, `processed_events`, etki, `done`. Hata olursa yalnız kod yazılır. Bekleme 30 sn'den başlar ve katlanarak 1 saate kadar çıkar; 8 denemeden sonra `dead`. |
  | `runner.js` | API sürecinde 5 sn aralıkla çalışır. Turlar üst üste binmez; dolu turdan sonra beklemeden devam eder. Aynı hata kodu art arda loglanmaz. |
- **`settings` modülü (failed-deliveries):** liste (durum süzgeci, varsayılan `dead`), ayrıntı (payload) ve yeniden deneme.
  - Yeniden deneme `Idempotency-Key` ve zorunlu gerekçe ister; audit'e yazılır.
  - Yalnız `dead` teslim yeniden denenebilir.
  - Ayrıntı: `backend/src/modules/settings/README.md`.
- **Frontend:** "Teslim hataları" sekmesi.
  - Süzgeç, liste, ayrıntı ve payload; "sıra bekliyor" bilgisi.
  - Gerekçeli yeniden deneme, aynı içerik tekrarlanırsa aynı anahtarla gider.

## Testler
- `npm test`: 45/45 (yeni `outbox.test.js`: 9).
- `npm run test:integration` (Neon `test` branch, `neondb_test`): 50/50, yaklaşık 9,5 dk. Bunların 13'ü yeni `outbox.test.js` içinde: 1 ana test ve 12 alt test.
  - Yeni `outbox.test.js` 12 alt test içerir:
    - migration ve izinler;
    - AT02;
    - hassas payload reddi;
    - salt-ekleme trigger'ları;
    - iki işleyici ile 50 olayın her birinin tam bir kez işlenmesi;
    - kiralama dolumu ve eski sahibin ikinci etki üretememesi;
    - etkiden sonra hata çıkınca her şeyin geri alınması;
    - 8 hata → `dead` → gerekçeli, idempotent, audit'li yeniden deneme;
    - işlenmiş olayın yeniden denenmesinde çift etki olmaması;
    - sıra koruması (eski olay `dead` iken de) ve sırasız abone;
    - geç eklenen abone;
    - zamanlayıcılı çalıştırıcı ve kapanış.
  - Deneme abonesi yalnız test DB'sinde oluşturulan `core.outbox_test_effects` tablosuna yazar.
- Frontend: `npm run build` hatasız. Ekran tarayıcıda elle denenmedi.

## Kapsam dışı
- `external_deliveries`: ilk dış sağlayıcı (Q11) belli olunca eklenecek.
- `users` modülü olay yayınlamıyor: katalogda bu modüle ait olay yok, abonesi olmayan olay yalnız veri biriktirir.
- Canlıda kayıtlı gerçek abone yok; işleyici her turda boş sorgu atar.
- Ayrı worker süreci ve Redis.

## Sınırlar ve açık işler
- **Saklama:** Olay, teslim ve kanıt tabloları sürekli büyür; temizlik/arşiv politikası yok (Q12 ile birlikte ele alınmalı).
- **Neon işlem süresi:** İşleyici 5 sn'de bir sorgu attığı için Render servisi uyanıkken Neon da uyanık kalır. Render ücretsiz servisi son HTTP isteğinden yaklaşık 15 dk sonra uyur ve işleyici de durur. Ek tüketim bu süreyle sınırlıdır. Gerekirse `OUTBOX_RUNNER=off` ile kapatılabilir; olaylar kaybolmaz.
- **Tam bir kez dış gönderim yok (B09):** Bu adımda dış gönderim yok. İleride SMTP için "gönderildi ama kaydedilemedi" belirsizliği `external_deliveries` ile ele alınacak.
- **İşleyici süresi:** Abone etkisi, tek SQL ifadesi için 10 sn `statement_timeout` sınırına tabidir; kiralama 60 sn'dir.
- **Yerel geliştirme:** Yerel `backend/.env` üretim DB'sini gösteriyorsa `npm run dev`/`npm start` da işleyiciyi başlatır ve o DB'deki teslimleri işler. Yerelde `OUTBOX_RUNNER=off` önerilir.
- **Kayıt bazlı yetki yok:** Okuma izni olan kullanıcı bütün teslimleri ve payload'ları görür. İzin geçici olarak yalnız `system_admin`'de (Q13).

## Canlıya alma sırası
1. Neon'a migration (onayla): `npm run db:migrate:status`, sonra `npm run db:migrate`. Eski kod yeni tablolarla sorunsuz çalışır.
2. Ardından push (Render, Netlify). Ters sırada:
   - `/health/ready` 503 döner;
   - işleyici her turda tablo bulamaz ve `OUTBOX_TICK_FAILED` (`42P01`) loglar (bir kez; süreç durmaz);
   - "Teslim hataları" ekranı 500 döner.
3. Yönetici "Bilgileri yenile" ile yeni sekmeyi görür (izinler her istekte DB'den okunur).
