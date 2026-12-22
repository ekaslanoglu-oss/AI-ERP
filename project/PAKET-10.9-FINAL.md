# ADMASOL ERP & MES — Paket 10.9 + 10.9.1 Final
**Yedekleme, veri kurtarma ve iş sürekliliği | Mevcut 10.8 kurulumu üzerine | 21.12.2026**

Bu paket önceki geliştirmeleri silmez veya yeniden kurmaz. 10–10.7.1 mantıksal yedekleme, ayrı kurtarma, kontrollü canlı geçiş, geri alma ve bağımsız Recovery Tool; 10.8 PITR; 10.9 güvenli saklama, üçüncü kopya ve gözlemlenmiş belge geçmişi; 10.9.1 kurulum/denetim ve dış teslim mutabakatı birlikte kullanılabilir. **Kod teslimi ile müşterinin fiziksel altyapı kabulü farklıdır.** Harici depo veya gerçek e-posta hesabı varsayılmaz. Bu sürüm yeni migration gerektirmez; mevcut 53 migration korunur.

## 1. Mevcut çalışan bilgisayarda ilk kurulum (Emre'nin mevcut test ortamı)

### A. Mevcut durumu koru
1. Kullanıcıların işini kaydettir; aktif geçiş, ayrı kurtarma, PITR drill veya yedek işlemi sürüyorsa bitmesini bekle. Yedekleme ve PITR zamanlayıcılarını listele. Çalışan görevi zorla durdurma.
2. Normal PowerShell'de:
```powershell
cd "$HOME\Desktop\project\project\backend"
npm.cmd run restore:active -- status
npm.cmd run pitr -- status "--config=C:/ADMASOL-PITR-Config/pitr.json"
node .\scripts\backup.js create
```
Son komutun verdiği gerçek `release-...erp` adını kullan:
```powershell
node .\scripts\backup.js verify "BURAYA_GERCEK_RELEASE_ADI.erp"
```
   Bir hata varsa üzerine kurma. Mevcut doğrulanmış yedeği, iki anahtarı, PostgreSQL ayar dosyalarını, mevcut kaynak kodu, .env, aktif durum dosyalarını ve PITR yapılandırmasını müşteri tarafından yetkilendirilmiş özel konuma kopyala. Anahtarları şifreli arşivlerle aynı yerde tek kopya saklama. Sırları e-posta/sohbet/ZIP ile gönderme.
3. Bilinen zamanlayıcıların durumunu kaydet. `Ready` durumdayken bakım süresince gereken ADMASOL-PostgreSQL-Backup ve ADMASOL-PITR-Check görevlerini geçici devre dışı bırak; kurulumdan sonra **önceki durumlarına** getir. Çalışan görev varsa bekle. ERP'yi kendi terminalinden Ctrl+C ile düzenli kapat. PostgreSQL hizmetlerini kaldırma, yeniden başlatma veya data klasörünü taşıma. WAL hook çalışmaya devam ettiği için dosyaları değiştirme sırasında bir arşivleme çağrısı başarısız olabilir; sonrasında arşivin tekrar ilerlediğini doğrula. Canlı müşteri bakım penceresi olmadan yapma.

### B. Dosyaları aktar
- **Değişen dosyalar ZIP'i** kökteki `backend`, `frontend` yollarını mevcut `project` köküne birleştirecek biçimde çıkar. Yalnız eşleşen dosyaları değiştir. Tüm backend veya frontend klasörünü silip yerine koyma.
- Gerçek `backend/.env`, `frontend/.env`, veritabanı, .erp arşivleri, PITR dizinleri, anahtarlar ve aktif işaretçi bu pakette yok; mevcut olanlar korunur. `.env.example` yalnız örnektir. Dosyaları değiştirmeden önce kendi kopyanın ZIP'ini güvenli sakla.
- Tam kaynak ZIP'i yalnız temiz kurulum/referans için. Var olan veriyi ona kopyalayıp rastgele başlatma.
- Bağımlılık sürümleri değişmedi; mevcut Windows node_modules ile devam edebilirsin. Yeni temiz kurulumda package-lock üzerinden npm ci kullan.
- Migration çalıştırmaya gerek yok. Mevcut migration durumunu ayrıca kontrol edebilirsin.

