'use strict';
// İşlem türünün yapılış şekli (K-058): iş emri işlem sırasında "İçeride" ve "Fason" seçimlerinde farklı türler listelenir.
// production.operation_types: in_house_allowed (içeride yapılır), subcontract_allowed (fasonda yapılır); en az biri işaretli olmalı.
// Başlangıç değerleri (Tanımlar ekranından değiştirilebilir): "Fason sipariş" yalnız fason; talaşlı ve elle/diğer türler hem içeride hem fason;
// sipariş/sevk ve kontrol türleri yalnız içeride.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE production.operation_types
 ADD COLUMN in_house_allowed BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN subcontract_allowed BOOLEAN NOT NULL DEFAULT false;
UPDATE production.operation_types SET
 in_house_allowed = (code IS DISTINCT FROM 'subcontract_order'),
 subcontract_allowed = (code = 'subcontract_order' OR category IN ('machining', 'manual')) IS TRUE;
ALTER TABLE production.operation_types
 ADD CONSTRAINT operation_types_execution_check CHECK (in_house_allowed OR subcontract_allowed);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
