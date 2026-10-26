# external migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `process_types`: V1 — Fason proses şartı
- `orders`: V1 — Fason süreç emri
- `order_items`: V1 — Fason operasyon ve miktar
- `dispatches`: V1 — Fiziksel fason sevki
- `dispatch_lines`: V1 — Gönderilen parti ve miktar
- `receipts`: V1 — Fason dönüş mal kabulü
- `receipt_lines`: V1 — Dönüş ve kalite karar miktarları
- `process_emails`: V2 — Gelen giden mesaj delili
- `unmatched_emails`: V2 — İnceleme gerektiren mesaj
- `mailbox_checkpoints`: V2 — IMAP kalıcı okuma sınırı

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