### C. Önce test
```powershell
cd "$HOME\Desktop\project\project\backend"
npm.cmd test
npm.cmd run check
npm.cmd run models:check
cd ..\frontend
node --test tests/*.test.js
npm.cmd run build
cd ..\tools\admasol-recovery
node --test test/*.test.mjs
```
Testler yeşil değilse veya build hata verirse devam etme. 500 kB Vite uyarısı tek başına build hatası değildir. Çalışan mevcut Recovery Tool 10.7.1 değiştirilmedi.

### D. Çalıştır ve kontrol et
```powershell
cd "$HOME\Desktop\project\project\backend"
npm.cmd start
```
Terminal açık kalsın. Bu yerel test kurulumunda otomatik Windows hizmeti zorunlu değildir. Ayrı PowerShell:
```powershell
cd "$HOME\Desktop\project\project\backend"
npm.cmd run backup:check
npm.cmd run restore:active -- status
npm.cmd run pitr -- status "--config=C:/ADMASOL-PITR-Config/pitr.json"
```
`backup:check` yalnız durum okur; hiçbir yedek oluşturmaz, hiçbir veri silmez, dış servise mail göndermez. Çıkış 2 = ilave inceleme gereken kontrol; örneğin henüz üçüncü hedef yok veya karantina sürüyor. Bu normal olabilir. `observed` bile tam müşteri kabulü değildir. Önceden etkin görevleri yeniden etkinleştir, ayrı ayrı son çalıştırma sonucunu kontrol et.

## 2. Üçüncü güvenli kopya: uzak depo (isteğe bağlı ama satışa hazır kurulumda önerilen)

**Müşteri için anlamı:** Sunucu diski veya ikinci kopya kaybedildiğinde şifreli arşivlerin başka bir konumda daha bulunması. ADMASOL 10.9, Windows hizmet/görev hesabının erişebildiği ayrı dosya sistemi hedefini destekler. Kendi başına bulut hesabı oluşturmaz veya internete veri göndermez. Müşterinin IT'si bağımsız disk, güvenli ağ depolama veya uygun bağlı uzak depoyu hazırlar; bu hedefin gerçekten ayrı fiziksel arıza alanında olduğu ayrıca doğrulanır. Ağ hedefi, dosya sistemi ve kimlik doğrulama yetenekleri önceden sınanmalıdır: atomik dosya yayınını desteklemeyen hedef reddedilebilir. Aynı bilgisayardaki iki sürücü harfi iki ayrı fiziksel disk demek değildir.

Örnek (yalnız gerçekten onaylı ve mevcut hedefse):
```dotenv
BACKUP_OFFSITE_DIR=E:/ADMASOL-ERP-Offsite
BACKUP_MIN_FREE_MB=256
BACKUP_WARN_FREE_MB=2048
BACKUP_AUTO_PRUNE=false
```
Mevcut backend .env dosyasına sadece eksik satırları ekle; aynı anahtarı iki kez yazma. BACKUP_DIR, BACKUP_MIRROR_DIR, BACKUP_KEY_FILE ve BACKUP_DOCUMENT_DIR değişmez. Üçüncü hedef ilk iki hedeften, canlı belge dizininden, programdan, kurtarma ve anahtardan ayrıdır. Gerçek izinleri yalnız ilgili hesaplara ver. Örnek E sürücün yoksa bu satırı ekleme; boş bırak. Değişiklik sonrası ERP'yi düzenli yeniden başlat.

