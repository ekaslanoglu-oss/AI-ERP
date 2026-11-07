'use strict';
// Teklif maliyet türleri (Adım 08 eki, iş akışı belgesi v1.2):
// 1) kind'a 'tooling' (takım) ve 'overhead' (genel gider) eklenir.
// 2) basis'e 'percent' eklenir: yalnız genel giderde; quantity = yüzde (0–1000), unit_cost = 0. Doğrudan birim maliyetin yüzdesi olarak eklenir.
// Mevcut satırlar değişmez (eski değerler yeni listede de geçerli). Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`ALTER TABLE sales.quote_cost_components DROP CONSTRAINT quote_cost_components_kind_check;
ALTER TABLE sales.quote_cost_components DROP CONSTRAINT quote_cost_components_basis_check;
ALTER TABLE sales.quote_cost_components
 ADD CONSTRAINT quote_cost_components_kind_check CHECK (kind IN ('setup', 'machining', 'material', 'external_process', 'tooling', 'overhead', 'other')),
 ADD CONSTRAINT quote_cost_components_basis_check CHECK (basis IN ('per_piece', 'per_lot', 'percent')),
 ADD CONSTRAINT quote_cost_components_percent CHECK (basis <> 'percent' OR (kind = 'overhead' AND quantity <= 1000 AND unit_cost = 0));
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
