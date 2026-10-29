# Talaşlı İmalat ERP mimari incelemesi ve uygulama kararları

26 Ekim 2026 • Emre ve proje ekibi için • Toplu inceleme sürümü 1

## 1 Sonuç ve kararların durumu

83 sayfalık son mimari belge, projenin ana teknik referansı olarak kullanılabilir. Ancak örnek kodları doğrudan kopyalanacak, bütün iş kuralları tamamlanmış bir uygulama değildir. Express ve Sequelize ile bu yapıyı kurmak mümkündür. Fastify ve Knex’e geçmek gerekmiyor. Kritik gereksinim; stok, kalite, üretim ve sevkiyat arasındaki kuralları doğru transaction sınırlarında uygulamak, asenkron işleri tekrar güvenli yürütmek ve gerçek üretim senaryolarını test etmektir.

İlk PRD’ye göre en büyük kapsam artışları mevcut muhasebe programının yerini alma, daha kapsamlı kalite yönetimi, otomatik tezgâh veri toplamanın öne alınması ve gelen e-postanın dış proses akışına katılmasıdır. MES, OEE, fason, FAI, lot izlenebilirliği, revizyon, offline operatör işlemleri ve temel bakım ilk belgede de vardır; bunlar tamamen yeni özellik değildir.

**Kesin kullanıcı kararları:** JavaScript, React/Vite/Tailwind, Node.js/Express, PostgreSQL/Sequelize ile devam edilecek. Son 83 sayfalık belge ana referans olacak. Servis çağrısı ve ortak transaction ile Outbox/worker yaklaşımı birlikte kullanılacak. Belgeler karşılaştırıldıktan sonra mevcut mimari güncellenecek.

**Bu raporun önerileri:** Modül sınırları, ayrıntılı olay teslim tasarımı, tablo ekleri, durumların ayrıştırılması, klasör eşleştirmesi, canlıya geçiş yolu ve V1 kapsamı aşağıda gerekçeleriyle önerilir. Bunlar müşterinin ticari/kalite kurallarını onayladığı anlamına gelmez. Teknik tasarım önerisi ile iş sahibinin vereceği karar ayrı gösterilmiştir.

**Uygulama durumu:** Bu çalışma inceleme ve tasarımdır. Mevcut Git deposuna kod yazılmadı; dosyalar taşınmadı; paket kurulmadı; migration, deploy veya veri değişikliği yapılmadı. Önceki çalışan API/DB bağlantısı kullanıcı çıktılarıyla biliniyor; canlı sistemin bugünkü sürümü ayrıca doğrulanmadı.

## 2 İncelenen kaynaklar ve kanıt sınırı

| Kod | Kaynak | Kullanım |
|---|---|---|
| M83 | ERP_Yazilim_Mimari_Dokumani (1)(3).pdf, 83 sayfa, 24 Ekim 2026 | Ana mimari referans; 1–83 kapsamı |
| P25 | Talaşlı İmalat ERP MES – PRD(3).pdf, 25 sayfa | Son iş gereksinimleri ve fazlar |
| P38 | Talasli_Imalat_ERP_PRD (3)(5).pdf, 38 sayfa, 1 Ekim 2026 | İlk kapsam, korunacak ayrıntılar, değişiklik karşılaştırması |
| ZIP | Talasli_Imalat_ERP_Sequelize_Models_Iskeleti_v2(2).zip | Bizim hazırlanmış tasarımımız; çalışan Git deposu yerine geçmez |

Sayfa numaraları PDF’nin 1’den başlayan sayfalarıdır. Kaynak özeti, teknik çıkarım ve öneri birbirinden ayrılmıştır. Güncel paket davranışlarının gerekli bölümleri resmi dokümantasyonla kontrol edilmiştir; kaynak adresleri bölüm 21’dedir. AS9100/AS9102 maddelerinin normatif uygunluk denetimi yapılmamıştır; form, imza ve saklama şartlarını kalite sorumlusu geçerli standart ve müşteri şartlarıyla doğrulamalıdır.

ZIP’te 1.502 dosya girdisi; proje klasöründe 1.495 dosya; 126 adet `.model.js` dosyası vardır. Model dizinindeki toplam 129 JavaScript dosyasının üçü yardımcı/kurulum dosyasıdır. Projedeki 1.289 JS/JSX dosyasının her birinde `export {};` bulunuyor. İncelenen model örnekleri açıkça PLANLANDI açıklamalı boş iskelettir. Bu sayılar 126 kurulmuş tablo veya 1.495 çalışan özellik anlamına gelmez. ZIP mevcut package.json dosyalarını korumak üzere hazırlanmış, bunların tam çalışan kopyasını içermiyor.

### Önceki anlatımımızın düzeltilmesi

ZIP’in `docs/architecture.md`, `docs/decisions.md`, `docs/sequelize-guide.md` ve `AGENTS.md` dosyalarında zaten şu ilkeler var: tek Sequelize instance, servis/repository ayrımı, diğer modüle index.js üzerinden erişim, workflows ile ortak transaction, audit ve outbox’ın aynı transaction’da yazılması, Redis/BullMQ worker, özel dosya deposu, alan bazlı yetki, migration ve canlı DB’de sync kullanmama. Dolayısıyla bunları yeni belgeyle ilk kez getiriyormuşuz gibi anlatmak doğru olmaz. Yeni belge bu ilkeleri daha ayrıntılı anlatıyor ve bazı seçimleri değiştiriyor; çalışan uygulamaya dönüşmeleri hâlâ gerekiyor.

## 3 Eski proje ile yeni proje arasındaki farklar

| Alan | İlk gereksinim veya eski iskelet | Yeni belge | Değerlendirme ve etkisi |
|---|---|---|---|
| Genel muhasebe | P38 s.1,18–20: genel muhasebe kapsam dışı; teklif, maliyet, fatura, ödeme | P25 s.14–16; M83 s.67–68: mevcut muhasebe yazılımının yerini alma | Büyük yeni kapsam; hesap planı, yevmiye, dönem kapanışı, e-belge ve veri devri gerekir |
| Tezgâh bağlantısı | P38 s.37: Faz 3; ilk aşamada manuel giriş | P25 s.21: Faz 2; M83 s.55–59: M80, Edge, SQLite, ingest | Otomasyon öne geliyor; gerçek cihaz denemesi ve fabrika ağı gerekiyor |
| Kalite | P38 s.14–16: FAI, ölçüm, NCR, kalibrasyon, CMM; 8D/CAPA ileride | P25 s.11–13; M83 s.64: geniş QMS, CAPA, denetim, risk, doküman ve tedarikçi onayı | Kalite tamamen yeni değil; yönetişim ve belge kapsamı büyüyor |
| Fason/e-posta | P38 s.17–18,32–33: sevk/dönüş, sertifika, bildirim, e-posta | M83 s.60–63: gelen e-posta eşleştirme ve ek işleme | Yeni olan çift yönlü entegrasyon; fason sürecinin kendisi eski kapsamda var |
| MVP kalite kapısı | P38 s.36: temel FAI, ölçüm ve NCR Faz 1 | P25 s.21: kalite Faz 2; M83 s.80: MVP çıktısı sevke kadar | İlk canlı sevkiyatın hangi kalite kontrolüyle yapılacağı netleşmeli |
| Planlama | P38 s.36: Gantt/kapasite Faz 2 | P25 s.21: çizelgeleme Faz 3 | İleri pano sonraya gider; temel operasyon sırası ve termin riski erken gerekli |
| Teklif/finans | P38 s.36: Faz 2 | M83 s.80: muhasebe/teklif Faz 3 | Fiyatlandırma erken isteniyorsa faz bağımlılığı yeniden kurulmalı |
| Görev/iç talep | İlk MVP’de ayrı güçlü başlık değil | P25 s.5,21; M83 s.6: temel görev/iç talep Faz 1 | Yeni netleşen ekran ve yaşam döngüleri |
| Tesviye/acil | İlk rota/öncelik mekanizması içinde karşılanabilir | M83 s.43: TESVIYE ve is_urgent açık tanımlı | Sıfırdan bağımsız modül gerekmez; manuel istasyon ve kuyruk kuralları ayrıntılanır |
| Dashboard | P38 s.6–7: üretim/termin ağırlıklı kartlar | P25 s.3–5; M83 s.65–66: ticari kartlar + iş takip tablosu + operasyon kartları | Sayı artışından çok öncelik değişiyor; yetkiye ve devredeki modüle göre görünürlük gerekir |
| Kimlik ve veri türleri | P38 s.24–28, ZIP: UUID; miktar 18,4 | M83 s.35: bigint identity; miktar 18,3 | API, migration ve hassasiyet kararı; otomatik ve sessiz dönüşüm yapılmamalı |
| Oturum | P38 s.28: 15 dk erişim, 12 saat yenileme | M83 s.30: 15 dk erişim, 7 gün yenileme, rotation | Ofis/tablet politikası ayrılmalı; ortak tablette 7 gün varsayılmamalı |
| Yedek hedefi | P38 s.34: RPO 1 saat, RTO 4 saat | P25 s.18; M83 s.79: RPO 15 dk, RTO 4 saat | DB kadar dosya deposu da hedefe uymalı |
| Ölçek | P38 s.34: 5 yılda yaklaşık 2 milyon üretim/ölçüm kaydı | P25 s.19; M83 s.79: yaklaşık 7 milyon ham olay/gün | Kayıt türleri aynı değil; yeni yüksek hacimli telemetri katmanı ekleniyor |
| Barındırma | ZIP: Netlify–Render–Neon | M83 s.75–79: nginx, API, worker, DB, Redis, dosyalar; tek Linux sunucu | Hedef dağıtım değişiyor. Şirket içi mi bulut mu sorusu açık |

### Eski gereksinimlerden kaybedilmemesi gerekenler

P38 s.7–20,22–28’deki aşağıdaki ayrıntılar yeni belgede aynı açıklıkta tekrarlanmıyor. Bunlar kaldırılmış kabul edilmeyecek: sipariş kalemi bazında termin, orijinal termin tarihi, kısmi sevkiyat, iş emri bölme, kısmi operasyon aktarımı, rota/kontrol planı snapshot’ı, hazırlık ve üretim süresinin ayrılması, vardiya devri, kg/mm/adet dönüşümü, kesim ve alın temizleme payı, takım iadesi/ömür takibi, ölçüm cihazı geçerliliği, kısmi fason dönüş, CMM sütun eşleştirmesi, ağırlıklı ortalama maliyet seçimi, yönetici TOTP, fiyat alanının API’den çıkarılması. Her biri gereksinim kataloğunda korunacak veya müşteri kararıyla gerekçeli biçimde değiştirilecek.

## 4 Belgelerdeki kritik bulgular ve düzeltme önerileri

Öncelik P0: ilgili modül kodlanmadan çözülmeli. P1: canlıya geçmeden doğrulanmalı. P2: geliştirme/işletim kalitesini iyileştiren madde. Aşağıdaki çözümler, kullanıcı tarafından kesinleştirilen Express/Sequelize kararının üzerine teknik öneridir.

### B01 Stok tüketiminin zamanı tutarsız — P0

**Kaynak:** P25 s.9 operasyon başladığında stok düşer diyor; M83 s.48 operasyon tamamlanma abonesi tüketim yapıyor. M83 s.28 rezervasyonu iş emri oluşturmaya bağlıyor; P38 s.10–12 serbest bırakma anını ayırıyor.

