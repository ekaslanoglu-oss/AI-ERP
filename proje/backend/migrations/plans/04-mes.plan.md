# mes migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `shift_templates`: V1 — Vardiya saat şablonu
- `shifts`: V1 — Takvim günündeki vardiya
- `shift_breaks`: V1 — Planlı mola aralığı
- `shift_assignments`: V1 — Vardiya operatör istasyon ataması
- `shift_handovers`: V1 — Tamamlanmayan işin devir kaydı
- `attendance`: V1 — Vardiya giriş çıkış kaydı
- `operation_runs`: V1 — Hazırlık veya çalışma oturumu
- `production_reports`: V1 — Artımlı iyi/hurda/rework bildirimi
- `downtime_reasons`: V1 — Planlı/plansız duruş nedenleri
- `downtime_logs`: V1 — Duruş aralığı ve nedeni
- `edge_devices`: V2 — Edge kimliği ve anahtar hash
- `edge_streams`: V2 — Cihaz yeniden kurulum nesli
- `machine_connections`: V2 — Tezgah bağlayıcı erişim ayarı
- `ingest_receipts`: V2 — Partition dışı kalıcı olay tekilleştirme
- `machine_events`: V2 — Aylık bölümlü ham tezgah olayları
- `machine_state`: V2 — Son kabul edilen makine durumu
- `machine_oee_daily`: V2 — Günlük vardiya bazlı OEE özeti
- `sync_conflicts`: V1 — Offline komut çözüm kuyruğu

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
