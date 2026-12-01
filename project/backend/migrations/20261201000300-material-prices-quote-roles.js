'use strict';
// Malzeme fiyat listesi izinleri teklif hazırlayan rollere de verilir (K-098, kullanıcı kararı 1 Aralık 2026).
// Teklif hazırlayan rol = sales.quotes.update izni olan rol (system_admin hariç; ona 20261201000200 verdi).
// Bu rollere settings.material-prices.read ve settings.material-prices.update eklenir; her bağ audit'e yazılır.
// Migration sonrası açılan yeni rollere izin Roller ekranından verilir. Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
WITH quote_roles AS (
 SELECT DISTINCT rp.role_id AS id FROM system.role_permissions rp
 JOIN system.permissions p ON p.id = rp.permission_id AND p.code = 'sales.quotes.update'
 JOIN system.roles r ON r.id = rp.role_id AND r.code <> 'system_admin'
), material_permissions AS (
 SELECT id FROM system.permissions WHERE code IN ('settings.material-prices.read', 'settings.material-prices.update')
), links AS (
 INSERT INTO system.role_permissions(role_id, permission_id)
 SELECT r.id, p.id FROM quote_roles r CROSS JOIN material_permissions p
 ON CONFLICT (role_id, permission_id) DO NOTHING
 RETURNING id, role_id, permission_id
)
INSERT INTO core.audit_logs(action, entity_type, entity_id, after, request_id, reason, actor_kind)
SELECT 'system.role-permission.granted', 'system.role_permissions', l.id::text,
 jsonb_build_object('role_id', l.role_id::text, 'permission_id', l.permission_id::text),
 'migration:20261201000300-material-prices-quote-roles', 'Malzeme fiyat listesi izinleri teklif hazırlayan rollere verildi.', 'system'
FROM links l;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
