# ADMASOL ERP + MES — yerel kurulum (Windows)

React + Vite + Tailwind CSS / Express.js + Sequelize / yerel PostgreSQL.
Render, Neon, Netlify, Cloudflare veya edge gateway gerekli değildir. API yalnız 127.0.0.1 üzerinde dinler; Vite localhost üzerinde açılır. Bu yapı LAN veya internet dağıtımı için değildir.

## 1. PostgreSQL

PostgreSQL servisini başlatın. pgAdmin'de `postgres` yönetici bağlantısıyla Query Tool açın. Yeni boş bir veritabanı istiyorsanız aşağıdaki komutları ayrı ayrı çalıştırın (parolayı değiştirin, mevcut kullanıcı/veritabanını tekrar oluşturmayın):

```sql
CREATE ROLE erp_user LOGIN PASSWORD 'KENDI_GUCLU_PAROLANIZ';
CREATE DATABASE erp_local OWNER erp_user;
```

Mevcut yerel veritabanını kullanacaksanız onun adını/kullanıcısını seçin ve önceden yedek alın. Bu paket veritabanı veya müşteri verisi içermez.

## 2. Backend (PowerShell)

Node.js 22.12+ (22 LTS önerilir) ve npm kurulu olmalı. ZIP'i yeni bir klasöre açın. `project` klasöründen:

```powershell
cd backend
npm.cmd ci
npm.cmd run setup:local
```

Kullanıcı adı, PostgreSQL portu ve DB adını girin (varsayılanlar erp_user, 5432, erp_local). Betik `.env` ve rastgele AUTH_SECRET oluşturur; var olan `.env` dosyasını ezmez. `backend/.env` içindeki `CHANGE_ME` değerini gerçek PostgreSQL parolanızın URL-kodlanmış karşılığı ile değiştirin. Örnek: `abc@123` -> `abc%40123`. Gerçek parola ve AUTH_SECRET Git'e eklenmemeli. `DB_SSL=false`, `SESSION_SAME_SITE=lax`, `TRUST_PROXY_HOPS=0` ve boş `PROXY_SIGNING_SECRET` yerel HTTP için bırakılmalı. NODE_ENV=development kullanın (eski bulut production güvenlik kuralları korunmuştur).

```powershell
npm.cmd run db:migrate:status
npm.cmd run db:migrate
npm.cmd run db:migrate:status
npm.cmd run admin:create
npm.cmd run dev
```

Migration yalnız seçtiğiniz yerel DB üzerinde çalışır. Yönetici oluşturma sadece boş sistemde gereklidir. Backend hazır kontrolü: http://localhost:3000/api/v1/health/ready . Başarısızsa DB servisini, parolayı ve migration çıktısını kontrol edin.

## 3. Frontend (ikinci PowerShell)

`project` klasöründen:

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Tarayıcıdan http://localhost:5173 adresini açın. API varsayılanı http://localhost:3000/api/v1 . Her iki tarafta da tarayıcı URL'si olarak localhost kullanın (127.0.0.1 ile karıştırmayın). Yerel build için `npm.cmd run build` ve `npm.cmd run preview` (http://localhost:4173) kullanılabilir.

## Testler ve güvenlik

Backend: `npm.cmd run check`, `npm.cmd test`, `npm.cmd run models:check`. Entegrasyon testleri için ayrı boş `erp_local_test` DB oluşturun, TEST_DATABASE_URL değerini girin, PowerShell'de `$env:ALLOW_TEST_DB_WRITES='1'` ayarlayın ve `npm.cmd run test:integration` çalıştırın. Bu testler test şemalarını silip yeniden kurar; gerçek DB'ye yönlendirmeyin.

38 mevcut migration dosyası, modeller, modüller ve iş mantığı korunmuştur. `.sequelizerc.cjs` açık `--options-path` ile kullanılır. Eski bulut imza doğrulama kodu ve regresyon test fixture'ı, güvenlik davranışı ve testleri korunmak için bırakılmıştır; yerel modda etkin değildir. docs/ altındaki eski tasarım/dağıtım belgeleri tarihsel kayıttır, yerel kurulum için bu README geçerlidir.

Doğrulama: Node 22.16.0 ortamında 97 birim testi, syntax check ve model kontrolü başarılı. Migration CLI yapılandırmayı okuyup yerel bağlantı aşamasına ulaştı; test ortamında PostgreSQL sunucusu bulunmadığı için gerçek migration ve entegrasyon testleri çalıştırılamadı. Frontend build doğrulanamadı: arşivdeki Windows node_modules Linux native Rollup paketini içermiyor; offline npm cache de eksik. Kendi Windows ortamınızda npm ci ile kurulum yapın. Node 26 üzerinde doğrudan test edilmedi.

Paket .git, node_modules, dist ve gerçek .env dosyaları içermez. Eski projenizi silmeden önce yedekleyin. Mevcut Git geçmişini korumak istiyorsanız dosyaları kendi çalışma kopyanıza uygulayın, .git klasörünü silmeyin.
