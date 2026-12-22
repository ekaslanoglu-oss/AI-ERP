'use strict';
module.exports={
 async up(q){await q.sequelize.transaction(t=>q.sequelize.query(`
 WITH p AS (
  INSERT INTO system.permissions(code,description) VALUES ('backups.recovery.execute','İzole ortamda yedekten veri kurtarma')
  ON CONFLICT(code) DO NOTHING RETURNING id
 ), links AS (
  INSERT INTO system.role_permissions(role_id,permission_id)
  SELECT r.id,p.id FROM system.roles r CROSS JOIN p WHERE r.code='system_admin'
  ON CONFLICT(role_id,permission_id) DO NOTHING RETURNING id,role_id,permission_id
 )
 INSERT INTO core.audit_logs(action,entity_type,entity_id,after,request_id,reason,actor_kind)
 SELECT 'system.permission.created','system.permissions',p.id::text,jsonb_build_object('code','backups.recovery.execute'),'migration:20261217000100-backup-recovery-permission','İzole kurtarma izni eklendi.','system' FROM p
 UNION ALL SELECT 'system.role-permission.granted','system.role_permissions',links.id::text,jsonb_build_object('role_id',links.role_id::text,'permission_id',links.permission_id::text),'migration:20261217000100-backup-recovery-permission','İzole kurtarma izni sistem yöneticisine verildi.','system' FROM links;
 `,{transaction:t}));},
 async down(q){await q.sequelize.transaction(t=>q.sequelize.query(`
 DELETE FROM system.role_permissions WHERE permission_id IN (SELECT id FROM system.permissions WHERE code='backups.recovery.execute');
 DELETE FROM system.permissions WHERE code='backups.recovery.execute';
 `,{transaction:t}));}
};
