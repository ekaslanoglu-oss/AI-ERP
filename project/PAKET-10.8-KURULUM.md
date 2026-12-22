# ADMASOL ERP & MES — Paket 10.8
## Belirli bir zamana geri dönüş (PITR) / teknik kurulum ve kabul planı

### 1. Bu paket nedir?

10.7.1'e ilave, yerel PostgreSQL 17 için isteğe bağlı fiziksel kurtarma altyapısıdır. Mevcut mantıksal .erp arşivleri, manuel/günlük yedekler, iki kopya, belge arşivleri, izole geri yükleme, çalışma kopyası, aktif ERP geçişi, geri dönüş ve bağımsız ADMASOL Recovery Tool korunur. Bu paket eski veritabanlarını, arşivleri, Windows görevlerini ve servisleri silmez veya kendiliğinden değiştirmez.

PITR, fiziksel küme yedeği ve WAL işlem kayıtlarının birlikte kullanılmasıdır. Örnek: 12:00 temel yedek; 13:00 müşteri oluşturuldu; 14:00 yanlışlıkla silindi. 13:30 hedefi için WAL kayıtları yeterli ve doğruysa ayrı ortamda silme öncesi duruma dönülebilir. Gerçek erişilebilir aralık, kesintisiz WAL ve başarılı PostgreSQL hedef duruşuyla belirlenir; arşivleme gözlenmesi tek başına garanti değildir.

