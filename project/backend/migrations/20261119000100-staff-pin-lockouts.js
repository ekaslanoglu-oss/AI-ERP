'use strict';
// Atölye PIN'i sıkılaştırma (K-071): ardışık kilit sayısı. Her kilitte artar; kilit süresi buna göre katlanır (15, 30, en çok 60 dk).
// Doğru PIN, yöneticinin PIN vermesi veya kilidi açması sıfırlar. Mevcut personel 0 ile başlar.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE system.staff
 ADD COLUMN pin_lockouts INTEGER NOT NULL DEFAULT 0 CHECK (pin_lockouts BETWEEN 0 AND 100);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
