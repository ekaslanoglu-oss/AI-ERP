# Adım 01 — Kullanıcı, rol ve izin veritabanı temeli
Tarih: 29 Ekim 2026

Bu teslim, gönderdiğin mevcut proje üzerinden hazırlanmıştır. Bütün ERP'nin tamamlandığı anlamına gelmez. Frontend korunmuştur; backend'de ilk 5 gerçek Sequelize modeli ve SQL migration uygulanmıştır. Gerçek üretim ve sevkiyat V1 hedefidir; bu ilk teslim onların kimlik temelidir.

## Önce bunu yap
1. Mevcut proje klasörünü yedekle.
2. Bu ZIP'i farklı bir klasöre aç. Bütün depoyu silip değiştirme; mevcut .git ve .env dosyalarını koru.
3. DEGISEN-DOSYALAR.md listesindeki dosyaları aynı göreli yollara kopyala. Liste proje/ köküne göredir. Yeni dosyaları da ekle.
4. VS Code'da kendi projenin backend klasöründe terminal aç:
   npm ci
   npm test
   npm run models:check
5. Bu üç komutun çıktısını birlikte inceleyelim. Bu aşamada DB şifreni veya .env içeriğini paylaşmana gerek yok.

node_modules ve gerçek .env dosyaları ZIP'e dahil değildir. .env.example yalnız örnektir; mevcut .env üzerine kopyalama. npm ci paketleri kilit dosyasındaki sürümleriyle kurar. Node 24.22.1 ile doğrulandı; kullanılan makinenin Node sürümünü ayrıca kontrol et.

## Veritabanı adımı — ayrı ve kontrollü
Migration tablo yapısını kuran sürümlü değişiklik dosyasıdır. Model JavaScript tarafındaki tablo tanımıdır; model oluşturmak tek başına tablo oluşturmaz.

Önce boş, üretimden ayrı geliştirme veritabanı seç. backend/.env içindeki DATABASE_URL bu geliştirme DB'sini göstermeli. DDL hesabı ayrıysa MIGRATION_DATABASE_URL kullanılır; boşsa DATABASE_URL kullanılır. Bağlantıda TLS gerekiyorsa DB_SSL=true; sertifika doğrulamasını kapatma. NODE_ENV=development ve CLIENT_URL mevcut frontend adresin olmalı.

backend terminalinde, doğru DB'yi seçtiğini kontrol ettikten sonra:
   npm run db:migrate:status
   npm run db:migrate
   npm run db:migrate:status
   npm run dev

Bu komutlar hedef DB'yi değiştirir; canlı DB'ye otomatik uygulanmadı. Migration tek bir çalıştırıcıdan yapılmalı; eşzamanlı iki deploy migration çalıştırmamalı. Henüz dağıtık migration kilidi kurulmadı.

CLI geliştirme bağımlılığıdır. İleride deploy migration adımı tam bağımlılık kurulumu bulunan ayrı bir işte çalışacak; npm ci --omit=dev yapılan API imajında CLI bulunmayabilir. API başlangıcında otomatik migration yok. Migration ve API için ayrı DB rolleri önerilen işletim tasarımıdır; bu teslimde rolleri sunucuda oluşturmadık.

## Oluşacak tablolar
| Tablo | Görev |
|---|---|
| system.users | Kullanıcı kimliği, parola özeti alanı, aktiflik, izin sürümü |
| system.roles | Operatör, yönetici gibi rol tanımları |
| system.permissions | Kod ile tanımlanan işlem izinleri |
| system.user_roles | Kullanıcı–rol eşleştirmesi |
| system.role_permissions | Rol–izin eşleştirmesi |

Bir kullanıcı birden fazla rol alabilir. Bir rol birden fazla izin alabilir. Kullanıcı yetkileri ileride bu ilişkilerden hesaplanacak. Henüz admin hesabı, örnek parola veya başlangıç yetkileri yaratılmıyor.

Bunlara ek olarak CLI, public.SequelizeMeta tablosuyla uygulanmış migration adlarını tutar. İş tablosu sayısı 5'tir; bu sayıya metadata dahil değildir.