**Önemli:** PITR bütün PostgreSQL kümesini kapsar (roller, diğer DB'ler ve sistem katalogları dahil). Aynı kümede başka müşterilerin verileri varsa yetki ve veri kapsamı ayrıca onaylanmalıdır. Fiziksel arşiv günlük .erp dosyalarından çok daha büyük olabilir. Harici teknik belgeler, e-posta, dosya sistemi ve diğer servisler WAL ile zaman içinde geri dönmez. PITR yalnızca PostgreSQL 17, yerel tek birincil küme, tek timeline ve harici tablespace bulunmayan kurulumlar için tasarlandı. PostgreSQL yükseltmesi, küme kimliği veya timeline değişirse yeni temel yedek ve yeniden kabul gerekir.

### 2. İlk aşama: dosyaları aktar, zararsız testleri yap

1. Projenin mevcut kaynak kodunun ayrı kopyasını al. ZIP'teki `project` klasörünün içeriğini mevcut `C:\Users\emrel\Desktop\project\project` içine **birleştirerek** aktar. Silip değiştirme; kendi `.env` ve node_modules dizinlerin kalsın. ZIP yalnızca değişen/yeni kaynakları taşır. Yeni migration yoktur.
2. Aşağıdaki komutları sırayla çalıştır. Komut istemindeki PS C:\...> satırını kopyalama.

```powershell
cd "$HOME\Desktop\project\project\backend"
npm.cmd test
cd ..\frontend
node --test tests/*.test.js
npm.cmd run build
cd ..\tools\admasol-recovery
node --test test/*.test.mjs
cd ..\..\backend
npm.cmd run pitr -- help
```

3. **PITR için öncelikle laboratuvarı çalıştır:**

```powershell
npm.cmd run pitr:lab -- "--pg-bin=C:\Program Files\PostgreSQL\17\bin"
```

Laboratuvar kendi benzersiz geçici klasörünü, rastgele ayrı yerel portlarını, parolasını, fiziksel arşiv anahtarını ve yeni PostgreSQL kümesini oluşturur. ERP .env dosyasını yüklemez, gerçek ERP veya 5432 üzerinde işlem yapmaz. Bir müşteri ekler, temel yedek alır, ikinci müşteriyi ekler, hedef zamanı kaydeder, sonra ikinci müşteriyi siler. İkinci depodan hedef zamana kurtarıp iki müşteri bulunduğunu ve asıl laboratuvar veritabanında bir müşteri kaldığını kontrol eder. Ardından asıl laboratuvar PostgreSQL'ini durdurur ve birinci depo yokken ikinci depodan yeniden kurtarmayı kontrol eder. Yalnız tam başarıda kendi geçici verilerini temizler. Başarısızlıkta kendi tanı klasörünü korur. Çıktıdaki PASS satırları gelmeden gerçek ERP'de PITR kurulumuna geçmeyin.

Bu kabulde yeni fiziksel yedek, pg_verifybackup, arşivleme, WAL yürütme ve iki bağımsız kurtarma gerçek PostgreSQL'de sınanır. Bu dosyaların hazırlandığı ortamda PostgreSQL kurulu değildi; laboratuvarın kendi Windows sisteminizde çalıştırılması zorunludur. 

ERP'yi mevcut yönteminizle başlatın; Yedekleme yönetimi içinde PITR kartı varsayılan olarak “Henüz etkin değil” olmalıdır. Paket aktarımı tek başına PITR'yi devreye almaz. **İlk aşamada burada durun; canlı yapılandırma değişikliği yapmayın.**

### 3. IT hazırlığı (laboratuvar PASS olduktan sonra)

- `npm.cmd run pitr -- inspect` salt okunur inceleme yapar. Kaynak küme ID, port, PostgreSQL major, WAL segment boyutu ve archive_mode değerlerini not alın. Kaynak `dataDirectory` görülmüyorsa yetkili PostgreSQL hesabıyla inceleyin: `SHOW data_directory;` ve `SELECT system_identifier::text FROM pg_catalog.pg_control_system();`.
- Mevcut 10.7.1 mantıksal güvenlik yedeğini alıp iki kopyayı ve gerçek geri yükleme provasını doğrulayın. Önce güvenli bağımsız kopya olduğundan emin olun.
- Kaynak disk ve WAL büyümesi, temel yedek depolaması ve kurtarma için yeterli alanı ayrı ayrı hesaplayın. Birinci ve ikinci depolar gerçekten farklı hata alanlarında olmalı; aynı fiziksel diskin iki klasörü felaket koruması değildir. NTFS (atomik hardlink destekli) veya test edilmiş eşdeğer dosya sistemi gerekir. Adreslerde ASCII harf/rakam, boşluk, nokta, tire, alt çizgi ve normal yol ayracı desteklenir. JSON ve Windows komut sarmalayıcı dizini boşluksuz olmalı. Junction/symlink kullanmayın.
- Örnek özel klasörler: C:\ADMASOL-PITR-Config, D:\ADMASOL-PITR, E:\ADMASOL-PITR-Mirror, C:\ADMASOL-PITR-Scratch (E: yalnız örnek, gerçekten var olan bağımsız güvenli depo kullanılmalı). Fiziksel anahtar: C:\ADMASOL-Keys\pitr.key. .erp anahtarından farklıdır.
- PostgreSQL Windows hizmeti arşiv komutunu kendi hesabıyla çalıştırır. Bu hesaba Node, proje hook kodu, özel JSON ve yeni fiziksel anahtar okuma hakkı; iki fiziksel depoya yazma/okuma/silme-geçici hakları verilir. Kurtarma operatörü fiziksel depoları okuyabilir, özel scratch alanına yazabilir. ERP HTTP hizmeti yalnız statü okuması için (ve gerekiyorsa PostgreSQL ayar okuması için) yetki alır. Hizmet hesaplarını yönetici yapmayın; kullanıcı profilinde bulunan proje yolunu gerçekten okuyabildiklerini doğrulayın. Anahtar ve özel kurtarma çıktıları normal kullanıcı, web ve senkronize klasörlerden ayrı ACL altında tutulmalı. Şifreli fiziksel arşivin açılmış kopyası diskte şifresizdir; BitLocker veya eşdeğer korumalı disk kullanın. Diskte düz veriyi silmek fiziksel güvenli silme garantisi değildir.
- Özel PostgreSQL operatör rolü için IT, doğru kaynak kümedeki postgres DB'sine bağlanır. Örnek rol (parolayı psql'nin `\password` komutuyla ayrı verin; sohbet/komut satırı/log içine yazmayın):
```sql
CREATE ROLE admasol_pitr LOGIN REPLICATION NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT;
GRANT pg_read_all_settings, pg_read_all_stats TO admasol_pitr;
GRANT EXECUTE ON FUNCTION pg_catalog.pg_control_system() TO admasol_pitr;
GRANT EXECUTE ON FUNCTION pg_catalog.pg_control_checkpoint() TO admasol_pitr;
GRANT EXECUTE ON FUNCTION pg_catalog.pg_create_restore_point(text) TO admasol_pitr;
GRANT EXECUTE ON FUNCTION pg_catalog.pg_switch_wal() TO admasol_pitr;
```
  Yetkili IT rolü ve kaynak pg_hba.conf içindeki 127.0.0.1/32 SCRAM normal/replication girişlerini doğrular. Varsayılan izinler ve CONNECT kısıtları kurulum bazında kontrol edilir. SUPERUSER hesabını zamanlayıcıya vermeyin. Fiziksel REPLICATION yetkisi bütün kümenin verisini okumaya imkân verdiğinden yüksek hassasiyetli kabul edilir. UI mevcut ERP rolüyle `pg_control_system()` okuyabilmeli; archive_command bilgisi okunamıyorsa UI doğrulanamadı uyarısı gösterir. Sırf yeşil durum için geniş rol vermeyin.
