'use strict';
// Satın alma siparişinde birim fiyat isteğe bağlı (K-110): talep / sipariş anında fiyat çoğu zaman bilinmez, tedarikçi sonradan bildirir.
// purchasing.order_lines.unit_price NULL olabilir (NULL = fiyat henüz yok; 0 = bedelsiz). Fiyat taslakta düzenlemeyle, onaylı / gönderilmiş / teslim alınmış
// siparişte ayrı "fiyat gir" komutuyla yazılır. Toplam yalnız fiyatı olan kalemlerden hesaplanır. Mevcut kayıtlar değişmez.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`ALTER TABLE purchasing.order_lines ALTER COLUMN unit_price DROP NOT NULL;`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
