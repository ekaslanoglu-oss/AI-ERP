/** UYGULANDI: quality.suspect_material_cases Model.init eşdeğeri. Tabloyu yalnız migration 20261224000100-suspect-material.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Şüpheli malzeme incelemesi: parti ya da hazır gelen parça; gerçek / sahte kararı (K-128).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "suspect_material_cases",
  "model": "SuspectMaterialCase",
  "purpose": "Şüpheli malzeme incelemesi: parti ya da hazır gelen parça; gerçek / sahte kararı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},
    {"name":"target_type","type":"text","nullable":false},
    {"name":"lot_id","type":"bigint","nullable":true},
    {"name":"wip_lot_id","type":"bigint","nullable":true},
    {"name":"description","type":"text","nullable":false},
    {"name":"lot_status_before","type":"text","nullable":true},
    {"name":"hold_id","type":"bigint","nullable":true},
    {"name":"owns_hold","type":"boolean","nullable":false},
    {"name":"status","type":"text","nullable":false},
    {"name":"decision_note","type":"text","nullable":true},
    {"name":"decided_at","type":"timestamptz","nullable":true},
    {"name":"decided_by","type":"bigint","nullable":true},
    {"name":"scrap_record_id","type":"bigint","nullable":true},
    {"name":"nonconformance_id","type":"bigint","nullable":true}
  ],
  "relations": ["stock.lots", "stock.wip_lots", "quality.quality_holds", "quality.scrap_records", "quality.nonconformances"],
  "constraints": ["number tekil (SML-YYYY-NNNN)", "hedef türüne göre tek bağlantı", "hedef başına tek geçerli kayıt", "karar bilgisi durumla birlikte"],
  "source": "K-128",
  "modelPath": "backend/src/models/quality-suspect-material-cases.model.js",
  "ownerModules": ["quality"],
  "migration": "20261224000100-suspect-material.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.SuspectMaterialCase) return sequelize.models.SuspectMaterialCase;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), oneOf=(values,extra={})=>({type:DataTypes.TEXT,allowNull:false,validate:{isIn:[values]},...extra});
 return sequelize.define('SuspectMaterialCase',{...commonAttributes(),
  number:t(false),target_type:oneOf(['stock_lot','wip_lot']),lot_id:i(true),wip_lot_id:i(true),description:t(false),lot_status_before:t(true),hold_id:i(true),
  owns_hold:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},status:oneOf(['open','genuine','counterfeit'],{defaultValue:'open'}),decision_note:t(true),
  decided_at:{type:DataTypes.DATE,allowNull:true},decided_by:i(true),scrap_record_id:i(true),nonconformance_id:i(true),
 },{sequelize,schema:'quality',tableName:'suspect_material_cases',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
