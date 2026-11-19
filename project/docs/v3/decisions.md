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
| K-044 | Atölye terminali ortak hesapla açık kalır; personel adını seçip 4–6 haneli kendi PIN'iyle işlem yapar. Geçici PIN ilk kullanımda değişir; 5 hatada 15 dk kilit | Kullanıcı kararı, 13 Kasım 2026 (Adım 11) |
| K-045 | Kısmi aktarım: adım, önceki miktarlı adımın operatörce girilen sağlam adedi kadar ilerler (kalite onayı beklenmez); adımı bitirmek için kayıtların onayı ve önceki adımların bitmesi gerekir | Kullanıcı kararı, 13 Kasım 2026 (Adım 11) |
| K-046 | Satırdaki "kontrol eden" onayı kalite bölümündeki personelin PIN'iyle; gerçekleştiren kendi kaydını onaylayamaz. Kontrol adımlarında kaydı kalite girer ve onaylı sayılır | Kullanıcı kararı, 13 Kasım 2026 (Adım 11) |
| K-047 | İlk parça onayı her talaşlı adımda ve her yeni ayarda; kalite onayı olmadan adet kaydı yok; red uygunsuzluk raporu açar, ayar durur | Kullanıcı kararı, 13 Kasım 2026 (Adım 11; K-042'nin uygulaması) |
| K-048 | Ölçülecek karakteristikler iş emri işlem adımında (talaşlı ve kontrol adımları); ara ölçüm ölçüm oranına göre; tolerans dışı değer silinmez, parça hatalı sayılır | Kullanıcı kararı, 13 Kasım 2026 (Adım 11; B06) |
| K-049 | Uygunsuzluk raporu `UYG-YYYY-NNNN`; etkilenen adet bloke; kalite kararı hurda / yeniden işlem / olduğu gibi kullan (müşteri sapma no zorunlu) / iade; kurtarılan adet sağlama döner | Kullanıcı kararı, 13 Kasım 2026 (Adım 11; B04) |
| K-050 | İmalat şablonunda Tesviye adımı, işlem sonrası dış proseslerden (yoksa son kontrolden) hemen önce | Kullanıcı kararı, 13 Kasım 2026 (Adım 11) |
| K-072 | Yetki yükseltme yok: kullanıcı/rol yönetimi izni olan biri yalnız kendi sahip olduğu izinleri dağıtabilir (rol atama, role izin ekleme; `PERMISSION_NOT_HELD`); kendinden fazla yetkili hesabı (parola sıfırlama, pasife alma/etkinleştirme, düzenleme) veya rolü yönetemez (`TARGET_MORE_PRIVILEGED`; hedefin pasif rolleri de sayılır); kişi kendi rollerini değiştiremez (`SELF_ROLE_CHANGE`). Etkin `system_admin` ilk iki kurala takılmaz (kendi rolünden çıkardığı, artık kimsede olmayan izni geri verebilmesi için). Giriş sınırı hesap+IP çiftine göre 10, hesap başına toplam 100, IP başına 50 (başkasının e-postasıyla girişini kapatma engellendi) | Güvenlik incelemesi, kullanıcı onayı 19 Kasım 2026 |
| K-071 | **K-044'ü sıkılaştırır.** Yeni atölye PIN'i tam 6 rakam; eski 4–5 haneli PIN doğru girilince değiştirilmesi istenir. Personel kilidi 5 hatada 15 dk, ardışık kilitlerde 30 ve 60 dk (doğru PIN veya yönetici kilidi açınca sıfırlanır). Ayrıca terminal oturumu başına 10, IP başına 30 yanlış/süren PIN denemesi (15 dk) sınırı. PIN ve parola doğrulaması DB bağlantısı tutulmadan yapılır (migration 20261119000100) | Güvenlik incelemesi, kullanıcı onayı 19 Kasım 2026 |
| K-070 | Siparişte tanımlanan dış prosesler iş emrine bağlıdır: iş emri ekranı açılınca (ve şablon / önceki iş emrinden kopyada) işlem sırasında olmayanlar kendiliğinden eklenir (talaşlı öncesi → ilk talaşlı adımdan, talaşlı sonrası → son kontrolden önce). Her dış proses adımına **uygulanacak standart** yazılır (ör. MIL-A-8625 Tip II, AMS 2770). Üretime açmak için siparişteki her dış proses işlem sırasında olmalı ve standardı yazılı olmalı; değişiklik siparişte yapılır (migration 20261118000300) | Kullanıcı kararı, 18 Kasım 2026 |
| K-069 | **K-040'ı değiştirir.** İmalat yöntemi iş emri kapağından kaldırıldı; yöntem her adımın **Yapılış**'ında seçilir: **Hazır alım**, **İmalat** (eski "İçeride"), **Dış proses**, **Fason**. Hazır alım adımında yalnız sipariş/sevk ve kontrol türleri seçilir (talaşlı yok); atölyede İmalat adımı gibi yürür (girdi kontrolü kalite yapar). "Şablonu uygula" İşlem sırası bölümünde seçilen türe (İmalat / Hazır alım / Fason) göre doldurur, tür iş emrine kaydedilmez. Üretime açmak yöntem istemez. Eski iş emirlerindeki `method` değeri yalnız bilgi olarak durur (migration 20261118000200) | Kullanıcı kararı, 18 Kasım 2026 |
| K-068 | Kalite izni (`quality.inspections.decide`) tek başına Sevkiyat ekranını açar: kalite hesabı sevkiyatları görür, kalite onayını (COC) verir ve denetim sonucunu girer; hazırlama, sevk ve iptal `sales.shipments.manage` ister | Kullanıcı kararı, 17 Kasım 2026 |
| K-067 | COC çıktısı şimdilik sade form (firma, müşteri, PO, parça, revizyon, malzeme, kafile, iş emri, sevk no, adet, COC no, onaylayan); firmanın şablonu paylaşılınca ona göre düzenlenir | Kullanıcı kararı, 17 Kasım 2026 (Adım 12) |
| K-066 | Sevk kaydı ofisteki Sevkiyat ekranından girilir; plandaki "Sevkiyat" adımı tabletten işlenmez, sevk kaydıyla kendiliğinden ilerler ve bütün adet sevk edilince biter. İş emri tamamlanınca sipariş kalemi ve açık kalemi kalmayan sipariş kapanır | Kullanıcı kararı, 17 Kasım 2026 (Adım 12) |
| K-065 | Her sevkiyata ayrı COC: kalite onayı sevk partisi başına verilir, her partiye ayrı COC numarası atanır (K-034'ün uygulaması) | Kullanıcı kararı, 17 Kasım 2026 (Adım 12) |
| K-064 | Kısmi sevk: iş emri bitmeden, sevkiyattan önceki adımdan geçen sağlam adet kadar sevk edilebilir; kalan sonraki sevkiyatla gider | Kullanıcı kararı, 17 Kasım 2026 (Adım 12) |
| K-063 | Hesap kuralı: kontrol adımı dışındaki adımlarda başlat / yeni ayar / adet kaydı / bitir yalnız atölye terminali izni (`production.shop-floor.use`) olan hesaptan yapılır; yalnız kalite izni olan hesap üretim adımına işlem giremez (`SHOP_TERMINAL_REQUIRED`), kontrol adımları ve kalite işlemleri ona açıktır. K-055'in simetriği | Kullanıcı kararı, 16 Kasım 2026 |
| K-062 | Görev bazlı adım yetkisi: atölyede PIN'i girilen personelin görevi (Tanımlar > Görevler) hangi adımda ne yapabileceğini belirler. Talaşlı adımı üretim sorumlusu başlatır ve yeni ayarı o açar (`starts_machining`); operatör adet girer ve adımı bitirir (`works_machining`); tesviye gibi elle adımı tesviyeci kendi başlatır, adet girer, bitirir (`works_manual`); sipariş/sevk, fason ve dış proses adımları `works_lifecycle` işaretli görevlerde; kontrol adımları ve kalite işlemleri Kalite bölümünde. Yetkisiz kişi `STAFF_NOT_AUTHORIZED_FOR_STEP` (migration `20261116000300-job-title-step-roles`) | Kullanıcı kararı, 16 Kasım 2026 |
| K-061 | Planlanandan farklı tezgâh: iş emri adımında makine yazılıysa operatör aynı gruptan başka tezgâh seçebilir, ama gerekçe zorunludur (`MACHINE_CHANGE_REASON_REQUIRED`); gerekçe ayara ve denetim kaydına yazılır, atölye ve kalite ekranında "planlanandan farklı" uyarısı görünür | Kullanıcı kararı, 16 Kasım 2026 |
| K-060 | Kalite izni (`quality.inspections.decide`) tek başına Atölye ekranını açar: kalite hesabı ayrıca atölye terminali izni almadan bekleyen onayları görür ve kalite işlemlerini yapar. Atölye uçları iki izinden biriyle, kalite uçları yalnız kalite izniyle çalışır; atölye terminali kalite işlemi yapamaz (K-055 sürer) | Kullanıcı kararı, 16 Kasım 2026 |
| K-059 | Dış proses türünde aynı ad farklı aşamada (talaşlı imalat öncesi / sonrası) ayrı kayıt olabilir; aynı ad + aynı aşama tekildir. Seçim listelerinde ad aşamayla birlikte gösterilir (migration `20261116000200-process-type-stage-unique`) | Kullanıcı kararı, 16 Kasım 2026 |
| K-058 | İşlem türünün yapılış şekli: her işlem türünde "İçeride" ve "Fason" işaretleri (en az biri). İş emri işlem sırasında yapılış İçeride seçilince yalnız içeride işaretli, Fason seçilince yalnız fason işaretli türler listelenir; sunucu da denetler (`OPERATION_EXECUTION_NOT_ALLOWED`), planda kayıtlı çift kalabilir. Başlangıç: "Fason sipariş" yalnız fason; talaşlı ve elle/diğer türler ikisi; sipariş/sevk ve kontrol türleri yalnız içeride. Liste Tanımlar > İşlem türleri ekranından eklenir, silinir, işaretlenir (migration `20261116000100-operation-type-executions`) | Kullanıcı kararı, 16 Kasım 2026 |
| K-057 | Rol silinebilir: yalnız hiçbir kullanıcıya atanmamış rol (izin bağlarıyla birlikte; kod, ad ve izinleri denetim kaydında kalır). Atanmış rol önce kullanıcılardan kaldırılır; sistem yöneticisi rolü silinmez. Rol düzenleme izni (`users.roles.update`) yeterlidir | Kullanıcı kararı, 16 Kasım 2026 |
| K-056 | Tanımlar (personel, görev, makine, tezgâh grubu, işlem türü, dış proses türü): hiçbir kayıtta kullanılmamış tanım silinebilir (denetim kaydına yazılır); kullanılmış tanım ve sistem işlem türü silinmez, pasife alınır. Ekranda ayrı "Pasife al / Etkinleştir" ve "Sil" düğmeleri | Kullanıcı kararı, 16 Kasım 2026 |
| K-055 | Kalite işlemleri atölye terminalinden yapılmaz: ilk parça ölçümü ve kararı, adet kaydı kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı ve yeniden işlem kontrolü için hesapta `quality.inspections.decide` izni gerekir (kaliteci kendi hesabını kullanır); PIN ve kalite bölümü koşulu aynen sürer (K-044/K-046 daraltıldı) | Kullanıcı kararı, 14 Kasım 2026 |
| K-054 | İlk ürün bazen bütün talaşlı operasyonlardan, bazen tek operasyondan geçer: ilk ürünlerin kafileye katılacağı seri adım planda seçilir; seçilmezse talaşlı olmayan ilk seri adımda katılır | Kullanıcı kararı, 13 Kasım 2026 |
| K-053 | İlk parça onayı planda adım bazında kapatılabilir: planlamacı CNC adımındaki "İlk parça onayı" kutusunu kaldırır (varsayılan açık). Atölyede kapatılamaz; değişiklik audit'e yazılır, başlamış adımda değişmez, önceki iş emrinden kopyalamada taşınmaz | Kullanıcı kararı, 13 Kasım 2026 |
| K-052 | İlk ürünler kafileye dahildir: ilk ürün üretimi kafileden alır; seri talaşlı adımlar kalan adedi işler; kabul edilen ilk ürünler talaşlı olmayan ilk seri adımda kafileye geri katılır | Kullanıcı kararı, 13 Kasım 2026 |
| K-051 | İlk parça onayı yalnız CNC (tezgâh gruplu: dik işleme, torna) talaşlı adımlarda; diğer prosesler fasona gider (K-047 daraltıldı). Kontrol adımında kalitenin girdiği kayıt ikinci onay beklemez. İlk ürün (FAI) adımları kendi adediyle ayrı sayılır, seri adımları sınırlamaz; ilk ürün kontrolü bitmeden seri adım başlamaz. Kalan adetle adım ancak gerekçeli **eksik kapatma** ile biter; iş emrinin tamamlanan adedi kaydedilir | Kullanıcı kararı, 13 Kasım 2026 (Adım 11 değerlendirmesi) |

