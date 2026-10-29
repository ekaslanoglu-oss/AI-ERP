# production migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `parts`: V1 — Ürün/parça kartı
- `part_revisions`: V1 — Yayınlanabilir parça revizyonu
- `routings`: V1 — Revizyona bağlı rota
- `routing_steps`: V1 — Operasyon sırası ve süre hedefi
- `routing_step_tools`: V1 — Rota takım/tutucu listesi
- `boms`: V1 — Revizyon malzeme reçetesi
- `work_orders`: V1 — Sipariş kalemi veya stok üretim emri
- `work_order_operations`: V1 — Rota snapshot operasyonu
- `work_order_materials`: V1 — Reçete snapshot ihtiyacı
- `work_order_operation_tools`: V1 — Takım gereksinimi snapshot
- `work_order_characteristics`: V1 — Kontrol karakteristiği snapshot
- `operation_transfers`: V1 — Kısmi iyi ürün aktarımı
- `work_order_status_history`: V1 — İş emri durum geçmişi
- `schedule_slots`: V3 — Tezgah ve operasyon zaman aralığı

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
