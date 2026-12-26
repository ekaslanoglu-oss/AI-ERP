/** UYGULANDI: purchasing.quality_requirements Model.init eşdeğeri. Tabloyu yalnız migration 20261226000600-purchase-quality-requirements oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma kalite şartları listesi: metin, kendiliğinden geldiği kalem türleri, sertifika beklentisi (K-144)
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "quality_requirements",
  "model": "QualityRequirement",
  "purpose": "Satın alma kalite şartları listesi: metin, kendiliğinden geldiği kalem türleri, sertifika beklentisi (K-144)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "name", "type": "text", "nullable": false},
    {"name": "for_material", "type": "boolean", "nullable": false},
    {"name": "for_part", "type": "boolean", "nullable": false},
    {"name": "for_subcontract", "type": "boolean", "nullable": false},
    {"name": "for_external_process", "type": "boolean", "nullable": false},
    {"name": "for_service", "type": "boolean", "nullable": false},
    {"name": "certificate_required", "type": "boolean", "nullable": false},
    {"name": "form_row", "type": "int", "nullable": true},
    {"name": "active", "type": "boolean", "nullable": false}
  ],
  "relations": [],
  "constraints": ["UNIQUE (lower(name))"],
  "source": "K-144",
  "migration": "20261226000600-purchase-quality-requirements.js",
  "modelPath": "backend/src/models/purchasing-quality-requirements.model.js",
  "ownerModules": ["purchasing"]
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityRequirement) return sequelize.models.QualityRequirement;
 return sequelize.define('QualityRequirement',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},for_material:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},for_part:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},for_subcontract:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},for_external_process:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},for_service:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
  certificate_required:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},form_row:{type:DataTypes.SMALLINT,allowNull:true,validate:{min:1,max:12}},active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'purchasing',tableName:'quality_requirements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
