'use strict';
// Dış proses türü tekilliği (K-059): aynı ad, farklı aşamada (talaşlı imalat öncesi / sonrası) ayrı kayıt olabilir.
// external.process_types: UNIQUE lower(name) yerine UNIQUE (lower(name), default_stage). Dizin adı aynı kalır (hata eşlemesi değişmez).
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
DROP INDEX external.process_types_name_unique;
CREATE UNIQUE INDEX process_types_name_unique ON external.process_types (lower(name), default_stage);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
