# Adım 02 — İlk 6 kimlik ve erişim özelliği
29 Ekim 2026 • Backend 0.3.0 • JavaScript / Express / Sequelize / React / Tailwind

Bu sürüm Adım 01'in üstüne kurulmuştur. “İlk 6 özellik” şu kapsamda uygulanmıştır:
1. İlk yönetici hesabını terminalden oluşturma.
2. E-posta/parola ile giriş.
3. Sunucudaki oturumu iptal ederek çıkış.
4. Kalıcı sunucu oturumu, sayfa yenilenince geri yükleme ve süre kontrolü.
5. Sunucuda rol/izin denetimi.
6. Giriş ve hesap/izin ekranları.

Bu altı madde, ilk altı ERP iş modülü değildir. Sipariş, stok, üretim, kalite, sevkiyat henüz işlevsel değildir. Giriş ekranının çalışması tüm ERP'nin tamamlandığı anlamına gelmez.

## Şimdi ne yapacaksın?
ZIP'i mevcut projenin üstüne doğrudan açma. Ayrı klasöre çıkar, mevcut projeyi yedekle. DEGISEN-DOSYALAR.md yollarını takip ederek dosyaları mevcut proje/ köküne taşı. Eski .git ve .env dosyalarını koru. ZIP tam proje kopyasıdır; node_modules, gerçek .env, .git ve build çıktıları içermez.

İlk kez gelenler için Adım 01 de bu paketin içindedir. Önceki migration dosyasını değiştirmedik; ikinci migration ekledik. Eski mimari yükleyicileri bu teslim için kullanılmaz.

### 1. Backend paketleri
VS Code terminalini kendi projenin backend klasöründe aç:

```powershell
npm ci
npm test
npm run models:check
```

Node 24.22.1 ile test edildi. Kullanıcının önceki Node 22.19.0 ortamında ayrıca kurulum/build doğrulaması yapılmalı.

### 2. Backend ortam değişkenleri
Mevcut backend/.env içine, kendi değerlerinle ayarla. Örnek dosyayı mevcut .env üzerine kopyalama.

| Değişken | Yerel deneme | Canlı |
|---|---|---|
| NODE_ENV | development | production |
| DATABASE_URL | Geliştirme PostgreSQL bağlantısı | Hedef API veritabanı |
| MIGRATION_DATABASE_URL | Boşsa DATABASE_URL | Gerekiyorsa ayrı DDL hesabı |
| DB_SSL | DB sağlayıcısına göre | TLS gerekiyorsa true |
| CLIENT_URL | http://localhost:5173 | Frontend'in tam HTTPS origin'i |
| AUTH_SECRET | Rastgele en az 32 karakter | Dağıtıma özel rastgele değer |
| SESSION_SAME_SITE | lax | Aynı site için lax, farklı site için none |
| TRUST_PROXY_HOPS | 0 | Gerçek proxy topolojisine göre |

CLIENT_URL sonunda / olmaz; yol eklenmez. Birden fazla izinli origin virgülle ayrılır. Yalnız kontrol ettiğin adresleri ekle.

AUTH_SECRET üretmek için:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Çıktıyı backend .env/hosting secret alanına koy. Frontend'e veya Git'e koyma. Bu değer giriş denemelerinin e-posta/IP özetlerini HMAC ile üretir; oturum belirtecini imzalamak için kullanılmaz. Secret değişirse deneme sayaçlarının anahtarları değişir; mevcut oturumları kendiliğinden iptal etmez.

### 3. Migration
Doğru veritabanını seçtiğini kontrol ettikten sonra:
```powershell
npm run db:migrate:status
npm run db:migrate
npm run db:migrate:status
```

Migration hedef DB'yi değiştirir. Bu teslim hazırlanırken senin Neon DB'ne bağlanılmadı. API açılışı otomatik migration çalıştırmaz. Aynı anda yalnız bir migration çalıştırıcısı kullan.

İlk migration 5 kimlik tablosunu; ikinci migration system.sessions ve system.login_attempts tablolarını kurar. Toplam 7 uygulama tablosu + SequelizeMeta metadata tablosu olur. sync/alter/force kullanılmaz. Migration down veri silmemek için kapalıdır; düzeltmeler yeni migration ile yapılır.

### 4. İlk yönetici
```powershell
npm run admin:create
```
Terminal e-posta, ad soyad, parola ve parola tekrarını sorar. Parola görünmez; 12–128 karakter olmalıdır. En az bir kullanıcı varsa komut yeniden yönetici oluşturmaz. Kurulum kullanıcı/rol/izin/eşleştirmeyi aynı transaction'da yapar. Ortak demo parolası veya açık kayıt endpoint'i yoktur.