- Anahtarı ilk defa yalnızca IT oluşturur (özel klasör izinleri önceden ayarlanmış olmalı):
```powershell
node -e "require('node:fs').writeFileSync('C:/ADMASOL-Keys/pitr.key',require('node:crypto').randomBytes(32).toString('hex'),{flag:'wx',mode:0o600})"
```
  Anahtar varsa bu komut hata verir; eski anahtarın üzerine yazmayın. Güvenli ayrı anahtar kopyası alın. Windows'ta fs mode tek başına ACL ayarlamaz.
- `backend/pitr/config.example.json` dosyasını özel dizine `C:\ADMASOL-PITR-Config\pitr.json` adıyla kopyalayın; gerçek sourceDataDir, port, cluster ID, WAL segment boyutu, depolar, scratch ve pgBin'i girin. Kilit alanları ayrı ve mevcut olmalı. `clusterScopeAccepted: true` yalnız fiziksel küme kapsamı kabul edildikten sonra seçilir. JSON bağlantı parolası içermez.
- Operatör bağlantı URL'si `PITR_OPERATOR_URL=postgresql://admasol_pitr:URL_ENCODED_PASSWORD@127.0.0.1:5432/postgres?sslmode=disable` örnek biçiminde, ACL korumalı ayrı bir `operator.env` dosyasında saklanır. Gerçek parolayı URL-encode edin. Bu dosyayı ERP .env'sine birleştirmeyin, göndermeyin. Geri yükleme hesabı/parolası gerekiyorsa ayrı geçici ortamdan `PITR_RESTORE_USER`, `PITR_RESTORE_PASSWORD` olarak verilir; bunlar yedek anındaki ERP veritabanı rolünün kimlik bilgileridir, PostgreSQL'in yeni süper kullanıcı parolası değil. Snapshot'taki rolün gerekli sayım ve pg_control_system erişimi olmalı. 

### 4. Canlı kaynakta kontrollü etkinleştirme (IT, bakım penceresi)

İlk olarak mevcut backend .env ayarlarını koruyarak yalnız `PITR_CONFIG_FILE=C:/ADMASOL-PITR-Config/pitr.json` ekle. `PITR_ENABLED=false` kalsın. Bu komutlar klasörleri hazırlar, SQL planını yazdırır, PostgreSQL ayarlarını kendileri değiştirmez:

```powershell
cd "$HOME\Desktop\project\project\backend"
$cfg = "C:/ADMASOL-PITR-Config/pitr.json"
$op = "C:/ADMASOL-PITR-Config/operator.env"
npm.cmd run pitr -- init "--config=$cfg" "--operator-env=$op" --confirm=KUME_KAPSAMI_ONAY
npm.cmd run pitr -- plan "--config=$cfg" "--operator-env=$op"
```

`init`: ayrı fiziksel arşiv alt dizinleri, kaynak kimliği ve Windows cmd hook doğrulaması. `plan`: mevcut arşiv komutu başka amaçla kullanılıyorsa durur. Üretilen SQL'i yetkili PostgreSQL yöneticisi, mevcut WAL yapılandırmasını ve servis ayarlarını kayda aldıktan sonra inceleyip uygular. archive_mode değişliği restart gerektirebilir. PostgreSQL hizmetini ancak bakım ve kullanıcıların çıkışları koordine edildikten sonra kendi normal yönetim yönteminizle yeniden başlatın. Yazıcıları koruyun. Önceki postgresql.conf ve postgresql.auto.conf ayarları güvenli saklanmalı. Kopyalanan cmd sarmalayıcı değiştirilirse PITR doğrulaması durur; kendiliğinden üstüne yazılmaz. ERP ve mevcut Windows yedek görevi değiştirilmez.

