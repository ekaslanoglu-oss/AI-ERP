'use strict';
// Kritik ölçü takibi (K-145; AS9100 8.1.3, 8.5.1).
// 1) quality.characteristics.key_interval: balon listesindeki kritik ölçü kaç parçada bir ölçülür (boş: sistem ayarındaki varsayılan).
// 2) production.work_order_characteristics.is_key / key_interval: iş emrine kopyalanan işaret ve sıklık. Var olan kayıtlar işaretsiz kalır (eski kuralla biter).
// 3) production.parts.is_critical: kritik parça işareti (yalnız gösterim).
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.query(`
ALTER TABLE quality.characteristics ADD COLUMN key_interval INTEGER NULL,
 ADD CONSTRAINT characteristics_key_interval CHECK (key_interval IS NULL OR (is_key AND key_interval BETWEEN 1 AND 1000));
ALTER TABLE production.work_order_characteristics ADD COLUMN is_key BOOLEAN NOT NULL DEFAULT false, ADD COLUMN key_interval INTEGER NULL,
 ADD CONSTRAINT work_order_characteristics_key_interval CHECK (is_key = (key_interval IS NOT NULL) AND (key_interval IS NULL OR key_interval BETWEEN 1 AND 1000));
ALTER TABLE production.parts ADD COLUMN is_critical BOOLEAN NOT NULL DEFAULT false;
`);
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
