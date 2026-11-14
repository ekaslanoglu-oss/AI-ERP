'use strict';
// Kalite kararı izni (K-055): ilk parça ölçümü ve kararı, adet kaydı kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı ve yeniden işlem
// kontrolü artık ayrı bir kalite iznine bağlıdır; atölye terminali hesabı bu işlemleri yapamaz (kalite kendi hesabını kullanır).
// 1) quality.inspections.decide izni: yalnız system_admin rolü varsa eklenir ve o role verilir.
// 2) production.shop-floor.use açıklaması yeni kapsamına göre düzeltilir.
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
WITH admin_role AS (
 SELECT id FROM system.roles WHERE code = 'system_admin'
), new_permission AS (
 INSERT INTO system.permissions(code, description)
 SELECT 'quality.inspections.decide', 'Kalite işlemleri (kalite personelinin PIN''iyle): ilk parça ölçümü ve kararı, adet kaydı kontrol onayı, kontrol adımı kaydı, uygunsuzluk kararı ve yeniden işlem kontrolü'
 WHERE EXISTS (SELECT 1 FROM admin_role)
 ON CONFLICT (code) DO NOTHING
 RETURNING id, code, description
), link AS (
 INSERT INTO system.role_permissions(role_id, permission_id)
 SELECT r.id, p.id FROM admin_role r CROSS JOIN new_permission p
 ON CONFLICT (role_id, permission_id) DO NOTHING
 RETURNING id, role_id, permission_id
), described AS (
 UPDATE system.permissions SET description = 'Atölye ekranı: personel PIN''iyle adım başlatma, adet kaydı ve adım bitirme'
 WHERE code = 'production.shop-floor.use'
 RETURNING id, code, description
)
INSERT INTO core.audit_logs(action, entity_type, entity_id, after, request_id, reason, actor_kind)
SELECT 'system.permission.created', 'system.permissions', p.id::text,
 jsonb_build_object('code', p.code, 'description', p.description),
 'migration:20261115000100-quality-decide', 'Kalite kararı izni eklendi (K-055).', 'system'
FROM new_permission p
UNION ALL
SELECT 'system.role-permission.granted', 'system.role_permissions', l.id::text,
 jsonb_build_object('role_id', l.role_id::text, 'permission_id', l.permission_id::text, 'permission_code', 'quality.inspections.decide'),
 'migration:20261115000100-quality-decide', 'Kalite kararı izni system_admin rolüne verildi (geçici; Q13).', 'system'
FROM link l
UNION ALL
SELECT 'system.permission.updated', 'system.permissions', d.id::text,
 jsonb_build_object('code', d.code, 'description', d.description),
 'migration:20261115000100-quality-decide', 'Atölye ekranı izninin açıklaması kapsamına göre düzeltildi (K-055).', 'system'
FROM described d;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
