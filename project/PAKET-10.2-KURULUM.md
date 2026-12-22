# ADMASOL ERP & MES — Paket 10.2
## Kullanıcı kontrollü, izole veri kurtarma

**Sürüm:** 17 Aralık 2026 · Kaynak: kullanıcının gönderdiği `project(6).zip`.

Bu geliştirme mevcut Paket 10 şifreli yedekleme sistemini korur. Yetkili müşteri yöneticisi artık ERP arayüzünden veya ayrı hazırlanmış bir kurtarma bilgisayarındaki yerel tarayıcı aracından yedek doğrulama ve izole geri yükleme başlatabilir. Canlı veritabanına otomatik geçiş, PITR kurulumu ve üretim ortamında çalışır durumda olduğu iddiası bu paketin kapsamında değildir.

## 1. Kodun güvenli aktarılması

Bu paket tam proje değildir. Sadece değiştirilen/yeni dosyaları ve Git patch'ini içerir. Kaynak ZIP'teki gerçek `.env`, anahtarlar, veri dosyaları, `node_modules` ve müşteri belgeleri pakete alınmamıştır.

GitHub `main` ile ZIP'in birebir aynı olduğu doğrulanmadı. Diğer geliştiricilerin kodunu korumak için tam klasör değişimi yapmayın. Git çalışma alanının temiz ve doğru branch'te olduğunu kontrol edin. Patch'i önce bir geliştirme branch'inde uygulayın. Depo kökü `project/backend` ve `project/frontend` dizinlerini içeriyorsa aşağıdaki yollar uygundur:

```powershell
git status --short
# Çıktı boş olmalı; mevcut değişiklik varsa önce geliştiriciyle koordine edin.
git apply --check "$HOME\Downloads\admasol-paket10.2.patch"
# Yalnız üstteki başarılıysa:
git apply "$HOME\Downloads\admasol-paket10.2.patch"
git diff --check
git status --short
```

Patch eşleşmezse `--reject`, force, toplu overwrite veya reset kullanmayın. Güncel main ile kontrollü birleştirme yapın. Özellikle `foundation.json` ve migration sırası, ortak geliştiricilerin eklediği migration'larla karşılaştırılmalıdır. Yeni migration: `20261217000100-backup-recovery-permission.js`; çakışan numara varsa yeni benzersiz migration adı ve readiness referansı birlikte düzenlenmelidir. Eski migration'lar değiştirilmemelidir.

## 2. Test ve migration sırası

Önce yalnız ayrı test ortamında:

```powershell
npm.cmd --prefix project/backend ci
npm.cmd --prefix project/frontend ci
npm.cmd --prefix project/backend test
node --test project/frontend/tests/*.test.js
npm.cmd --prefix project/frontend run build
```

PostgreSQL entegrasyon testleri için ayrı bir `*_test` veritabanı ve projenin mevcut güvenli test ayarları kullanılmalı. Canlı bağlantıyı test değişkeni olarak vermeyin. Yeni migration önce test veritabanında uygulanmalı. `sequelize.sync`, `alter`, `force` kullanılmaz.

```powershell
cd project/backend
npm.cmd run db:migrate:status
# Hedefin gerçekten test veritabanı olduğunu doğruladıktan sonra:
npm.cmd run db:migrate
npm.cmd run db:migrate:status
```

Bu migration `backups.recovery.execute` iznini ekler; varsayılan `system_admin` rolüne verir. Var olan yedekleme ekranının `audit.audit-logs.read` şartı da korunur. Kullanıcı yeni izni görmek için oturumunu yenilemelidir. Yeni kurulumlarda `bootstrapAdmin` kataloğu da güncellenmiştir.

## 3. Kurtarma altyapısı (sistem yöneticisinin bir defalık kurulumu)

**Varsayılan kapalıdır.** Müşteriye butonları açmadan önce aşağıdaki altyapının gerçekten hazır olması gerekir. Kurtarma, canlı DB'nin farklı isimli bir veritabanına değil, fiziksel olarak farklı PostgreSQL kümesine yapılmalıdır. Örneğin yerel bir kurtarma sunucusunda ayrı kurulum/servis, ayrı veri dizini ve ayrı port; canlı PostgreSQL kümesinin aynı data directory'si kullanılmaz. Kurtarma kümesi yalnız loopback erişimli olmalı ve başka şirket/iş verisi barındırmamalı. Uygulama hesabının bu kümede canlı sisteme ait ayrıcalıkları bulunmamalı.