**Öneri:** Taslak iş emri malzeme eksikliğiyle kaydedilebilsin. Üretime serbest bırakmada rezervasyon kontrol edilsin. Fiili malzeme çıkışı açık bir komut olsun; işletme istiyorsa ilk ilgili operasyonun başlatılması bu komutu aynı transaction içinde tetiklesin. Sonraki operasyonlarda aynı hammadde yeniden düşülmesin. Artık/iade ve fark tüketimleri ayrı hareketle düzeltilebilsin. Müşteri çıkış/tüketim zamanını onaylamalı.

**Kabul:** Aynı başlatma isteği iki kez gönderildiğinde tek stok hareketi; yetersiz stokta yarım üretim başlangıcı yok; iş emri iptalinde tüketilmiş malzeme yalnız rezerv silerek geri gelmiyor.

### B02 Üretim tamamlanması ile sevkiyat tek duruma sıkışmış — P0

**Kaynak:** M83 s.36,40–43,48–49; P38 s.16–18,22–27.

M83 iş emrini SHIPPED durumuna kadar taşıyor; özet model sipariş başlığına bağlanıyor. P38 sipariş kalemi, birden fazla iş emri ve kısmi teslimi açıkça ayırıyor.

**Öneri:** Üretim durumu, kalite durumu ve teslimat ilerlemesi ayrı izlensin. WorkOrder, sipariş kalemine bağlansın; stok için üretimde bu bağ boş olabilir. Sevkiyat başlık/kalem/lot tahsisleri ayrı kayıtlar olsun. İş takip ekranı belgeye benzer tek durum etiketi gösterebilir, ancak bunu bu ayrı gerçeklerden türetsin. İrsaliye PDF’si üretmek fiziksel sevkiyat onayı sayılmasın.

**Kabul:** 100 adet siparişte 40 sevk + 60 bekleyen doğru gösterilir; aynı 40 ikinci kez sevk edilemez; üretimi bitmiş ama sevk edilmemiş ürün stokta görünür.

### B03 Her kalite onayı mamul girişi yapmamalı — P0

**Kaynak:** M83 s.42,48: `quality.inspection.approved` üretimi sevke hazır yapıyor ve mamul girişi üretiyor. Oysa s.37’de GKK, FAI, ara ve final kontrol aynı inspection ailesinde.

**Öneri:** Olaylar kontrol türüne göre ayrılmalı. GKK lot blokajını kaldırır; FAI ilgili operasyonun seri üretim kapısını açar; ara kontrol kendi noktasını tamamlar; final ürün kabulü yalnız kabul edilen miktarı mamul kabulüne taşır. Aynı final kabulünden çift mamul girişi unique iş anahtarıyla engellenir. İşletmenin mamulü final öncesi karantinada mı, final sonrası mı oluşturduğu ayrıca belirlenir.

**Kabul:** Bir FAI onayı sevke hazır durum veya mamul girişi üretmez; final kontrol tekrarı stoku artırmaz.

### B04 NCR açılması yeniden işleme kararı değildir — P0

**Kaynak:** M83 s.40–42 karar rework ise dönüş diyor; s.48 genel `nonconformance.opened` olayını yeniden işlemeye bağlıyor.

**Öneri:** NCR açıldığında etkilenen lot/miktar blokaja alınsın. Ayrı onaylı disposition kararı REWORK, SCRAP, RETURN, USE_AS_IS veya HOLD olsun. REWORK yeni kontrollü operasyon/rota oluşturur. USE_AS_IS gerekli müşteri sapma onayına bağlıdır; reddedilmiş ölçüm silinmez. Hurda stok ve maliyete tek kez yansır.

**Kabul:** NCR açılır açılmaz bütün iş emri üretime dönmez; yalnız etkilenen miktar bloke olur; karar geçmişi korunur.

### B05 Fason dönüşünde kalite kapısı eksik — P0

**Kaynak:** M83 s.49,62 fiziksel dönüşte operasyonu tamamlayıp sonraki adımı hazır yaparken GKK görevi de açıyor. P38 s.18 kabul edilen miktarı esas alıyor.

**Öneri:** Dönüş mal kabulü ve karantina kaydıdır. Sonraki operasyona yalnız kalite kabul edilen miktar aktarılır. Gönderilen, bekleyen, gelen, kabul, ret ve kayıp miktarları ayrı hareketlerle izlenir. E-posta gelişi hiçbir zaman fiziksel dönüş veya kalite kabulü sayılmaz.

**Kabul:** 100 gönderilen parçanın 40’ı döner, 35’i kabul edilirse sonraki adım en fazla 35 kullanabilir.

### B06 Tolerans dışı ölçüm kanıtını kaybetme riski — P0

**Kaynak:** M83 s.50, 422 örneğinde tolerans dışı ölçüm girişi yer alıyor; s.42 tüm ölçümlerin tolerans içinde olmasını istiyor; s.37/64 sapma ile kabul de var.

**Öneri:** Sayı/birim biçimi hatalı giriş reddedilir; geçerli ama tolerans dışındaki gerçek ölçüm kaydedilir ve başarısız sonucu/blokajı tetikler. Sıradan kalite onayı engellenir. Yetkili sapma ile kabul ayrı, kanıtlı bir karar olur; ölçüm değeri değiştirilerek uygun gösterilmez.

**Kabul:** Tolerans dışı değer geçmişte görünür; yetkisiz kabul yapılamaz; müşteri onaylı sapma ayrı izlenir.

### B07 İş emri iptali yalnız rezerv bırakmak değildir — P0

**Kaynak:** M83 s.42,48; P38 s.12. Yeni PRD’de her aşama iptal ifadesi ile mimaride SHIPPED son durumu da birlikte değerlendirilmelidir.

**Öneri:** Başlamamış işte rezerv bırakılır. Başlamış işte tüketim, WIP, hurda, fasona gönderilen parçalar ve oluşmuş mamul için disposition gerekir. Sevk edilmiş kaydı geriye çevirme yerine iade/düzeltme akışı kullanılmalı. Kalite onayı geri alındığında mevcut mamul otomatik yok edilmez; karantinaya alma ve gerekiyorsa ters hareket iş durumuna göre yapılır.

**Kabul:** İptal negatif stok veya kaybolan fason parti üretmez; sevk edilmiş iş emri sıradan PATCH ile açılmaz.

### B08 Outbox örneğinde dış sistem etkisi DB rollback’iyle geri alınmaz — P0

**Kaynak:** M83 s.46–47 tüm aboneleri savepoint içinde çalıştırıyor; bazı aboneler Redis’e iş ekliyor.

**Öneri:** DB transaction içinde HTTP, SMTP veya Redis gönderimi yapılmasın. İş verisi + outbox birlikte; her abonenin DB etkisi + processed kaydı kendi atomik transaction’ında. Dış gönderim için PostgreSQL’de kalıcı delivery/job-intent kaydı; kuyruk bu işi yürütmek için kullanılır. DB’den kuyruğa aktarım yeniden denenebilir. Alıcının idempotency özelliği varsa sabit anahtar kullanılır.

**Kabul:** DB commit’inden sonra worker kapanınca iş yeniden bulunur; Redis kaybında bekleyen dış işler DB’den yeniden kurulabilir; hata alan e-posta muhasebe kaydını sürekli geri aldırmaz.

### B09 BullMQ iş kimliği örneği hatalı — P0

**Kaynak:** M83 s.47 `ev.id + ':' + sub.name` öneriyor. Resmi BullMQ dokümanı custom jobId içinde `:` kullanılmamasını söylüyor; silinen iş kimliği yeniden eklenebilir [T3].

**Öneri:** `evt-<id>-<subscriber>` gibi güvenli kimlik veya hash; asıl tekrar güvenliği PostgreSQL unique delivery/processed kaydında. removeOnComplete sonrası aynı olayın tekrar işlenmesi test edilsin. SMTP’de gönderim gerçekleşip durum kaydı yazılamazsa belirsizlik olabilir; mutlak exactly-once gönderim iddiası kurulmasın.

### B10 Olay sırası garanti edilmiyor — P0

**Kaynak:** M83 s.47 ID sırası iddiası + çok worker/SKIP LOCKED/retry.

**Öneri:** Global sıra gerektirmeyen olaylar bağımsızdır. Aynı iş emrinin sıraya bağımlı olayları aggregate_id + aggregate_version ile kontrol edilir. Önceki sürüm eksikse bekletilir; daha eski projeksiyon yeni durumu ezmez. Bir olay DEAD olduğunda aynı aggregate’ın sonraki bağımlı olaylarının davranışı belirlenir.

**Kabul:** İptal olayı oluşturmadan önce işlenirse rezerv yeniden açılmaz; geç gelen operasyon olayı kapanmış işi geri döndürmez.

### B11 Edge ACK ve sıra numarası sözleşmesi eksik — P0

**Kaynak:** M83 s.38 PK; s.58 lastSeq’e kadar silme; s.57 sequence dosyası.

**Öneri:** Olay kimliği cihaz + kalıcı stream kimliği + sıra numarası içerir. Yeniden başlatmada sıra korunur; yeniden kurulum yeni stream üretir. ACK ancak DB commit’inden sonra; en büyük görülen sıra yerine kesintisiz kalıcı alınmış sınır veya açık olay kimlikleri döner. Kısmi hatalar ayrı belirtilir. Zaman partition’ı üzerindeki unique kısıtın bölümleme anahtarını içermesi zorunluluğu dikkate alınır; gerekiyorsa ayrıca dedup/inbox kaydı tasarlanır [T4].

**Kabul:** 100,101,103 alınmışken 102 kaybolmaz; batch tekrarında çift satır yok; cihaz yeniden kurulumunda eski verilerle çakışma yok.

### B12 Offline veri ile eski olay reddi çelişebilir — P0

**Kaynak:** M83 s.57 tampon; s.58 çok eski zamanı reddetme; s.59 saat kontrolü.

**Öneri:** Olay zamanı ve sunucunun alma zamanı ayrı tutulur. Beklenen kesinti süresi kabul penceresine yansır. Hatalı saatli kayıt sessizce atılmaz, inceleme kuyruğuna düşer. Eski STATE geçmişe eklenir ancak mevcut machine_state’i geriye götürmez. Sayaç reseti, yeniden işleme ve fire için otomatik sayaç doğrudan iyi ürün adedi sayılmaz.

**Kabul:** Bir günlük ağ kesintisinden gelen geçmiş işlenir; güncel RUNNING durumu eski IDLE ile ezilmez; sayaç reseti negatif üretim yaratmaz.

### B13 PWA çevrimdışı işlemleri yetki ve miktar çatışması taşır — P1

**Kaynak:** M83 s.59,65; P38 s.13,28.

**Öneri:** Offline komutları yalnız izin verilen üretim kayıtlarıyla sınırla; kalite onayı, sevkiyat ve finansı otomatik offline kabul etme. clientMutationId, operatör/cihaz/operasyon, oluşma zamanı, beklenen version kaydet. Senkronizasyonda sunucu yetkiyi ve miktarı yeniden denetler. Çatışma silinmez; kullanıcıya çözüm ekranı sunulur. Oturum değişince eski operatörün kuyruğu yeni kişiye yazılmaz.

### B14 Gelen e-posta eşleştirme kodu açıklamadan zayıf — P1

