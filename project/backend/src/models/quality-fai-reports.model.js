/** UYGULANDI: quality.fai_reports Model.init eşdeğeri. Tabloyu yalnız migration 20261213000200-fai-reports oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// İlk Ürün Muayene Raporu (AS9102 Form 1 / 2 / 3; K-107).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "fai_reports",
  "model": "FaiReport",
  "purpose": "İlk ürün işaretli iş emrinin FAI raporu (FAI-2026-0001): form1/2/3 JSONB; taslak → gönderildi → onaylandı; onaysız FAI sevkiyatı durdurur (K-107)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "number", "type": "text", "nullable": false},
    {"name": "work_order_id", "type": "bigint", "nullable": false},
    {"name": "part_revision_id", "type": "bigint", "nullable": false},
    {"name": "fai_type", "type": "text", "nullable": false},
    {"name": "reason", "type": "text", "nullable": false},
    {"name": "reason_note", "type": "text", "nullable": true},
    {"name": "status", "type": "text", "nullable": false},
    {"name": "form1", "type": "json", "nullable": false},
    {"name": "form2", "type": "json", "nullable": false},
    {"name": "form3", "type": "json", "nullable": false},
    {"name": "submitted_at", "type": "time", "nullable": true},
    {"name": "submitted_by", "type": "bigint", "nullable": true},
    {"name": "approved_at", "type": "time", "nullable": true},
    {"name": "approved_by", "type": "bigint", "nullable": true},
    {"name": "cancelled_at", "type": "time", "nullable": true},
    {"name": "cancelled_by", "type": "bigint", "nullable": true},
    {"name": "cancel_reason", "type": "text", "nullable": true}
  ],
  "relations": [
    {"field": "work_order_id", "target": "production.work_orders", "onDelete": "RESTRICT"},
    {"field": "part_revision_id", "target": "production.part_revisions", "onDelete": "RESTRICT"},
    {"field": "submitted_by", "target": "system.users", "onDelete": "RESTRICT"},
    {"field": "approved_by", "target": "system.users", "onDelete": "RESTRICT"},
    {"field": "cancelled_by", "target": "system.users", "onDelete": "RESTRICT"}
  ],
  "constraints": ["number tekil", "iş emri başına tek iptal edilmemiş rapor", "diğer neden / kısmi FAI açıklama ister", "durum alanları tutarlı"],
  "migration": "20261213000200-fai-reports.js",
  "modelPath": "backend/src/models/quality-fai-reports.model.js",
  "ownerModules": ["quality"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.FaiReport) return sequelize.models.FaiReport;
 const time={type:DataTypes.DATE,allowNull:true}, user={type:DataTypes.BIGINT,allowNull:true};
 return sequelize.define('FaiReport',{...commonAttributes(),
  number:{type:DataTypes.TEXT,allowNull:false},work_order_id:{type:DataTypes.BIGINT,allowNull:false},part_revision_id:{type:DataTypes.BIGINT,allowNull:false},
  fai_type:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['full','partial']]}},
  reason:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['new_part','revision_change','process_change','production_gap','supplier_change','customer_request','other']]}},
  reason_note:{type:DataTypes.TEXT,allowNull:true},status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','submitted','approved','cancelled']]}},
  form1:{type:DataTypes.JSONB,allowNull:false},form2:{type:DataTypes.JSONB,allowNull:false},form3:{type:DataTypes.JSONB,allowNull:false},
  submitted_at:time,submitted_by:user,approved_at:time,approved_by:user,cancelled_at:time,cancelled_by:user,cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'fai_reports',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