Arşiv komutu her WAL segmentini AES-256-GCM ile şifreler, iki depoya immutable olarak yayımlar, ikisini açıp bütünlüğünü doğruladıktan sonra PostgreSQL'e başarı bildirir. İkinci depo erişilemezse WAL yeniden denenir, silinmez. Bu fail-closed tercihi güvenlidir fakat uzun kesintide kaynak pg_wal diski dolabilir. Disk uyarıları, gecikme ve arşiv hataları IT tarafından izlenmelidir. WAL dosyalarını elle silmeyin, archive_command'i başarılı görünüm verecek sahte komutla değiştirmeyin.

İlk arşiv onayı ve kaynak kimliği kontrolünü tamamladıktan sonra backend .env içinde `PITR_ENABLED=true` yapın. ERP'yi normal yönetim yöntemiyle yeniden başlatın. Ardından:

```powershell
npm.cmd run pitr -- base "--config=$cfg" "--operator-env=$op" --confirm=PITR_KAYNAK_ONAY
npm.cmd run pitr -- mark "--config=$cfg" "--operator-env=$op" --confirm=PITR_KAYNAK_ONAY
npm.cmd run pitr -- verify "--config=$cfg"
npm.cmd run pitr -- status "--config=$cfg"
```

İlk temel yedek büyük olabilir ve şifreleme/manifest kontrolü zaman alabilir. Komutları birden fazla kez eş zamanlı başlatmayın. Mark, bir WAL restore point oluşturur ve segment geçişini ister; iki depodaki son segmenti doğrular. Verify tüm belirtilen temel yedeği ve gereken WAL segmentlerini her iki depoda doğrular. Son meta ve kanıt dosyaları da şifrelidir. Arşiv adlarına dokunmayın. Status aralığı gösterir, geri yükleme başarısını tahmin etmez. Eski doğrulama kanıtı eski aralığa aittir.

### 5. İlk gerçek hedef saati provası

Yedek bittikten sonra test için onaylı bir kayıt oluşturup zamanı not alın, daha sonra ayrı bir transaction ile geri çekin/pasife alın; canlı iş verilerini silmeyin. Mümkünse müşterinin kabul test kümesinde çalışın. Test hedefi temel yedek bitişinden sonra, marker saatinden önce olmalı; hedefin ardından bir işlem commit edilmesi, PostgreSQL'in zaman hedefini saptaması için önemlidir. İstanbul saati karttaki yardımcı tarafından UTC'ye çevrilir. Gerçek saat senkronizasyonu kontrol edilmelidir.

Komut için kartın verdiği base ve mark ID'leri kullanılır (örnek sözdizimi):
```powershell
$env:PITR_RESTORE_USER = "YEDEK_ANINDAKI_ERP_DB_ROLU"
$pw = Read-Host "Yedek anindaki ERP DB parolasi" -AsSecureString
$env:PITR_RESTORE_PASSWORD = [System.Net.NetworkCredential]::new("",$pw).Password
try {
    npm.cmd run pitr -- drill "--config=$cfg" --base=GERCEK_BASE_ID --mark=GERCEK_MARK_ID --target=GERCEK_UTC_ISO_TARIHI --port=55434 --confirm=AYRI_ORTAM_ONAY
} finally {
    Remove-Item Env:PITR_RESTORE_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:PITR_RESTORE_USER -ErrorAction SilentlyContinue
    Remove-Variable pw -ErrorAction SilentlyContinue
}
```

Kurtarma yalnız yeni benzersiz scratch klasörüne açılır. Kaynaktaki postgresql.conf ve auto.conf çalıştırılmaz; localhost bağlaması, archive_mode off, eklenti preload kapalı, read-only, recovery_target_time ve recovery_target_action=pause uygulanır. Yeni port ve küme/dizin kimliği denetlenir. Gerçek hedef duruşu raporlanmadan ve iş tabloları okunmadan başarılı sayılamaz. PostgreSQL durdurulduğu doğrulanınca rapor `restored/complete` olarak yazılır. Canlı ERP'ye veya e-posta altyapısına geçiş yapılmaz. Sadece müşteri, teklif, migration ve tablo sayımı ilk teknik kontroldür; tam iş kabulü daha kapsamlıdır. Şifreli fiziksel kümeden çıkarılan veri diskte şifresizdir; scratch erişimini sınırlandırın.