**Kaynak:** M83 s.62: açıklamada gönderen kontrolü var; örnekte konu anahtarı bulunduğunda doğrudan eşleşme dönüyor. Regex tam dört haneli sıra bekliyor, numaralandırma s.29 dört haneyi aşabilir.

**Öneri:** Konu etiketi tek başına yetki kanıtı olmasın. Tedarikçi bağlantısı, başlıklar ve mesaj kimliği birlikte kontrol edilsin; çelişki manuel incelemeye düşsün. Dört veya daha çok haneli numara desteklensin. IMAP okunmamış filtresi yerine UIDVALIDITY/UID checkpoint ve Message-ID/content fallback ile teslim takibi; taranmış güvenli ek, boyut/toplam açılım sınırı ve HTML temizleme.

**Kabul:** Başka tedarikçi aynı etiketi yazınca yanlış belge bağlanmaz; DP-2026-10000 eşleşir; okunmuş mesaj atlanmaz; Message-ID’siz mesaj kaybolmaz.

### B15 Rapor JOIN kuralı iki farklı anlatılmış — P1

**Kaynak:** M83 s.34 rapor/dashboard için çapraz JOIN’e izin; s.69 raporun yalnız modül servislerini çağırması.

**Öneri:** Yazma sahipliği modülde kalır. Raporlar, açıkça tanımlanmış salt okunur view/read-repository sözleşmeleri üzerinden çapraz okuma yapabilir. Yetki ve alan filtresi API ve export’a aynı uygulanır. Rastgele modül tablosu yazmak yasak; kontrollü okuma istisnası mimari testinde tanımlı olur.

### B16 Oturum tasarımı mevcut iki ayrı siteye doğrudan uymaz — P1

**Kaynak:** M83 s.30 Strict refresh cookie; mevcut Netlify ve Render adresleri ayrı siteler.

**Öneri:** Üretimde tek origin, ör. HTTPS uygulama adresi altında `/api`, tercih edilsin. Ayrı siteyle devam edilecekse cookie, CORS credentials, CSRF ve üçüncü taraf çerez kısıtları ayrıca tasarlanıp gerçek tarayıcıda test edilmeli [T7]. CLIENT_URL adı kullanıcı tercihi olarak korunabilir; CORS_ORIGIN’e sırf belge kullandı diye değiştirmek gerekmez.

### B17 Token içindeki izin sürümü tek başına anında iptal sağlamaz — P1

**Kaynak:** M83 s.30–31 perm_v ve Redis izin cache’i.

**Öneri:** Token’daki sürüm, sunucunun güncel kullanıcı/session sürümüyle karşılaştırılsın. Rol değişimi, kullanıcı pasife alma, refresh rotation reuse ve WebSocket abonelikleri iptal mekanizmasına katılsın. Redis arızasında yetki varsayılan olarak açılmasın. Eski P38/ZIP’deki yönetici TOTP korunacak öneridir.

### B18 Değiştirilemez kayıt ve anonimleştirme iddiaları sınırlandırılmalı — P1

**Kaynak:** M83 s.38–39,73–74; P38 s.20–22.

**Öneri:** App rolü ile owner/migrator ayrı; audit ve onaylı kayıtlar eklemeli, düzeltmeler yeni kayıt. DB yöneticisi ve disk yetkilisi düzeyinde mutlak değişmezlik iddiası kurulmasın. Adı silmek, user_id, vardiya, e-posta ve yedeklerden kişi bulunabiliyorsa gerçek anonimleştirme garantisi değildir [T6]. Saklama, imha, yedek ve yeniden kimliklendirme riski birlikte değerlendirilsin. Parola yeniden girişi uygulama içi onay delilidir; kendiliğinden nitelikli elektronik imza sayılmaz.

### B19 Dosyaların gece yedeği 15 dakikalık RPO’yu karşılamaz — P1

**Kaynak:** M83 s.79: DB WAL sürekli, dosyalar gece; ortak RPO 15 dk hedefi.

**Öneri:** DB ve dosyalar için RPO ayrı ölçülsün veya dosyalar da onaylanan hedef sıklıkta uzak kopyaya gitsin. Yalnız aynı sunucudaki ikinci disk tam makine/tesis kaybına karşı yeterli değil. Restore provası dosya hash’leri, DB bağları ve outbox/delivery tekrarlarını da kapsasın.

### B20 Dosya yazma ile DB kaydı tek transaction değildir — P1

**Kaynak:** M83 s.70 fs put → files insert.

**Öneri:** Staging/quarantine → doğrulama → kalıcı nesne → DB kaydı → erişime açma durumları tanımlansın. Yetim nesneler temizlenir; eksik nesne kaydı erişime açılmaz. Aynı içerik hash’inin birden çok belgeye bağlı olabileceği dikkate alınır; referans kontrolü olmadan ortak dosya silinmez. MIME/uzantı tek başına tarama değildir; teknik resimler public klasöre konmaz.

### B21 Partition bakımı ile kısıtlı worker rolü çelişebilir — P1

**Kaynak:** M83 s.29 worker partition-maintainer; s.39,71 worker DDL yetkisi yok.

**Öneri:** Bölüm oluşturma ayrı kontrollü bakım/migration süreciyle veya dar yetkili güvenli DB fonksiyonuyla yapılır; worker’a genel owner yetkisi verilmez. Partition oluşturma/alarm/retention işi yük altında test edilir.

### B22 Compose örneği üretim paketi değildir — P1

**Kaynak:** M83 s.78–79.

**Öneri:** TLS sertifika yönetimi, web_dist’in gerçekten doldurulması, kullanıcı/parola rolleri, servis bazlı env, Redis readiness, disk kapasitesi, log rotasyonu, graceful shutdown, image sürümleri ve backup hedefi tamamlanmalı. Aynı .env’nin tüm kapsayıcılara verilmesi yerine en az gerekli sırlar dağıtılmalı. Migration tek yürütücüyle kilitlenmeli. Geri dönüş varsayılanı otomatik `down` değil; geriye uyumlu expand/contract ve eski uygulama imajıdır. Geri yükleme sonrasında dış sistemlerde önceden gönderilmiş belgelerle mutabakat gerekir.

### B23 Kapasite ve standart iddiaları varsayım — P1

**Kaynak:** M83 s.8,31,64,79,81; P25 s.18–23.

**Öneri:** 8 CPU/32 GB ve yaklaşık satır boyutu satın alma garantisi değildir. Gerçek payload, index, WAL, dosya, yedek ve saklama yükü ölçülmeli. Her dakika ham geçmişin tümünü taramak yerine değişen zaman dilimlerini artırımlı özetlemek gerekir. Sürüm/lisans ve standart revizyonları uygulama tarihinde resmi kaynaklarla doğrulanır. AS9100/AS9102 uygunluğu müşteri/kalite onayı olmadan tamamlandı sayılmaz.

### B24 Muhasebe örnekleri otomatik uygulanmamalı — P0 ilgili modül için

**Kaynak:** M83 s.67–68 ve P25 s.14–16.

**Öneri:** Mal kabul, tedarikçi faturası, KDV ve maliyet yansıtma olayları mali müşavirce ayrı doğrulansın; iki farklı olay aynı borcu/maliyeti çift üretmesin. Açılış bakiyesi, onaylı hesap eşleme sürümü, belge düzeltme, dönem kilidi, yabancı para/yuvarlama ve e-belge mutabakatı hazırlanmalı. Bordro dışarıda; amortisman belge kapsamıyla tutarlı biçimde ayrıca netleştirilmeli. Hazırlayan ve onaylayan kişi ile onaylı kayıt snapshot/hash ilişkisi kesinleştirilmeli.

## 5 Önerilen uygulama mimarisi

**Yapı:** Tek Git deposu, modüler monolit, ayrı API ve worker süreçleri, fabrikada ayrı Edge. Express/Sequelize seçimi kesin; aşağıdaki organizasyon bu seçime uyarlanmış öneridir.

```mermaid
flowchart TD
  Web["React ofis ve operatör ekranları"] --> Gateway["HTTPS giriş noktası"]
  Edge["Fabrika Edge ve SQLite tampon"] --> Gateway
  Gateway --> API["Express API ve iş servisleri"]
  API --> DB["PostgreSQL ve Outbox"]
  Worker["Worker ve aynı iş servisleri"] --> DB
  Worker --> Redis["Redis ve BullMQ"]
  API --> Files["Özel dosya deposu"]
  Worker --> Files
  Worker --> External["E-posta ve e-belge sağlayıcıları"]
  Redis --> API
```

Şemadaki oklar başlıca bağlantıları gösterir; bütün olay sırasını göstermez. Worker ve API aynı servis/repository kodunu kullanır; ayrı uygulama mantığı kopyalanmaz. Ortak PostgreSQL ve Redis kullanmaları, aynı bağlantı nesnesini süreçler arasında paylaşmaları anlamına gelmez: her süreç bir Sequelize instance ve kontrollü pool açar. Toplam bağlantı bütçesi süreç sayısına göre hesaplanır.

### Katman sorumlulukları

| Katman | Sorumluluk | Yapmaması gereken |
|---|---|---|
| routes | Express Router; validation, auth, permission, controller bağlama | İş hesaplama veya doğrudan SQL |
| controller | Girdiyi/kimliği alma, service çağırma, HTTP yanıtı | Transaction boyunca iş kurallarını dağıtmak |
| service | İş kuralı, durum geçişi, transaction, domain event | HTTP response nesnesine bağımlılık |
| workflows | Birden çok modülün ortak transaction içindeki koordinasyonu | Başka modülün repository/modelini doğrudan değiştirmek |
| repository | Sahip olduğu modellerle sorgu, kilit, koşullu güncelleme | Rol/iş kararı veya doğrudan e-posta |
| models | Sequelize tablo/alan/ilişki tanımı | Migration yerine sync; dış sisteme iş yapan gizli hook |
| policies | Endpoint yanında kayıt ve eylem kapsamı | Yalnız frontend düğmesini gizlemeye güvenmek |
| presenters | Yanıt/rapor alanlarını izinlere göre seçme | Modelin bütün alanlarını otomatik açma |
| schemas | İstek/yanıt biçimi; JSON Schema + Ajv önerisi | Sequelize modeli veya PostgreSQL schema’sıyla karıştırılmak |

Repository iş akışından gelen transaction’ı zorunlu alır. Salt okuma fonksiyonlarında transaction isteğe bağlı olabilir; kritik yazma fonksiyonları transaction’sız çalışmayı reddeder. Business service ile workflow arasında tek transaction sahibi belirlenir; alt servisler bağımsız commit yapmaz. Dar SQL gereken yerde `sequelize.query` aynı instance ve aynı transaction ile kullanılır. Ayrı pg Pool kurulmaz.

### Fastify ve Knex yerine karşılıklarımız

| M83 örneği | Bizim karşılığı |
|---|---|
| Fastify route/plugin | Express Router + middleware + modül mount |
| request/reply | req/res; merkezi dört argümanlı hata middleware’i |
| preHandler permission | authenticate + requirePermission + kayıt policy |
| Fastify/Ajv route schema | Ajv ile açık validation middleware’i; OpenAPI ortak sözleşmesi |
| Knex query builder | Sequelize model sorgusu; gerekirse parametreli SQL |
| Knex transaction/trx | Sequelize managed transaction ve açık `{ transaction: t }` |
| Knex migrations | sequelize-cli v6 migration; gerekli DDL SQL ile |
| @fastify/helmet ve rate-limit | Express uyumlu helmet ve rate-limit katmanı |
| Fastify WebSocket plugin | Express HTTP sunucusuna bağlanan WebSocket katmanı; protokol tutarlı seçilir |

