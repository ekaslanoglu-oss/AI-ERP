'use strict';
// İşlemde takım listesi (yol haritası 3. madde; firma mimari belgesi "tezgâh grubu, ... ve takım listesi bağlanır"; K-086).
// Talaşlı adımın föyüne kesici takım ve tutucu listesi: depodaki stok kartından seçilir; kayıt anında kod, ad ve boyut föye kopyalanır
// (kart sonradan değişse de iş emrindeki takım izlenebilir kalır). En çok 30 satır.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.query(`ALTER TABLE production.work_order_operation_sheets
 ADD COLUMN tools JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tools) = 'array' AND jsonb_array_length(tools) <= 30);`);
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
