'use strict';
// İşlem türünde ölçü alınıp alınmadığı (K-073): "Görsel kontrol" gibi türlerde iş emri planında ölçü (karakteristik) tanımlanmaz,
// atölyede ölçüm istenmez, FRM-10'da kumpas formu basılmaz.
// production.operation_types.measurable: başlangıçta talaşlı ve kontrol türlerinde true, "Görsel kontrol"de false; Tanımlar ekranından değiştirilir.
// Ölçü yine yalnız talaşlı/kontrol kategorisinde geçerlidir; işaret kategoriyi genişletmez, yalnız daraltır.
// Henüz başlamamış "Görsel kontrol" adımlarına daha önce girilmiş ölçüler silinir (başlamamış adımda ölçüm değeri olamaz;
// yine de ölçüm kaydı olan karakteristiğe dokunulmaz). Başlamış/bitmiş adımlar olduğu gibi kalır.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE production.operation_types ADD COLUMN measurable BOOLEAN NOT NULL DEFAULT false;
UPDATE production.operation_types SET measurable = (category IN ('machining', 'inspection') AND lower(name) <> lower('Görsel kontrol'));
DELETE FROM production.work_order_characteristics ch
 USING production.work_order_operations op, production.operation_types ot
 WHERE op.id = ch.operation_id AND ot.id = op.operation_type_id AND op.status = 'planned' AND NOT ot.measurable
  AND NOT EXISTS (SELECT 1 FROM quality.measurements m WHERE m.characteristic_id = ch.id);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
