/** UYGULANDI: production.routings Model.init eşdeğeri. Tabloyu yalnız migration 20261218000500-part-revisions-routings-boms.js oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Parça revizyonunun standart işlem sırası: bir iş emri planının kopyası (JSONB), iş emri hazırlığında şablon kaynağı (K-116)
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "routings",
  "model": "Routings",
  "purpose": "Parça revizyonunun standart işlem sırası: bir iş emri planının kopyası (JSONB), iş emri hazırlığında şablon kaynağı (K-116)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    { "name": "source_work_order_id", "type": "bigint", "nullable": false },
    { "name": "operations", "type": "jsonb", "nullable": false },
    { "name": "notes", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "part_revision_id", "target": "production.part_revisions", "nullable": false, "onDelete": "RESTRICT", "cardinality": "many-to-one" },
    { "field": "source_work_order_id", "target": "production.work_orders", "nullable": false, "onDelete": "RESTRICT", "cardinality": "many-to-one" }
  ],
  "constraints": ["UNIQUE (part_revision_id)","jsonb_array_length(operations) BETWEEN 1 AND 60"],
  "source": "K-116",
  "modelPath": "backend/src/models/production-routings.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261218000500-part-revisions-routings-boms.js"
});
// Routing modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Routing) return sequelize.models.Routing;
 return sequelize.define('Routing',{...commonAttributes(),
  part_revision_id:{...idField('part_revision_id')},
  source_work_order_id:{...idField('source_work_order_id')},
  operations:{type:DataTypes.JSONB,allowNull:false},
  notes:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'routings',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
