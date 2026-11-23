'use strict';
// Müşteri kodu ve teklif numarası (K-074, kullanıcı kararı 23 Kasım 2026):
// - Müşteri kodu yalnız unvanın ilk üç harfidir (SAG). Aynı üç harfle başlayan firmalar aynı kodu taşır; kod tekil değildir.
//   Var olan kodlar kısaltılır (ASE-001 → ASE).
// - Teklif numarası ön ek + '-' + en az 3 haneli sıra (SAG-001, SAG-002 …). Sayaç ön ek başınadır ve yıl başında sıfırlanmaz
//   (core.number_counters kind 'sales.quote:SAG', year 0); aynı ön eki taşıyan firmalar sayacı paylaşır, numara tekil kalır.
// - Gönderilmiş tekliflerin numarası değişmez (ASE20260001 gibi eski biçim geçerli kalır). Yeni sayaç, ön ekteki mevcut
//   teklif sayısından başlar: 3 teklifi olan ön ekin sıradaki teklifi -004 olur.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE sales.customers DROP CONSTRAINT customers_code_unique;
ALTER TABLE sales.customers DROP CONSTRAINT customers_code_check;
UPDATE sales.customers SET code = left(code, 3), updated_at = now() WHERE code <> left(code, 3);
ALTER TABLE sales.customers ADD CONSTRAINT customers_code_check CHECK (code ~ '^[A-Z]{3}$');
CREATE INDEX customers_code_idx ON sales.customers(code);
ALTER TABLE sales.quotes DROP CONSTRAINT quotes_number_check;
ALTER TABLE sales.quotes ADD CONSTRAINT quotes_number_check CHECK (number ~ '^[A-Z]{3}([0-9]{8,}|-[0-9]{3,})$');
INSERT INTO core.number_counters (kind, year, last_value)
 SELECT 'sales.quote:' || left(c.code, 3), 0, count(*)
 FROM sales.quotes q JOIN sales.customers c ON c.id = q.customer_id
 GROUP BY left(c.code, 3)
ON CONFLICT (kind, year) DO NOTHING;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