Sequelize transaction ve satır kilidi desteği sunar; bunlar kendiliğinden her sorguya uygulanmaz [T1]. İyimser kilit de açık yapılandırma/koşullu sorgu gerektirir [T2]. Express/Sequelize tercihi teknik engel değil, bu kuralların sorumlusunu bizim uygulamamıza taşır.

## 6 Klasör düzeni ve eski ZIP’in dönüşümü

Önerim: mevcut `frontend/` ve `backend/` köklerini koruyalım. M83’ün `apps/web` ve `apps/api` adlarını taklit etmek mimariyi daha doğru yapmaz; mevcut deploy ve import yollarını gereksiz değiştirmeyelim. Worker ayrı süreç olarak backend kodunu kullansın; Edge kendi package’ına sahip olsun. Npm workspace kullanımı ortak paket gerektiğinde kontrollü uygulanır; root lock’a geçiş ayrı değişikliktir, mevcut iki lockfile körlemesine silinmez.

| Hedef yol | Görev |
|---|---|
| `frontend/src/app/` | Router, providers, uygulama kabuğu |
| `frontend/src/features/<modul>/` | Sayfa, API çağrısı, form, sorgu anahtarları ve modül bileşenleri |
| `frontend/src/components/` | Ortak tablo, alan, modal ve durum göstergeleri |
| `frontend/src/lib/` | API istemcisi, token yenileme, tarih/sayı araçları |
| `frontend/src/offline/` | IndexedDB komut kuyruğu, senkronizasyon, çatışma ekranı |
| `backend/src/server.js` | API başlatma ve graceful shutdown |
| `backend/src/app.js` | Express uygulaması; testte port açmadan kurulabilir |
| `backend/src/worker.js` | Worker başlatma; aynı servisleri çağırır, HTTP uygulaması açmaz |
| `backend/src/config/` | Ortam doğrulama, tek Sequelize instance, Redis bağlantı ayarları |
| `backend/src/core/` | Hatalar, logger, transaction, audit, outbox, numaralandırma ve storage arayüzü |
| `backend/src/middleware/` | Auth, izin, doğrulama, rate limit, requestId ve hata yanıtı |
| `backend/src/models/` | Mevcut merkezi Sequelize model dizini; açık sahip-modül kataloğu |
| `backend/src/modules/<modul>/` | index, routes, controller, service, repository, schemas, policies, presenter, events |
| `backend/src/workflows/` | ReleaseWorkOrder, RecordProduction, AcceptFinalInspection, DispatchShipment gibi ortak işlemler |
| `backend/src/jobs/` | Outbox teslimi, mail, rapor, hesaplama ve zamanlanmış işler |
| `backend/src/integrations/` | E-posta, S3, e-belge ve diğer sağlayıcı adaptörleri |
| `backend/migrations/` ve `backend/seeders/` | CLI için CommonJS sınırı; src ESM kalır |
| `edge-gateway/` | connectors, pipeline, buffer, sender, heartbeat ve simulator |
| `packages/shared/` | Güvenli ortak schema, event adı, hata kodu; sır ve DB modeli içermez |
| `infra/` | Docker/nginx, DB rol ve partition bakımı, backup/restore |
| `docs/` | Kararlar, veri sözlüğü, durumlar, izinler, API, olaylar, kabul senaryoları |

Model dizini merkezi kalabilir; her modül yalnız kendi model erişimini repository’de yapar. Merkezi registry, diğer modülün tablosunu değiştirme izni değildir. `models/associations.js` ilişkileri kurar, modül sınırları import kuralları ve kod incelemesiyle korunur. Büyük tek service dosyası yerine work-orders, parts, routings gibi kaynak bazlı dosyalar açılabilir; 1.495 boş dosya zorunlu şablon kabul edilmez.

### Eski modüllerin yeni sorumluluklara eşleştirilmesi

| Eski ZIP modülü | Hedef | Dönüşüm |
|---|---|---|
| auth | auth | Korunur; refresh rotation, cihaz PIN, MFA tamamlanır |
| system | users, machines, core ayarları | Kullanıcı/rol, tezgâh/bakım ve platform ayarları ayrılır |
| inventory | stock | İsim/sorumluluk eşleştirmesi; var olan lot/hareket/rezerv/takım modelleri korunarak geliştirilir |
| production | production + planning | Parça/rota/iş emri korunur; planlama ayrı servis alanı olur |
| shopfloor | mes | Vardiya/atama/üretim/duruş korunur; ingest ve Edge ayrı eklenir |
| commercial | sales + purchasing + external | Müşteri siparişi, satın alma ve fason sahipliği ayrılır; sevkiyat sahibi açık tanımlanır |
| finance | accounting; teklif sales’e | Maliyet/fatura/ödeme korunur; genel muhasebe eklenir, quote tek sahibi sales olur |
| quality | quality | FAI/ölçüm/NCR korunur; doküman, CAPA, risk, denetim, tedarikçi şartları genişler |
| dashboard, reports, search | Okuma modülleri | Eski global arama kaybolmaz; dashboard/report read model kuralları netleşir |
| files, audit, notifications | Ortak servisler ve modüller | Dosya revision/link, denetim ve outbox korunur; görev/iç talep eklenir |

Sevkiyatın önerilen sahibi sales içinde shipment alt alanıdır; üretim kaydından bağımsız belge ve miktar yönetir. Muhasebe waybill/e-document resmi belge durumunu yürütür; fiziksel sevk tek transaction ile sales ve stock servisleri arasında gerçekleşir. Bu, M83’ün üretim odaklı SHIPPED modeline bilinçli uyarlamadır.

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

## 8 Durumlar ve modüller arası etkiler

M83’ün altı durumlu iş takip ekranı korunabilir; veri modelinin tüm gerçeklerini tek status alanına sıkıştırmayalım. Öneri: iş emri DRAFT/RELEASED/IN_PROGRESS/ON_HOLD/COMPLETED/CANCELLED; kalite ve teslimat ilerlemesi ayrıca. Ekrandaki “Kalitede”, “Sevke hazır” ve “Kısmi sevk” gerçek kabul/sevk miktarlarından türetilir. Kod adları nihai durum sözleşmesinde kesinleşir.

Operasyon düzeyinde hazırlık, FAI bekleme, çalışma, duruş, ara verme, fason ve tamamlanma kayıtları korunur. M83’teki PENDING/RUNNING/DONE/SKIPPED tek başına tüm bu ayrımları açıklamıyor. SKIPPED keyfi rota atlama hakkı değildir; gerekçe, yetki ve revizyon/kalite kontrolü gerekir.

| Komut | Aynı transaction’daki etkiler | Sonraki işler |
|---|---|---|
| İş emri taslağı oluştur | Numara, revizyon/sipariş kalemi, rota/BOM/kontrol snapshot, audit/outbox | Planlamacı bildirimi |
| Üretime serbest bırak | Gerekli doküman, FAI/rota koşulları, stok rezervasyonu, durum ve audit | İş kuyruğu görünümü yenileme |
| Operasyon başlat | Yetkinlik, tezgâh/operatör çakışma kilidi, önceki aktarım miktarı, run kaydı; seçilen politikada malzeme çıkışı | Canlı pano bildirimi |
| Adet bildir | İyi/hurda/rework ayrımı, toplam/aktarılabilir miktar, idempotency, audit | Maliyet/özet projeksiyon |
| FAI onayla | Yetkili ve farklı onaycı, kayıt sürümü/hash, ilgili operasyon kapısını açma | Operatör bildirimi |
| Final miktarı kabul et | Muayene kararı, hold kontrolü, kabul edilen miktar ve mamul stok hareketi, genealogy | Muhasebe fişi taslağı/rapor |
| Fason dönüş al | Dönüş kalemleri, miktar dengesi, karantina, kalite görevi kaydı | İnceleme bildirimi |
| Fason kalite kabulü | Kabul edilen miktar ve sonraki operasyona aktarılabilir miktar | Termin projeksiyonu |
| Sevk onayla | Shipment/lot tahsisi, kalite ve sertifika guard’ları, stok çıkışı, sipariş teslim miktarı | E-belge gönderimi, fatura taslağı ve bildirim |
| NCR aç/karar ver | Etkilenen miktar hold’u; ayrı onaylı disposition ile hurda/rework/iade hareketi | CAPA görevi ve uyarılar |
| Dönem kapat | Bekleyen muhasebe teslimleri, denge, mutabakat ve dönem kilidi | Rapor/e-defter hazırlığı |

Özet ve muhasebe fişi gibi ertelenebilir kayıtlar için ekranda “işleniyor/hata” durumu olmalı. Asenkron kaydın tamamlanmasını gerektiren dönem kapanışı gibi komutlar, bekleyen veya DEAD olay varken sessizce ilerlememeli.

## 9 Outbox ve worker için uygulanacak sözleşme

Outbox sistemin defterine “ne oldu” yazmaktır. Worker bu olayın gerektirdiği işi yürütür. Tablonun varlığı tek başına tekrar güvenliği veya doğru sıra sağlamaz.

Önerilen kayıtlar:

- `outbox_events`: event_id, type, schema_version, aggregate_type/id/version, payload, occurred_at, correlation_id, actor_id.
- `event_deliveries`: event_id + subscriber unique; status, attempts, next_attempt_at, lease_until, last_error, processed_at. Abone kataloğu sürümlüdür; yeni abone eklemek geçmiş olayları kendiliğinden tekrar çalıştırmaz.
- `processed_events`: abonenin DB etkisiyle aynı transaction’da unique işlenme kanıtı; delivery ile birleştirilip birleştirilmeyeceği DDL’de seçilir.
- `external_deliveries`: alıcı/sağlayıcı, payload snapshot, idempotency key, provider_reference, gönderim/teslim/belirsiz/hata durumu.

Önerilen işlem: İş verisi ve olay commit edilir. Dağıtıcı olay için delivery kayıtlarını oluşturur. Worker bir delivery’yi kilit/lease ile alır. DB etkisi ve processed kaydı beraber commit edilir. Dış gönderim DB transaction’ının dışında yapılır; sonuç kayıt altına alınır. Süresi dolmuş lease yeniden alınabilir; yeniden işleme unique kurallarıyla güvenli olur.

Kritik ilkeler: Business işlemde Redis’e yazma zorunluluğu yok; afterCommit tek başına kalıcı outbox yerine geçmez. Dead-letter ekranında olay, hata, deneme ve replay gerekçesi görünür. Aynı olayı elle tekrar başlatmak çift stok veya fatura üretmez. Olay payload’ları parola, token veya gereksiz kişisel veri taşımaz. WebSocket bildirimi kalıcı olayın kendisi değildir; bağlantı geri gelince REST üzerinden güncel veri yeniden okunur. Redis Pub/Sub kaçırılmış mesajı geri getirmez [T5].

## 10 API ve yetkilendirme

REST adresleri M83’e uygun `/api/v1/<modul>/<kaynak>`; tezgâh girişi `/ingest/v1`. Çalışan `/api/v1/health/live` ve `/api/v1/health/ready` korunur; belgedeki kısa `/health/*` için gerekirse alias açılır. Endpoint’i sırf klasör taşındı diye bozmayalım.

