/** UYGULANDI: production.bom_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261218000500-part-revisions-routings-boms.js oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Reçete satırı: stok kartı + parça başı miktar (K-116)
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "bom_lines",
  "model": "BomLines",
  "purpose": "Reçete satırı: stok kartı + parça başı miktar (K-116)",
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
    { "name": "line_no", "type": "integer", "nullable": false },
    { "name": "item_id", "type": "bigint", "nullable": false },
    { "name": "quantity_per_part", "type": "numeric(18,4)", "nullable": false },
    { "name": "notes", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "bom_id", "target": "production.boms", "nullable": false, "onDelete": "CASCADE", "cardinality": "many-to-one" },
    { "field": "item_id", "target": "stock.items", "nullable": false, "onDelete": "RESTRICT", "cardinality": "many-to-one" }
  ],
  "constraints": ["UNIQUE (bom_id, line_no)","UNIQUE (bom_id, item_id)","quantity_per_part > 0"],
  "source": "K-116",
  "modelPath": "backend/src/models/production-bom-lines.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261218000500-part-revisions-routings-boms.js"
});
// BomLine modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.BomLine) return sequelize.models.BomLine;
 return sequelize.define('BomLine',{...commonAttributes(),
  bom_id:{...idField('bom_id')},
  line_no:{type:DataTypes.INTEGER,allowNull:false},
  item_id:{...idField('item_id')},
  quantity_per_part:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  notes:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'bom_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
