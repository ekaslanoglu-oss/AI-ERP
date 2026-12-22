/** UYGULANDI: production.boms Model.init eşdeğeri. Tabloyu yalnız migration 20261218000500-part-revisions-routings-boms.js oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Parça revizyonunun reçetesi (malzeme listesi başlığı; satırlar production.bom_lines) (K-116)
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "boms",
  "model": "Boms",
  "purpose": "Parça revizyonunun reçetesi (malzeme listesi başlığı; satırlar production.bom_lines) (K-116)",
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
    { "name": "notes", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "part_revision_id", "target": "production.part_revisions", "nullable": false, "onDelete": "RESTRICT", "cardinality": "many-to-one" }
  ],
  "constraints": ["UNIQUE (part_revision_id)"],
  "source": "K-116",
  "modelPath": "backend/src/models/production-boms.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261218000500-part-revisions-routings-boms.js"
});
// Bom modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Bom) return sequelize.models.Bom;
 return sequelize.define('Bom',{...commonAttributes(),
  part_revision_id:{...idField('part_revision_id')},
  notes:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'boms',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
