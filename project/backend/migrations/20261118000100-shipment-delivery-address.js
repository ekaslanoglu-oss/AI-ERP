'use strict';
// Sevkiyat teslimat adresi: sevkiyat hazırlanırken müşterinin Sevk adresi (yoksa Fatura adresi) önerilir, kullanıcı değiştirebilir.
// Adres sevkiyat kaydına kopyalanır; müşteri adresi sonradan değişse de sevk belgesi değişmez. Eski kayıtlarda boş kalır.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE sales.shipments
 ADD COLUMN delivery_address TEXT NULL CHECK (delivery_address IS NULL OR length(delivery_address) BETWEEN 1 AND 1000);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
