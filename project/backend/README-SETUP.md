# ERP + MES Backend Kurulum

Bu paket Express + Sequelize başlangıç altyapısıdır. Mevcut plan dosyaları korunmuştur. Model/migration ve modül route dosyalarının çoğu henüz taslaktır ve API olarak bağlanmamıştır.

1. `npm install`
2. `.env.example` dosyasını `.env` olarak kopyala ve DATABASE_URL gir (opsiyonel, DB testi için gerekli).
3. `npm run dev`
4. `http://localhost:3000/api/health` adresini aç.
5. `http://localhost:3000/api/health/db` veritabanı bağlantısını test eder.

**Not:** `sequelize.sync()` çalıştırılmaz, tablolar oluşturulmaz. ERP endpointleri bilinçli olarak `501 NOT_IMPLEMENTED` döner. `src/worker.js` henüz aktif değildir.
