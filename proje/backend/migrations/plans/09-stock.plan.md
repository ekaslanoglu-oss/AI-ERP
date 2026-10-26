# stock migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `units`: V1 — Temel ölçü birimleri
- `items`: V1 — Hammadde takım tutucu ölçü aleti mamul kartı
- `unit_conversions`: V1 — Ürüne özgü birim dönüşümü
- `warehouses`: V1 — Depolar
- `locations`: V1 — Depo raf ve karantina lokasyonu
- `lots`: V1 — Hammadde ve mamul partisi
- `lot_genealogy`: V1 — Mamul ile tüketilen lot miktar bağı
- `movements`: V1 — Eklemeli stok hareket defteri
- `reservations`: V1 — İş emrine ayrılmış kullanılabilir stok
- `material_issues`: V1 — Malzeme çıkış belgesi
- `material_issue_lines`: V1 — Fiili çıkış miktarı
- `stocktakes`: V1 — Sayım başlığı
- `stocktake_lines`: V1 — Sayım miktarı ve farkı
- `transfers`: V1 — Depolar arası transfer
- `transfer_lines`: V1 — Transfer kalem miktarı
- `serialized_assets`: V1 — Seri numaralı tutucu veya cihaz
- `instruments`: V1 — Ölçüm cihazı ve kalibrasyon dönemi
- `calibrations`: V1 — Kalibrasyon kanıtı
- `tool_loans`: V1 — Operatöre takım zimmeti
- `tool_loan_lines`: V1 — Zimmet takım kalemi
- `tool_life_events`: V1 — Takım ömür kullanım bileme geçmişi
- `item_suppliers`: V2 — Stok kartı tedarik eşlemesi

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