Girdi: JSON Schema/Ajv önerilir; bilinmeyen alanlar ve geçersiz tipler reddedilir. OpenAPI sözleşmesi aynı endpoint tanımlarından üretilir. Frontend doğrulaması kullanıcı deneyimi içindir; backend tek yetkili denetim noktasıdır. Yanıt alanları presenter ile seçilir; salt model.toJSON() finansal verileri sızdırmamalı.

Kritik POST’lar Idempotency-Key ister. Anahtar kullanıcı/cihaz + işlem bağlamında unique, request hash ile eşlenmiş olur. Aynı anahtar aynı body ile önceki sonucu verir; başka body ile 409. Devam eden komut ve başarısız komut politikası tanımlanır. İstemci retry’si yeni kimlik üretmemeli.

Liste: üst sınırlandırılmış pageSize, allowlist sort/filter, parametreli sorgu. Büyük telemetry için cursor/zaman aralığı. Hata biçimi `{error:{code,message,details,requestId}}`. 400 biçim; 401 kimlik; 403 yetki; 404 kayıt; 409 durum/version/idempotency çakışması; 422 anlam/iş kuralı; 429 hız sınırı; 500 gizlenmiş iç hata. Tolerans dışı gerçek ölçümün kaydı 422 ile yok edilmez.

### Yetki katmanları

1. Kullanıcı giriş yapmış ve aktif mi?
2. İşlemin izin koduna sahip mi?
3. Bu kayıt/operasyon/makine için yetkili mi ve yetkinliği geçerli mi?
4. Bu alanı görmeye yetkili mi? Fiyat, maliyet ve kâr ayrı izinler.
5. Durum geçişini yapabilir mi? İptal, geri alma, sapma ve acil ayrı yetkiler.
6. Hazırlayan/onaylayan ayrımı gereken kayıt mı? Aynı kişinin farklı rolle kendini onaylaması engellenir.

Bu kontroller API, toplu işlem, Excel/PDF export, dosya indirme ve WebSocket için geçerli. JWT’de rol adı olması tek başına kayıt yetkisi değildir. Admin hesabı rutin üretim hesabı olarak kullanılmaz. Yetki matrisi görev isimlerinden bağımsız izin kodlarıyla yönetilir. İlk belgedeki TOTP ve oturum iptali kabiliyetleri korunur; P25 ve M83 rol listelerindeki farklar bir matriste uzlaştırılır.

### Oturum önerisi

Erişim token’ı kısa ömürlü ve bellekte; refresh hash’i DB’de, güvenli HttpOnly cookie, rotation ve reuse tespiti. 15 dk erişim/7 gün ofis refresh belge hedefidir; cihaz ve şirket politikasına göre onay gerekir. Ortak tablet vardiya/kısa PIN oturumu kullanır. Cookie/domain tasarımı için üretimde tek origin önerilir. Tarayıcı yenileme yarışında aynı refresh’in iki tabdan yanlış reuse sayılması test edilir. Kritik onayda güncel yetki ve yeniden doğrulama aranır.

## 11 Ön yüz ve ekranların tamamlanma ölçütü

React/Vite/Tailwind korunur. React Router, sunucu verisi için TanStack Query, sınırlı ortak UI durumu için Zustand önerilir. Sunucu verisinin aynı anda hem Query hem Zustand’da bağımsız kopyaları tutulmaz. Form kütüphanesi seçimi paket uyumluluğuyla kesinleşir; validation kuralının iki farklı sürümü oluşmamalı.

| Alan | İlk gerekli ekranlar | Kritik davranış |
|---|---|---|
| Sistem | Giriş, kullanıcı/rol/izin, tezgâh, takvim, ayarlar | Yetkisiz işlem API’de de reddedilir |
| Ana veriler | Cari/profil, parça/revizyon, rota/BOM, kontrol planı | Yayınlı revizyon değişmez, yeni sürüm açılır |
| Üretim | Sipariş/kalem, iş emri, operasyonlar, malzeme ve geçmiş | Eksiklikler görünür; izinli eylemler API’den gelir |
| Stok | Mal kabul, lot/sertifika, hareket, rezerv, sayım, transfer | Karantina ve kullanılabilir miktar ayrı |
| Operatör | İşlerim, başlat/durdur, FAI talebi, adet/hurda, devir | Büyük dokunma alanları; gerçek offline/çatışma durumu |
| Kalite | Bekleyen GKK/FAI/final, ölçüm, NCR, disposition, doküman | Uygunsuz sonuç kanıtı korunur; onaycı ayrımı |
| Fason | Emrin kalemleri, sevk/dönüş, sertifika, e-posta ve eşleşmeyenler | Gelen mesaj ile gelen mal ayrılır |
| Sevkiyat | Hazır miktarlar, lot tahsisi, kalite paketi, sevk/iade | Kısmi sevk ve fazla sevk önleme |
| Muhasebe | Hesap planı, fiş, fatura, ödeme, dönem, mutabakat, e-belge | Kaynak belgeye izlenebilirlik ve kilit |
| İşletim | Outbox/delivery hataları, sync çatışmaları, cihaz sağlığı | Hata gizlenmez; kontrollü yeniden deneme |

Her ekran loading, boş veri, hata, yetkisiz, işlem sürüyor ve başarı durumlarını içerir. Başarı yalnız sunucu işlemi tamamladığında veya açıkça “kuyruğa alındı” dediğinde gösterilir. İndirilen raporla ekranın veri kapsamı ve alan yetkisi aynı olmalı. Tarih, para ve miktar Türkçe gösterilir; API değerleri yerel biçimli metne çevrilmez.

## 12 Edge ve tezgâh bağlantısı

M80 için aday protokollerden birini masa başında kesin seçmek doğru değil. Envanter: tam kontrolcü/model/firmware/opsiyon, Ethernet erişimi, lisans, veri noktaları, üretici dokümanı, read-only erişim, fabrika ağ politikası ve örnek mesajlar. Bir makinede durum, sayaç, alarm, program ve saat doğrulanır. Simülatör backend ve kuyruk testlerini sağlar; gerçek protokol uyumluluğunu kanıtlamaz.

Edge tasarımı: connector → normalize → filtre → kalıcı sıra/stream → SQLite tampon → HTTPS batch → commit edilmiş ACK → tampon temizliği. HEARTBEAT ile cihazın çalışması izlenir; makinenin durumu ve Edge’in bağlantı sağlığı farklı alanlardır. Ağ yoksa eski RUNNING rengi yerine veri zamanı ve bağlantı kaybı gösterilir.

Ham olaylar immutable; anlık durum bir projeksiyondur. OEE vardiya takvimi, planlı duruş, ideal çevrim, sayaç farkı, onaylı iyi/hurda miktarı ile hesaplanır. Her dakika bütün tarihçeyi yeniden taramak yerine son işlenen sınır ve geç gelen veri için etkilenen pencere yeniden hesaplanır. Otomatik tezgâh sayacı hangi iş emrine aittir sorusu operasyon ataması ve zaman çakışmasıyla çözülür; program adı tek başına kesin parça kimliği değildir.

API cihaz anahtarı yalnız hash olarak saklanır; cihazın hangi makinelere veri yazabileceği sınırlandırılır. Büyük batch, olay boyutu, tarih penceresi, retry backoff ve tampon kapasitesi ayarlıdır. Disk doluluğu/bozulma için alarm ve işletim planı gerekir. “İnternet kesilince veri kaybolmaz” hedefi yerel diskin sağlıklı ve kapasitenin yeterli olduğu koşullara bağlıdır.

## 13 Kalite ve dış proses entegrasyonu

Kalite modülü yalnız PDF yükleme değildir: kontrol planı/revizyon, karakteristik ve örnekleme, ölçüm sonucu, cihaz geçerliliği, FAI, ara/final/GKK, hold, NCR/disposition, CAPA etkinlik, doküman yayınlama, audit bulgusu, risk ve sertifikalar gerekir. M83 s.64 kapsam haritası başlangıçtır; süreç başına hazırlayan/onaylayan, kilit zamanı, düzeltme ve saklama kuralları tamamlanmalı.

FAI form 1/2/3 JSON tutulabilir ama required alanlar, form sürümü ve karar anı snapshot’ı yapılandırılmış olmalıdır. Salt JSON alanı form doğrulamasının yerine geçmez. Onay hash’i hangi alan/dosya sürümlerini kapsıyor, revizyon değişince onay nasıl geçersizleşiyor açık olmalı. GKK, proses FAI ve müşteri AS9102 raporu aynı iş olayı olarak birleştirilmez.

Dış proses: emir/kalem, hizmet PO bağlantısı, sevk partileri, kısmi dönüşler, sertifika koşulu, tedarikçi özel proses onayı, mal kabul, kalite kabul ve maliyet. SMTP/IMAP sağlayıcısının kimlik doğrulama biçimi ve ortak posta kutusu erişimi ayrıca doğrulanır; düz parola her kurumsal altyapıda çalışır varsayılmaz. E-posta ekleri önce karantinaya alınır; müşteri çizimlerinin hangi tedarikçiye gönderilebileceği belge/yetki bazlı kontrol edilir. Otomatik hatırlatma yeni üretim gerçeği üretmez.

## 14 Muhasebe ve e-dönüşüm

Mevcut programın yerini alma hedefi korunur fakat bağımsız bir teslim paketi olarak planlanmalıdır. Kaynak belgedeki hesap kodları örnektir. Bu rapor mali kayıt talimatı veya mevzuat uygunluk onayı değildir. Mali müşavir; belge türü, hesap eşleme, KDV/tevkifat, döviz, amortisman, dönem açma/kapama ve eski sistemle mutabakat kurallarını onaylar.

Teknik kurallar: fiş satırlarıyla başlık atomik; borç/alacak dengesi para birimi/değerleme kuralına göre kontrol; source_type/source_id/posting_kind/mapping_version ile tekrar engeli; posted kayıtlar ters/düzeltme fişiyle ele alınır; kilitli dönem hem service hem DB katmanında korunur. FIFO veya ağırlıklı ortalama seçimi ve sonradan gelen fason faturası maliyet farkının nereye yansıtılacağı açık olmalı. “Her olaydan doğrudan fiş üret” belirsizliğini ortadan kaldırmak için onaylı posting kataloğu gerekir.

E-belge: sağlayıcı seçimi, sandbox, API credentials, request id, external id, durum geçmişi, imzalı XML/PDF ve hata mutabakatı. Timeout sonrası belgeyi yeniden üretip göndermek yerine sağlayıcıda aynı request/reference sorgulanır. Mock sağlayıcı ile test tamamlanması gerçek e-belge kabulü değildir. E-defter, e-fatura ile aynı XML formatı varsayılmaz; imza/berat akışı seçilen sağlayıcı ve mali müşavirle kesinleştirilir.

## 15 Dosya güvenliği barındırma ve işletim

StorageProvider tutulur. Mevcut ZIP S3 öneriyor, M83 varsayılan disk öneriyor. Seçim dosya boyutundan ibaret değil: erişim, yedek, veri konumu, sürümleme, müşteri sözleşmesi ve işletim sorumlusu belirler. App’in geçici dosya sistemine üretim evrakı bırakılmaz. Disk seçilecekse kalıcı volume ve sunucu dışı doğrulanmış yedek; S3 seçilecekse private bucket, gerekli erişim ve retention politikası uygulanır. İçerik hash’i bütünlük kontrolüdür; erişim yetkisi veya değiştirilemezlik garantisi değildir.