İlk role yalnız uygulanan system.permissions.read izni verilir. “system_admin” adı tek başına tüm ERP işlemlerine erişim vermez. Gelecekteki modül izinleri açıkça tanımlanıp atanacak.

### 5. Frontend
frontend/.env içinde:
```dotenv
VITE_API_BASE_URL=http://localhost:3000/api/v1
```
Canlıda bunun yerine gerçek backend HTTPS adresini /api/v1 ile kullan. Bu değer build sırasında alınır; değişince frontend yeniden build edilmelidir.

Frontend terminali:
```powershell
npm ci
npm run dev
```
Backend terminali:
```powershell
npm run dev
```
Yerelde frontend'i localhost:5173 üzerinden aç; CLIENT_URL ile aynı olmalı. localhost ve 127.0.0.1 adreslerini karıştırma.

### 6. İlk kontrol
- Yönetici hesabınla giriş yap.
- Sayfayı yenile: hesap ekranında kalmalısın.
- Sistem izin kataloğunu getir.
- Güvenli çıkış yap ve sayfayı yenile: giriş ekranı gelmeli.
- Yanlış parolada genel hata görünmeli.
- Eksik yetkili hesap, API'ye doğrudan istek atsa da 403 almalı.

## Netlify / Render için oturum kararı
API adresini doğrudan kullanan mevcut yaklaşım korunmuştur; /api proxy yönlendirmesi eklenmedi.

Aynı site kapsamındaki app.sirketiniz.com ve api.sirketiniz.com gibi HTTPS alt alan adlarıyla SESSION_SAME_SITE=lax kullanılabilir. Çerez host-only'dir; Domain özelliği eklenmez.

netlify.app ile onrender.com farklı sitelerdir. Böyle bir kurulumda production + SESSION_SAME_SITE=none + Secure gerekir. Buna rağmen bazı tarayıcıların üçüncü taraf çerez engellemesi oturumu engelleyebilir. Üretim teslimi için ortak üst alan adı altındaki frontend/API kurulumu ve hedef tarayıcılarda deneme yapılmalıdır. Kod, login sonrası /me çağrısıyla çerezin gerçekten kullanılabildiğini kontrol eder; sahte başarılı giriş ekranı göstermez.

TRUST_PROXY_HOPS körlemesine 1 yapılmaz. Sağlayıcının gerçek proxy zinciri doğrulanmalıdır. 0 ise hız sınırı proxy IP'sini ortak istemci sanabilir; fazla güven ise sahte istemci IP'sine yol açabilir. Canlı proxy ve TLS burada doğrulanmadı.

