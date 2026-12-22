'use strict';
// OEE raporu (Adım 41, K-127). Tablo eklenmez: rapor duruş kayıtlarından (mes.downtime_logs), adet kayıtlarından ve föy sürelerinden anlık hesaplanır.
// Tek izin (mes.oee.read): yalnız system_admin rolü varsa eklenir ve audit'e yazılır (temiz test DB'sinde izin tablosu boş kalır).
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
WITH admin_role AS (
 SELECT id FROM system.roles WHERE code = 'system_admin'
), new_permissions AS (
 INSERT INTO system.permissions(code, description)
 SELECT v.code, v.description FROM (VALUES
  ('mes.oee.read', 'OEE raporunu görüntüleme')
 ) AS v(code, description)
 WHERE EXISTS (SELECT 1 FROM admin_role)
 ON CONFLICT (code) DO NOTHING
 RETURNING id, code, description
), links AS (
 INSERT INTO system.role_permissions(role_id, permission_id)
 SELECT r.id, p.id FROM admin_role r CROSS JOIN new_permissions p
 ON CONFLICT (role_id, permission_id) DO NOTHING
 RETURNING id, role_id, permission_id
)
INSERT INTO core.audit_logs(action, entity_type, entity_id, after, request_id, reason, actor_kind)
SELECT 'system.permission.created', 'system.permissions', p.id::text,
 jsonb_build_object('code', p.code, 'description', p.description),
 'migration:20261222000500-oee-permission', 'OEE raporu izni eklendi.', 'system'
FROM new_permissions p
UNION ALL
SELECT 'system.role-permission.granted', 'system.role_permissions', l.id::text,
 jsonb_build_object('role_id', l.role_id::text, 'permission_id', l.permission_id::text),
 'migration:20261222000500-oee-permission', 'OEE raporu izni system_admin rolüne verildi (geçici; Q13).', 'system'
FROM links l;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
