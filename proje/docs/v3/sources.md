## 21 Resmi teknik doğrulama kaynakları

26 Ekim 2026 incelemesinde erişilen kaynaklar. Bu kaynaklar mimari tercihlerimizin tamamını onaylayan belgeler değil, belirli araç davranışlarını doğrulayan referanslardır.

- **T1 Sequelize v6 Transactions:** https://sequelize.org/docs/v6/other-topics/transactions/ — managed transaction, açık transaction seçeneği, lock ve skipLocked.
- **T2 Sequelize v6 Optimistic Locking:** https://sequelize.org/docs/v6/other-topics/optimistic-locking/ — varsayılan olarak kapalı version denetimi.
- **T3 BullMQ Job IDs:** https://docs.bullmq.io/guide/jobs/job-ids — custom ID içinde `:` kullanılmaması; silinen job sonrasında aynı kimliğin yeniden eklenebilmesi.
- **T4 PostgreSQL Partitioning:** https://www.postgresql.org/docs/current/ddl-partitioning.html — partition üzerinde unique/PK kısıtının bölümleme anahtarlarını içermesi; eksik partition’a insert başarısızlığı.
- **T5 Redis Pub/Sub:** https://redis.io/docs/latest/develop/pubsub/ — at-most-once teslim; bağlantısız alıcıya kalıcı yeniden oynatma sağlamaz.
- **T6 KVKK anonim hale getirme açıklaması:** https://www.kvkk.gov.tr/Icerik/2038/kisisel-verilerin-silinmesi-yok-edilmesi-veya-anonim-hale-getirilmesi — başka verilerle eşleştirme sonucunda da kişiyle ilişkilendirilememe ölçütü. Uygulama/hukuki kapsam uzman değerlendirmesi gerektirir.
- **T7 MDN Set-Cookie:** https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie — SameSite, Secure ve cookie gönderimi.
- **T8 Sequelize v6 Migrations:** https://sequelize.org/docs/v6/other-topics/migrations/ — migration up/down; DDL için queryInterface/SQL.
- **T9 Express Error Handling:** https://expressjs.com/en/guide/error-handling/ — Express hata middleware’i ve Promise hatalarının yönlendirilmesi.
- **T10 Sequelize Model API:** https://sequelize.org/api/v6/class/src/model.js~model — model tanımı ve schema seçenekleri.