### 6. Otomatik çalışma (isteğe bağlı)

IT başarılı manuel tick ve prova sonrasında, yalnız PITR içindir. Mevcut ADMASOL-PostgreSQL-Backup görevini değiştirmez. ERP'nin Windows hizmeti veya otomatik açılışı zorunlu değildir.
```powershell
npm.cmd run pitr -- tick "--config=$cfg" "--operator-env=$op"
# Yönetici PowerShell, ancak IT kurulum scriptini okuyup onayladıktan sonra:
Unblock-File -LiteralPath .\scripts\pitr-schedule.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\pitr-schedule.ps1 -Action Install -ConfigFile $cfg -OperatorEnvFile $op
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\pitr-schedule.ps1 -Action RunNow
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\pitr-schedule.ps1 -Action Status
```
Zamanlayıcı yaklaşık 15 dakikada bir kontrol; aynı aktif nesil için en çok 24 saatte bir yeni temel yedek hedefler (ilk çalışmada ve nesil değişiminde de yeni temel yedek gerekir). Uzun süren yedek, PC kapanması ve hatalar süreyi etkiler. archive_timeout planı 300s'dir; bu tek başına beş dakika RPO garantisi değildir. Kontrollü arşivleme için PostgreSQL çalışıyor olmalı. Bu aşamada fiziksel temel yedek ve WAL için otomatik retention yoktur. Bir WAL silmek birçok kurtarmayı bozabilir; kapasiteyi takip edin, saklama stratejisini ayrı test edin.

### 7. ERP'nin kaybolduğu felaket senaryosu

Yeni, uyumlu PostgreSQL 17 ve Node kurulumu, PITR kodu + bağımsız recovery aracının postgres.mjs bağımlılığı, yeni scratch dizini, fiziksel anahtar, kaynak kimliği, şifreli temel yedek+WAL+işaret meta dosyalarıyla ikinci depo gerekir. Özel config JSON'da yeni makinenin yollarını düzeltin; kaynak kimliği/segment boyutu değişmemeli. PITR CLI'nin `offline-prepare` ve `restore` komutu ERP .env'sini yüklemez, kaynak ERP veya birinci depoya bağlanmaz. Bunları yalnız yeni kurtarma makinesinde çalıştırın. Örnek:

```powershell
npm.cmd run pitr -- offline-prepare "--config=$cfg" --side=mirror --confirm=AYRI_ORTAM_ONAY
# Geri yükleme rol/parolası bölüm 5'teki gibi geçici ortamda.
npm.cmd run pitr -- restore "--config=$cfg" --side=mirror --base=GERCEK_BASE_ID --mark=GERCEK_MARK_ID --target=GERCEK_UTC_ISO_TARIHI --port=55434 --confirm=AYRI_ORTAM_ONAY
```

Orijinal portları kullanmayın. İkinci depodan tek başına çalışmada iki depo karşılaştırma kanıtı oluşturulmaz. Fiziksel kurtarma raporu ve iş kayıtları ayrı incelenmelidir. 10.7.1 GUI Recovery Tool .erp arşivlerini okumaya devam eder; doğrudan fiziksel WAL arşivine GUI eklenmedi, PITR offline CLI ayrı araçtır.

### 8. Hedef zamana ait verileri ERP'de kullanmak (ayrı onay)

Bu sürüm fiziksel kümeyi doğrudan promote etmez veya live bağlantıyı değiştirmez. IT isterse drill/restore komutuna aşağıdaki seçenekleri ekleyerek duraklatılmış PostgreSQL'den yeni .erp kurtarma adayı üretir:

- `--logical-key=C:/ADMASOL-Keys/database.key` (mevcut .erp anahtarı)
- `--document-dir=E:/ADMASOL-Historical-Documents/ONAYLI-KLASOR` (orijinal yedekte belge yapılandırıldıysa zorunlu; geçmiş belge kopyası doğrulanmış, ayrı ve sabit olmalı; canlı belge klasörü kabul edilmez)
- `--document-confirm=PITR_ADAY_BELGE_SORUMLULUGU_ONAY`

