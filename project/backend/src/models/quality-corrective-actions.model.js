/** UYGULANDI: quality.corrective_actions Model.init eşdeğeri. Tabloyu yalnız migration 20261128000300-corrective-actions oluşturur. */
import { DataTypes } from 'sequelize';
// DÖF (CAPA, K-094) başlığı: UYG raporundan denetim bulgusundan (K-118) YGG kararından (K-123) ya da risk önleminden (K-124) açılır; adımlar quality.corrective_action_steps'te.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "corrective_actions",
  "model": "CorrectiveAction",
  "purpose": "DÖF (CAPA): kaynak, yöntem (8D), konu, sorumlu, termin, durum, son etkinlik kararı, kapanış/iptal",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "number","type": "text","nullable": false},
    {"name": "source_type","type": "text","nullable": false},
    {"name": "nonconformance_id","type": "bigint","nullable": true},
    {"name": "audit_finding_id","type": "bigint","nullable": true},
    {"name": "management_review_action_id","type": "bigint","nullable": true},
    {"name": "risk_action_id","type": "bigint","nullable": true},
    {"name": "objective_miss_id","type": "bigint","nullable": true},
    {"name": "customer_complaint_id","type": "bigint","nullable": true},
    {"name": "method","type": "text","nullable": false},
    {"name": "title","type": "text","nullable": false},
    {"name": "owner_user_id","type": "bigint","nullable": false},
    {"name": "due_date","type": "date","nullable": true},
    {"name": "status","type": "text","nullable": false},
    {"name": "effectiveness_result","type": "text","nullable": true},
    {"name": "effectiveness_at","type": "timestamptz","nullable": true},
    {"name": "effectiveness_by","type": "bigint","nullable": true},
    {"name": "closed_at","type": "timestamptz","nullable": true},
    {"name": "closed_by","type": "bigint","nullable": true},
    {"name": "close_note","type": "text","nullable": true},
    {"name": "cancelled_at","type": "timestamptz","nullable": true},
    {"name": "cancelled_by","type": "bigint","nullable": true},
    {"name": "cancel_reason","type": "text","nullable": true}
  ],
  "relations": [
    {"field": "nonconformance_id","target": "quality.nonconformances","onDelete": "RESTRICT"},
    {"field": "audit_finding_id","target": "quality.audit_findings","onDelete": "RESTRICT"},
    {"field": "management_review_action_id","target": "quality.management_review_actions","onDelete": "RESTRICT"},
    {"field": "risk_action_id","target": "quality.risk_actions","onDelete": "RESTRICT"},
    {"field": "objective_miss_id","target": "quality.objective_misses","onDelete": "RESTRICT"},
    {"field": "customer_complaint_id","target": "quality.customer_complaints","onDelete": "RESTRICT"},
    {"field": "owner_user_id","target": "system.users","onDelete": "RESTRICT"}
  ],
  "constraints": ["number tekil","UYG raporuna / denetim bulgusuna / YGG kararına / risk önlemine / tutmayan hedefe iptal edilmemiş tek DÖF (kısmi tekil indeks)","kaynak UYG, bulgu, YGG kararı, risk önlemi ya da tutmayan kalite hedefi (tam biri; migration 20261225000400)","kapanış yalnız etkin kararla","iptal gerekçeli"],
  "source": "K-094 (kullanıcı kararı, 27–28 Kasım 2026)",
  "modelPath": "backend/src/models/quality-corrective-actions.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000300-corrective-actions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CorrectiveAction) return sequelize.models.CorrectiveAction;
 const i=allowNull=>({type:DataTypes.BIGINT,allowNull}), t=allowNull=>({type:DataTypes.TEXT,allowNull}), d=()=>({type:DataTypes.DATE,allowNull:true});
 return sequelize.define('CorrectiveAction',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),updated_by:i(true),
  version:{type:DataTypes.INTEGER,allowNull:false,defaultValue:0},number:t(false),source_type:t(false),nonconformance_id:i(true),audit_finding_id:i(true),management_review_action_id:i(true),risk_action_id:i(true),objective_miss_id:i(true),customer_complaint_id:i(true),method:t(false),title:t(false),
  owner_user_id:i(false),due_date:{type:DataTypes.DATEONLY,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','closed','cancelled']]}},
  effectiveness_result:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['effective','not_effective']]}},effectiveness_at:d(),effectiveness_by:i(true),
  closed_at:d(),closed_by:i(true),close_note:t(true),cancelled_at:d(),cancelled_by:i(true),cancel_reason:t(true),
 },{sequelize,schema:'quality',tableName:'corrective_actions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
