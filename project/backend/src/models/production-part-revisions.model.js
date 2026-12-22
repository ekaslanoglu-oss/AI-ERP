/** UYGULANDI: production.part_revisions Model.init eşdeğeri. Tabloyu yalnız migration 20261109000100-orders.js oluşturur; 20261218000500-part-revisions-routings-boms.js genişletir. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { idField, commonAttributes } from './identity-common.js';
// Parça revizyonu (resim revizyonu; dosya Q08 sonrası). Durum taslak → yayında → geçersiz (K-116)
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "part_revisions",
  "model": "PartRevisions",
  "purpose": "Parça revizyonu (resim revizyonu; dosya Q08 sonrası). Durum taslak → yayında → geçersiz (K-116)",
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
    { "name": "revision", "type": "text", "nullable": true },
    { "name": "status", "type": "text", "nullable": false },
    { "name": "notes", "type": "text", "nullable": true },
    { "name": "released_at", "type": "timestamptz", "nullable": true },
    { "name": "released_by", "type": "bigint", "nullable": true },
    { "name": "obsoleted_at", "type": "timestamptz", "nullable": true },
    { "name": "obsoleted_by", "type": "bigint", "nullable": true },
    { "name": "obsolete_reason", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "part_id", "target": "production.parts", "nullable": false, "onDelete": "RESTRICT", "cardinality": "many-to-one" }
  ],
  "constraints": ["UNIQUE (part_id, COALESCE(revision, ''))","status IN ('draft','released','obsolete')","part_revisions_obsolete: obsolete ⇔ obsoleted_at ⇔ obsolete_reason; released_at ⇔ released_by"],
  "source": "K-032; Adım 09; K-116 (durum)",
  "modelPath": "backend/src/models/production-part-revisions.model.js",
  "ownerModules": [
    "production"
  ],
  "migration": "20261109000100-orders.js",
  "alteredBy": ["20261218000500-part-revisions-routings-boms.js"]
});
// PartRevision modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.PartRevision) return sequelize.models.PartRevision;
 return sequelize.define('PartRevision',{...commonAttributes(),
  part_id:{...idField('part_id')},
  revision:{type:DataTypes.TEXT,allowNull:true},
  // K-116 (migration 20261218000500-part-revisions-routings-boms.js).
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'released'},
  notes:{type:DataTypes.TEXT,allowNull:true},
  released_at:{type:DataTypes.DATE,allowNull:true},
  released_by:{...idField('released_by'),allowNull:true},
  obsoleted_at:{type:DataTypes.DATE,allowNull:true},
  obsoleted_by:{...idField('obsoleted_by'),allowNull:true},
  obsolete_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'production',tableName:'part_revisions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
