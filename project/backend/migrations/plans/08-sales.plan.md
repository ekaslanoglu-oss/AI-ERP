# sales migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `customers`: V1 — Ortak tarafın müşteri profili
- `customer_requirements`: V1 — Müşteri kalite ve belge şartları
- `quotes`: V3 — Revizyonlu müşteri teklifi
- `quote_lines`: V3 — Teklif parça metni veya revizyon bağı
- `quote_cost_components`: V3 — Teklif maliyet bileşenleri
- `quote_price_tiers`: V3 — Adet kademeli fiyat
- `orders`: V1 — Müşteri siparişi başlığı
- `order_lines`: V1 — Termin ve revizyonu bağımsız sipariş kalemi
- `delivery_date_changes`: V1 — Orijinal termini koruyan değişiklik izi
- `shipments`: V1 — Fiziksel sevkiyat başlığı
- `shipment_lines`: V1 — Sipariş kalemine teslim miktarı
- `shipment_allocations`: V1 — Sevk kaleminin mamul lot tahsisi
- `shipment_packages`: V1 — Paket etiketi ve içeriği
- `returns`: V1 — Müşteri iade belgesi
- `return_lines`: V1 — İade kaynak sevk ve lot

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