Üretim için önerilen hedef: tek uygulama origin’i, TLS/nginx, Express API ve worker, PostgreSQL, Redis, özel dosya deposu, ayrı backup hedefi; Edge fabrikada. Bunun Türkiye’deki kiralık sunucu mu şirket içi makine mi olacağı henüz iş sahibi/BT kararıdır. Türkiye’de barındırmak tek başına tüm gizlilik ve sözleşme şartlarını çözmez. Savunma müşterisine ait çizimlerde müşteri sınıflandırması, sözleşme ve paylaşım yetkisi ayrıca belirlenmelidir. Gerçek hassas çizimler için onaylı barındırma kararı oluşmadan test ortamına yükleme yapılmamalı; geliştirme sentetik verilerle yürütülebilir.

Mevcut Netlify–Render–Neon bağlantısı öğrenme/prototip altyapısı olarak değerlidir. M83’teki hedef işletim kurulumu ile eşdeğer sayılmaz. Önce staging ve restore denemesi; sonra kontrollü cutover. Yeni ortam çalışmadan mevcut ortam kapatılmaz. Kullanıcının cloud seçimini daha sonra yapma tercihi korunur; bu rapor bulut hesabı açma veya servis taşıma işlemi değildir.

### İşletim ölçütleri

- API liveness süreç; readiness bağımlılıkların hizmet vermeye yeterliliği. Her health çağrısında gereksiz büyük dosya yazımı yapılmaz; güvenli, sınırlı probe kullanılır.
- Outbox gecikmesi, DEAD teslim, kuyruk büyümesi, Edge son görülme, disk doluluk, hata oranı, DB pool, backup başarı/yaş ve restore süresi izlenir.
- DB PITR/WAL kadar dosya yedek sıklığı da ölçülür. RPO/RTO bir ayar değil, test sonucu olmalıdır.
- Deploy migration tek yürütücü; önce yedek ve uyumluluk kontrolü. Yeni kod eski şemaya, eski kod yeni eklemelere dayanacak geçiş tasarlanır.
- Redis Pub/Sub iş defteri değildir. Kritik iş niyetleri DB’de tutulur; kuyruk yeniden oluşturulabilir.
- Oturum, Edge, SMTP ve DB sırları servis bazlı dağıtılır; loglarda redaction. Önceki görüşmede paylaşılmış gerçek kimlik bilgileri varsa değiştirilme durumu ayrıca kontrol edilir; bu raporda hiçbir sır yer almaz.

## 16 Test ve kabul senaryoları

Testler dosya sayısı veya yalnız yüzde kapsam için değil, sistemin yanlış üretim/finans sonucu vermesini önlemek için seçilmiştir. Birim test + gerçek PostgreSQL entegrasyonu + uçtan uca kullanıcı kabulü gerekir. SQL/transaction testlerini SQLite ile ikame etmeyelim.

| No | Senaryo | Başarı ölçütü |
|---|---|---|
| AT01 | İki kullanıcı aynı son stoğu rezerve eder | Biri başarılı, diğeri kontrollü yetersiz stok; negatif kullanılabilir yok |
| AT02 | İş emri oluşturma/serbest bırakmada son adım hata verir | İş, rezerv, audit ve outbox yarım kalmaz |
| AT03 | Aynı üretim POST’u tekrar gelir | Tek üretim ve stok etkisi; aynı yanıt/kimlik |
| AT04 | Eski version ile kayıt güncellenir | 409; diğer kullanıcının değişikliği ezilmez |
| AT05 | FAI beklerken seri üretim bildirimi | Sunucuda reddedilir; yalnız UI engeli değil |
| AT06 | 100 parçadan 40 aktarılır | Sonraki operasyon 40’ı aşamaz; kalan 60 takip edilir |
| AT07 | Tolerans dışı ölçüm | Değer kanıtı saklanır, yetkisiz kabul ve sevk engellenir |
| AT08 | Süresi geçmiş kalibrasyon | Yeni ölçüm için uygunluk kontrolü; eski kayıt geçerliliği olay tarihine göre korunur |
| AT09 | NCR 10 parçayı etkiler | Yalnız uygun kapsam bloke; yanlışlıkla bütün/hiç blokaj oluşmaz |
| AT10 | Fason kısmi dönüş ve kısmi kabul | Gönderilen/dönen/kabul/ret/bekleyen miktarlar dengeli |
| AT11 | 40 + 60 kısmi sevkiyat | Sipariş ve mamul stok doğru; fazla sevk yok |
| AT12 | Revizyon B yayınlanır, eski iş A ile sürer | Rota/ölçüm/dosya snapshot’ı değişmez |
| AT13 | Outbox worker commit sonrası kapanır | Yeniden çalışınca çift stok/fiş olmadan tamamlanır |
| AT14 | Redis kaybolur, DB sağlam | Kalıcı iş niyetlerinden kuyruk yeniden kurulur |
| AT15 | E-posta gönderildi, sonuç kaydı yazılamadı | Belirsiz durum görünür; kör tekrar/çift iş gizlenmez |
| AT16 | İki worker aynı aggregate olaylarını işler | Sıra/versiyon guard’ları durumun geriye gitmesini önler |
| AT17 | Edge kesinti, restart, gap, tekrar batch | Kalıcı alınmamış veri silinmez; tekrar tekilleşir |
| AT18 | Eski STATE ve sayaç reseti | Güncel durum geriye gitmez; negatif/çift üretim yok |
| AT19 | Yanlış tedarikçiden aynı konu etiketi | Otomatik yanlış eşleme yok; inceleme kuyruğu |
| AT20 | Fiyat yetkisi olmayan kullanıcı | API, export, WS ve dosyada fiyat/maliyet yok |
| AT21 | Rol iptali, pasif kullanıcı ve refresh reuse | Sonraki yetkili işlemler engellenir; socket/session kapanır |
| AT22 | Offline operatör değişimi ve çakışma | Eski komut yeni operatöre yazılmaz; çatışma kaybolmaz |
| AT23 | Aynı muhasebe kaynağı tekrar işlenir | Bir fiş; denge doğru; kapanmış döneme yazılamaz |
| AT24 | DB ve dosya yedeğinden geri dönüş | İlişkiler/hash’ler doğru; hedef kayıp ve süre ölçülür |
| AT25 | Veri taşıma sonrası açılış ve bakiyeler | Eski sistemle kontrol toplamları ve örnek belgeler eşleşir |
| AT26 | Gerçekçi ingest ve 50 eşzamanlı kullanıcı | Belirlenen yanıt/lag hedefleri ölçülür; cihaz tamponu sınırsız büyümez |

Kritik iş akışı her fazda gerçek kullanıcı tarafından denenmeli. Formun kaydolması, arka plan maliyetinin ve diğer modül etkilerinin doğru olduğu anlamına gelmez. Kullanıcının önceki ilkesi korunur: bir özellik bütün sistemde doğru davrandığında tamamlanır.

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
| 4 | Sipariş → iş emri → rezerv → operatör | İlk çalışan dikey akış; API+ekran+DB birlikte |
| 5 | Temel kalite, kısmi aktarım, gerekli temel fason | FAI/NCR/kabul miktarları senaryoları |
| 6 | Mamul/lot → sevkiyat → dashboard | Kısmi sevkiyat ve uçtan uca izlenebilirlik |
| 7 | Pilot, veri devri, restore ve UAT | Kabul senaryoları ve işletim sorumlusu onayı |
| Sonraki | Geniş QMS/tedarik/e-posta, gerçek Edge, tam muhasebe, ileri planlama | Her paket kendi kabul ve uzman doğrulamasıyla |

Bu sıralama süre taahhüdü değildir. İlk iki çalışan dilimde gerçek geliştirme hızı ölçülmeli, kalan kapsam buna göre azaltılmalı veya tarih/kaynak değiştirilmeli. Edge PoC, kalite formu ve muhasebe sağlayıcı hazırlıkları yazılım fazını beklemeden iş sahipleri tarafından ilerletilebilir.

## 18 Ekipten alınacak net kararlar

| Kod | Soru | Önerilen başlangıç | Karar sahibi / son tarih koşulu |
|---|---|---|---|
| Q01 | 18 Ocak V1 canlı üretim mi, takip pilotu mu? | Kontrollü uçtan uca dar V1 | Proje sorumlusu + müşteri; kodlama kapsamından önce |
| Q02 | Malzeme ne zaman rezerve/tüketilir? | Release rezerv; açık malzeme çıkışı, gerekiyorsa ilk op başlangıcıyla | Üretim + depo; stok/iş emri tasarımından önce |
| Q03 | Eksik stokla taslak iş emri açılabilir mi? | Evet; üretime açma guard’lı | Planlama + depo |
| Q04 | Kısmi üretim, fason ve sevkiyat gerekiyor mu? | İlk PRD’de var; korunması önerilir | Üretim + satış + kalite |
| Q05 | FAI, sapma kabulü ve imza ayrımı nasıl? | Ayrı hazırlayan/onaylayan; tip bazlı kapı | Kalite + müşteri şartları |
| Q06 | KG/MM/ADET ve maliyet yöntemi ne? | Eski 18,4 hassasiyet ve ağırlıklı ortalama başlangıç adayı | Depo + mali müşavir |
| Q07 | Tezgâh protokolü ve okunabilir alanlar? | Önce tek cihaz PoC | Yetkili servis + BT |
| Q08 | Teknik resimler ve yedekler nerede barınabilir? | Onaylı private depolama; testte sentetik veri | Müşteri/yönetim/BT; gerçek veri yüklemeden önce |
| Q09 | 15 dk RPO dosyaları da kapsıyor mu? | Evetse dosya yedeği de sıklaştırılmalı | BT + yönetim |
| Q10 | Muhasebe geçiş tarihi, veri ve sağlayıcı? | Ayrı faz, paralel mutabakat | Mali müşavir + yönetim |
| Q11 | E-posta sağlayıcısı ve gönderim yetkileri? | Ayrı kurumsal posta kutusu; kontrollü eşleme | BT + satın alma |
| Q12 | Saklama, imha, standart ve müşteri form sürümleri? | Yazılı politika ve belge şablonu onayı | Kalite + hukuk |
| Q13 | Rol matrisi ve ortak tablet oturumu? | İzin bazlı, fiyat ayrı, tablet kısa oturum | Bölüm sorumluları |

Bu soruların hepsi bitmeden hiçbir kod yazılamaz anlamına gelmez. Altyapı ve sentetik verili temel akış ilerleyebilir; belirsiz iş kuralına bağlı tablo/ekran davranışı nihai ilan edilmez.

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

## 20 M83 kapsamının sayfa eşleştirmesi

Bu tablo 1–83 arasını boşluk bırakmadan kapsar. Her satırın sonucu bu raporun ilgili bölümünde açıklanmıştır; örnek kodlar çalıştırılarak doğrulanmış üretim kodu sayılmaz.

