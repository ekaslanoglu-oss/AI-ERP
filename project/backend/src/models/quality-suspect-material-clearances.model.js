/** UYGULANDI: quality.suspect_material_clearances Model.init eşdeğeri. Tabloyu yalnız migration 20261224000100-suspect-material.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Sahte malzeme giden iş emrinin sevk engelini kaldırma kararı (K-128).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "suspect_material_clearances",
  "model": "SuspectMaterialClearance",
  "purpose": "Sahte malzeme giden iş emrinin sevk engelini kaldırma kararı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"case_id","type":"bigint","nullable":false},
    {"name":"work_order_id","type":"bigint","nullable":false},
    {"name":"note","type":"text","nullable":false}
  ],
  "relations": ["quality.suspect_material_cases", "production.work_orders"],
  "constraints": ["kayıt ve iş emri başına tek satır"],
  "source": "K-128",
  "modelPath": "backend/src/models/quality-suspect-material-clearances.model.js",
  "ownerModules": ["quality"],
  "migration": "20261224000100-suspect-material.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.SuspectMaterialClearance) return sequelize.models.SuspectMaterialClearance;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), oneOf=(values,extra={})=>({type:DataTypes.TEXT,allowNull:false,validate:{isIn:[values]},...extra});
 return sequelize.define('SuspectMaterialClearance',{...commonAttributes(),
  case_id:i(false),work_order_id:i(false),note:t(false),
 },{sequelize,schema:'quality',tableName:'suspect_material_clearances',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