Mevcut tüm arşivleri üçüncü hedefe hazırlamak (bu işlem kopya oluşturur, mevcut bozuk dosyayı otomatik ezmez):
```powershell
node .\scripts\backup.js reconcile
node .\scripts\backup.js create
npm.cmd run backup:check
```
ERP > Veri güvenliği: yerel, ikinci ve uzak kopya durumu, kapasite, dosya varlığı. **Kopya var görünmesi şifre doğrulaması değildir.** Oluşturma/uzlaştırma her kopyayı doğrular. Hata varsa mevcut sağlam kopyaları koru. Üçüncü hedef kapalıysa yerel arşiv oluşturulabilir ama üçlü kopya başarısı gösterilmez. Geri yüklemeyi bağımsız araçla üçüncü hedefteki gerçek arşivi ve ayrı anahtarı kullanarak ayrıca sınamalısın.

## 3. Mantıksal arşiv saklama ve disk koruması

- Günlük 30 gün, haftalık 84 gün, aylık bir yıl. Manuel ve sürüm güvenlik yedekleri otomatik süre kuralından muaf.
- Varsayılan olarak silme kapalı. `node .\scripts\backup.js retention-preview` yalnız uygun eski dosyaları listeler.
- `BACKUP_AUTO_PRUNE=true` kararından önce ayrı ikinci ve üçüncü konum, bugünün aynı aktif nesildeki yedeği, kopya doğrulamaları ve depolama kapasitesi sınanmalıdır. Temizlik yalnız yerel eski planlı .erp dosyasını kaldırır; iki doğrulanmış kopya korunur. Diğer konumlarda otomatik silme yok. Eksik veya bozuk bir kopyada işlemi başlatmaz.
- Uyarı/kritik boş alan sınırları yapılandırılabilir. Depolama ölçümleri gözlemdir; büyük bir işi alacak boş alanı mutlak garanti etmez. İş yüküne uygun kapasite, izleme ve hariçten uyarı gerekir. Boş alan kritikse yeni büyük yedek işlemleri reddedilebilir. **PostgreSQL data/pg_wal veya PITR dosyalarını elle silme.**

## 4. PITR üçüncü kopya, geçmiş belge sürümleri ve soğuk arşiv

Mevcut 10.8 PITR kaynak küme kimliği, portu, pgBin, iki ana depo ve anahtar korunur. C:/ADMASOL-PITR-Config/pitr.json dosyasını önce özel konuma yedekle. Dosyayı mevcut alanlarını silmeden düzenle. Bu ek alanlar yeni:
```json
{
  "offsiteDir": "",
  "retentionDays": 30,
  "autoRetention": false,
  "warnFreeMB": 2048,
  "minFreeMB": 256,
  "documentSnapshots": true
}
```
Yukarıdaki tam pitr.json değildir; var olan JSON nesnesine alanları ekle. JSON'da son virgül kullanma. offsiteDir için yalnız müşteri tarafından onaylı, mevcut, diğer yedek ve canlı dizinlerden tamamen farklı bir hedef (örnek E:/ADMASOL-PITR-Cold) seç. Yol yoksa boş bırak. Bu farklı arşiv formatı nedeniyle .erp üçüncü hedefle aynı kök olamaz. PITR anahtarı 64 hex karakterli 32 baytlık ayrı anahtardır; gerçek değerini ekrana yazdırma. Anahtar kurtarma planı ve güvenli ayrı kopyası olmalı.

```powershell
cd "$HOME\Desktop\project\project\backend"
$cfg = "C:/ADMASOL-PITR-Config/pitr.json"
$op = "C:/ADMASOL-PITR-Operator/operator.env"
$env:PITR_ENABLED = "true"
npm.cmd run pitr -- capacity "--config=$cfg"
npm.cmd run pitr -- status "--config=$cfg"
npm.cmd run pitr -- protect "--config=$cfg" "--operator-env=$op"
```
Eğer PITR_ENABLED zaten .env'de tanımlıysa aynı değer yeterlidir. Gerçek kaynak güvenceleri aynı kalır. protect, yapılandırılmışsa güncel temel yedek + ilgili WAL zincirini üçüncü hedefe doğrulayarak taşır/kopyalar, belge sürümünü alır, kapasiteyi gözlemler ve ancak açıkça etkinse saklamayı değerlendirir. Öncelikli/mirror deposu, zaman aralığı veya hedef kimliği geçersizse hata verir; sahte başarı göstermez. Üçüncü hedef periyodik olarak doğrulanan zaman aralığına kadar kapsar; uzak hedefe her WAL'ın anlık ulaştığını garanti etmez.

