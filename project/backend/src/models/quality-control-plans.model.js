/** UYGULANDI: quality.control_plans Model.init eşdeğeri. Tabloyu yalnız migration 20261128000100-control-plans oluşturur. */
import { DataTypes } from 'sequelize';
// Balon listesi başlığı (K-090): parça resim revizyonu başına tek kayıt; ekranda "Balon listesi".
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "control_plans",
  "model": "ControlPlan",
  "purpose": "Parça revizyonunun balon listesi başlığı (sürüm, not)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "part_revision_id","type": "bigint","nullable": false},
    {"name": "notes","type": "text","nullable": true},
    {"name": "drawing_name","type": "text","nullable": true},
    {"name": "drawing_sha256","type": "text","nullable": true},
    {"name": "drawing_pages","type": "integer","nullable": true}
  ],
  "relations": [
    {"field": "part_revision_id","target": "production.part_revisions","onDelete": "RESTRICT"}
  ],
  "constraints": ["part_revision_id tekil (revizyon başına bir liste)","balonlanan PDF alanları (ad, SHA-256, sayfa) hepsi dolu ya da boş; resim saklanmaz (20261128000200)"],
  "source": "K-090 (kullanıcı kararı, 27 Kasım 2026)",
  "modelPath": "backend/src/models/quality-control-plans.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000100-control-plans.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ControlPlan) return sequelize.models.ControlPlan;
 const i=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('ControlPlan',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),updated_by:i(true),
  version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},part_revision_id:i(false),notes:{type:DataTypes.TEXT,allowNull:true},
  // Balonlanan PDF (K-091; migration 20261128000200): yalnız ad, özet ve sayfa sayısı.
  drawing_name:{type:DataTypes.TEXT,allowNull:true},drawing_sha256:{type:DataTypes.TEXT,allowNull:true},drawing_pages:{type:DataTypes.INTEGER,allowNull:true},
 },{sequelize,schema:'quality',tableName:'control_plans',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
