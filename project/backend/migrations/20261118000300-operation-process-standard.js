'use strict';
// Sipariş dış prosesleri iş emrine bağlı (K-070): iş emrindeki her dış proses adımına uygulanacak standart yazılır
// (ör. MIL-A-8625 Tip II, AMS 2770). Yalnız dış proses adımında; üretime açmadan önce zorunluluğu serviste denetlenir. Eski adımlarda boş kalır.
// Siparişteki dış prosese de standart yazılabilir; iş emrine eklenen dış proses adımına kendiliğinden gelir.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE production.work_order_operations
 ADD COLUMN process_standard TEXT NULL CHECK (process_standard IS NULL OR length(process_standard) BETWEEN 1 AND 200),
 ADD CONSTRAINT work_order_operations_process_standard CHECK (process_standard IS NULL OR execution = 'external_process');
ALTER TABLE sales.order_line_processes
 ADD COLUMN standard TEXT NULL CHECK (standard IS NULL OR length(standard) BETWEEN 1 AND 200);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
