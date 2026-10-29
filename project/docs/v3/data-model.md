## 7 Veritabanı ve ilişki tasarımı

### Ortak kurallar

1. M83’ün 10 schema grubu esas alınır: system, core, production, mes, stock, quality, purchasing, sales, external, accounting. Schema güvenlik ve isim alanıdır; her tablo için ayrı DB açılmaz.
2. Ana sunucu kayıtları için M83’e uyumlu bigint identity önerilir. API’de bigint değerleri string olarak taşınır; JavaScript Number’a sınırsız çevrilmez. Mevcut canlı UUID tabloları varsa bu tercih veri envanteri alınmadan uygulanmaz. Offline komut ve entegrasyon kimlikleri ayrı UUID olabilir.
3. Para `NUMERIC(18,4)`; miktarda eski tasarımın `NUMERIC(18,4)` hassasiyeti korunması önerilir. 18,3’e daraltma müşteri birimleri doğrulanmadan yapılmaz. Ölçüm toleransı için alan bazlı hassasiyet belirlenir. Hesaplar decimal aritmetik veya SQL ile; yuvarlama noktası açık olur.
4. Zaman damgası UTC/timestamptz; termin gibi yalnız tarih alanı DATE. Tesis saat dilimi Europe/Istanbul; vardiyalar gece yarısını aşabilir. İş numarası yılı ve üretim günü yerel takvime göre hesaplanır.
5. Model ve migration aynı kolon, alias, FK, unique, check ve indeks sözleşmesini temsil eder. İş kayıtlarında kör cascade delete yok; tarihçe ve düzeltme korunur. Soft delete yalnız uygun tanım tablolarında, unique davranışı ayrıca tasarlanır.
6. Numara sayacı concurrency altında DB ile üretilir; iptal edilen belge numarası yeniden kullanılarak geçmiş gizlenmez. Belgedeki “boşluksuz sayaç” bütün hukuki belge numarası kurallarını çözmüş sayılmaz.
7. `version` kontrolü bütün yazma yollarında uygulanır. Liste ekranında görülen değer güncellemede koşula katılır; etkilenen satır sıfırsa 409. Sequelize instance dışı bulk/raw sorgular da bu sözleşmeye uyar.
8. Farklı schema FK’leri migration bağımlılık planıyla kurulur. Önce tablo/kolonlar, sonra döngüsel FK’ler. Boş DB ve mevcut veriyle yükseltme birlikte test edilir.
9. App, worker, migration ve bakım rollerinin yetkileri ayrılır. Model init schema oluşturmaz; production’da sync/alter/force çalıştırılmaz.

### Veri aileleri ve eksik bağlantılar

| Schema | Asgari veri aileleri | Özellikle korunacak/eklenecek bağ |
|---|---|---|
| system | users, roles, permissions, user_roles, role_permissions, sessions/refresh, MFA, machines, groups, skills, calendars, maintenance | Kullanıcı pasife alınsa da geçmiş kayıt korunur; cihaz yetkinliği süreli |
| core | audit, access log, outbox, deliveries, processed, idempotency, files, versions, links, counters, settings, tasks, requests, retention | İş olayı ve audit aynı transaction; upload sürümü ve bağlı belge ayrı |
| production | parts, revisions, routings, steps/tools, BOM, work_orders, operations, snapshots, transfers, history, schedule_slots | Sipariş kalemi FK; parent work order; rota ve kontrol snapshot; kısmi aktarım |
| mes | shifts, assignments, runs, reports, downtime, edge_devices, machine_connections, inbox/events, state, OEE | Otomatik sayaç gözlemi ile onaylı üretim bildirimi ayrılır; operatör/shift kimliği |
| stock | items, units/conversions, warehouses/locations, lots, genealogy, movements, reservations, counts, instruments/calibration, tool loans/life | Mamul-hammadde genealogy; status/location; hareket kaynak unique anahtarı |
| quality | plans/characteristics, inspections/samples/measurements, FAI, NCR/decisions/holds, CAPA, documents/revisions, signatures, audits/findings, risks | İnceleme tipi, etkilenen miktar, kalibrasyon anı ve onaylı revizyon snapshot’ı |
| sales | customer profiles, quotes/lines/tiers, orders/lines/due history, shipments/lines/allocations, returns | Çok iş emri → sipariş kalemi; çok sevkiyat → aynı kalem; orijinal termin |
| purchasing | supplier profiles/approvals/evaluations, requests, RFQ/prices, PO/lines, receipts/lines | Mal kabul başlık ve kalem; sipariş satırı, lot, fatura eşleştirmesi |
| external | process types, orders/items, dispatch/return lines, certificates, emails/matches | Bir operasyonun birden çok sevk/dönüşü; kabul/ret ayrı |
| accounting | parties, accounts, periods, journals/lines, mapping versions, invoice/lines, payment allocations, bank/cash, assets, depreciation, tax, costs, e-documents | Tek kaynak için çift fiş engeli; iki taraflı kayıt dengesi; dönem kilidi; sağlayıcı referansı |

Bu tablo bir veri ailesi kataloğudur, kesin tablo sayısı veya tamamlanmış DDL değildir. Kullanıcı “kaç tablo” diye sorduğunda sayı uydurmak yerine onaylı veri sözlüğünden hesaplanmalıdır. Yeni belgedeki muhasebe/kalite listelerinin tamamı kolon ve kısıt düzeyinde tanımlı değildir.

### Cari kimliği

M83 accounting.parties ile sales.customers/purchasing.suppliers arasındaki yönü tekilleştirmek gerekir. Öneri: parties ortak tüzel/gerçek ticari taraf kimliği; sales ve purchasing bu tarafın müşteri/tedarikçi profilleri olur. Bir firma iki rolü taşıyabilir. Temel parties ana verisi ilk fazda oluşturulur; genel muhasebenin tamamlanmasını beklemez. Muhasebe bakiyeleri ve hesap bağlantıları sonraki fazda eklenir. Vergi numarası tek başına bütün yabancı/şube senaryolarının anahtarı yapılmaz; ülke ve kimlik türü kuralları iş sahibince belirlenir.

### İzlenebilirliğin önerilen çekirdeği

```mermaid
erDiagram
  SALES_ORDER_LINE ||--o{ WORK_ORDER : fulfills
  PART_REVISION ||--o{ WORK_ORDER : fixes_revision
  WORK_ORDER ||--o{ WORK_ORDER_OPERATION : snapshots
  WORK_ORDER_OPERATION ||--o{ PRODUCTION_REPORT : records
  WORK_ORDER_OPERATION ||--o{ INSPECTION : checks
  WORK_ORDER ||--o{ MATERIAL_ISSUE : consumes
  LOT ||--o{ MATERIAL_ISSUE : supplies
  WORK_ORDER ||--o{ OUTPUT_LOT : produces
  OUTPUT_LOT ||--o{ LOT_GENEALOGY : traces
  LOT ||--o{ LOT_GENEALOGY : originates
  OUTPUT_LOT ||--o{ SHIPMENT_ALLOCATION : ships
  SHIPMENT_LINE ||--o{ SHIPMENT_ALLOCATION : allocates
  SALES_ORDER_LINE ||--o{ SHIPMENT_LINE : delivers
```

Bu kavramsal diyagram kolon/DDL değildir. Stok üretimi için order-line bağı isteğe bağlıdır. OUTPUT_LOT, lot tablosundaki mamul türünü temsil edebilir; mutlaka ayrı fiziksel tablo gerekmez. Genealogy tüketilen lot miktarını ve kaynak iş emrini bağlar; yalnız bir metin lot numarası yeterli değildir.