- PostgreSQL araçları `psql`, `pg_dump`, `pg_restore`, `createdb`, `dropdb` güvenilir kurulumdan PATH'te bulunmalıdır. Yedek kaynak sürümünü destekleyen PostgreSQL araçlarını seçin. Kaynak ve hedefin major sürüm uyumu DBA tarafından ayrıca doğrulanır.
- Üretim kümesi ve kurtarma kümesinin `system_identifier` değerini **her birine gerçekten bağlı olduğunuzdan emin olarak**, ayrı ayrı yetkili DBA oturumunda okuyun: `SELECT system_identifier::text FROM pg_catalog.pg_control_system();`. Bunlar farklı olmalı. Kaynak kimliği felaketten önce güvenli kurtarma dokümantasyonunda saklanır.
- Kurtarma kümesinde yalnız kurtarma için `LOGIN CREATEDB NOSUPERUSER NOCREATEROLE NOREPLICATION NOBYPASSRLS` rolü oluşturun; başka rol üyeliği vermeyin. Parolayı güvenli parola yönetimiyle atayın. `postgres` bakım veritabanı bağlantısı kullanılmalı. `pg_control_system()` okuma iznini bu özel role verin; gerekiyorsa hedef PostgreSQL yöneticisi `GRANT EXECUTE ON FUNCTION pg_catalog.pg_control_system() TO erp_recovery;` uygular. Bu komut hedef kümede ve `postgres` veritabanında çalıştırılır, örnek rol adını kendi gerçek rolünüzle değiştirin.
- ERP içindeki kurtarma modülü canlı küme kimliğini de her seferinde salt okunur sorguyla doğrular. Uygulama DB rolünün bu fonksiyonu çalıştırma yetkisi yoksa DBA uygun, sınırlı izni değerlendirmelidir. Yönetilen PostgreSQL sağlayıcısı bu kontrole izin vermiyorsa kontrolü kaldırmayın: arayüzden kurtarma kapalı kalır. Felaket öncesi kaydedilmiş kaynak kimliği ile bağımsız araç kullanılabilir.
- Yedek kasası (`BACKUP_DIR`), AES-256 anahtar dosyası (`BACKUP_KEY_FILE`) ve kurtarılan dosyaların dizini (`RESTORE_DOCUMENT_DIR`) erişimi sınırlı, mutlak, birbirinden ve kaynak kodu/canlı belge dizinlerinden ayrı yollar olmalıdır. Windows'ta NTFS ACL, Linux'ta uygun sahiplik/izin kullanılır. Geçici şifresi çözülmüş DB dump dosyası kurtarma dizininde kısa süreli oluşturulur ve silinir; bu dizin şifreli disk/uygun fiziksel erişim kontrolü ile korunmalıdır. Olağandışı süreç kesilmesinde kalıntı dosyaları yetkili yönetici incelemelidir.
- Her müşteri için ayrı anahtar ve erişim bilgisi kullanın. Önceki `.erp` arşivlerine orijinal şifreleme anahtarı gerekir. Anahtar yedeklerle aynı yerde, Git'te, e-postada veya sohbet içinde saklanmamalıdır.
- İkinci yedekleme konumu tek başına bağımsız fiziksel disk demek değildir. Felaket için en az bir doğrulanmış, fiziksel olarak bağımsız yedek ve ayrı güvenli anahtar kopyası bulunmalı.

Örnek değişkenler; gerçek değerleri mevcut sunucu gizli yapılandırmasına girin. Bu örnek değerlerle doğrudan çalıştırmayın:

```dotenv
RECOVERY_ENABLED=false
RECOVERY_CLUSTER_ID=
RECOVERY_SOURCE_CLUSTER_ID=
RESTORE_LOCAL_URL=
RESTORE_DOCUMENT_DIR=
RECOVERY_UPLOAD_MAX_BYTES=33554432
```

`RESTORE_LOCAL_URL` biçimi: `postgresql://erp_recovery:<URL-encoded-parola>@127.0.0.1:<ayri-port>/postgres?sslmode=disable` (yalnız loopback ayrı kurtarma kümesi için; kaynak DB TLS ayarını değiştirmeyin). `RECOVERY_SOURCE_CLUSTER_ID` çevrimiçi kullanımda isteğe bağlı eşleşme kontrolüdür; bağımsız kullanımda zorunludur. `RECOVERY_ENABLED=true` ancak DBA yukarıdakileri doğruladıktan sonra yapılır. Sunucu yeniden başlatıldıktan sonra **Kurtarma durumunu yenile** ile gerçek kimlik/rol kontrolü yapılır.

