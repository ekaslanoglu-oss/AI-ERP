'use strict';
// Teklif kaleminde malzeme cinsi ve ham ölçü (K-102). Ölçü teklif / sipariş / stok kartındaki ortak biçimdedir (Çubuk "Ø30 x 120 mm",
// Levha "10 x 200 x 300"). Teklif siparişe dönüşünce sipariş kaleminin malzeme cinsi ve ölçüsü buradan gelir (yoksa parça kartından).
// Maliyet hesaplamadaki malzeme satırı bu değerlerle Tanımlar → Malzeme fiyatları listesinden yoğunluk ve kg fiyatını kullanır (ekran).
// Mevcut kalemlerde iki alan boş kalır; tablo değişikliği yalnız sütun eklemedir.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE sales.quote_lines
 ADD COLUMN material_grade TEXT NULL CHECK (material_grade IS NULL OR length(material_grade) BETWEEN 1 AND 100),
 ADD COLUMN material_size TEXT NULL CHECK (material_size IS NULL OR length(material_size) BETWEEN 1 AND 100);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
