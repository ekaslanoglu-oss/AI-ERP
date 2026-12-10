/** UYGULANDI: production.part_revisions Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "part_revisions",
  "model": "PartRevisions",
  "purpose": "Parça revizyonu (resim revizyonu; dosya Q08 sonrası)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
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
    {
      "name": "revision",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "part_id",
      "target": "production.parts",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (part_id, COALESCE(revision, ''))",
    "drawing_version_id, status, released_* dosya/rota adımında"
  ],
  "source": "K-032; Adım 09",
  "modelPath": "backend/src/models/production-part-revisions.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261109000100-orders.js"
});
// PartRevision modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.PartRevision) return sequelize.models.PartRevision;
 return sequelize.define('PartRevision',{...commonAttributes(),
  part_id:{...idField('part_id')},
  revision:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'part_revisions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