Manuel üçüncü zincir kopyası:
```powershell
npm.cmd run pitr -- offsite "--config=$cfg" --confirm=PITR_UZAK_KOPYA_ONAY
```
Varsayılan seçim son eşleşen temel yedek ve restore mark. `--base=...` ve `--mark=...` ile tam kimlikleri seçebilirsin. Üçüncü kopyada kimliği doğrulanmış tam zincir ve metadata olmalıdır.

### Dikkat: fiziksel arşiv temizleme
```powershell
npm.cmd run pitr -- retention-preview "--config=$cfg" "--operator-env=$op"
```
Sadece önizleme. `autoRetention` ilk kurulumda false kalmalı. Silme ancak şu şartlarda:
- Üçüncü depo mevcut ve şifre doğrulaması başarılı.
- En yeni iki temel yedek korunuyor, eksik zincirler korunuyor, süre dolmamış zincirler korunuyor.
- Korunan en yeni iki tam zincir yeniden doğrulanıyor, güncel ERP neslinden son 7 günde başarılı gerçek kurtarma provası var.
- Bütün silinecek dosyalar önce soğuk hedefe ayrı depolanıp üç hedefte karşılaştırılıyor.
- WAL sadece en eski korunan temelin başlangıcından önceyse yerel PITR depolarından temizlenebilir; PostgreSQL'in gerçek data/pg_wal dizinine dokunulmaz.
- Süreç durum kaydında intent tamamlanmamışsa yeniden silme başlatılmaz; IT kayıtları ve soğuk yedekleri inceler. Intent dosyasını elle silerek atlatma. Soğuk depoda otomatik silme yok, eski zincirler orada korunur. O depo alıkoyma/çoğaltma politikası müşteri sorumluluğundadır; eski zincirin yerel iki kopyası silindikten sonra geriye en az soğuk kopya kalır, bağımsız ikinci soğuk kopya/immutable depolama müşteri tarafından sağlanmalıdır.

Hazır plan ve gerçekten doğrulanmış müşteri ortamı varsa açık onayla:
```powershell
npm.cmd run pitr -- retention-apply "--config=$cfg" "--operator-env=$op" "--plan=ONIZLEMEDEN_GELEN_TAM_PLAN_KIMLIGI" --confirm=PITR_SAKLAMA_ONAY
```
Plan değiştiyse reddedilir. Normalde önce yalnız önizleme kullan ve ikinci depodan gerçek kurtarma testini yap. Otomatik mod ayrı IT kararıdır.

## 5. Teknik belge geçmişi

PITR veritabanı işlemlerini hedef zamana geri oynatır. Harici teknik resim/PDF/ölçüm dosyaları PostgreSQL WAL içinde değildir. **10.9, belli aralıklarla gözlenen gerçek dosya sürümlerini ayrı şifreli arşivde saklar; her saniyeye belge dönüşü sağlamaz.** Her gözlemin başlangıç-bitiş zamanı, dosya içerik manifesti, SHA-256 ve veritabanı nesli saklanır. Değişiklik sırasında tarama tutarsızsa sürüm kabul edilmez. Aynı içerik tekrar arşivlenmez. Opsiyonel soğuk hedef ve saklama süresiyle eski gözlemler korunur; en yeni iki yerel belge sürümü tutulur.

Manuel:
```powershell
npm.cmd run pitr -- documents-capture "--config=$cfg" "--operator-env=$op" --confirm=PITR_BELGE_KOPYA_ONAY
npm.cmd run pitr -- documents-list "--config=$cfg"
```
Yalnız özel, mevcut, boşluk ve izinleri doğrulanmış farklı üst dizine çıkar (IT oluşturur):
```powershell
npm.cmd run pitr -- documents-extract "--config=$cfg" "--id=LISTEDEN_GELEN_D_KIMLIGI" "--destination=C:/ADMASOL-Historical-Documents" --confirm=PITR_BELGE_AYRI_ORTAM_ONAY
```
Çıktıdaki **yeni historical-documents-.../documents** klasörü ile report saklanır. Mevcut canlı belge dizinine kopyalamaz. Bu üst klasör başka bir korumalı yapılandırma veya anahtar dizinini kapsıyorsa uygulama reddeder; ayrı yeni özel üst dizin seç.

