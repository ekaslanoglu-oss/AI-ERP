'use strict';
// Sipariş formu (müşteriye sipariş onayı çıktısı) doküman bilgileri: core.company_profile'a form kodu, yayın tarihi ve revizyon.
// Teklif (form_*) ve iş emri (wo_form_*) alanlarıyla aynı kurallar. Değerler Firma bilgileri ekranından girilir; varsayılan yok.
// İzin eklenmez. Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE core.company_profile
 ADD COLUMN order_form_code TEXT NULL CHECK (order_form_code IS NULL OR length(order_form_code) BETWEEN 1 AND 30),
 ADD COLUMN order_form_published_on DATE NULL,
 ADD COLUMN order_form_revision TEXT NULL CHECK (order_form_revision IS NULL OR length(order_form_revision) BETWEEN 1 AND 30);
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
