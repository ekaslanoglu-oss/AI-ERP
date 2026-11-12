## 19 Güncel karar listesi

Önceki K kodları korunmuştur. “Kesin” kullanıcı tercihi; “öneri” bu raporun uygulanabilir tasarım sonucudur. Eski notlarda geçen Fastify/Knex hedefleri aşağıdaki kesin kararla geçersizdir.

| Kod | Güncel karar | Durum |
|---|---|---|
| K-001 | M83 ana referans; P25 iş kapsamı; P38 korunacak eski gereksinimler; ZIP mevcut tasarım | Kesin |
| K-002 | JavaScript, React/Vite/Tailwind, PostgreSQL, modüler monolit | Kesin / mevcut tercih |
| K-003 | API ve worker ayrı süreç; Edge ayrı fabrika bileşeni | Hedef kabul; teslim fazı açık |
| K-004 | Docker/tek origin hedefi; gerçek barındırma ve cutover ayrı karar | Öneri; Q08–Q09 açık |
| K-005 | StorageProvider; fs/S3 sürücüsü koşula göre | Öneri; sağlayıcı açık |
| K-006 | Express; Fastify’a geçilmeyecek | Kesin |
| K-007 | Sequelize v6 + CLI; Knex’e geçilmeyecek | Kesin |
| K-008 | 10 PostgreSQL schema; tek DB; modellerde açık schema | Öneri |
| K-009 | Kritik işlemler servis + ortak transaction; ertelenebilir işler Outbox + worker | Netleşen yaklaşım; olay sözleşmesi bu raporda önerildi |
| K-010 | Tek kapı, katmanlar, workflow, repository sahipliği ve otomatik sınır kontrolü | Eskiyle uyumlu; uygulama önerisi |
| K-011 | BullMQ/Redis, WS, operatör PWA; kalıcı veri DB’de | Hedef; ayrıntılar öneri |
| K-012 | Append-only audit/onaylı kayıt; app/migrator ayrımı; düzeltme kayıtları | Öneri |
| K-013 | Tek config doğrulaması; CLIENT_URL adı korunabilir | Öneri |
| K-014 | Gerçek PG entegrasyonu, iş kuralları ve uçtan uca kabul testleri | Öneri |
| K-015 | M83 modül haritasını eski alanlara eşleştirerek bölme | Öneri |
| K-016 | frontend/backend kökleri korunur; Edge/shared/infra eklenir | Öneri; M83 yol adlarından bilinçli sapma |
| K-017 | Modeller merkezi kalır; sahip-modül kurallarıyla repository erişimi | Öneri |
| K-018 | İş emri, kalite ve teslimat durumları ayrılır; ekran durumu türetilir | Öneri; Q04–Q05 |
| K-019 | Sipariş kalemi, partial shipment/transfer ve genealogy korunur | Koruma önerisi |
| K-020 | Bigint sunucu ID, string API; offline UUID; miktar 18,4 daraltılmaz | Öneri; canlı veri ve birim kontrolü şart |
| K-021 | Ortak parties kimliği, sales/purchasing profil; ana veri erken | Öneri |
| K-022 | Abone başına durable delivery; dış etkiler DB transaction dışında | Öneri; B08–B10 düzeltmesi |
| K-023 | Final kabul ve mamul girişi tek kontrollü akış; FAI/GKK ayrı | Öneri |
| K-024 | Fiziksel fason dönüşü karantina; kalite kabulü sonrası aktarım | Öneri |
| K-025 | Raporlar kontrollü read model/view üzerinden çapraz okuyabilir | Öneri; B15 uzlaştırması |
| K-026 | Eski yönetici TOTP, fiyat alanı yetkisi ve kayıt kapsamı korunur | Koruma önerisi |
| K-027 | Narrow V1; temel kaliteyi erkene alma veya açık takip pilotu sınırı | Müşteri kararı gerekli |
| K-028 | E-belge, muhasebe eşleme, standart/saklama uyumu uzman onayıyla | Açık bağımlılık |
| K-029 | DB+dosya restore testi ve iş niyeti mutabakatı yayın kapısı | Öneri |
| K-030 | Belgeler ve boş ZIP tamamlanmış ürün/şema kabul edilmez | İnceleme bulgusu |
| K-031 | Tekliflendirme V1'de, siparişten önce; sipariş kabul edilmiş tekliften doğar (sales/quotes V3 → V1) | Kullanıcı kararı, 2 Kasım 2026; Q06/Q13 teklif tasarımında |
| K-032 | Sipariş kaleminde parça no, revizyon, malzeme ve dış prosesler girilir; parça kartı ilk siparişte otomatik açılır, sonraki siparişlerde öneri olarak gelir | Kullanıcı kararı, 6 Kasım 2026 (iş akışı belgesi v1.2) |
| K-033 | Kafile (seri) numarasını müşteri verir; iş emri başına tek kafile no | Kullanıcı kararı, 6 Kasım 2026 |
| K-034 | COC No kalite onayında verilir; biçim `COC-001` (sayaç `core/numbering`) | Kullanıcı kararı, 6 Kasım 2026 |
| K-035 | Kalite onayından sonra ayrı "denetim" adımı: ana yüklenicinin parça kabul/ret denetimi; denetim onayı olmadan sevk yok | Kullanıcı kararı, 6 Kasım 2026 |
| K-036 | İrsaliye ve fatura (kesme ve takip) V2'de; V1'de mevcut muhasebe programı kullanılır | Kullanıcı kararı, 6 Kasım 2026 |
| K-037 | Acil iş: planı bozmadan araya hızlıca iş almak için kısa yoldan iş emri (öncelikli) | Kullanıcı kararı, 6 Kasım 2026; ayrıntı iş emri adımında |
| K-038 | Tedarikçi kaydı (fason ve hammadde firmaları) ve basit satın alma siparişi takibi V1'de (purchasing.suppliers/orders V2 → V1, dar kapsam) | Kullanıcı kararı, 6 Kasım 2026 |
| K-039 | Siparişte açılan iş emri "Planlandı" kalır; şemadaki "iş emri açılması" = **Üretime aç** komutu. Yalnız imalat yöntemi, rota, malzeme hazırlığı ve kafile no tamamsa çalışır | Kullanıcı kararı, 12 Kasım 2026 (İş akış şeması 1) |
| K-040 | İş emri başına imalat yöntemi: **hazır alım** (rotasız; satın alma → giriş kontrolü → sevk; operasyon eklenemez, kaplama dahil), **imalat**, **fason**. İmalat ve fason rotalıdır; her operasyon *içeride*, *fason* (dışarıda mekanik işleme) veya *dış proses* (boya, kaplama, ısıl işlem gibi özel proses) olarak işaretlenir. Fason işe sonradan içeride CNC operasyonu eklenebilir. Hazır alınan parçaya işlem gerekiyorsa fason seçilir | Kullanıcı kararı, 12 Kasım 2026 (İş akış şeması 1) |
| K-041 | İçeride yapılan talaşlı operasyonda tezgâh grubu seçilir (3 eksen / 4 eksen / 5 eksen / torna); tezgâh ve operatör planlamada atanır | Kullanıcı kararı, 12 Kasım 2026 (İş akış şeması 1) |
| K-042 | İlk parça kontrol her tezgâh ayarında (operasyon başına); uygun değilse uygunsuzluk formu, operasyon durur | Kullanıcı kararı, 12 Kasım 2026 (İş akış şeması 1) |
| K-043 | Tesviye ve markalama dahil her operasyonun bitişi operatör tarafından tablet/telefondan onaylanır (dijital traveler: kim, ne zaman, kaç adet). Tedarikçi değerlendirme formu V2'de kalır; COC (K-034) ve denetim (K-035) değişmez | Kullanıcı kararı, 12 Kasım 2026 (İş akış şeması 1) |

