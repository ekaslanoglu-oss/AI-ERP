> Geçmiş 10.10.7 sürümü belgesi. 10.10.11 için proje kökündeki KURULUM-10.10.11.md ve FINAL-10.10.11.md geçerlidir; burada geçen eski test sayıları ve ekranlar bu son sürümün kabul kanıtı değildir.

# ADMASOL · Veri güvenliği merkezi
## Kullanıcı ve yetkili yönetici rehberi

Tüm ekran görüntüleri test verileriyle oluşturulmuştur. Müşterinin gerçek yedeklerini, kapasitesini veya güvenlik durumunu göstermez.

### 1. Genel bakış
ERP Yönetim > Yedekleme ve geri yükleme bölümünü açın. Son arşiv, planlanan otomatik yedekleme saati, ikinci kopya ve sınanmış PITR hedefini ayrı okuyun. Uyarılara tıklayarak ilgili bölüm ve sorumlu kişiye erişin. Koruma gözlemi, tüm verilerin kurtarılabilir olduğu garantisi değildir.

![Genel bakış](ekranlar/01-overview.png)

### 2. Manuel yedek, arşiv ve bütünlük
Önemli işlem öncesinde Şimdi yedek al düğmesini kullanın. Sunucu sonuç verene kadar işlemi tekrar başlatmayın. Arşiv sekmesinde tarih (GG.AA.YYYY), tür, kopya durumu ve arama ile dosyayı bulun. Doğrula, şifreli arşivin bütünlüğünü sınar; İndir tarayıcıyla .erp dosyasını güvenli konuma kaydeder. Kurtarmaya seç yalnız seçimi sihirbaza aktarır. Yedekleme, doğrulama ve indirme farklı işlemlerdir. Arşivdeki dosya zamanı doğrulanmış yedek başlangıcından farklı olabilir.

![Arşiv](ekranlar/02-archive.png)

### 3. Veri kurtarma
1. Sunucu arşivi veya kendi .erp dosyanızı seçin. Bilgisayardan yüklemede asıl arşiv adı ve boyut sınırına dikkat edin.
2. Doğrulamaya devam et ve Yedeği doğrula. Doğrulama başarılıysa dosya sayısı ve varsa arşiv metadata görünür.
3. Ayrı ortama geri yükleme onayını okuyup ERP hesap parolanızı girin. Aktif ERP bu adımla değişmez.
4. Sunucu sonucu beklenir. Geçmişte ayrı ortamda kurtarıldı durumunu görün. Sonuç belirsizse geçmişi yenileyin, tekrar komut göndermeyin.

![Ayrı kurtarma onayı](ekranlar/03-wizard.png)

### 4. İş kayıtlarını inceleme
Kurtarılan verileri incele düğmesine basarak iş grupları arasında geçin. Her grupta en yeni 20 kayıt ve belgelerde ilk 100 dosya gösterilir. Kayıt kodu, bilgi ve durum kontrol edilir. Dosya boyutu ve SHA-256 bilgisi teknik inceleme için görünür. Sürüm uyumu migration listesinin kontrolüdür; tüm işlevlerin doğru çalıştığı garantisi değildir.

![Kayıt önizleme](ekranlar/04-preview.png)

### 5. Ayrı çalışma alanı
Çalışma alanını yönet adımında sürüm uyumlu çalışma kopyası hazırlayın. Parola ve onay istenir. Çalışma kopyası hazır olduğunda ayrı ERP'yi başlatın; bağlantı yeni sekmeye açılır. Yedek tarihindeki kullanıcı hesabını kullanın. E-posta ve otomatik teslimler kapalıdır. Bu ortamda oluşturulan kayıtlar aktif ERP'ye taşınmaz. İnceleme bitince çalışma alanını kapatın. Eski çalışma alanlarına geçmiş listesinden ulaşın.

![Çalışma alanı](ekranlar/05-workspace.png)

### 6. Kritik sistem geçişi ve geri dönüş
Sistem geçişi bölümünde aktif nesil, mevcut ve korunan önceki veritabanını, karantina durumunu kontrol edin. Yedeğe geçmeden önce iş kayıtları, belge sürümü ve sürüm uyumu incelenmeli, diğer kullanıcılar çalışmalarını kaydedip çıkmalı ve bakım planı yapılmalıdır. Kurtarma kaydını seçin. Onay kutuları ve ERP parolası olmadan işlem başlatılamaz. Yönetilen kurulum geçişi yerel hizmet yöneticisine iletir; diğer kurulumda IT için süreli geçiş onayı oluşturulur.

