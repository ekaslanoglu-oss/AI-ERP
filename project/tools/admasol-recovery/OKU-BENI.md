# ADMASOL Recovery Tool — 10.7
Bağımsız yerel veri kurtarma aracı · 19.12.2026

## Neden bağımsız?
Önceki ERP ekranı/kurtarma konsolu, kurulu ERP'nin kaynak kodu, Node bağımlılıkları ve önceden hazırlanmış ayrı PostgreSQL kümesine dayanır. Bu araç ERP çalışmıyorken, eski PostgreSQL hizmeti yokken ve kaynak bilgisayar erişilemiyorken kullanılmak üzere tasarlandı. Eski ERP .env dosyası aranmaz/okunmaz. İnternet, Brevo, ERP API, npm install ve ERP oturumu gerekli değildir. Node.js ve uygun PostgreSQL araçları ayrıca kurulmalıdır. Bu araç tam bir sunucu imajı veya taşınabilir PostgreSQL dağıtımı değildir.

| Önce | 10.7 ile |
| --- | --- |
| Çalışan ERP veya ayrı hazırlanmış kurtarma kümesi gerekiyordu | Yeni, ayrı PostgreSQL fiziksel kümesi otomatik hazırlanır |
| Eski bilgisayardaki ayarlara bağımlılık | Arşiv + anahtar + yerel çalışma araçlarıyla yeni bilgisayarda kurtarma |
| Yedek doğrulaması ile gerçek geri yükleme ayrı ekranlardaydı | Aynı arayüzde doğrulama, yeni hedef, gerçek geri yükleme ve rapor |
| Mevcut ERP'ye geçiş ayrıca yönetiliyordu | Geçiş yine yetkili yöneticinin kontrolündedir; araç canlı ERP'ye bağlanmaz |

## 1. Felaket öncesi hazır bulundurulacaklar
- En az bir doğrulanmış şifreli .erp dosyası ve orijinal tam arşiv adı; ikinci kopya farklı fiziksel konumda.
- Orijinal 64 hex karakterli AES-256 anahtar dosyası. Anahtar olmadan arşiv açılmaz. Anahtar ayrı, erişim kontrollü güvenli konumda saklanmalıdır.
- Bu araç, ERP'nin ilgili sürüm kaynak/kurulum paketi, gerekli bağımlılıklarının kurulum dosyaları ve PostgreSQL 17+ resmi dağıtımı. PG araçları aynı ana sürüm olmalı; arşivin pg_dump sürümünden eski araç kullanılmaz.
- Yeni bilgisayarın işletim sistemi, müşteri izinleri, e-posta/dış sistem ayarları ve diğer secret'ların güvenli işletim kayıtları. Bunlar .erp arşivinde olduğu kabul edilmemelidir.

## 2. Windows'ta ilk çalıştırma
Bu ZIP'i ayrı bir klasöre çıkarın. Node.js 22 veya daha yeni ve PostgreSQL 17 veya daha yeni yerel araçları hazır olsun. PostgreSQL hizmetinin kurulması/çalışması gerekmez; initdb, postgres, pg_ctl, pg_controldata, psql ve pg_restore aynı bin klasöründe bulunmalıdır. Var olan PostgreSQL hizmetlerini durdurmayın.

Kendi normal Windows hesabınızla (yönetici olarak çalıştırmanız gerekmez) ADMASOL-Recovery.cmd dosyasını çift tıklayın. Araç imzasız yeni bir EXE çalıştırmaz, kurulu Node.js'i kullanır. Windows uygulama denetimi kuralları geçerlidir; engel olursa güvenlik ayarlarını değiştirmeden inceleyin.

Tarayıcı kendiliğinden açılmazsa http://127.0.0.1:17643 adresini açın. Komut penceresindeki tek oturumluk kodu yalnızca bu yerel ekrana yazın. Kod ERP parolası değildir. Konsol açık kalmalı. Tarayıcı kapanır/yenilenirse aynı yerel adres ve oturum koduyla işler yeniden izlenebilir; işlem sunucu süreci içinde devam eder. Yeni işlem sonucu doğrulanmadan ikinci kez başlatılmaz.

