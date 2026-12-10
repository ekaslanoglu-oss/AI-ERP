/** UYGULANDI: quality.capa_evidence Model.init eşdeğeri. Tabloyu yalnız migration 20261128000300-corrective-actions oluşturur. */
import { DataTypes } from 'sequelize';
// DÖF kanıtı (K-094): metin notu ve belge yeri; yalnız eklenir (DB tetikleyicisi değişikliği/silmeyi reddeder). Dosya yüklenmez (28 Kasım kararı).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "capa_evidence",
  "model": "CapaEvidence",
  "purpose": "Faaliyet ve etkinlik kanıtı (not, belge yeri)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "action_id","type": "bigint","nullable": false},
    {"name": "step_code","type": "text","nullable": true},
    {"name": "kind","type": "text","nullable": false},
    {"name": "note","type": "text","nullable": false},
    {"name": "reference","type": "text","nullable": true}
  ],
  "relations": [{"field": "action_id","target": "quality.corrective_actions","onDelete": "RESTRICT"}],
  "constraints": ["yalnız eklenir (tetikleyici)","kind yalnız note (dosya sonradan)"],
  "source": "K-094 (kullanıcı kararı, 27–28 Kasım 2026)",
  "modelPath": "backend/src/models/quality-capa-evidence.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000300-corrective-actions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CapaEvidence) return sequelize.models.CapaEvidence;
 return sequelize.define('CapaEvidence',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:false},
  action_id:{type:DataTypes.BIGINT,allowNull:false},step_code:{type:DataTypes.TEXT,allowNull:true},kind:{type:DataTypes.TEXT,allowNull:false,defaultValue:'note',validate:{isIn:[['note']]}},
  note:{type:DataTypes.TEXT,allowNull:false},reference:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'capa_evidence',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