Yükleme limiti varsayılan 32 MiB, yapılandırılabilir üst sınır 256 MiB. Sunucuya ulaşan gerçek `Content-Length` gerekir. Cloudflare, Render veya diğer ağ geçitlerinin daha düşük gövde boyutu/zaman sınırı olabilir; büyük yedeklerde yerel kurtarma aracını veya güvenli sunucu kasasını kullanın. Cloudflare/Netlify dağıtımı ve Windows zamanlayıcısı bu paketle yeniden yapılandırılmaz. Tek mantıksal yedek kasası ve aynı dosya sistemi üzerinde çalışan kurtarma servisi varsayılır; birden fazla bağımsız API instance'ına farklı yerel disklerle dağıtmayın. Paylaşımlı disk kilit/atomik rename davranışı ayrıca test edilmelidir.

## 4. Müşterinin kullanacağı ekran

**Yönetim → Yedekleme ve geri yükleme.**

1. Mevcut yedeğin yanındaki **Geri yükle** butonuna basın ya da **Yedekten veri kurtar** bölümünde kaynak seçin.
2. Sunucudaki arşivi seçin veya bilgisayarınızdan `.erp` yükleyin. İndirme sırasında tarayıcı dosya adını değiştirdiyse özgün arşiv adını girin; eski formatta AES-GCM AAD dosya adına bağlıdır.
3. **Yedeği doğrula**. Arşiv doğrulanır, harici dosya sayısı gösterilir. Yüklenen arşivin gerçek oluşturulma tarihi eski formatta güvenilir olarak okunamaz; sunucu yedeği için gösterilen tarih dosya liste tarihidir. Bu aşama tam restore testi değildir.
4. Ayrı ortama kurtarma uyarısını okuyup onaylayın. ERP hesap parolanızı yeniden girin. Parola uygulamanın mevcut scrypt doğrulaması ve dağıtık deneme limiti ile kontrol edilir; yeni OTP altyapısı eklenmemiştir.
5. **Ayrı ortama geri yüklemeyi başlat**. HTTP 202 işin kabulünü gösterir, tamamlandığını değil. Tarayıcıdan çıkılsa da backend süreci çalıştığı sürece iş devam eder. Sayfaya dönüp aynı hesapla geçmişi inceleyin.
6. Başarı halinde `erp_check_...` hedef adı, tablo sayısı, arşivdeki belge sayısı, migration listesi ve sürüm eşleşme durumu gösterilir. Eksik/farklı migration varsa bu bilgi açıkça gösterilir. Sonuç **canlı ERP değiştirildi** anlamına gelmez; işletme verileri ve teknik belgeler ayrı ortamda doğrulanmalıdır.
7. Bekleyen yükleme yanlışsa geçmişten kaldırın; bu işlem ana kasadaki yedeği veya yerel indirdiğiniz dosyayı silmez.

Kurtarma için fiziksel hedef kimliği, rol ve arşiv her işlemde tekrar kontrol edilir. İşler kullanıcı kimliğine göre listelenir. Dosyalar ve iş geçmişi `BACKUP_DIR/.recovery-jobs` altında özel dizindedir. Aynı anda bir kurtarma işi; en fazla üç bekleyen şifreli yükleme kabul edilir. Yükleme tamamlanınca veya hata sonucu kayıt altına alınınca geçici şifreli dosya silinir. Başarılı kurtarma DB'si ve belgeleri otomatik silinmez; saklama/erişim ve güvenli imha yöneticinin sorumluluğundadır. Bir başarılı iş için tekrarlanan aynı UUID yeni DB oluşturmaz. Veritabanı ve belge anlık görüntüsünün aynı iş durumuna ait olması mevcut Paket 10 yedekleme kapsamıyla sınırlıdır; veritabanı dump ve harici dosya taraması aynı PostgreSQL transaction'ı değildir.

## 5. ERP tamamen açılamıyorsa — bağımsız yerel kurtarma aracı