Yanlış sistem seçilmişse korunan önceki ERP varsa geri dönüş işlemi yapılabilir. İki sistemdeki sonradan oluşturulmuş kayıtlar otomatik birleştirilmez. Her işlem sonrası iş kayıtları ve belgeler kontrol edilmeli. Karantina kaldırma ayrı yetkili mutabakat işlemi olarak PAKET-10.9-FINAL.md'deki prosedürle yapılır. Bu kılavuzda canlı geçiş veya rollback önerisi verilmez; yetkili test ve bakım planı gerekir.

![Sistem geçişi](ekranlar/06-system.png)

### 7. Belirli zamana dönüş (PITR)
Zamana dönüş sekmesinde çizgili aday aralık, yeşil gerçek prova hedefi ve seçili hedefi ayrı görün. GG.AA.YYYY biçiminde tarih, 24 saat biçiminde saat girin. Yalnız aday aralığın içindeki geçerli hedef ve izinli portla komut üretilir. IT sorumlusu sunucuda gerekli yapılandırma ve operatör ayarlarıyla gerçek provayı yapar. Komutu kopyalamak kurtarma başlatmaz. Teknik ayrıntılar isteğe bağlı açılır.

![Zaman çizelgesi](ekranlar/07-pitr.png)

### 8. Belge koruma
Teknik resim eski sürümü için yedek arşivini ayrı kurtarın veya IT sorumlusuna geçmiş belge gözlemlerini listeletin. Dosyaları ayrı, boş ve özel klasöre çıkarın ve hash değerlerini raporla karşılaştırın. Harici belgeler WAL ile otomatik aynı saniyeye dönmez. Kullanım ekranı mevcut CLI'ye gerçek komut şablonları verir. Canlı belge klasörünün üzerine yazmayın.

![Belge koruma](ekranlar/08-0.png)

### 9. Depolama, otomatik kontrol ve uzak kurtarma
Birincil, ikinci ve uzak depoda mevcut dosya sayısını ve ölçülmüş boş alanı takip edin. Planlanan günlük zaman ile gerçekleşmiş kontrolü ayırın. Günlük 30 gün, haftalık 84 gün, aylık 1 yıl saklama kriteri mevcut sürümdeki planlı arşiv politikasını ifade eder; silme ayrıca ikinci/üçüncü doğrulanmış kopya ve etkin temizlik koşullarına bağlıdır. Manuel ve sürüm yedekleri otomatik temizliğin dışında kalır. Canlı WAL dizinini elle silmeyin.

Uzak .erp dosyasını yetkili IT güvenli ayrı konuma alıp özgün adıyla doğrular; bilgisayarımdaki dosya akışı ile ayrı kurtarma veya bağımsız Recovery Tool kullanılabilir. Fiziksel PITR uzak zinciri için PAKET-10.9-FINAL.md'deki offline-prepare/restore prosedürlerini izleyin. UI doğrudan uzak depodan otomatik geri yükleme yapmaz.

![Depolama](ekranlar/08-1.png)
![Koyu tema](ekranlar/09-dark-protection.png)

### 10. İşlem geçmişi
Son 30 teknik olay sunucu tarafından sağlanır. Arama, işlem türü ve hata filtresiyle inceleyin. Eşleşebilen işlemler birlikte gösterilir; ayrıntıdaki referans ve işlem zamanı IT incelemesine yardımcı olur. Başlangıç olayını başarılı sonuç olarak kabul etmeyin.

![Geçmiş](ekranlar/08-2.png)

### 11. Felaket kurtarma ve yeni müşteri
Bağımsız Recovery Tool, ayrı anahtar ve güvenli uzak yedek yeni müşteri kurulumu sırasında hazırlanmalıdır. Felaket ekranındaki kişisel hazırlık listesini gözden geçirin. ERP tamamen açılamıyorsa tools/admasol-recovery/ADMASOL-Recovery.cmd aracını güvenli, ayrı makinede kullanın. Aracın OKU-BENI.md dosyası kurulum ve gerçek prova adımlarını açıklar. Kurtarma raporunu saklayın ve yetkili iş doğrulaması yapılmadan canlı ortama geçmeyin.

![Felaket kurtarma](ekranlar/08-3.png)

### 12. Yardım ve mobil erişim
Yardım bölümünde ihtiyaca göre doğru senaryoyu açın veya SSS içinde arayın. Geri/İleri tarayıcı geçmişinde çalışır. F5 sonrası URL'deki bölüm korunur. Oturum içindeki geçici sihirbaz seçimi, doğrulama ve kişisel felaket kontrol listesi bellektedir. F5 sonrası tekrar doğrulama gerekebilir. Kalıcı iş sonuçları sunucudaki kurtarma geçmişinden okunur.

![Yardım](ekranlar/08-4.png)
![Mobil PITR](ekranlar/10-mobile-pitr.png)
