/** UYGULANDI: purchasing.supplier_evaluations Model.init eşdeğeri. Tabloyu yalnız migration 20261208000100-supplier-evaluations oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Yıllık tedarikçi değerlendirmesi (K-100).
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "supplier_evaluations",
  "model": "SupplierEvaluation",
  "purpose": "Yıllık tedarikçi değerlendirmesi: otomatik ölçütler (zamanında teslim, kalite) + elle fiyat ve iletişim puanı; puan 0–100, sınıf A/B/C (K-100)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "supplier_id", "type": "bigint", "nullable": false},
    {"name": "period_year", "type": "integer", "nullable": false},
    {"name": "status", "type": "text", "nullable": false},
    {"name": "price_score", "type": "smallint", "nullable": false},
    {"name": "communication_score", "type": "smallint", "nullable": false},
    {"name": "criteria", "type": "json", "nullable": false},
    {"name": "score", "type": "decimal", "nullable": false},
    {"name": "grade", "type": "text", "nullable": false},
    {"name": "notes", "type": "text", "nullable": true},
    {"name": "completed_at", "type": "time", "nullable": true},
    {"name": "completed_by", "type": "bigint", "nullable": true}
  ],
  "relations": [
    {"field": "supplier_id", "target": "purchasing.suppliers", "onDelete": "RESTRICT"},
    {"field": "completed_by", "target": "system.users", "onDelete": "RESTRICT"}
  ],
  "constraints": ["UNIQUE (supplier_id, period_year)", "grade puandan türetilir (≥80 A, ≥60 B, diğer C)"],
  "migration": "20261208000100-supplier-evaluations.js",
  "modelPath": "backend/src/models/purchasing-supplier-evaluations.model.js",
  "ownerModules": ["purchasing"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.SupplierEvaluation) return sequelize.models.SupplierEvaluation;
 const score={type:DataTypes.SMALLINT,allowNull:false,validate:{min:1,max:5}};
 return sequelize.define('SupplierEvaluation',{...commonAttributes(),
  supplier_id:{type:DataTypes.BIGINT,allowNull:false},period_year:{type:DataTypes.INTEGER,allowNull:false,validate:{min:2000,max:2100}},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','completed']]}},price_score:score,communication_score:score,
  criteria:{type:DataTypes.JSONB,allowNull:false},score:{type:DataTypes.DECIMAL(5,2),allowNull:false},grade:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['A','B','C']]}},
  notes:{type:DataTypes.TEXT,allowNull:true},completed_at:{type:DataTypes.DATE,allowNull:true},completed_by:{type:DataTypes.BIGINT,allowNull:true},
 },{sequelize,schema:'purchasing',tableName:'supplier_evaluations',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
