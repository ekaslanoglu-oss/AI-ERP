'use strict';
// Sipariş kaleminde malzeme standardı (ör. AMS 4078, EN 573-3): "Bilgiler"de malzeme cinsinin yanında girilir; iş emri, atölye ve FRM-10'da
// malzeme bilgisiyle birlikte görünür. İsteğe bağlı, en çok 100 karakter.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE sales.order_lines
 ADD COLUMN material_standard TEXT NULL CHECK (material_standard IS NULL OR length(material_standard) BETWEEN 1 AND 100);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