| M83 sayfa | İçerik | İnceleme sonucu / rapor bölümü |
|---|---|---|
| 1 | Genel hedef ve bileşenler | Ana referans; sürüm/hosting/Edge koşulları, §1,5,15 |
| 2–4 | İçindekiler | İçerik haritası; yeni iş kararı üretmiyor |
| 5–7 | İlkeler, modüller, alt modül yerleri | Eski ZIP’le örtüşmeler; Fastify/Knex sapması; §5–6 |
| 8–9 | Teknoloji, süreçler, mikroservis gerekçesi | Express/Sequelize uyarlaması; paketler kurulumda doğrulanacak; §5 |
| 10–15 | Genel şema, katman, bağımlılık ve iletişim | Workflow transaction sınırları; create/release ayrımı; §4,5,8 |
| 16–20 | Monorepo ve dosya yapısı | Kök adları korunabilir; eski-yeni yol/sorumluluk haritası; §6 |
| 21–29 | İstek yaşam döngüsü, kod, numara ve worker | Tek transaction, explicit t, model katmanı, dış iş ayrımı; §5,8,9 |
| 30–31 | Auth, RBAC, onay | Cookie/domain, izin sürümü, MFA, onay delili; §4,10 |
| 32–39 | Veri modeli, partition, audit, migration | Eksik ilişkiler, tipler, DDl rol ve partition bakım sınırı; §4,7 |
| 40–44 | İş emri durumları, API, tesviye/acil, prototip | Kısmi miktar/sevk ve quality guard’ları; FastAPI bizim eski repo değil; §4,8 |
| 45–49 | Outbox kodu ve olay kataloğu | Dış etki rollback, sıra, jobId, inspection/NCR/return olay ayrımı; §4,9 |
| 50–54 | API sözleşmesi ve erişim kapıları | Express middleware, idempotency, hata, health, WS yetki; §10 |
| 55–59 | Edge, protokol, tampon, ingest, OEE | PoC, ACK/stream, eski olay, sayaç, offline ve kapasite; §4,12 |
| 60–63 | SMTP/IMAP ve eşleştirme | Gönderen/etiket, numara regex, checkpoint, tarama ve fiziksel dönüş ayrımı; §4,13 |
| 64 | AS9100 kalite haritası | İşlevler ve kanıtlar; standart onayı açık; §13 |
| 65–66 | Frontend ve kartlar | Feature yapısı, modül fazı/izin, offline durumlar; §11 |
| 67–68 | Muhasebe/e-dönüşüm | Ayrı büyük paket; kaynak-fiș tekilliği ve mali müşavir; §14 |
| 69–70 | Rapor, WS, storage | Read-model istisnası, pub/sub sınırı, staged file ve private erişim; §4,9,15 |
| 71–74 | Config, güvenlik, log, test, KVKK | App/DDL rolleri, kişisel veri/log ayrımı, gerçek anonimliğin sınırı; §4,10,15,16 |
| 75–79 | Dağıtım, Compose, yedek, CI, kapasite | Üretim örneğini tamamlama, dosya RPO, restore, cutover; §4,15 |
| 80–81 | Takvim ve açık doğrulamalar | 30–41 hafta belge toplamı; V1 ve sorumlular; §17–18 |
| 82–83 | Sözlük | Terimler açıklayıcı; “kayıp olmaz” gibi mutlak ifadeler koşullandırıldı; §4,9,12 |

## 21 Resmi teknik doğrulama kaynakları

26 Ekim 2026 incelemesinde erişilen kaynaklar. Bu kaynaklar mimari tercihlerimizin tamamını onaylayan belgeler değil, belirli araç davranışlarını doğrulayan referanslardır.

- **T1 Sequelize v6 Transactions:** https://sequelize.org/docs/v6/other-topics/transactions/ — managed transaction, açık transaction seçeneği, lock ve skipLocked.
- **T2 Sequelize v6 Optimistic Locking:** https://sequelize.org/docs/v6/other-topics/optimistic-locking/ — varsayılan olarak kapalı version denetimi.
- **T3 BullMQ Job IDs:** https://docs.bullmq.io/guide/jobs/job-ids — custom ID içinde `:` kullanılmaması; silinen job sonrasında aynı kimliğin yeniden eklenebilmesi.
- **T4 PostgreSQL Partitioning:** https://www.postgresql.org/docs/current/ddl-partitioning.html — partition üzerinde unique/PK kısıtının bölümleme anahtarlarını içermesi; eksik partition’a insert başarısızlığı.
- **T5 Redis Pub/Sub:** https://redis.io/docs/latest/develop/pubsub/ — at-most-once teslim; bağlantısız alıcıya kalıcı yeniden oynatma sağlamaz.
- **T6 KVKK anonim hale getirme açıklaması:** https://www.kvkk.gov.tr/Icerik/2038/kisisel-verilerin-silinmesi-yok-edilmesi-veya-anonim-hale-getirilmesi — başka verilerle eşleştirme sonucunda da kişiyle ilişkilendirilememe ölçütü. Uygulama/hukuki kapsam uzman değerlendirmesi gerektirir.
- **T7 MDN Set-Cookie:** https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie — SameSite, Secure ve cookie gönderimi.
- **T8 Sequelize v6 Migrations:** https://sequelize.org/docs/v6/other-topics/migrations/ — migration up/down; DDL için queryInterface/SQL.
- **T9 Express Error Handling:** https://expressjs.com/en/guide/error-handling/ — Express hata middleware’i ve Promise hatalarının yönlendirilmesi.
- **T10 Sequelize Model API:** https://sequelize.org/api/v6/class/src/model.js~model — model tanımı ve schema seçenekleri.

## 22 Mimari güncellemesinin somut sırası

İncelemenin teknik sonucu: Express/Sequelize modüler monolit korunacak; yeni alanlar ve modül sınırları M83’e göre uyarlanacak; B01–B24 bulguları ilgili modülün tasarımında kapatılacak. Dosya adlarını çoğaltmak yerine çalışan ilk dilim hazırlanacak.

1. Güncel gerçek repo, package/lock, giriş dosyaları ve DB envanteri alınır. ZIP çalışan kodun üstüne kopyalanmaz.
2. `docs/decisions.md`, `architecture.md`, `module-catalog.md`, `requirements.md`, `state-machines.md`, `quantity-rules.md` bu raporla güncellenir. Onaylı ve açık maddeler etiketlenir.
3. `data-model.md` tablo sözlüğüne dönüştürülür: sahip modül, alan, tip, null, FK, unique/check, indeks, silme/saklama ve kaynağı. İlk migration grubuyla başlanır; bütün şema tahminle tek seferde üretilmez.
4. `api-contract.md`, `permissions.md`, olay ve idempotency sözleşmeleri uyumlu hâle getirilir; frontend ekran-kabul eşleştirmesi hazırlanır.
5. `backend/src/config/database.js` tek Sequelize instance’a uyarlanır; health ve graceful shutdown birlikte güncellenir. Uygulanmış migration ve veri varsa korunur.
6. CLI config, CommonJS migration sınırı, app/migrator rolleri ve test DB’si kurulur. Sync ile tablo kurmak yerine migration kullanılır.
7. Auth/RBAC/audit/outbox/file temelinden sonra bir sipariş kaleminin iş emrine dönüşüp kontrollü üretim ve sevke gitmesi kodlanır. Gerekli ekranlarıyla birlikte tamamlanır.
8. Edge, geniş kalite, e-posta ve muhasebe paketleri kendi uzman doğrulama ve kabul kapılarıyla eklenir.

Bu raporla toplu inceleme tamamlandı; müşteri iş kuralları ve barındırma onayları tamamlandı sayılmıyor. İlk kodlama görevi, güncel repository envanteri ve ilk migration/kimlik altyapısını bu kararlara göre hazırlamak olmalıdır.


## Ek Önceki sayfa inceleme notları

Aşağıdaki kayıt tarihçedir. Önceki HEDEF/ÖNERİ statüleri üstteki güncel karar listesinin yerine geçmez. Sayfa sayfa çalışma kullanıcı isteğiyle toplu incelemeye dönüştürülmüştür.

<details>
<summary>1–6. sayfalar için önceki kayıtlar</summary>

# ERP mimari incelemesi — karar ve fark kayıtları

Güncelleme: 26 Ekim 2026
İlerleme: 1, 2, 3 ve 5. sayfalar ele alındı. 2–3 içindekiler; kullanıcı isteğiyle 4. sayfadan 5. sayfaya geçildi. 5. sayfa açıklandı; Express/Sequelize ve iletişim yaklaşımı netleştirildi. 6. sayfa incelemeye alındı.

## Amaç ve çalışma yöntemi

Ana referans 83 sayfalık son mimari belgesidir. Sayfa sayfa açıklanacak; ilk PRD, yeni PRD ve mevcut mimari ZIP ile karşılaştırılacaktır. İnceleme sonunda gerekçeli kararlar birleştirilerek mevcut mimari güncellenecektir. Bu kayıt, kodun veya veritabanının değiştirildiği anlamına gelmez.

Her kayıtta kaynak sayfa, mevcut durum, fark, gerekçe, etki ve karar durumu tutulur. Kullanıcının açık tercihi ile asistanın önerisi ayrılır. Sonraki sayfalar önceki değerlendirmeyi değiştirirse aynı kayıt güncellenir ve değişiklik geçmişine neden yazılır. Yeni mimaride belirtilmeyen eski bir gereksinim kendiliğinden kaldırılmış sayılmaz.

Durumlar: KESİN (kullanıcı tercihi), UYUMLU (mevcut seçimle örtüşüyor), HEDEF/ÖNERİ (ayrıntıları incelenecek), AÇIK (henüz karar yok), DEĞİŞTİRİLDİ (önceki kararın gerekçeli revizyonu).

## Kaynaklar

- Ana mimari: ERP_Yazilim_Mimari_Dokumani (1)(3).pdf — 83 sayfa; 24 Ekim 2026. Library: libfile_11c6676e41b881919749ed2d34ace257.
- İlk PRD: Talasli_Imalat_ERP_PRD (3)(5).pdf — 38 sayfa. Library: libfile_23b5c95f565081918931fc6870a255c9.
- Yeni PRD: Talaşlı İmalat ERP MES – PRD(3).pdf — 25 sayfa. Library: libfile_10cc2f747c808191854f53daa45019fd.
- Mevcut tasarım: Talasli_Imalat_ERP_Sequelize_Models_Iskeleti_v2(2).zip. Library: libfile_1d4c06693f5c8191a5cbecc2983b8e98.
- ZIP README: JavaScript, React, Vite, Tailwind, Express, Sequelize, pg ve PostgreSQL; modüler monolit. Paket kodlama iskeletidir, çalışan ERP değildir. Kullanıcının bilgisayarındaki güncel kodun tam kopyası olduğu varsayılmaz.

## Sayfa 1 — genel mimari

