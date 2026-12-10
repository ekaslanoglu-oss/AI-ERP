'use strict';
module.exports={
 async up(q){
  await q.sequelize.transaction(async transaction=>{
   await q.sequelize.query(`
ALTER TABLE external.dispatches
 ADD COLUMN lost_quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
 ADD COLUMN loss_reason TEXT,
 ADD COLUMN loss_by BIGINT REFERENCES system.users(id) ON DELETE RESTRICT,
 ADD CONSTRAINT dispatch_loss_consistent CHECK (
  (lost_quantity=0 AND loss_reason IS NULL AND loss_by IS NULL)
  OR (lost_quantity>0 AND lost_quantity<=quantity AND status='closed' AND closed_at IS NOT NULL
      AND loss_by IS NOT NULL AND loss_reason IS NOT NULL AND length(btrim(loss_reason)) BETWEEN 1 AND 1000)
 );
WITH p AS (
 INSERT INTO system.permissions(code,description) VALUES('external.dispatches.close-loss','Dış proses gönderiminde kalan miktarı gerekçeli kayıp olarak kapatma')
 ON CONFLICT(code) DO NOTHING RETURNING id,code,description
), links AS (
 INSERT INTO system.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM system.roles r CROSS JOIN p WHERE r.code='system_admin'
 ON CONFLICT(role_id,permission_id) DO NOTHING RETURNING id,role_id,permission_id
)
INSERT INTO core.audit_logs(action,entity_type,entity_id,after,request_id,reason,actor_kind)
 SELECT 'system.permission.created','system.permissions',p.id::text,jsonb_build_object('code',p.code,'description',p.description),'migration:20261214000100-dispatch-loss','Kayıp kapatma izni eklendi.','system' FROM p
 UNION ALL SELECT 'system.role-permission.granted','system.role_permissions',links.id::text,jsonb_build_object('role_id',links.role_id::text,'permission_id',links.permission_id::text),'migration:20261214000100-dispatch-loss','Kayıp kapatma izni sistem yöneticisine verildi.','system' FROM links;

`,{transaction});
  });
 },
 async down(q){
  await q.sequelize.transaction(async transaction=>{
   await q.sequelize.query(`
LOCK TABLE external.dispatches IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM external.dispatches WHERE lost_quantity>0) THEN
  RAISE EXCEPTION 'Kayıp geçmişi var. Veri kaybını önlemek için geri alma durduruldu.';
 END IF;
END $$;
DELETE FROM system.role_permissions WHERE permission_id IN (SELECT id FROM system.permissions WHERE code='external.dispatches.close-loss');
DELETE FROM system.permissions WHERE code='external.dispatches.close-loss';
ALTER TABLE external.dispatches DROP CONSTRAINT dispatch_loss_consistent, DROP COLUMN lost_quantity, DROP COLUMN loss_reason, DROP COLUMN loss_by;
`,{transaction});
  });
 }
};
