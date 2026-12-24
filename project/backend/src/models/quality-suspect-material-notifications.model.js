/** UYGULANDI: quality.suspect_material_notifications Model.init eşdeğeri. Tabloyu yalnız migration 20261224000100-suspect-material.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Şüpheli malzeme bildirimi: kime, hangi gün haber verildi (K-128).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "suspect_material_notifications",
  "model": "SuspectMaterialNotification",
  "purpose": "Şüpheli malzeme bildirimi: kime, hangi gün haber verildi",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"case_id","type":"bigint","nullable":false},
    {"name":"party_kind","type":"text","nullable":false},
    {"name":"party_name","type":"text","nullable":false},
    {"name":"notified_on","type":"date","nullable":false},
    {"name":"note","type":"text","nullable":true}
  ],
  "relations": ["quality.suspect_material_cases"],
  "constraints": ["party_kind: customer / supplier / other"],
  "source": "K-128",
  "modelPath": "backend/src/models/quality-suspect-material-notifications.model.js",
  "ownerModules": ["quality"],
  "migration": "20261224000100-suspect-material.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.SuspectMaterialNotification) return sequelize.models.SuspectMaterialNotification;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), oneOf=(values,extra={})=>({type:DataTypes.TEXT,allowNull:false,validate:{isIn:[values]},...extra});
 return sequelize.define('SuspectMaterialNotification',{...commonAttributes(),
  case_id:i(false),party_kind:oneOf(['customer','supplier','other']),party_name:t(false),notified_on:{type:DataTypes.DATEONLY,allowNull:false},note:t(true),
 },{sequelize,schema:'quality',tableName:'suspect_material_notifications',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
