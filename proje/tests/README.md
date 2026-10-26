# Test kapıları
Paket kontrolü işlevsel ERP testi değildir. İşlev kodlanırken:
- unit: durum geçişleri, miktar/para, tolerans, permission policies.
- integration: gerçek PostgreSQL constraint, transaction rollback, race, idempotency; SQLite substitute yok.
- contract: event version ve API error shape, device auth.
- e2e: siparişten kısmi sevke, kalite hold, kayıt/maliyet yetkisi.
- resilience: queue tekrar, worker crash, DB commit sonrası SMTP belirsizliği, Edge gap/restart, file staging orphan.

26 kabul senaryosu docs/v3/acceptance-tests.md içinde. Fixture sentetik olmalı. Test DB ayrı ve disposable; canlı DATABASE_URL kullanımı engellenmeli. Testlerin gerçek kodu özelliklerle yazılır, boş geçen test yok.
