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

