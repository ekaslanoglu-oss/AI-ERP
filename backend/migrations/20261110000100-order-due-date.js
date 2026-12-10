'use strict';
// Sipariş termini (Adım 09 eki, kullanıcı kararı 9 Kasım 2026): termin siparişin üst kısmında tek yerde; kalem termini isteğe bağlı.
// 1) sales.orders'a due_date (sipariş termini) ve original_due_date (onaydaki ilk termin) eklenir.
// 2) Mevcut siparişler: sipariş termini = kalemlerin en erken termini, ilk termin = kalemlerin en erken ilk termini.
// 3) Termini ve ilk termini sipariş terminiyle aynı olan kalemlerin kendi tarihi boşaltılır (sipariş terminine uyar);
//    farklı tarihli kalemler kendi termini olarak kalır.
// 4) Onaylı siparişte sipariş termini zorunludur (CHECK). Etkin termin = COALESCE(kalem termini, sipariş termini).
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`ALTER TABLE sales.orders ADD COLUMN due_date DATE NULL, ADD COLUMN original_due_date DATE NULL;
UPDATE sales.orders o SET due_date = x.due, original_due_date = x.original
FROM (SELECT order_id, min(due_date) AS due, min(original_due_date) AS original FROM sales.order_lines GROUP BY order_id) x
WHERE x.order_id = o.id;
UPDATE sales.order_lines l SET due_date = NULL, original_due_date = NULL, version = l.version + 1, updated_at = now()
FROM sales.orders o
WHERE o.id = l.order_id AND l.due_date = o.due_date AND l.original_due_date IS NOT DISTINCT FROM o.original_due_date;
ALTER TABLE sales.orders
 ADD CONSTRAINT orders_confirmed_due CHECK (confirmed_at IS NULL OR (due_date IS NOT NULL AND original_due_date IS NOT NULL)),
 ADD CONSTRAINT orders_original_due CHECK (original_due_date IS NULL OR due_date IS NOT NULL);
INSERT INTO core.audit_logs(action, entity_type, entity_id, after, request_id, reason, actor_kind)
SELECT 'sales.order.due-date-migrated', 'sales.orders', o.id::text,
 jsonb_build_object('due_date', o.due_date, 'original_due_date', o.original_due_date),
 'migration:20261110000100-order-due-date', 'Termin sipariş üst bilgisine taşındı (kalemlerin en erken termini).', 'system'
FROM sales.orders o WHERE o.due_date IS NOT NULL;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
