'use strict';
// Satın alma yalnız malzeme değildir (K-111): sipariş kalemi türü.
// 1) purchasing.order_lines.kind: material (stok kartı; depoda mal kabul), part (hazır parça; iş emrine bağlı), subcontract (fason; iş emri adımına bağlı,
//    malzeme bizden / tedarikçiden), external_process (dış proses; iş emri adımına bağlı), service (hizmet / diğer; serbest açıklama, "tamamlandı" ile kapanır).
//    item_id yalnız malzeme kaleminde zorunlu; iş emri / adım / açıklama / malzeme kaynağı türe göre (CHECK). Mevcut kalemler 'material' olur.
// 2) external.dispatches.purchase_order_line_id (isteğe bağlı): dış proses / fason gönderimi bir sipariş kalemine bağlanabilir; material_from:
//    'ours' (malzeme bizden gönderildi) veya 'supplier' (malzeme tedarikçide; fiziksel gönderim yok, yalnız gelen parça beklenir).
// Aynı anda yalnız bir migration runner çalıştırılmalı.
module.exports = {
 async up(queryInterface) {
  await queryInterface.sequelize.transaction(async transaction => {
   await queryInterface.sequelize.query(`
ALTER TABLE purchasing.order_lines
 ADD COLUMN kind TEXT NOT NULL DEFAULT 'material' CHECK (kind IN ('material', 'part', 'subcontract', 'external_process', 'service')),
 ADD COLUMN work_order_id BIGINT NULL REFERENCES production.work_orders(id) ON DELETE RESTRICT,
 ADD COLUMN operation_id BIGINT NULL REFERENCES production.work_order_operations(id) ON DELETE RESTRICT,
 ADD COLUMN description TEXT NULL CHECK (description IS NULL OR length(description) BETWEEN 1 AND 300),
 ADD COLUMN material_from TEXT NULL CHECK (material_from IS NULL OR material_from IN ('ours', 'supplier')),
 ADD COLUMN completed_at TIMESTAMPTZ NULL,
 ADD COLUMN completed_by BIGINT NULL REFERENCES system.users(id) ON DELETE RESTRICT,
 ALTER COLUMN item_id DROP NOT NULL;
ALTER TABLE purchasing.order_lines ADD CONSTRAINT purchase_order_lines_kind_fields CHECK (
 (kind = 'material' AND item_id IS NOT NULL AND work_order_id IS NULL AND operation_id IS NULL AND material_from IS NULL)
 OR (kind = 'part' AND item_id IS NULL AND request_id IS NULL AND work_order_id IS NOT NULL AND description IS NOT NULL AND material_from IS NULL)
 OR (kind = 'subcontract' AND item_id IS NULL AND request_id IS NULL AND operation_id IS NOT NULL AND work_order_id IS NOT NULL AND material_from IS NOT NULL)
 OR (kind = 'external_process' AND item_id IS NULL AND request_id IS NULL AND operation_id IS NOT NULL AND work_order_id IS NOT NULL AND material_from IS NULL)
 OR (kind = 'service' AND item_id IS NULL AND request_id IS NULL AND work_order_id IS NULL AND operation_id IS NULL AND description IS NOT NULL AND material_from IS NULL));
ALTER TABLE purchasing.order_lines ADD CONSTRAINT purchase_order_lines_completed CHECK (
 (completed_at IS NULL) = (completed_by IS NULL) AND (completed_at IS NULL OR kind = 'service'));
CREATE INDEX purchase_order_lines_operation_idx ON purchasing.order_lines(operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX purchase_order_lines_work_order_idx ON purchasing.order_lines(work_order_id) WHERE work_order_id IS NOT NULL;
ALTER TABLE external.dispatches
 ADD COLUMN purchase_order_line_id BIGINT NULL REFERENCES purchasing.order_lines(id) ON DELETE RESTRICT,
 ADD COLUMN material_from TEXT NOT NULL DEFAULT 'ours' CHECK (material_from IN ('ours', 'supplier'));
CREATE INDEX dispatches_purchase_order_line_idx ON external.dispatches(purchase_order_line_id) WHERE purchase_order_line_id IS NOT NULL;
`, { transaction });
  });
 },
 async down() { throw new Error('Bu migration otomatik geri alınmaz. Düzeltme için yeni migration yazın; boş test DB yeniden oluşturulabilir.'); }
};
