/** UYGULANDI: quality.audits Model.init eşdeğeri. Tabloyu yalnız migration 20261219000100-quality-audits.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// İç ve dış kalite denetimi (K-118): plan → yapıldı → kapandı; bulgular quality.audit_findings'te.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "audits",
  "model": "QualityAudit",
  "purpose": "İç ve dış kalite denetimi: tür, kapsam, bölüm, madde, plan tarihi, denetçi, yapıldı / kapanış / iptal",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"audit_type","type":"text","nullable":false},{"name":"organization","type":"text","nullable":true},
    {"name":"department","type":"text","nullable":true},{"name":"scope","type":"text","nullable":false},{"name":"clauses","type":"text","nullable":true},
    {"name":"planned_on","type":"date","nullable":false},{"name":"auditor_staff_id","type":"bigint","nullable":true},{"name":"auditor_name","type":"text","nullable":true},
    {"name":"status","type":"text","nullable":false},{"name":"performed_on","type":"date","nullable":true},{"name":"summary","type":"text","nullable":true},
    {"name":"performed_at","type":"timestamptz","nullable":true},{"name":"performed_by","type":"bigint","nullable":true},
    {"name":"closed_at","type":"timestamptz","nullable":true},{"name":"closed_by","type":"bigint","nullable":true},{"name":"close_note","type":"text","nullable":true},
    {"name":"cancelled_at","type":"timestamptz","nullable":true},{"name":"cancelled_by","type":"bigint","nullable":true},{"name":"cancel_reason","type":"text","nullable":true}
  ],
  "relations": [{"field":"auditor_staff_id","target":"system.staff","onDelete":"RESTRICT"}],
  "constraints": ["number tekil","denetçi personel ya da ad (tam biri)","dış denetimde kuruluş zorunlu","yapıldı / kapanış / iptal bilgisi durumla birlikte"],
  "source": "K-118",
  "modelPath": "backend/src/models/quality-audits.model.js",
  "ownerModules": ["quality"],
  "migration": "20261219000100-quality-audits.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityAudit) return sequelize.models.QualityAudit;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true}), d=()=>({type:DataTypes.DATE,allowNull:true});
 return sequelize.define('QualityAudit',{...commonAttributes(),
  number:t(false),audit_type:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['internal','customer','certification']]}},organization:t(true),department:t(true),
  scope:t(false),clauses:t(true),planned_on:{type:DataTypes.DATEONLY,allowNull:false},auditor_staff_id:id('auditor_staff_id'),auditor_name:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'planned',validate:{isIn:[['planned','performed','closed','cancelled']]}},
  performed_on:{type:DataTypes.DATEONLY,allowNull:true},summary:t(true),performed_at:d(),performed_by:id('performed_by'),
  closed_at:d(),closed_by:id('closed_by'),close_note:t(true),cancelled_at:d(),cancelled_by:id('cancelled_by'),cancel_reason:t(true),
 },{sequelize,schema:'quality',tableName:'audits',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