## 3. Kurtarma işlemi
1. Arşiv ve anahtar dosyalarının tam yollarını girin ("Yol olarak kopyala" kullanabilirsiniz). Arşiv adı indirme sırasında değiştirilmişse orijinal adı yazın.
2. Arşivi doğrula: GCM doğrulaması tüm arşivi tüketir. ADMF2 içindeki tarih ve sürüm bilgileri, belge sayısı, şifreli dosyanın SHA-256 özeti görünür. ADMF1/ham PGDMP eski biçiminde güvenilir tarih yoktur. Bu aşama PostgreSQL geri yüklemesi değildir.
3. Yeni kurtarma ortamı: işletim sistemi hesabınıza özel, mevcut yerel bir üst dizin seçin. Örneğin C:\Users\<kullanıcı>\Documents altında yeni, özel bir kurtarma klasörü. Yeterli boş alan ve disk şifrelemesi (kurum politikasına uygun) sağlayın. Araç NTFS ACL'lerini/sürücü şifrelemesini doğrulamaz; Windows'ta Node chmod izinleri tam ACL doğrulaması değildir. Çıktılar, çalışma dump'ı ve kurtarılan belgeler şifresizdir; ortak/erişime açık klasöre yazmayın. Fiziksel disk alanı kontrolü yaklaşık olup DB'nin sıkıştırılmış dump'tan büyümesini garanti etmez.
4. PG bin konumu mevcut makinede örneğin C:\Program Files\PostgreSQL\17\bin. Yeni PostgreSQL portu varsayılan 55433; 5432 ve 55432 kullanılmaz. Port kontrol edilir. Kullanıcı iki farklı yeni PostgreSQL parolası belirler (16–128 karakter, harf/rakam ve _ ! @ # $ % ^ & * + = . -); güvenli parola kasasında saklanır. Bunlar eski ERP hesabının parolası değildir.
5. Onay kutusunu işaretleyin, Yeni ortama geri yükle. Araç yeni UUID'li ADMASOL-Recovery-... klasörünü oluşturur. Mevcut bir PostgreSQL kümesine bağlantı seçeneği yoktur.
6. Başarılı sonuçtaki klasör, yeni fiziksel küme kimliği, tablo sayısı, migration ve belge özetini inceleyin. Klasörde recovery-report.json tam raporu bulunur. Yeni küme durdurulmuş olmalıdır. Rapor "restored" ve postgres.stopped=true olmadan başarı kabul etmeyin.

### Güvenlik akışı
- İkinci okuma sırasında arşiv tekrar doğrulanır; SHA-256 ve metadata ilk doğrulamaya uymalı. Anahtar dosyası ve arşiv değişmez, sadece okunur.
- ADMF1 / ADMF2 ve ham PGDMP; belge yol geçişi, çakışma ve Windows'a uygun olmayan adlar reddedilir. Doğrulanmış fakat kötü niyetli dump da güvenli kabul edilmez; yalnız kendi güvenilir şirket yedeğinizi seçin.
- initdb ile UTF-8, locale C, veri sayfası checksum ve scram-sha-256 kimlik doğrulamalı yeni fiziksel küme. Türkçe sıralama/karşılaştırma farklılığı ve extension uyumluluğu kabul testinde ölçülmelidir.
- Sadece 127.0.0.1, yeni port. pg_controldata kimliği ile yeni bağlantının system_identifier değeri karşılaştırılır.
- Rol admasol_recovery_admin sadece yeni küme hazırlığı için; veriler admasol_restored adlı kısıtlı (superuser/createdb/createrole/replication/bypassrls olmayan) DB sahibi rolüyle yüklenir. pg_restore tek transaction, hata halinde durur, eski sahipleri/ACL/tablespace hedeflerini uygulamaz. --clean/--create kullanılmaz. Kaynak global roller ve cluster ayarları taşınmaz.
- Parolalar çıktı raporuna, URL'ye veya komut satırına yazılmaz. initdb için geçici parola dosyası yeni özel klasörde oluşturulup kaldırılır; ani kesintide kalabileceğinden klasörü inceleyin. DB bağlantı parolaları alt süreç ortamında geçici taşınır. OS yöneticilerine veya aynı OS hesabındaki kötü niyetli yazılımlara karşı bu yöntem izolasyon garantisi vermez.
- Veritabanı ve seçili iş tabloları okunur; migration dizini bu teslimattaki 53 dosyadan üretildi. Önceki yedekte eksikler/ileride çıkan migration'lar raporlanır ama otomatik uygulanmaz. Belge ağacı ve SHA-256 listesi doğrulanır. Geri yükleme başarı sonucu tam iş verisi kabulü değildir.

## 4. Başarılı sonuçtan sonra (yetkili yönetici)
Kurtarma aracının kendisi ERP'yi aktive etmez, kaynak ERP üzerinde bağlantı ayarı değiştirmez. Yeni bilgisayarda kurulacak ERP için kontrollü devreye alma:

- recovery-report.json içindeki postgres.data, postgres.port, postgres.bin ve postgres.systemIdentifier değerlerini doğrulayın. Recovery Tool kapalı/iş bitmişken, yalnız yeni klasörü hedef alarak PG'yi başlatın. Örnek (rapordaki gerçek yolları girin):
  ```powershell
  $recovered = 'C:\...\ADMASOL-Recovery-...'
  $pg = 'C:\Program Files\PostgreSQL\17\bin'
  & "$pg\pg_controldata.exe" "$recovered\data"
  # Rapor kimliğiyle eşleştiğini ve hedefin yeni küme olduğunu kontrol edin.
  & "$pg\pg_ctl.exe" -D "$recovered\data" -l "$recovered\postgres.log" -w start
  & "$pg\psql.exe" -X -h 127.0.0.1 -p 55433 -U admasol_restored -d admasol_restored -W
  ```
  Portu rapordaki değere göre değiştirin. psql içinde SELECT current_database(),current_user(); ile hedef doğrulanır. \q ile çıkılır.
- Kaynak ERP'yi asla bu aşamada değiştirmeyin. Yeni makinede temiz ERP kurulumunun backend .env.example dosyasından yerel .env hazırlayın. DATABASE_URL yeni 127.0.0.1:<yeni port>/admasol_restored veritabanına, kullanıcı admasol_restored, yeni ERP DB parolasına işaret etmeli. Paroladaki URL özel karakterlerini percent-encode edin. DB_SSL=false yalnız bu loopback kurulum içindir. AUTH_SECRET için yeni güvenli anahtar üretin; eski oturumları tekrar kullanmayın. Önce yeni .env'nin hedefini inceleyin, sonra sadece yeni DB'de migration status alın.
- Yeni ve boş yedek dizini/ikinci hedef belirleyin, şifreleme anahtarının güvenli kopyasını yapılandırın. Eski .activation, recovery job/lock, service receipt ve eski zamanlayıcıları yeni kurulumun üzerine taşımayın. ERP_ACTIVE_RESTORE=false, ERP_MANAGED_ACTIVE_RESTORE=false, RECOVERY_ENABLED=false, RECOVERY_WORKSPACE_ENABLED=false; daha sonra ayrı kurtarma/aktif geçiş altyapısını doğrulayarak yeniden etkinleştirin. BACKUP_DOCUMENT_DIR rapordaki yeni documents dizinine bağlanır; arşivde belge yoksa eski klasöre işaret emri verilmez.
- MAIL_ENABLED=false, OUTBOX_RUNNER=off, BACKUP_ALERT_EMAIL boş; harici servisler karantinada. Kayıtlar, kullanıcı yetkileri, rapor, sipariş, stok, belge ilişkileri, Türkçe sıralama, eskiden bekleyen e-posta/outbox işlemleri ve sürüm farkları doğrulanmalıdır. İlk kullanım öncesi yeni bir güvenlik yedeği ve bağımsız ikinci kopya alın. Eski ve yeni veriler otomatik birleştirilmez.
- Sürüm farkı varsa canlıya geçmeyin; ayrı kopya üzerinde migration prosedürü, gerçek iş verisi kontrolü ve iş sahibi onayı gerekir. Bilinmeyen migration varsa uyumlu ERP sürümünü bulun.
- PG'yi yalnız yeni data diziniyle, bakım işlemi ve ERP yazıcıları kapalıyken durdurun:
  ```powershell
  & "$pg\pg_ctl.exe" -D "$recovered\data" -m fast -w stop
  ```
- Üretim, hizmet/uzak erişim, RPO/RTO, PITR ve iş sürekliliği kabulü ayrı çalışmadır. Yeni sistemin sürekli güvenli çalışması bu araçla garanti edilmez.

## 5. Hata ve kesinti
Hata/ani kapanmada hiçbir mevcut ERP DB'si değiştirilmez. Yalnız yeni hedefi inceleyin, rapor başarısız veya in_progress ise kullanmayın. Yeni kümenin çalışır kalması mümkündür; ilgili yeni data dizinini ve portu kontrol edip yetkili yönetici kapatır. .staging ve .initpw kalmış olabilir; özel dizinde inceleyin ve güvenli şekilde temizleyin. Araç otomatik tekrar deneme veya veritabanı silme yapmaz. Yeni deneme benzersiz başka bir hedef açar. Başarılı kurtarılan ortamların tutulma/silme politikası kurum tarafından yönetilir.

### Kabul testi — mevcut makinede
1. Canlı ERP'yi ilk kontrol için kapatmak zorunda değilsiniz; kaynak 5432, eski recovery 55432, ERP 3000/5173 değişmeden kalmalı. Test ayrı 55433 portunda yeni dizinde.
2. En güncel .erp arşivini ve anahtarı seçin; mevcut ERP parola bilgisi gerekmemeli.
3. Yanlış anahtarla doğrulama reddedilmeli. Doğru anahtar ve orijinal ad ile belge sayısı/tarih doğrulanmalı.
4. Yeni küme kurulsun, PostgreSQL dump gerçekten geri yüklensin, doğrulama yapılsın, durdurulsun. 92 tablo, 53 migration, 2 belge önceki 18 Aralık yedeği için örnek; güncel arşivde doğal olarak değişebilir.
5. Yeni küme kimliği eski iki kümeden farklı, müşteri/teklif sayısı beklenen, SHA-256 belgeler doğru, orijinal ERP değişmemiş, e-posta/outbox çalışmamış.
6. Ayrı temiz Windows makinede ERP kurulmadan aynı kurtarma testi yapılmalı; sonra ilgili ERP sürümü ve yeni .env ile yalnız kurtarılmış ortam işlevleri denenmeli.
7. Parola dosyası, açık dump ve geçici dosya temizliği kontrol edilmeli. Arşiv/anahtar/rapor hiçbir ortak konuma kopyalanmamalı.

Test durumu: Node birim/HTTP testleri ve gerçek ERP arşiv formatı uyum testi (sentetik pg_dump girdisi) geçti. Bu çalışma ortamında PostgreSQL ikilileri ve çalışır Chromium bulunmadığından gerçek initdb/pg_restore ve Windows tarayıcı kabulü yapılmadı. Simüle edilen PostgreSQL işlemleri gerçek geri yükleme başarısı olarak sayılmıyor.

PostgreSQL 17 referansları: https://www.postgresql.org/docs/17/app-initdb.html ve https://www.postgresql.org/docs/17/app-pgrestore.html