Bu araç ERP oturum sistemine ve üretim DB bağlantısına ihtiyaç duymaz. Felaket **öncesinde** ayrı bir kurtarma bilgisayarında Node.js, backend bağımlılıkları, PostgreSQL araçları, fiziksel olarak ayrı PostgreSQL kümesi ve güvenli kurtarma yapılandırması hazırlanmalıdır. Kaynak kodunun doğru sürümü ve şifreleme anahtarının güvenli kopyası mevcut olmalıdır. Tam kurulum programı / tek başına EXE değildir.

`backend/scripts/recovery-console.example.env` dosyasını kaynak ağacının dışında özel bir konuma kopyalayın. Gerçek `BACKUP_DIR`, `BACKUP_KEY_FILE`, `RESTORE_LOCAL_URL`, `RESTORE_DOCUMENT_DIR`, `RECOVERY_CLUSTER_ID`, `RECOVERY_SOURCE_CLUSTER_ID` değerlerini girin. `DATABASE_URL` ve üretim `.env` dosyasını araca vermeyin. Kaynak kimliği felaketten önce kaydedilmiş olmalıdır; bağımsız araç gerçek kaynak DB'ye bağlanamaz ve kaydedilmiş kimliği referans alır.

Windows'ta `backend/scripts/recovery-console.cmd` için güvenli yapılandırma yoluyla bir masaüstü kısayolu hazırlayın. Kısayola çift tıklayın. Araç yalnız `http://127.0.0.1:17642` üzerinde dinler ve Windows'ta tarayıcıyı açmayı dener. Konsoldaki o çalıştırmaya özel rastgele erişim kodunu yerel sayfaya girin. Kodu paylaşmayın; tarayıcıda kalıcı saklanmaz. Bu aracı uzak ağa açmayın, port yönlendirmeyin. OS hesabının yalnız yetkili sistem yöneticilerince kullanılmasını sağlayın.

Müşteri tarayıcıda yedeği seçer/yükler, doğrular, ayrı ortama kurtarma onayı verir ve iş geçmişini izler. İş tamamlanana kadar pencereyi kapatmayın. Bağımsız araçtaki olaylar yerel `offline-recovery-audit.jsonl` dosyasına yazılır; üretim audit DB'sine bağlantı kurulmaz.

## 6. Güvenli canlı sisteme geçiş — bu pakette otomatik değildir

İzole kurtarma ile canlı ERP'yi tekrar hizmete alma farklı işlemlerdir. Üretim ortamı topolojisi (Windows, Render, Neon, Cloudflare, belge depolama, servis sahipliği) sağlanan ZIP'ten kesin olarak doğrulanmadığından otomatik canlı geçiş endpoint'i eklenmedi. Bu, veri kaybı riskini azaltmak için alınmış açık kapsam kararıdır.

Yetkili DBA ve uygulama yöneticisi iş verilerini kontrol etmelidir: müşteri/sipariş/iş emri/kalite/stok kayıtları, kritik tablo kayıt sayıları, belge eşleşmesi, migration sürümleri, uygulamanın okuma ve işlev testleri. Eski yedekler mevcut sürümden önceki migration'ları içerebilir; gerekiyorsa yalnız kurtarılmış DB üzerinde kontrollü migration yapılır. Kurtarılmış oturumlar ve bekleyen outbox/e-posta işlemleri güvenli şekilde ele alınmadan ERP ayağa kaldırılmaz. Canlıya geçişte bakım modu, yazıların durdurulması, mümkünse son güvenlik yedeği, tüm servislerin koordinasyonu, belge dizinlerinin eşlenmesi, açık insan onayı ve geri dönüş planı gerekir. Geri yükleme aracı bunları otomatik yapmaz. Canlı sistemi rastgele bir `erp_check_...` veritabanına bağlamayın.

PITR fiziksel temel yedek, kesintisiz WAL ve ayrı canlı kurtarma altyapısı gerektirir. Bu pakette otomatik PITR yapılandırması, PITR arayüzünden geri dönüş ve gerçek RPO/RTO garantisi yoktur.

## 7. Kesinti ve operasyonel izleme

