# Paket planı
Ana rapordaki Ajv/JSON Schema yönü korunur. Mevcut package.json ve lock dosyası kaynak kabul edilir; bu paket onları yeniden üretmez. Paket kurulumu veya sürüm uyumluluğu bu teslimde denenmedi. package.json.example doğrudan üzerine kopyalanmaz.

| Alan | Paket/adaptör adayları | Gerekçe |
|---|---|---|
| backend | express, cors (ayrı origin varsa), dotenv | HTTP ve ortam |
| ORM | sequelize v6, pg, pg-hstore; migration runner seçimi | tek ORM havuzu; sürüm uyumluluğu kurulumda doğrulanır |
| doğrulama | ajv + ajv-formats (JSON Schema) | HTTP/komut sınırı |
| auth | argon2, jose | parola hash, gerekirse imzalı token; oturum stratejisi önce onaylanır |
| worker | bullmq, ioredis | gecikebilen yan işler; DB outbox kalıcı kaynak |
| log | pino/pino-http | yapılandırılmış ve maskelenmiş log |
| money | decimal.js | string tabanlı ondalık hesap |
| frontend | mevcut React/Vite/Tailwind; react-router-dom, @tanstack/react-query | sayfa/veri yaşam döngüsü |
| frontend form | react-hook-form + ortak validator | forma özgü doğrulama |
| dosya | seçilen depoya uygun SDK, tarama adaptörü | private dosya ve virüs kontrolü |
| Edge | SQLite sürücüsü, protokole özgü adaptör | dayanıklı spool; cihaz keşfi sonrası seçilir |
| test | node:test, supertest, Playwright | birim, API, tarayıcı kabul |

Sürümler bilinçli olarak tahmin edilmedi. Paket eklerken gerçek Node/runtime desteği kontrol edilir, lock commit edilir, deploy npm ci kullanır. Her paketi ilk gün kurmak gerekmiyor. Üretim start nodemon kullanmaz.