Eski mantıksal arşivden yalnız dosyaları çıkarmak:
```powershell
node .\scripts\backup.js documents-extract "GERCEK_ARSIV_ADI.erp"
```
Veritabanına yazmaz; özel RESTORE_DOCUMENT_DIR altında yeni klasör + belge raporu oluşturur. PITR adayına girdi olacaksa IT, doğrulanmış documents içeriğini canlı/kurtarma depolarından bağımsız yeni özel tarihsel hazırlık klasörüne kopyalar ve SHA-256 değerlerini karşılaştırır. Hedef PITR saatine ait belge seti olduğu konusunda kaynak kayıtlarını inceleyip onay verir. Farklı zamanlı belgeleri sessizce eşleştirme yapılmaz.

PITR drill/restore 10.8 komutları aynı; `--logical-key`, `--document-dir`, `--document-confirm=PITR_ADAY_BELGE_SORUMLULUGU_ONAY` yalnız bağımsız belge zamanı değerlendirmesinden sonra. Hedef zaman UTC, kullanıcıya İstanbul saati gösterilir. ERP adayı .erp olarak ayrı ortamda doğrulanır, sonra istenirse kontrollü canlı geçiş. Bu operasyon veritabanı ve belge zamanlarını otomatik eşitlemez.

## 6. Otomatik koruma kontrolü (Windows)

Önce bölüm 4 protect manuel başarılı olmalı. Mevcut **ADMASOL-PITR-Check** WAL/temel yedek takibi görevi aynen kalır. Yeni **ADMASOL-PITR-Protection** isteğe bağlı saatlik üçüncü kopya ve belge geçmişi kontrolüdür. Var olan görevleri ezmez. Önceki görev yenilenmeden yeni görevi kurmak mantıklı değildir.