Backend kesilirse iş `running` durumunda kalabilir. `BACKUP_DIR/.recovery-jobs/.active` veya `.upload-lock` ve mevcut Paket 10 `.lock` kilitleri süreç bitmeden silinmemelidir. Kilit otomatik atılmaz; bu güvenlik tercihidir. Yetkili yönetici önce tüm ilgili süreçlerin durduğunu, restore işleminin hedefini, oluşturulmuş izole DB/çıkartılan belge klasörlerini, audit ve iş state dosyasını kontrol eder. İşin sonucu belirsizken yeniden başlatma veya canlıya geçiş yapılmaz. Yarım kalan hedefler yalnız gerçekten bu işe ait olduğu kesinleştirildikten sonra kurtarma kümesinde temizlenir; eski iş kayıtları inceleme için korunur. Gerekirse kontrollü olarak kilit temizlenir ve yeni bir iş UUID'siyle yeniden denenir. Üretim veritabanında drop/restore işlemi yapılmaz.

## 8. Kabul testi (müşteri gibi, test ortamında)

| No | Test | Beklenen |
|---|---|---|
| 1 | Mevcut manuel yedek al | Yeni şifreli arşiv, ikinci kopya, önceki kayıtlar korunur |
| 2 | Yeni yedeği doğrula / indir | Arşiv doğrulanır, dosya indirilir |
| 3 | Kurtarma ayarı kapalı | Geri yükleme engellenir; eski yedekleme çalışır |
| 4 | Yanlış rol / ayrı izin yok | Kurtarma API 403; işlem yok |
| 5 | Yanlış küme / aynı fiziksel küme | Kurtarma engellenir |
| 6 | Sunucudaki yedeği seç | Doğrulama ve onay ekranı |
| 7 | Yanlış hesap parolası | İstek reddedilir; deneme limiti ve audit |
| 8 | Doğru parola ve onay | İş kabul edilir; tamamlanma geçmişte takip edilir |
| 9 | Ayrı DB gerçek restore | Yedeklenen kayıtlar ve iki test belgesi kurtarılır; canlı iş tabloları değişmez |
| 10 | İndirilen `.erp` dosyasını yükle | Doğru orijinal adla doğrulanır, ayrı DB'ye açılır |
| 11 | Bozuk dosya / yanlış anahtar | PostgreSQL oluşturma aşamasına geçilmez |
| 12 | Çift tıklama / aynı iş isteği | Yeni ikinci restore oluşturulmaz |
| 13 | Başka kullanıcıya ait iş | 404, yükleme erişimi yok |
| 14 | Ağ veya süreç kesintisi | Sahte başarı gösterilmez; iş geçmişi ve operatör prosedürü |
| 15 | ERP kapalı, bağımsız araç açık | Önceden hazırlanmış kümede tarayıcıdan kurtarma |
| 16 | Eski migration'lı yedek | Sürüm farkı gösterilir; otomatik canlı geçiş yok |

## 9. Teslim doğrulaması ve açık sınırlar

- Kaynak ZIP'te bulunan Windows bağımlılıklarıyla Node birim testleri çalıştırılmıştır. Yeni kurtarma testlerinde gerçek AES-GCM arşivleme ve dosya açma, gerçek HTTP router, auth parola doğrulaması ve dosya tabanlı iş durumu kullanılmıştır. PostgreSQL subprocess ve küme sorguları test çiftleriyle simüle edilmiştir.
- Gerçek PostgreSQL `createdb` / `pg_restore` / migration / tam uygulama entegrasyonu bu çalışma ortamında çalıştırılmamıştır; PostgreSQL istemci ve sunucu araçları yoktur. Gerçek müşterinin `.erp` dosyası kullanılmamıştır.
- Frontend testleri ve JSX ayrıştırma kontrolü çalıştırılmıştır. Vite tam build Linux Rollup native paketi eksik olduğu için başlatılamadı; kaynak ZIP yalnız Windows native bağımlılıklarını taşıyor. Paket kayıt sunucusuna DNS erişimi başarısız olduğu için bu ortamda eksik bağımlılık kurulamadı.
- UI tarayıcı kabul testi, bağımsız aracın gerçek PostgreSQL ile işletimi, canlı geçiş, gerçek yük ve kesinti testleri tamamlanmış değildir. Üretimde açmadan önce 8. bölümdeki senaryolar gerçekleştirilmelidir.
- Kaynak kodu dışında hiçbir veritabanına bağlanılmadı, canlı veri değiştirilmedi, GitHub'a push veya deployment yapılmadı. Bu paket güvenli izole kurtarmanın uygulama kodudur; canlı işletime hazır olma sertifikası değildir.
