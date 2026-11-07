## 17 V1 kapsamı ve geliştirme sırası

P25 Faz 1’i manuel üretim/iş takibi çekirdeği, Faz 2’yi kalite/tedarik/tezgâh verisi, Faz 3’ü muhasebe/planlama/raporlar olarak ayırıyor. P38’in MVP’sinde temel kalite daha erkendi. M83 s.80’in süreleri toplamı ileri özellikler hariç 30–41 haftadır; bu bir belge tahmini, teslim garantisi değildir. 18 Ocak hedefinin 2027 olduğu varsayılırsa 26 Ekim’den yaklaşık 12 hafta vardır. Tüm kapsamı bu tarihte bitmiş saymak yerine tek bir kabul paketi seçilmelidir.

**Önerilen V1:** Sistem yönetimi ve yetki, temel ana veriler, parça/revizyon/rota, sipariş kalemi, iş emri, stok/lot/rezerv, manuel operatör akışı, temel FAI/final/NCR blokajı, kısmi sevkiyat, izlenebilirlik ve iş takip panosu. Dış proses müşterinin ilk gerçek rotasında varsa yalnız temel fiziksel sevk/dönüş ve kalite kabulü de gerekir. Aksi hâlde bu rota V1 kabul senaryosuna konmamalı. Geniş QMS, tam muhasebe, otomatik e-posta, otomatik tezgâh ve ileri Gantt ayrı fazdır.

Bu V1, yeni PRD’ye göre temel kaliteyi öne alan bir öneridir. Sebep: canlı üretim ve sevkiyatın kontrolsüz açılmasını önlemek. Onaylanmazsa ilk sürümün “takip pilotu” olduğu ve kalite/sevkiyatın mevcut süreçte yürüdüğü açık yazılmalıdır.

| Sıra | Teslim edilecek çalışan parça | Çıkış koşulu |
|---|---|---|
| 0 | Gerçek repo envanteri, kapsam ve karar kapatma | package/lock, DB sürümü/tablo varlığı, aktif deploy ve veri durumu biliniyor |
| 1 | Express/Sequelize altyapısı, migration, config, hata/log | Temiz DB kurulumu, health, transaction ve kapanış çalışıyor |
| 2 | Kullanıcı/rol/izin/session, audit/outbox, dosya temeli | Yetki ve kayıt değişmezliği testleri; worker tekrar güvenliği |
| 3 | Cari/tezgâh/takvim, parça/revizyon/rota/BOM/kontrol | Yayınlanan revizyon ve snapshot sözleşmesi |
| 4 | Teklif → sipariş → iş emri → rezerv → operatör | İlk çalışan dikey akış; sipariş kabul edilmiş tekliften doğar; API+ekran+DB birlikte |
| 5 | Temel kalite, kısmi aktarım, gerekli temel fason | FAI/NCR/kabul miktarları senaryoları |
| 6 | Mamul/lot → sevkiyat → dashboard | Kısmi sevkiyat ve uçtan uca izlenebilirlik |
| 7 | Pilot, veri devri, restore ve UAT | Kabul senaryoları ve işletim sorumlusu onayı |
| Sonraki | Geniş QMS/tedarik/e-posta, gerçek Edge, tam muhasebe, ileri planlama | Her paket kendi kabul ve uzman doğrulamasıyla |

**Karar K-031 (2 Kasım 2026):** Tekliflendirme (`sales/quotes`) V3'ten V1'e alındı ve 4. dilimde siparişten önce gelir. Teklif kalemi müşteri ve parça/revizyona bağlandığı için 3. dilimin (cari, parça/revizyon) ardından yazılır. Maliyet yöntemi (Q06) ve fiyat/maliyet görünürlüğü (Q13) teklif tasarımında karar gerektirir.

**İş akışı belgesi kararları (6 Kasım 2026, K-032…K-038):** Sipariş kalemi parça bilgisini doğrudan taşır ve parça kartını otomatik açar (K-032); kafile no müşteriden, iş emri başına tek (K-033); COC No kalite onayında `COC-001` (K-034); kalite onayından sonra ana yüklenici denetimi (K-035); irsaliye/fatura V2 (K-036); acil iş kısa yolu (K-037); tedarikçi ve basit satın alma siparişi V1 (K-038). Karşılaştırma: [iş akışı karşılaştırması](../implementation/is-akisi-karsilastirma.md).

Bu sıralama süre taahhüdü değildir. İlk iki çalışan dilimde gerçek geliştirme hızı ölçülmeli, kalan kapsam buna göre azaltılmalı veya tarih/kaynak değiştirilmeli. Edge PoC, kalite formu ve muhasebe sağlayıcı hazırlıkları yazılım fazını beklemeden iş sahipleri tarafından ilerletilebilir.

