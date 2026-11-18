'use strict';
// İmalat yöntemi iş emrinden kaldırıldı (K-069; K-040'ı değiştirir): yöntem artık her adımın "Yapılış"ında seçilir.
// 1) work_order_operations.execution: 'purchase' (Hazır alım) eklenir → Hazır alım, İmalat (in_house), Dış proses, Fason.
// 2) work_orders_released: üretime açık iş emrinde yöntem (method) artık zorunlu değil. method sütunu eski kayıtlar için durur, yeni plan yazmaz.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE production.work_order_operations
 DROP CONSTRAINT work_order_operations_execution_check,
 ADD CONSTRAINT work_order_operations_execution_check CHECK (execution IN ('purchase', 'in_house', 'subcontract', 'external_process'));
ALTER TABLE production.work_orders
 DROP CONSTRAINT work_orders_released,
 ADD CONSTRAINT work_orders_released CHECK ((released_at IS NULL) = (released_by IS NULL)
  AND (status <> 'released' OR (released_at IS NOT NULL AND material_ready_confirmed_at IS NOT NULL)));
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
