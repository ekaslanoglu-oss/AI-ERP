# Talaşlı İmalat ERP

Talaşlı imalat (havacılık/AS9100) firması için ERP + MES. Yanıtları Türkçe ver.

@project/AGENTS.md

## Durum
Mimari v3 belgede hazır; uygulama `implementation-plan.md` 2. adımında. Gerçekten çalışan (74 migration, sonuncusu `20261226000100-report-permissions`; Neon'da eksik olanlar canlıya alırken `db:migrate:status` ile görülür):
- `auth`: giriş/çıkış/oturum/izin, kendi parolasını değiştirme, geçici parolada zorunlu değişiklik (`must_change_password`).
- `audit`: salt-ekleme `core.audit_logs` / `core.access_logs`, `appendAudit` iş transaction'ında; okuma API'si.
- `users`: kullanıcı/rol/izin yönetimi (skills hariç); son yönetici ve `system_admin` koruması; rol değişince oturum düşer (B17). Yetki yükseltme yok (K-072): sahip olunmayan izin/rol verilemez, kendinden yetkili hesap/rol yönetilemez (etkin system_admin bu ikisinden muaf), kişi kendi rollerini değiştiremez.
- Çekirdek: `core/idempotency/execute.js` (Idempotency-Key, `core.idempotency_records`; saklanan yanıt en çok 64 KB — komutlar kısa yanıt döner, ayrıntı GET ile okunur), `core/proxy-signature.js` (imzalı Netlify proxy; `deploy_context` varsa yalnız production), `core/http-error.js`, `core/http.js` (asyncHandler, komut bağlamı/yanıtı), `core/format.js` (iso, ondalık, adet BigInt), `core/security/kdf.js` (parola+PIN scrypt; eşzamanlılık sınırı, transaction dışında çağrılır), `core/maintenance/cleanup.js` (süresi dolmuş idempotency ve 30 günden eski deneme kayıtları, saatte bir).
- Deneme sınırı `auth/attempts.js` (`system.login_attempts`): giriş hesap+IP 10, hesap 100, IP 50; parola değiştirme hesap 10; atölye PIN'i terminal oturumu 10, IP 30 (15 dk).
- Outbox (Adım 06): `core/outbox/` (`appendEvent` iş transaction'ında; PostgreSQL kuyruğu, işleyici API sürecinde, `OUTBOX_RUNNER=off` kapatır; kayıtlı abone yokken başlamaz). Gerçek abone yok. `settings` modülünde yalnız `failed-deliveries` uygulandı.
- Cari ve müşteri (Adım 07): `accounting` modülünde yalnız `parties`, `sales` modülünde yalnız `customers` ve `customer-requirements`. Müşteri kodu `ASE-001`; sayaç `core/numbering`. Ortak yardımcılar: `core/validation.js`, `core/command.js` (yeni modüller bunları kullanır).
- Teklif (Adım 08): `sales/quotes.*` (numara `ABC20260001`, revizyon aynı kayıtta, gönderimde `sales.quote_revisions`'a dondurma, isteğe bağlı fiyat oluşturma, `sales.quotes.costing` izni), `settings/company-profile.*` (firma bilgileri + para birimi başına banka hesabı).
- Sipariş (Adım 09): `sales/orders.*` (yalnız kabul edilmiş tekliften, müşteri PO ile; termin sipariş üst bilgisinde, kalemde isteğe bağlı; onaylıya kalem eklenmez; onayda iş emri numarası `IE-2026-0001`, kalem iş emri `-001`), teklif kopyalama; `production` modülünde `parts` (onayda otomatik açılır) ve `work-orders` (açılış, gruplu liste, acil); `settings/process-types.*`.
- İş emri hazırlığı (Adım 10): `production/plan.*` (yöntem, FRM-10 kapak, işlem sırası, föy, şablon, üretime açma, FRM-10 verisi); tanım listeleri `core/definitions.js` ile (`settings/definitions.js`: tezgâh grupları, makineler, işlem türleri; `users/staff.js`: görevler, personel).
- Atölye ve kalite (Adım 11): `production/shop-floor.*` (PIN'li atölye komutları: başlat, ayar, ilk parça ölçümü/kararı, adet kaydı, kontrol onayı, bitir; kısmi aktarım; iş emri tamamlanması; komut yanıtı yalnız `{operation_id, work_order_id}`), `users/pin.js` (personel PIN'i: yeni PIN 6 hane, kilit 15→30→60 dk, K-071), `quality/nonconformances.js` (UYG raporu) ve `quality/measurements.js`; ölçüler plan adımında (`production.work_order_characteristics`). Kalite kararı uçları ayrıca `quality.inspections.decide` ister (K-055; atölye terminali rolünde yok).
- Sevkiyat (Adım 12): `sales/shipments.js` (hazırla → kalite onayı + `COC-001` → ana yüklenici denetimi → sevk et; kısmi sevk; numara `SVK-2026-0001`). Sevk edilebilir adet ve sevkiyat adımının ilerlemesi `production` public index'inden (`buildShippingOperations`); sevkiyat adımı tabletten işlenmez. Atölye yetkileri: görev bazlı adım yetkisi (`system.job_titles` kutuları, K-062) ve hesap kuralı (K-063).
- Satın alma siparişi (Adım 21, K-099; `admasol-erp-mes` projesinden aktarılan ilk modül): `purchasing/purchase-orders.js` (`SAS-2026-0001`; taslak → onay → gönderim → kaleme bağlı mal kabul `stock.lots.purchase_order_line_id` → teslim alındı; talep tek etkin siparişte). `admasol-erp-mes` yalnız kaynaktır, kodu kopyalanmaz (bu bilgisayarda yok; kurallar kullanıcıya sorulur); sıradaki aktarımlar `project/docs/v3/admasol-erp-mes-aktarim.md`'de.
- Satın alma ekranı (K-110): talepler + siparişler tek ekranda ("Talepler ve siparişler"); siparişte fiyat yok (ekran ve sipariş formu; `unit_price` NULL olabilir, yalnız satın alma); gerçekleşen fiyat teslim alınınca `set-prices` ile. Eski talep "Siparişe çevir" ucu duruyor, ekranda yok.
- Satın alma kalem türleri (K-111): malzeme / fason (malzeme bizden veya tedarikçiden) / dış proses / hizmet; fason ve dış proses kalemi iş emri adımına bağlı, Dış proses gönderimi isteğe bağlı sipariş kalemine bağlanır, dönüş yine GKK → yarı mamul depo → "Üretime ver" (K-104). Hazır parça kalemi "Parça siparişi" adımına bağlanır, gelen parça aynı yoldan geçer, adım kendiliğinden biter.
- Tedarikçi değerlendirme (Adım 22, K-100): `purchasing/supplier-evaluations.js` (yıllık; teslim/kalite otomatik + fiyat/iletişim 1–5; puan onayı değiştirmez; taslak → tamamlandı), `purchasing/supplier-certificates.js` (belge no + geçerlilik, süre uyarısı).
- Tezgâh bakımı (Adım 23, K-106): `machines/maintenance.js` (`/api/v1/machines`; plan gün aralıklı, `BKM-2026-0001` emir: açık → devam → tamamlandı (iş + süre) → onaylandı; açık/süren arıza ve süren planlı bakım atölyede başlatma/yeni ayarı engeller, `buildMaintenanceGuard`). Ekran Üretim → Bakım.
- İlk ürün muayenesi (Adım 24, K-107): `quality/fai-reports.js` ("İlk ürün" işaretli iş emri başına tek `FAI-2026-0001`; AS9102 Form 1/2/3 JSONB, sistemden doldurma; taslak → onaya gönder → onay / taslağa döndür; hazırlayan = onaylayan olabilir). Onaylı FAI yoksa sevkiyatın kalite onayı ve sevk `FAI_NOT_APPROVED` (`buildFaiGate`). Ekran Kalite → FAI raporları.
- Planlama (Adım 25, K-108): `machines/calendars.js` (tek firma takvimi: haftalık aralıklar + tatil / özel gün), `production/schedule-engine.js` (saf hesap: 90 gün ufuk, föy süresi, bakım / arıza düşümü, adım bağımlılığı, termin riski) ve `production/planning.js` (`GET /production/schedule`, tezgâh başına elle sıra). Ana Sayfa panosu ve tablet aynı hesabı kullanır; sıra başlatmayı engellemez. Ekran Üretim → Planlama.
- Stok türleri ve raf içeriği (K-109): `stock/item-kinds.js` (`stock.item_kinds`; depo tür ekler: ad, ön ek → `YM-0001`, kullanım hammadde gibi / takım gibi / diğer; kartı olmayan tür, hazır dört tür dahil silinir, K-129). `stock.items.kind` bu tabloya FK; iş emri planı ve föy türü kullanım alanından bulur. `GET /stock/locations/:id` raf içeriği.
- Bitmiş ürün deposu (Adım 44, K-132): `stock/finished-goods.js` (artan parça → `BMU-2026-0001` → çekme isteği → kalite onayı); adet hesabı `computeFlow`'un 4. argümanında (`received`, `stored`), fazla üretim `extra_confirmed` ile yalnız ilk işleme adımında. Şüpheli malzeme izi çekilen iş emrine uzanır.
- Kalite hedefleri (Adım 45, K-133): `quality/objectives.js` (`HDF-2026-0001`; dört ölçü sevk komutunun transaction'ında yeniden hesaplanır, `buildObjectiveChecks`; tutmayan hedefe açıklama, isteğe bağlı DÖF `objective_miss_id`; YGG ve Kalite ana ekranında görünür). Ekran Kalite → Kalite hedefleri.
- Bildirimler (Adım 47, K-134): `notifications/` (üst çubuktaki zil; uyarılar modüllerin `alerts.js` dosyalarından canlı okunur, `sources.js` izinle toplar; yalnız okundu bilgisi `core.notification_reads`; ayrı izin yok, `requireSession`). Yeni uyarı: `alerts.js` + `sources.js` + frontend `VIEWS`.
- Genel arama (Adım 48, K-135): `search/` (`GET /search/search?q=`; her modülün `search.js` okuyucusu, `sources.js` izinle toplar; harf katlama `core/search.js`). Ekranlar `initialId` ile kaydı açar. Yeni kayıt türü: `search.js` + `sources.js` + frontend `RECORDS`.
- Adım atlama (Adım 49, K-136): atölye ister, iş emrinin proje yöneticisi (veya `production.operations.approve-skip`) onaylar; `production.operation_skip_requests`, `work_order_operations.skipped`. `status='completed'` her zaman yapıldı demek değildir, `skipped`'e bak.
- Raporlar (Adım 50, K-137): `reports` modülü (`GET /reports/standard/:rapor`), hesaplar modüllerin `report.js` dosyalarında; sütun tanımı yalnız `frontend/src/features/reports/definitions.js`. Kişi dökümü ayrı izin ister.
- Görünüm (Adım 51, K-138): buton rengi adından bulunur (`frontend/src/shared/button-tones.js`), ekranda ayrıca renk verilmez; "Yenile" için `shared/refresh-button.jsx`.
- Entegrasyon testi DB'si: `.env`'deki `TEST_DATABASE_URL` `neondb`'yi gösterir; testler aynı sunucudaki `neondb_test` ile çalıştırılır (adres yalnız komut ortamında değiştirilir).
- Testler `createApp`'e `proxySigning: {secret: null}` verir (yerel `.env`'de `PROXY_SIGNING_SECRET` olsa da). Birim testleri DB adresi olmadan da geçer; atölye PIN'i kullanan entegrasyon testi `buildProductionRouter`'a `secret` verir.
- KVKK: şahıs carinin/müşterinin kimlik numarası ayrıntıda okununca `core.access_logs`'a yazılır ("Hassas okumalar").
- Frontend (ana başlıklar: Satış, Üretim, Kalite, Tanımlar, Yönetim, Hesabım): giriş, hesap, Teklifler, Siparişler, Sevkiyat (COC çıktısı, sevkiyat etiketi), Atölye (tablet), İş emirleri (ayrıntı + üretim takibi + FRM-10), Planlama, Bakım, Uygunsuzluklar, FAI raporları, Tanımlar, Firma bilgileri, Müşteriler, Kullanıcılar, Roller, Denetim kayıtları, Hassas okumalar, Teslim hataları sekmeleri (router yok).

Yapılmamış modüller (muhasebe, bildirim, rapor, arama, ingest, mes), bazı modeller (`*.model.js`), `worker.js`, `jobs/*` ve bunların frontend `features/*` dosyaları `PLANLANDI` / `TASARIM_ADAYI` taslağıdır ve `PlannedFeatureError` fırlatır. Bir dosyayı çalışıyor sanmadan önce içine bak. Güncel ilerleme: `project/docs/v3/implementation-status.md` ve `project/docs/implementation/` (adım belgeleri 001–025; 013 güvenlik düzeltmeleri).

Canlı ortam: frontend Cloudflare Worker (`admasol-erp.yarenirem-03.workers.dev`, K-092; `*.netlify.app` Türkiye'den açılmıyor), backend Render, DB Neon. Tarayıcı yalnız Worker'a istek atar; `/api/*` imzalı proxy (`frontend/cloudflare/worker.js` → `functions/api/[[path]].js`) ile Render'a gider, doğrudan Render erişimi 403. Canlıya alma sırası: önce Neon migration, sonra push (Render yeniden kurulur). Kullanıcının Worker'ı Git'e bağlı değil: frontend değişince `project/frontend` içinde `npm run build:cloudflare && npx wrangler@4 deploy`; ortağın Worker'ı (`ai-erp`) AI-ERP `main`'e bağlı, push'la yayınlanır. Güvenlik başlıkları `frontend/cloudflare/_headers` (CSP `connect-src 'self'`; `netlify.toml` ile aynı tutulur); `VITE_API_BASE_URL=/api/v1` `.env.production`'dan.

## Yapı
- `project/backend` — Express 4 + Sequelize 6 + PostgreSQL, ESM. Akış: routes → controller → service → repository. Örnek alınacak gerçek modül: komut/idempotency/audit için `src/modules/users/`, salt okuma için `src/modules/audit/`.
- `project/frontend` — React 19 + Vite 7 + Tailwind 4.
- `project/edge-gateway`, `project/packages`, `project/infra` — taslak.
- `project/docs/v3` — hedef mimari. Önce `architecture.md`, `data-model.md`, `findings.md` (B01–B24 bulguları ve kabul kriterleri), `decisions.md`, `open-questions.md` (Q01–Q13).
- `project/docs/v3/catalogs/*.json` — tablo, endpoint, izin ve olay envanteri (plan, uygulama değil).
- Kök dizindeki `ekle.mjs`, `kontrol.mjs`, `MANIFEST.json`, `DOSYA-*` — mimari paketinin teslim araçları. `kontrol.mjs` dosyaları SHA-256 manifestine göre denetler; proje kodu değiştikçe başarısız olması beklenir, geliştirme testi olarak kullanma.

## Komutlar
Backend (`project/backend`):
- `npm test` — birim/HTTP testleri. Yerel `.env` `NODE_ENV=production` içeriyorsa `NODE_ENV=test` ile çalıştır.
- `npm run test:integration` — SQL testleri; ayrı `*_test` DB gerekir (Neon `test` branch'i, `neondb_test`): `TEST_DATABASE_URL`, `NODE_ENV=test`, `ALLOW_TEST_DB_WRITES=1`, `DB_SSL=true`. Her test dosyası başta test DB'sini sıfırlar. Asla üretim DB'sine karşı çalıştırma.
- `npm run models:check`
- `npm run db:migrate:status` / `npm run db:migrate` — hedef DB'yi değiştirir, çalıştırmadan önce sor.
- `npm run admin:create` — etkileşimli, terminalde kullanıcı çalıştırır.
- `npm run dev:local` — yerel deneme: API `localhost:3000`'de, `.env`'deki `DEV_DATABASE_URL`'e (Neon `dev` branch) karşı çalışır; canlı DB ile aynıysa başlamaz. Ekran için ayrı terminalde `project/frontend` içinde `npm run dev` (`.env.development.local` yerel API'yi gösterir).

- `npm run test:e2e` — tarayıcı testi (Chrome; `test:integration` ile aynı ortam değişkenleri, ayrı `*_test` DB).

Frontend (`project/frontend`): `npm run dev`, `npm run build`, `npm test`.

## Çalışma kuralları
- Yeni migration ekle; mevcut migration'ı değiştirme. Model ve migration aynı değişiklikte.
- Her yeni migration'da `project/backend/src/config/foundation.json` güncellenir: `migration` alanı en son migration dosyasının adı, `tables` listesi yeni tabloları içerir. Güncellenmezse `/api/v1/health/ready` eksik migration'ı fark etmez.
- Belirsiz iş kuralı `open-questions.md`'de açıksa uydurma; varsayımı açıkça söyle veya sor.
- Yeni özellik için `findings.md`'deki ilgili "Kabul" maddelerini test olarak yaz.
- Veri değiştiren POST komutları `Idempotency-Key` ister, iş + audit + idempotency kaydı tek transaction'dadır (`core/command.js` `runCommand`). Güncellemeler `version` ile iyimser kilitlidir (409 `VERSION_CONFLICT`). Komut yanıtı kısa olmalı (idempotency kaydı en çok 64 KB): kimlik/durum/sürüm döner, ekran ayrıntıyı GET ile okur.
- Yavaş özetleme (parola/PIN scrypt) DB transaction'ı veya satır kilidi içinde yapılmaz (`core/security/kdf.js`); kilitten sonra özetin değişmediği denetlenir.
- İzin gerektiren her uç auth'un `requirePermission`'ını kullanır (zorunlu parola değişikliği de orada denetlenir); yeni izinler migration'da yalnız `system_admin` varsa eklenir ve `auth/bootstrap.js` `ADMIN_PERMISSIONS`'a da yazılır.
- Audit `before/after` anahtar adında `password`, `token`, `hash`, `secret`, `pin` vb. geçerse değer `[MASKED]` olur; maskelenmemesi gereken bayraklara bu kelimeleri içermeyen ad ver.
- Taslak dosyayı uygularken başındaki `PLANLANDI` yorumunu kaldır, `implementation-status.md`'yi güncelle.
- Windows PowerShell 5.1: dosyalar UTF-8; `Get-Content` kullanırken `-Encoding UTF8` ver.
- `.env`, gerçek müşteri verisi ve teknik resimler Git'e girmez.
