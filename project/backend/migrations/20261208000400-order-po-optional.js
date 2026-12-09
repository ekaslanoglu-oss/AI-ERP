'use strict';
// Müşteri sipariş no (PO) sonradan gelebilir (K-105): müşteri siparişi onaylar, PO numarasını sonra gönderir ama üretimin başlamasını ister.
// sales.orders.customer_po boş olabilir; doluysa eski uzunluk kısıtı ve müşteri başına tekillik (orders_customer_po_unique, iptal hariç) aynen geçerlidir.
// PO onaydan sonra bir kez girilir (servis); PO'suz siparişin iş emri sevk edilemez (sevkiyat servisi).
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`ALTER TABLE sales.orders ALTER COLUMN customer_po DROP NOT NULL;`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
