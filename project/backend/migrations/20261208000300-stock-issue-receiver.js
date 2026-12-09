'use strict';
// Depodan çıkışta teslim alan personel (K-103). Malzeme çıkış fişi (stock.issues) ve yarı mamul üretime verme (stock.wip_issues) artık serbest isim yerine
// personel kaydına bağlanır; teslim alan kendi atölye PIN'iyle onaylar (PIN doğrulaması servis katmanında, users modülünün deneme sınırı ve kilidiyle).
// Eski kayıtlarda yalnız received_by metni vardır; yeni kayıtlarda received_by personelin adıdır (görünüm sürekliliği için) ve received_by_staff_id doludur.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE stock.issues ADD COLUMN received_by_staff_id BIGINT NULL REFERENCES system.staff(id) ON DELETE RESTRICT;
ALTER TABLE stock.wip_issues ADD COLUMN received_by_staff_id BIGINT NULL REFERENCES system.staff(id) ON DELETE RESTRICT;
CREATE INDEX issues_received_by_staff_idx ON stock.issues(received_by_staff_id) WHERE received_by_staff_id IS NOT NULL;
CREATE INDEX wip_issues_received_by_staff_idx ON stock.wip_issues(received_by_staff_id) WHERE received_by_staff_id IS NOT NULL;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
