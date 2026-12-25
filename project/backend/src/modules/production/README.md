# Parça revizyon rota iş emri

Durum:
- `parts` **KISMEN UYGULANDI** (Adım 09, 9 Kasım 2026): liste, ayrıntı (revizyonlar, fiyatsız sipariş geçmişi), güncelleme (ad, malzeme önerisi, etkinlik). Oluşturma sipariş onayında otomatiktir (K-032); tekillik müşteri + parça no.
- `work-orders` **KISMEN UYGULANDI** (Adım 09): sipariş onayında açılır (`IE-YYYY-NNNN-NNN`, durum `planned`), sipariş/kalem iptaliyle iptal olur; gruplu liste (`GET /work-orders`, sipariş iş emri numarasına göre, acil önce), ayrıntı, `mark-urgent`. Termin, kafile no, malzeme ve dış prosesler sipariş kaleminden okunur.
- İş emri planı **UYGULANDI** (Adım 10): `GET /work-orders/plan-options`, `/:id/plan`, `/:id/plan-template`, `/:id/document` (FRM-10); `POST /:id/actions/update-plan` (`production.work-orders.update`), `/:id/actions/release` (`production.work-orders.release`). Ayrıntı: `docs/implementation/010-rota.md`.
- `part-revisions`, `routings`, `boms` **UYGULANDI** (K-116). `operations` listesi var; adım atla / aktar karar bekliyor (501, Q15).

Schema: `production`. Faz: `V1`.

| Uç | İzin |
|---|---|
| `GET /api/v1/production/parts`, `/parts/:id` | `production.parts.read` |
| `POST /api/v1/production/parts/:id/actions/update` | `production.parts.update` |
| `GET /api/v1/production/work-orders`, `/work-orders/:id` | `production.work-orders.read` |
| `POST /api/v1/production/work-orders/:id/actions/mark-urgent` | `production.work-orders.mark-urgent` |

Diğer modüller yalnız `index.js` üzerinden erişir: sales, `buildProductionOperations(db)` ile kendi transaction'ında parça kartı/revizyon açar, iş emri numarası alır, iş emri açar ve iptal eder. Yanıtlar fiyat içermez.

Ayrıntı: `docs/implementation/009-siparis.md`. Hedef eylem ve izinler: `contract.json`; tablo alanları: `docs/v3/catalogs/tables.json`.
