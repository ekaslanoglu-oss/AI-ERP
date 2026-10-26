# purchasing migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `suppliers`: V2 — Ortak tarafın tedarikçi profili
- `supplier_approvals`: V2 — Özel proses onayı
- `supplier_evaluations`: V2 — Dönemsel tedarikçi puanı
- `requests`: V2 — Eksik malzeme satın alma talebi
- `supplier_quotes`: V2 — Tedarikçi fiyat teklif başlığı
- `supplier_quote_lines`: V2 — Teklif malzeme fiyatı
- `orders`: V2 — Satın alma veya fason hizmet siparişi
- `order_lines`: V2 — Satın alma malzeme/hizmet kalemi
- `goods_receipts`: V1 — Mal kabul başlığı
- `goods_receipt_lines`: V1 — Kısmi mal kabul ve oluşan lot

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
