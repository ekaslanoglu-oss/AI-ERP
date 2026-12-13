# admasol-erp-mes projesinden aktarım planı

Tarih: 7 Aralık 2026. Karar: geliştirme `ADMASOL_ERP` üzerinde sürer; `admasol-erp-mes` projesi kaynak olarak kullanılır.

## İlke

İki proje doğrudan birleştirilemez:

- 32 tablo iki projede aynı adla var ama yapıları uyumsuz (`admasol-erp-mes`: `uuid` kimlik, `version`/`created_by` yok; `ADMASOL_ERP`: `BIGINT identity`, iyimser kilit, audit alanları). İki migration zinciri aynı veritabanında çalışamaz.
- Oturum, parola özeti, CSRF ve izin adları farklı (`production.work_orders.read` ↔ `production.work-orders.read`).
- Ön yüz altyapısı farklı (react-router + react-query ↔ sekme tabanlı, kütüphanesiz).

Bu yüzden **kod kopyalanmaz**. `admasol-erp-mes` içinden iş kuralları, alan listeleri ve ekran akışı alınır; `ADMASOL_ERP` kurallarıyla yeniden yazılır:
yeni migration (mevcut migration değişmez), `runCommand` (Idempotency-Key + iş + audit tek transaction), `version` kilidi, `BIGINT` kimlik, ERP izin adı biçimi,
`foundation.json` güncellemesi, `findings.md` kabul maddelerine göre test. Belirsiz iş kuralı uydurulmaz; varsayım ilgili adım belgesinde yazılır.

## Modül eşleştirmesi

| admasol-erp-mes modülü | ADMASOL_ERP durumu | Karar |
|---|---|---|
| identity, users | `auth`, `users` uygulandı (PIN, kilit, yetki yükseltme koruması) | Alınmaz |
| customers | `accounting/parties` + `sales/customers`, TCKN/VKN, iletişim/adres | Alınmaz; vergi dairesi listesi ve telefon doğrulaması küçük ek olarak değerlendirilebilir |
| quotes | `sales/quotes` + revizyon dondurma, malzeme fiyatı | Alınmaz; teklif iç onayı ve e-posta gönderimi Q11 kararından sonra |
| orders, work-orders, operations, routing | sipariş, iş emri, plan/föy, atölye uygulandı | Alınmaz |
| stock, inventory | depo çekirdeği, lot, rezerv, çıkış fişi, yarı mamul | Alınmaz |
| external-processing, incoming-quality | dış proses gönderim/dönüş, GKK | Alınmaz |
| nonconformance | UYG + DÖF (8D) uygulandı | Alınmaz; UYG'den yeniden işleme iş emri ileride değerlendirilir |
| inspections | balon listesi, ölçüm, ilk parça | Alınmaz |
| shipping, audit-release | sevkiyat, kalite onayı, COC, ana yüklenici denetimi | Alınmaz |
| **purchasing** | tedarikçi kartı + satın alma talebi + **satın alma siparişi (Adım 21)** + **tedarikçi değerlendirme ve sertifikalar (Adım 22)** uygulandı | Tedarikçi teklifi sonra |
| **maintenance** | bakım planı + bakım / arıza emri + tezgâh kilidi **(Adım 23)** uygulandı | ✔ |
| **fai** | FAI raporu (AS9102 Form 1/2/3) + sevkiyat kapısı **(Adım 24)** uygulandı | ✔ |
| **planning** (kapasite, çizelge) | çalışma takvimi + tezgâh çizelgesi + elle sıra + termin riski **(Adım 25)** uygulandı | ✔ |
| **accounting/cost-entries** | yok | **Adım 26: ertelendi** (13 Aralık 2026: saat ücreti, malzeme fiyatı, dış proses gideri ve görünürlük kuralları firmaya sorulacak; Q06) |
| **mes** (tezgâh olayı, duruş, OEE, edge cihazı) | edge-gateway ve mes taslak | **Adım 27: alınır** (Q07 PoC sonrası gerçek bağlantı) |
| **documents** (dosya deposu, belge imzası) | `files` taslak | **Adım 28: alınır** (Q08 depolama kararı gerekli) |
| accounting (fatura, ödeme, yevmiye) | taslak, V3 | Sonra; Q10 kararı ve mali müşavir onayı gerekli |
| exchange-rates | yok | Küçük ek; dış servis anahtarı ve CSP `connect-src` değişikliği gerekir |
| reporting, notifications, returns | taslak | Sonra |

## Tablo eşleştirmesi (alınacaklar)

| admasol-erp-mes tablosu | ADMASOL_ERP karşılığı | Adım |
|---|---|---|
| `purchasing.purchase_orders`, `purchase_order_lines` | `purchasing.orders`, `purchasing.order_lines` | 21 ✔ |
| `purchasing.goods_receipts`, `goods_receipt_lines` | mevcut mal kabul (`stock.lots.purchase_order_line_id`); ayrı tablo açılmadı | 21 ✔ |
| `purchasing.purchase_requests`, `purchase_request_lines` | mevcut `purchasing.requests` | — |
| `purchasing.supplier_evaluations` | `purchasing.supplier_evaluations` (yıllık, `period_year`) | 22 ✔ |
| `purchasing.supplier_approvals` | onay durumu + geçerlilik `purchasing.suppliers`'ta (K-075); kanıt `purchasing.supplier_certificates` | 22 ✔ |
| `system.maintenance_plans`, `maintenance_orders` | aynı adlar; plan yalnız gün aralığı, tezgâh başına | 23 ✔ |
| `quality.fai_reports` (uygulandı); `quality.signatures` alınmadı (imza = gönderen / onaylayan) | aynı adlar (katalog V1) | 24 ✔ |
| `planning.schedule_slots`, `order_line_plans`, `material_requests` | `production.schedule_slots` + `production.machine_schedules` (elle sıra), `system.work_calendars` / `calendar_shifts` / `calendar_exceptions`; malzeme ihtiyacı mevcut `stock.requests` | 25 ✔ |
| `accounting.cost_entries` | aynı ad (katalog V3) | 26 |
| `mes.edge_devices`, `machine_connections`, `machine_events`, `machine_state`, `machine_oee_daily`, `downtime_logs` | aynı adlar (katalog V1/V2) | 27 |
| `core.files`, `core.documents`, `core.document_signing_assets` | `core.files` (katalog V1) | 28 |

## Veri

`admasol-erp-mes` veritabanında gerçek kayıt varsa (müşteri, teklif, tedarikçi) ayrı bir aktarım betiği yazılır; kimlikler `uuid → BIGINT` eşlenir,
numaralar korunur, her aktarılan kayıt audit'e `migration:` kaynağıyla yazılır. Yalnız deneme verisi varsa aktarım yapılmaz.