Yönetici olarak açılmış PowerShell:
```powershell
cd "$HOME\Desktop\project\project\backend"
Unblock-File -LiteralPath .\scripts\protection-schedule.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\protection-schedule.ps1 -Action Install -ConfigFile "C:\ADMASOL-PITR-Config\pitr.json" -OperatorEnvFile "C:\ADMASOL-PITR-Operator\operator.env" -IntervalMinutes 60
```
İstenirse `INSTALL PROTECTION TASK` yaz; ayrılmış, yönetici olmayan Windows hizmet hesabını (`BILGISAYAR\AdmasolSvc`) ve güncel Windows hesabı parolasını kullan. PostgreSQL parolası değildir. Hizmet hesabında batch logon ve yalnız gerekli dizin geçiş, okuma/yazma izinleri bulunmalı. Daha önce kurduğumuz AdmasolSvc'nin hakları korunur. Ayar dosyası, operatör parolası, anahtar ve depolar ACL ile korunmalı. Uygulama Windows güvenliğini kapatmayı gerektirmez. Müşterinin otomatik ERP hizmeti tercihi ayrı konu; manuel npm start ile yedekler kullanılabilir.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\protection-schedule.ps1 -Action RunNow
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\protection-schedule.ps1 -Action Status
npm.cmd run pitr -- status "--config=$cfg"
```
Ready olana kadar bekle, tekrar tekrar başlatma. LastTaskResult=0 ve güncel lastProtection.ok=true görmek gerekir; bunlar gerçek kurtarma garantisi değildir. İşlem çakışırsa sonraki planlı kontrolü bekle. E-posta açık, alıcı tanımlı ve karantina kapalıysa başarısız zamanlayıcı kontrollerinde uyarı girişimi yapılır. E-posta gönderimi/teslimi bağımsız test edilmelidir.

## 7. Dış işlemlerin karantinasını kaldırma

Aktif geçiş/geri alma sonrası mail ve otomatik olay teslimleri güvenlik için durdurulur. Bu koruma korunmuştur. Yeni kontrollü açma:
```powershell
npm.cmd run restore:active -- quarantine-status
```
Bu araç sadece sayım yapar. ERP içindeki eski teklif teslim kayıtlarını, Brevo'nun bağımsız gönderim geçmişini ve diğer dış sistemleri karşılaştır. Geri yüklenen veritabanında bulunmayan ama dış sistemde daha önce tamamlanmış işlemleri de incele. Belirsiz mail sonuçları mevcut teklif çözüm ekranında yetkili olarak mutabakat edilmeli. İşleniyor durumunda kalan olaylar araştırılmalı. Bekleyen outbox olaylarının yeniden işlenebileceğini değerlendir. Otomatik toplu sıfırlama, tekrar gönderme veya kayıt silme yok.
Yetkili IT mutabakat raporu referansı oluşturur. Tüm ERP yazıcılarını ve ayrı çalışma alanını düzenli durdurur. Doğru aktif nesli status ile görür. Örnek yalnız nesil gerçekte 6 ise:
```powershell
npm.cmd run restore:active -- quarantine-release 6 MUTABAKAT-20261221-001
```
İstenen `MUTABAKAT TAMAM` onayını yalnız rapor gerçekten tamamlandıysa gir. Program bekleyen/belirsiz mail veya işlenen outbox bulursa durur. Güvenlik yedeği ve izole provadan sonra karantina durumunu değiştirir; eski DB veya aktif nesli değiştirmez. ERP'yi normal başlat; mail/outbox .env ayarları neyse ona göre devam eder. Otomatik mutabakat değildir; dış sistemlerde daha önce yapılmış işlemler insan kontrolü gerektirir. Sadece demo için karantinayı kaldırmak zorunda değilsin.

## 8. Yeni müşteri kurulumu / felaket senaryosu

Yeni kuruluma eski bilgisayarın .env, parola veya küme kimliklerini kopyalama. PostgreSQL 17, Node.js (test edilen 24/Windows'taki uyumlu sürüm), gerekli pg_dump/pg_restore/pg_basebackup/pg_verifybackup/psql/pg_ctl araçları ve özel hizmet hesabı. Kaynak kod ile müşteri verisi ayrı saklanır. Mevcut kılavuzlar `PAKET-10.2-KURULUM.md`, `PAKET-10.7-KURULUM.md`, `PAKET-10.8-KURULUM.md` sırayla temel altyapı/bağımsız kurtarma/PITR kurulumunu tarif eder; bu final dokümanı bunlara üçüncü depo, saklama, belge ve mutabakatı ekler. 10.8'deki fiziksel yedek PostgreSQL kümesinin tamamını kapsayabileceğinden aynı kümeye başka uygulamaların DB'lerini karıştırmamak tercih edilir, kapsamı müşteriye açıklanır. Anahtarların ayrı güvenli kopyaları, erişim denetimi, uzak arşiv, depolama kapasitesi, Windows görevleri, planlı gerçek kurtarma provaları, müşteri onayları hazırlanır.

ERP açılmazsa: bağımsız araç (tools/admasol-recovery) ile şifreli .erp ve orijinal anahtar kullanarak *yeni* PostgreSQL ortamı oluştur. Rapor tamamlandıktan sonra uygulamayı ayrı kabul ortamında çalıştır. 10.7.1 testinde 92 tablo/53 migration/2 dosya, 3 müşteri ve 5 teklif kurtarıldı; gerçek ERP oturumu ve yazma izolasyonu sınandı. Yeni müşterinin sayıları farklı olacaktır.
PITR soğuk depodan: orijinal kaynaktan bağımsız bilgisayar/özel dizin, PITR anahtarı, uygun PostgreSQL ana sürümü, ayrı yapılandırma dosyası hazırlanır. Orijinal cluster kimliği ve segment boyutu korunur. Yeni, birbirinden ayrı primaryDir/mirrorDir/scratchDir belirle; mirrorDir arşiv kopyasının kendi fiziksel konumu olabilir. Soğuk hedefi mirrorDir yaparsan offsiteDir boş olmalı. Kaynak data dizini farklı/erişilemez olabilir fakat asla hedef yapılmaz. `offline-prepare --side=mirror --confirm=AYRI_ORTAM_ONAY` ile yalnız yeni özel config dizininde wrapper hazırla. Tam base/mark kimlikleri ve UTC hedef zamanı ile mevcut 10.8 `restore --side=mirror` komutunu kullan. Çıkarılmış veriler şifresiz özel scratch dizinindedir; erişimi sınırla. Gerçek bağımsız provada kaynak PostgreSQL veya birinci depo kullanılmamalıdır. Yedek dosyaları değil yalnız yeni kurtarma alanı temizliği yetkili IT kararıyla yapılır.

## 9. Müşteri kabul listesi — kod tesliminden ayrı
| Test | Kabul kanıtı |
|---|---|
| Manuel ve otomatik yedek | Arşiv şifresi; doğru anahtar; gerçek dosyalar; Windows görevi son çalışması |
| 2. ve 3. kopya | Her hedefte SHA-256/şifre doğrulaması; bağımsız arıza alanı; bozuk kopyanın ezilmediği |
| Disk doluluğu | Test deposunda kritik sınır, alarm ve başarısız iş; canlı pg_wal silinmez |
| İzole restore | Beklenen müşteri/teklif/sipariş ve belge hashleri; aktif kayıtlar sabit |
| Aktif geçiş/rollback | Yedek önce/sonra test kaydı; geri dönüşte eski nesil; yeni kayıtlar birleşmez |
| Bağımsız Recovery Tool | Kaynak ERP kapalı; yeni PostgreSQL ve ERP işlevsel kabul |
| PITR | Test kaydı A, hedef zaman, test kaydı B; hedefte A var B yok; kaynakta ikisi de var |
| PITR aktif geçiş/geri alma | Ayrı aday, belge onayı, güvenlik yedeği, kontrollü geçiş, tersine dönüş |
| Nesil değişimi | Yeni base+mark; eski kanıt güncel sayılmaz |
| Üçüncü PITR depo | Kaynak/ilk depo olmadan gerçek fiziksel kurtarma provası |
| Belge geçmişi | İki farklı dosya sürümü; eski sürüm ayrı çıkartılır; zaman eşleştirme IT kanıtı |
| Saklama | Test depolarında plan; soğuk kopya bozuksa silme yok; iki yeni yerel zincir korunur |
| Karantina | Belirsiz mail/işlenen olayda engel; dış mutabakat, güvenlik yedeği ve yetkili onay |
| Alarm | Brevo uyarısı test alıcısına, dış sağlayıcı sonucu ve teslim ayrıca kontrol |
| Kurulum/iş sürekliliği | Yeniden açılış, doğru servis hesabı, görev ve API durumu, anahtar kurtarma provası |

Test sırasında gerçek müşteriye mail gönderme, üretim verisinin üzerine yazma veya kasıtlı canlı disk doldurma yok. Testler ayrı altyapıda yapılır. Başarısız/muğlak olan adımın kayıtlarını sakla; otomatik tekrar veya silme yapma.

**Sınırlar:** Bu bir veri güvenliği ve iş sürekliliği sistemi, sıfır veri kaybı veya kesintisiz hizmet garantisi değildir. RPO son doğrulanabilir aralık, RTO gerçek kurtarma provası ve altyapı ile belirlenir. PITR DB için; dosyalar gözlemlenmiş sürümlerle korunur. 24/7 izleme, bağımsız uzak depo, immutable/WORM politikası, işletim sistemi ve dış hizmetlerin kurtarılması müşteri altyapı sorumluluğudur. Tam otomatik yabancı bulut sağlayıcı kurulumu ve otomatik geçmiş belge–DB zaman tutarlılığı iddia edilmez.
