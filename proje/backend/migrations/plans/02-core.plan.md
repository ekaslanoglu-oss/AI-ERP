# core migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `audit_logs`: V1 — Kullanıcı değişiklik denetim izi
- `access_logs`: V1 — Hassas veri ve dosya okuma izi
- `outbox_events`: V1 — İş verisiyle atomik yazılan olay
- `event_deliveries`: V1 — Abone başına kalıcı teslim ve retry
- `processed_events`: V1 — Abonenin atomik işlenme kanıtı
- `external_deliveries`: V1 — Kuyruk kaybında yeniden kurulabilen dış iş
- `idempotency_records`: V1 — HTTP ve offline komut tekrar koruması
- `files`: V1 — Belge kimliği ve erişim sınıfı
- `file_versions`: V1 — İçerik sürümü ve özel depo anahtarı
- `file_links`: V1 — Belgenin iş kaydına bağlantısı
- `file_scans`: V1 — Dosya tarama sonucu
- `number_counters`: V1 — Belge türü ve yıl sayacı
- `settings`: V1 — Doğrulanmış uygulama ayarı
- `definition_lists`: V1 — Duruş ve neden gibi katalog grubu
- `definition_values`: V1 — Katalog değeri
- `notifications`: V1 — Kullanıcıya kalıcı bildirim
- `notification_preferences`: V1 — Bildirim kanalı tercihi
- `tasks`: V1 — Atama ve tamamlanma yaşam döngüsü
- `internal_requests`: V1 — Departman iç talebi
- `retention_policies`: V2 — Onaylı saklama ve imha politikası
- `report_jobs`: V1 — Rapor üretimi ve çıktı erişimi
- `saved_filters`: V1 — Kullanıcı liste görünümü
- `dashboard_preferences`: V1 — Kart sırası ve görünürlük

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
