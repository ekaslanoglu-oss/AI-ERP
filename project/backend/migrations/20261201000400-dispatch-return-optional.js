'use strict';
// Dış proses gönderiminde beklenen dönüş tarihi isteğe bağlı (kullanıcı kararı, 1 Aralık 2026; K-076 değişikliği).
// external.dispatches.expected_return_on NULL olabilir; dolu ise gidiş tarihinden önce olamaz (mevcut CHECK NULL'da geçer).
// Tarihi boş gönderim gecikmiş sayılmaz. Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`ALTER TABLE external.dispatches ALTER COLUMN expected_return_on DROP NOT NULL;`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