## Veri güvenilirliği
- E-posta normalize edilir ve tekildir.
- Eşleştirmeler tekrarlanamaz; yabancı anahtarlar olmayan kullanıcı/rol/izne bağlantıyı engeller.
- Referanslı kullanıcı/rol silme RESTRICT ile engellenir. Kullanıcı pasifleştirme iş akışı sonraki adımdır.
- BIGINT kimlikleri JSON'a string aktarılır; sayıya çevrilmez.
- Model sorgularında parola/PIN özeti varsayılan olarak alınmaz; özel credential scope ile alınsa da User.toJSON bunları çıkarır. Ham SQL ve get({plain:true}) kullanan kod için presenter kontrolü hâlâ gerekir.
- version alanı Sequelize instance save/update için eski sürümün üzerine yazmayı engeller; toplu update aynı korumayı otomatik vermez.
- permission_version alanı hazırdır. Rol/izin değişiminde artırma ve oturum iptali henüz servis olarak yazılmadı.
- Migration SQL'i transaction içindedir; başarısız DDL geri alınır.
- Bu ilk migration için otomatik down bilerek kapalıdır. Kimlik verisini silerek geri alma yerine yeni düzeltme migration'ı yazılır. Yedekten geri yükleme ayrı işletim prosedürüdür.

## Sağlık kontrolleri
/api/v1/health/live: API cevap verebiliyor mu?
/api/v1/health/ready: DB bağlantısı, beklenen migration kaydı ve 5 tablonun varlığı doğru mu?
/api/health ve /api/health/db eski adresleri korunmuştur.

Ready=200, ERP iş süreçleri veya login hazır demek değildir. Tam şema drift denetimi yapmaz; kolonları tek tek karşılaştırmaz.

## Doğrulananlar
- 9 birim/HTTP testi geçti.
- Migration CLI ilk kurulum ve tekrar çalıştırma geçti.
- 4 entegrasyon senaryosu geçti: ilişkiler ve hassas alanlar; UNIQUE/FK/CHECK; eski sürüm güncellemesi; rollback.
- Readiness tablo sorgusu PostgreSQL motorunda çalıştırıldı.
- Frontend production build geçti; frontend iş ekranları geliştirilmedi.
- Model kayıt kontrolü ve başlangıç dosyalarının sözdizimi kontrolü geçti.

SQL testleri geçici PGlite PostgreSQL WASM motoru ve socket adaptörü üzerinden gerçek Sequelize/pg/CLI ile yürütüldü. PGlite uygulamaya bağımlılık olarak eklenmedi. Native PostgreSQL/Neon üzerinde TLS, gerçek eşzamanlı oturumlar, yük, yedek geri dönüşü ve canlı deploy henüz doğrulanmadı.

## Native PostgreSQL entegrasyon testini çalıştırma
Ayrı, atılabilir ve adı _test ile biten boş DB kullan. TEST_DATABASE_URL bu DB'ye ait olmalı; DATABASE_URL/MIGRATION_DATABASE_URL ile aynı olamaz.
PowerShell backend terminali:
   $env:NODE_ENV="test"
   $env:ALLOW_TEST_DB_WRITES="1"
   npm run test:integration
   Remove-Item Env:ALLOW_TEST_DB_WRITES
   Remove-Item Env:NODE_ENV

TEST_DATABASE_URL ve gerekiyorsa DB_SSL, backend/.env içinde tanımlanabilir. Test, migration ve metadata bırakır; senaryo kayıtları transaction rollback ile temizlenir. Testi kendi üretim verin üzerinde çalıştırma.

## Sıradaki iş
Login/logout, güvenli oturum saklama, parola doğrulama, yetki middleware'i, izin değişiminde oturum etkisi, ilk yönetici oluşturma ve login ekranını tek dikey akış olarak kodlayacağız. Sonrasında müşteri kartını migration → model → repository → service → controller/route → ekran → test zinciriyle tamamlayacağız.

Repository sorguyu, service iş kuralını, controller HTTP giriş/çıkışını, route adresi, policy yetkiyi, presenter dışarı verilen alanları yönetir. Hepsini boş dosya sayısını artırmak için değil, ilgili özellik tamamlanırken uygulayacağız.

Diğer model ve modül dosyalarının çoğu hâlâ taslaktır; 5 model dışında çalışır kabul edilmemelidir. Eski mimari belgelerindeki toplamlar hedef envanterdir. Bu teslim için bu dosya ve docs/implementation/001-identity-foundation.md güncel durum kaydıdır.