Render başlangıç komutu npm start olabilir; migration ayrı tek çalıştırıcı adımıdır. CLI devDependency olduğu için migration ortamında dev bağımlılıkları bulunmalıdır. Netlify frontend build: npm run build, çıktı: dist (frontend base directory'ye göre). Mevcut deployment ayarlarının üzerine otomatik yazılmadı.

## Teknik akış
Route → controller → service → repository → Sequelize/PostgreSQL.
- schemas.js: giriş gövdesi ve e-posta doğrulama.
- password.js: scrypt parola özeti ve sabit süreli karşılaştırma.
- repository.js: parametreli SQL ve model sorguları.
- service.js: giriş kararı, oturum üretme/iptal, transaction.
- policies.js: açık izin kontrolü; rol adına göre bypass yok.
- presenter.js: yalnız kimlik, e-posta, ad, roller ve izinler.
- controller.js: HTTP ve çerez işlemleri.
- routes.js: adresler, özel header ve origin kontrolü.
- index.js: modülün dışarı açık arayüzü.
- models/index.js: yalnız uygulanan 7 modeli kaydeder.
- models/associations.js: tablolar arası ORM ilişkilerini tek yerde kurar.
- Migration: gerçek DB tablolarını ve kısıtlarını kurar.

Oturum belirteci 32 rastgele byte'tan oluşturulur. DB'de SHA-256 özeti saklanır; ham belirteç yalnız HttpOnly çerez olarak verilir. LocalStorage/sessionStorage'a token yazılmaz. Production cookie adı __Host-erp_session; HttpOnly + Secure + Path=/, Domain yoktur.

Oturum üst süresi 8 saat; boşta kalma sınırı 30 dakika. /me ve korumalı API kullanımı son etkinliği günceller. Ekranda yalnız yazı yazmak sunucu etkinliği sayılmaz. Yeni giriş mevcut tarayıcı çerezinin eski oturumunu iptal eder; diğer cihazları otomatik kapatmaz. Çıkış tekrarlanabilir.

Her korumalı çağrıda kullanıcı aktifliği, locked_until, oturum iptali/süresi ve permission_version eşleşmesi kontrol edilir. İzin listesi güncel ilişkilerden okunur. Role ait izin silinirse sonraki çağrıda erişim kaybolur; aktif olmayan rol izin üretmez.

Kullanıcı yönetimi modülü henüz yazılmadı. O modül eklenirken parola/rol/pasiflik değişiklikleri permission_version artırımı ve gerektiğinde tüm oturumların iptaliyle aynı transaction'da yapılmalıdır. Şu anki middleware mevcut pasif kullanıcıyı reddeder; doğrudan SQL ile pasif/aktif değiştirmenin tam yönetim iş akışı olduğu varsayılmamalıdır. Gelecekteki stok/sevk gibi kritik işlemler kayıt yetkisini kendi transaction'ında ayrıca kontrol etmelidir.

## HTTP sözleşmesi
Tüm auth çağrılarında X-ERP-Request: 1; POST işlemlerinde ayrıca CLIENT_URL listesinde bulunan Origin gerekir. Frontend bunları otomatik sağlar. CORS izinli origin listesi + credentials kullanır; wildcard yoktur.

| Yöntem ve adres | Girdi | Başarı | Yetki |
|---|---|---|---|
| POST /api/v1/auth/login | email, password | 200 {user} + cookie | Anonim, deneme sınırı |
| POST /api/v1/auth/logout | Yok | 204 + cookie silme | Mevcut cookie; tekrar güvenli |
| GET /api/v1/auth/me | Yok | 200 {user} | Geçerli oturum |
| GET /api/v1/auth/permissions | Yok | 200 {permissions} | system.permissions.read |

user: id string, email, full_name, roles string[], permissions string[].
401: geçersiz hesap/parola veya oturum. 403: izin/origin/header reddi. 429: giriş sınırı; Retry-After: 900. 503: yapılandırma eksik. Genel hatalarda SQL/bağlantı/parola yanıtlanmaz.

Giriş sınırı: 15 dakikalık kayan pencerede e-posta başına 10, IP başına 50 başarısız veya henüz sonuçlanmamış deneme (`attempt` − `success`). Başarılı giriş kendi denemesini düşürür, sınırı doldurmaz; önceki başarısız denemeleri de sıfırlamaz (5 Kasım 2026 değişikliği: fabrikada ortak IP'den giren tabletler vardiya başında kilitlenmesin; önceden başarılı girişler de sayılıyordu). Deneme parola kontrolünden önce kaydedildiği için eşzamanlı istek seli de sınıra takılır. Parola değiştirme aynı kuralı kullanır. DB advisory transaction kilidiyle aynı hesap/IP sayaçları birleştirilir. Sınır nedeniyle reddedilen denemeler yeni kayıt açmaz. login_attempts için attempt/success/failure ayrı ekleme kayıtları tutulur; ham e-posta/IP/parola kaydedilmez. Bu tablo bütün ERP'nin audit log'u değildir. Log saklama ve periyodik temizleme politikası henüz otomasyona bağlanmadı.

## Doğrulama sınırı
Birim, HTTP ve SQL test sonuçları docs/implementation/docs/implementation/TEST-SONUCLARI.md dosyasındadır. SQL testleri geçici PGlite PostgreSQL WASM motorunda Sequelize/pg ile çalıştırılmıştır; uygulama runtime'ına PGlite eklenmemiştir. Native PostgreSQL/Neon, gerçek paralel istemci yarışları, çoklu API instance'ları ve canlı HTTPS/proxy/çerez davranışı ayrıca doğrulanmalıdır. Test fixture'ları gerçek müşteri verisi içermez.

## Bu teslimin dışında kalanlar
Kullanıcı/rol yönetim CRUD ekranları, parola değiştirme/sıfırlama, e-posta doğrulama, MFA, tablet PIN/offline oturum, bütün ERP audit log'u, log saklama işi ve ERP iş modülleri bu altı özelliğe dahil değildir. “Parolamı unuttum” düğmesi veya çalışmayan kayıt ekranı eklenmedi.

## Tasarım kaynakları
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
  scrypt: N=32768, r=8, p=3; rastgele salt.
- https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
  Özel istek header'ı, sınırlı origin listesi ve mutasyonlarda origin kontrolü.