Bu seçenekler otomatik belge tarih doğrulaması yerine IT'nin açık beyanını gerektirir. Yedek anında dış belge yapılandırılmadıysa belge dizini gönderilmez; aksi halde zaman uyumlu bağımsız belge kaynağı yoksa aday üretmeyin. Aday .erp dosyası doğrudan aktif arşiv deposuna yazılmaz, özel kurtarma klasöründe `candidate` altında yalnız durdurma doğrulandıktan sonra yayımlanır. `recovery-report.json` içinde sonucu inceleyin. Dosya adını değiştirmeden mevcut ERP ekranından Bilgisayarımdaki .erp dosyası olarak yükleyin (var olan yükleme boyutu sınırı geçerlidir; büyük arşivlerde IT onaylı sunucu deposu usulü gerekir). Meta hedef tarihini ve belge beyanını gösterir. 10.4–10.7.1 mevcut izole geri yükleme, migration uyumu, iş doğrulaması, güvenlik yedeği, aktif geçiş ve önceki ERP'ye dönüş süreci aynıdır. Test kayıtları otomatik birleşmez; e-posta karantinasını koruyun.

### 9. Hata / güvenlik

- PITR_NOT_ENABLED: kapalı kurulum; otomatik etkinleştirmeyin.
- PITR_SOURCE_MISMATCH: kaynak küme/dizin/port/sürüm uyuşmuyor; işlem durur.
- PITR_EXISTING_ARCHIVER_REVIEW: başka archive_command var, üzerine yazmayın.
- PITR_ARCHIVE_NOT_ACKNOWLEDGED veya PITR_ARCHIVE_DISK_LOW: erişim, ACL, disk, PostgreSQL arşiv logları; WAL silmeyin.
- PITR_CHAIN_MISMATCH / PITR_WAL_RANGE / PITR_WAL_NOT_FOUND: seçilen temel yedek ve işaret arasında gerekli zincir kanıtlanamadı.
- PITR_TARGET_NOT_REACHED / PITR_TARGET_NOT_PROVEN: PostgreSQL hedefe gerçekten ulaşmadı; başarısız provadır, aktif geçiş yapmayın.
- PITR_BUSY: başka işlem veya kalmış kilit. Çalışan süreç varken silmeyin. IT tarafından gerçek sürecin sonlandığı kanıtlanırsa CLI `reap --scope=primary` veya `--scope=scratch --confirm=PITR_KILIT_KONTROL` (özel config ile) kilidi arşivler; belirsiz PID'de durur.
- PITR_STOP_NOT_VERIFIED: kurtarma PostgreSQL'i durduğuna emin olunamadı. Klasörü koruyun ve yalnız o özel data dir/kimlik/port ile IT kontrolü yapın. Başka porttan rastgele süreç öldürmeyin.
- Kayıt, parola veya anahtar dosyalarını destek sohbetinde paylaşmayın. ACL ile korunan özel tanı raporlarını IT inceleyebilir. Hata durumunda kaynak arşivlemeyi kontrolsüz kapatmayın. Geri alma gerekiyorsa önce mevcut WAL ve zincir korunur; yetkili bakım penceresinde kaydedilmiş önceki PostgreSQL ayarları geri yüklenir. Mantıksal .erp yedekleri ayrıca devam eder.

### 10. Kabul sınırı ve sıradaki işler

Bu paket kaynak kodu ve birim testleri düzeyinde hazırdır. Gerçek Windows build, laboratuvar, kaynak kurulum, zamanlayıcı çalışması ve tarih-saat kurtarma + aday .erp + ERP aktif geçiş/geri dönüş kabulü bu müşterinin ortamında ayrıca doğrulanmalıdır. Paket 10.8'in üretim kabulü bu sonuçlara bağlıdır. Fiziksel arşiv silme politikası, uzun süreli izleme/bildirim, ayrıntılı belge sürüm geçmişi, başka hata alanında depolama ve tam felaket tatbikatı ayrı sonraki iş kalemleridir. Sıfır veri kaybı, her saniye için geri dönüş veya otomatik dış hizmet kurtarması iddiası yoktur.

PostgreSQL 17 resmi teknik kaynaklar:
- https://www.postgresql.org/docs/17/continuous-archiving.html
- https://www.postgresql.org/docs/17/app-pgbasebackup.html
- https://www.postgresql.org/docs/17/app-pgverifybackup.html
- https://www.postgresql.org/docs/17/runtime-config-wal.html
- https://www.postgresql.org/docs/17/runtime-config-recovery.html
