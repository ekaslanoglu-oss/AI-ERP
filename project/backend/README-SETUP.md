# ERP + MES Backend Kurulum

ERP + MES sunucusu (Express + Sequelize + PostgreSQL). Hangi modülün çalıştığı `docs/v3/implementation-status.md` belgesindedir; yapılmamış uçlar 501 döner.

1. `npm install`
2. `.env.example` dosyasını `.env` olarak kopyala ve DATABASE_URL gir (opsiyonel, DB testi için gerekli).
3. `npm run dev`
4. `http://localhost:3000/api/health` adresini aç.
5. `http://localhost:3000/api/health/db` veritabanı bağlantısını test eder.

**Not:** `sequelize.sync()` çalıştırılmaz, tablolar oluşturulmaz. ERP endpointleri bilinçli olarak `501 NOT_IMPLEMENTED` döner. `src/worker.js` henüz aktif değildir.