| Kod | Konu ve kaynak | Mevcut durum / fark | Değerlendirme ve etki | Durum |
|---|---|---|---|---|
| K-001 | Ana referans; kullanıcının açık talebi | Önceki iskelet ilk PRD ve birlikte seçilen teknolojilere dayanıyordu | 83 sayfalık belge esas alınacak; eski PRD karşılaştırma, yeni PRD iş kurallarını doğrulama kaynağı olacak | KESİN |
| K-002 | Dil, arayüz, DB ve uygulama biçimi; s.1 | JavaScript, React/Vite, PostgreSQL ve modüler monolit mevcut yaklaşımda da var | Bu temel yön korunuyor; sürüm ve kütüphane ayrıntıları ayrı değerlendirilecek | UYUMLU |
| K-003 | API + worker + Edge Gateway; s.1 | Çalışan API var; çalışan worker ve Edge doğrulanmış değil | Belgede hedeflenen görev ayrımı esas alınacak. API istekleri işler; worker arka plan işleri; Edge fabrika verisini toplar. Uygulama ve teslim fazı ileride netleşecek | HEDEF/ÖNERİ |
| K-004 | Docker Compose, tek sunucu; s.1 | Mevcut yayın Netlify + Render + Neon | Dağıtım farkı var. Tek sunucu ifadesi şirket içi konumu tek başına belirlemez. Geçiş, barındırma, yedekleme ve işletim kararı ilgili bölümde verilecek | AÇIK |
| K-005 | StorageProvider, disk / isteğe bağlı S3; s.1 | Mevcut projede tamamlanmış dosya servisi doğrulanmadı | Depolama sağlayıcısını değiştirilebilir arayüzle ayırma hedefi kaydedildi. Disk veya S3 seçimi ve erişim/yedekleme kuralları henüz kesin değil | HEDEF/ÖNERİ |

### Açık sorular ve kontrol notları

| Kod | Kaynak | Soru / kontrol | Kapanış koşulu |
|---|---|---|---|
| A-001 | Mimari s.1 | Node.js 26 LTS ve PostgreSQL 18 belgede hedef sürümler. Paketlerin doğrulanamadığına dair not var | Kurulum öncesi destek durumu ve bağımlılık uyumluluğu doğrulanacak; bu notla sürüm yükseltilmeyecek |
| A-002 | Mimari s.1, Bölüm 11 yönlendirmesi | Haitian / Mitsubishi M80 bağlantı yöntemi kesin değil | İlk tezgâhta saha denemesi; okunabilecek veriler, protokol, erişim ve kesinti davranışı doğrulanacak |
| A-003 | Mimari s.1 | “Yalnızca tek dosyayı etkiler” ifadesi bağlayıcı tasarım hedefidir | Gerçek cihaz denemesiyle veri modeli ve işletim etkileri de kontrol edilecek; garanti sayılmayacak |
| A-004 | Sayfa 1 kapsamı | Express–Fastify ve Sequelize–Knex seçimi henüz değerlendirilmedi | İlgili teknoloji ve veri erişim bölümleri incelenince gerekçeli karar verilecek |

### Sayfa 1 karşılaştırma notu

Bu sayfada mevcut ZIP ile temel teknoloji ailesinin örtüştüğü; dağıtım ve çalışma süreçlerinin farklılaştığı görüldü. İlk PRD ile ayrıntılı sayfa eşleştirmesi sonraki içerik bölümlerinde sürdürülecek. Henüz hiçbir dosya/klasör, paket veya veritabanı değişikliği yapılmadı.

## Sayfa 2–3 — içindekiler

Yeni teknik karar yok. İlgili bölümlerin sayfa yerleri açıklandı. FastAPI prototipi, kullanıcının Express projesiyle aynı kabul edilmemeli.

## Sayfa 5 — giriş, temel kararlar ve tasarım ilkeleri

Sayfa belge tercihlerini özetler; kullanıcı bütün teknoloji değişikliklerini ayrıca onaylamış sayılmaz. Aşağıdaki maddeler hedef/fark olarak kaydedildi.

| Kod | Konu | Mevcut yaklaşım ve fark | Gerekçe / uygulama etkisi | Durum |
|---|---|---|---|---|
| K-006 | Fastify; s.5 | ZIP Express kullanıyor; belge Fastify seçiyor | Backend çatısı ve route/eklenti düzeni değişebilir. Gerekçeler teknoloji bölümünde değerlendirilecek | HEDEF/ÖNERİ |
| K-007 | Knex ve migration; s.5 | ZIP Sequelize model/repository yaklaşımında; belge Knex istiyor | Tablo ve migration ihtiyacı sürer; veri erişimi ve model dosyalarının rolü değişir. Şema incelemesiyle netleştirilecek | HEDEF/ÖNERİ |
| K-008 | Modül başına PostgreSQL schema; s.5 | ZIP README tek başına bu ayrımı doğrulamıyor | Tek veritabanında modül tablolarını ayrı ad alanlarında gruplama hedefi. İlişkiler ve migration sırası ilgili bölümde kontrol edilecek | HEDEF/ÖNERİ |
| K-009 | Servis çağrısı + outbox; s.5 | Yeni belge modüller arası iletişimi açık sözleşmeye bağlıyor | İş verisi ile olay kaydı aynı DB transaction içinde; bildirim işlenmesi ayrıca tekrar ve hata yönetimi ister | HEDEF/ÖNERİ |
| K-010 | Tek kapı ve katmanlar; s.5 | ZIP katmanlı/modüler yaklaşımıyla uyumlu; otomatik sınır denetimi ayrıca kurulmalı | Dış modül yalnız index.js üzerinden erişir; route-controller-service-repository akışı. dependency-cruiser kontrolü CI/build komutlarına bağlanmalı | HEDEF/ÖNERİ |
| K-011 | BullMQ/Redis, WebSocket, PWA; s.5 | Çalışan temel frontend/API bunların tamamlandığını göstermiyor | Arka plan işler, canlı panolar ve tablet kurulumu hedefleniyor. PWA kurulabilirliği tek başına çevrimdışı işlem garantisi değil | HEDEF/ÖNERİ |
| K-012 | Append-only denetim izi; s.5 | Mevcut çalışan denetim uygulaması doğrulanmadı | Uygulama DB rolünün değiştirme/silme yetkileri sınırlandırılacak; trigger, yönetici erişimi ve saklama/restore ayrıca incelenecek | HEDEF/ÖNERİ |

### Sayfa 5 açık kontroller

- A-005: “Her yazma işleminde olay” kuralının kapsamı açıklanmalı. Teknik tabloların güncellemelerinin sonsuz olay üretmesi amaçlanmamalı; iş olayı kataloğu gereklidir.
- A-006: Yerel tampon bağlantı kesintisinde dayanıklılık sağlar; disk arızası, kapasite dolması ve onay/tekrar davranışı incelenmeden “hiç veri kaybolmaz” mutlak garanti sayılamaz.
- A-007: Outbox, iş kaydı ile olayın birlikte kaydedilmesini sağlar. İşleyicilerin aynı olayı tekrar çalıştırmasının çift stok/fatura yaratmaması ayrıca tasarlanmalıdır.
- A-008: “İş kuralları service katmanında” sorumluluk ilkesidir; DB foreign key, unique ve check gibi bütünlük kısıtlarını kaldırmak anlamına gelmez.

## Kullanıcıyla netleşen teknoloji kararları

- K-006 revizyonu — KESİN: Express kullanılacak; Fastify’a geçilmeyecek. Kaynak: kullanıcının “biz sequelize ve expresten devam edeceğiz” tercihi ve devamındaki netleştirme.
- K-007 revizyonu — KESİN: Sequelize kullanılacak; Knex’e geçilmeyecek. Modeller, ilişkiler ve migration bu yaklaşıma uyarlanacak.
- K-009 netleştirme: Birlikte tamamlanması gereken işlemlerde servis çağrısı ve ortak Sequelize transaction; ertelenebilir işler için outbox ve worker yaklaşımı benimsendi. İşlem bazındaki sınırlar henüz tasarlanmadı. Outbox ayrıca örnekle açıklandı.
- Önceki tabloda K-006/K-007 altında bulunan Fastify/Knex, belgenin önerisidir; güncel proje seçimi yukarıdaki Express/Sequelize kararlarıdır.

## Sayfa 6 — ilkelerin devamı ve modül eşleştirmeleri

- Belge: gerekli kişisel verilerin tutulması, erişim kaydı, saklama/anonimleştirme politikası; merkezi config doğrulaması; service katmanını repository üzerinden test edebilme.
- K-013 — HEDEF/ÖNERİ: Ortam değişkenlerini tek config katmanında doğrulama; sabit şifre/adresi kodda tutmama. Mevcut Express/Sequelize ile uygulanabilir.
- K-014 — HEDEF/ÖNERİ: Service iş kurallarında repository taklidiyle test; ayrıca gerçek DB transaction/ilişkilerini doğrulayan entegrasyon testleri. Mock tek başına DB doğruluğunu kanıtlamaz.
- K-015 — HEDEF/ÖNERİ: Sayfa 6 modül haritası hedef düzen; API modülü ile DB schema birebir olmak zorunda değil. auth/users/machines → system; production/planning → production; mes/ingest → mes; notifications/files → core. stock, quality, purchasing, sales, external, accounting ayrı iş alanları. dashboard okuma görünümlerini kullanır.
- A-009: Kullanıcı/operatör ve müşteri yetkilisi gibi kişisel veri alanları envanteri çıkarılmalı. Saklama süresi ve anonimleştirme ayrıntıları bu sayfada kesinleşmiyor; denetim ve kalite kayıtlarıyla birlikte değerlendirilecek.
- A-010: Cari kart accounting.parties, müşteri sales.customers. Müşteri ve tedarikçi kimliklerinin yinelenmemesi, ortak kayıt ilişkisi ve muhasebe devreye girmeden satışın çalışabilmesi kontrol edilecek.
- A-011: Görev ve iç talepler notifications altında konumlandırılmış. Bildirim ile görev yaşam döngüsü farklıdır; yetki, atama, kapanış kuralları ayrıca tasarlanacak.
- A-012: API klasörleriyle DB schema ayrımının Sequelize modellerine ve migration sırasına uygulanması ileriki veritabanı bölümünde değerlendirilecek. Bu sayfayla dosyalar taşınmadı.
- Kapsam notu: sales müşteri/teklif/sipariş içeriyor; CRM kampanyaları yok. Kasa-banka accounting içinde; POS satış ekranı kapsam dışı olarak belirtilmiş.

## Değişiklik geçmişi

- 26 Ekim 2026: Kayıt başlatıldı. Önceki mesajdaki K-001–K-005 numaraları korundu. Açık kullanıcı kararı olmayan hedefler kesin onay gibi işaretlenmedi. Sayfa 1 notları ve A-001–A-004 kontrol maddeleri eklendi.

- 26 Ekim 2026: Sayfa 2–3 özetleri ve sayfa 5 farkları kaydedildi. K-006–K-012 öneri/hedef olarak eklendi; A-005–A-008 açık kontrolleri oluşturuldu. Kod veya altyapı değiştirilmedi.

## İnceleme sonunda üretilecek sonuç

Kesinleşen kararlar, eski mimariden korunacaklar, değişecekler, eklenecekler, açık bağımlılıklar ve uygulama sırası birleştirilecek. Ardından klasör/dosya yapısı ve veritabanı tasarımı bu kararlara göre güncellenecek. 83 sayfanın tamamı incelenmeden bu kayıt tamamlanmış mimari olarak sunulmayacak.

- 26 Ekim 2026: Express/Sequelize tercihi ve sayfa 6 değerlendirme notları eklendi.


</details>


## Sürüm geçmişi

- 26 Ekim 2026: İlk sayfa kaydı oluşturuldu.
- 26 Ekim 2026: 5. ve 6. sayfa notları ile Express/Sequelize tercihleri eklendi.
- 26 Ekim 2026: Kullanıcı talebiyle 83 sayfalık belgenin toplu incelemesi birleştirildi. 24 bulgu, 30 karar kaydı, 13 iş sahibi sorusu ve 26 kabul senaryosu eklendi. Eski iskelette Outbox/worker zaten bulunduğu açıklaması düzeltildi.
