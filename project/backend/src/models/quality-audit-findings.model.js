/** UYGULANDI: quality.audit_findings Model.init eşdeğeri. Tabloyu yalnız migration 20261219000100-quality-audits.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Denetim bulgusu (K-118): majör / minör uygunsuzluk DÖF ile, gözlem / iyileştirme notla kapanır. DÖF bağlantısı quality.corrective_actions.audit_finding_id'dedir.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "audit_findings",
  "model": "QualityAuditFinding",
  "purpose": "Denetim bulgusu: sıra, tür, madde, açıklama, açık / kapalı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by"],
  "fields": [
    {"name":"sequence","type":"integer","nullable":false},{"name":"kind","type":"text","nullable":false},{"name":"clause","type":"text","nullable":true},
    {"name":"description","type":"text","nullable":false},{"name":"status","type":"text","nullable":false},
    {"name":"closed_at","type":"timestamptz","nullable":true},{"name":"closed_by","type":"bigint","nullable":true},{"name":"close_note","type":"text","nullable":true}
  ],
  "relations": [{"field":"audit_id","target":"quality.audits","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["UNIQUE (audit_id, sequence)","kapanış bilgisi durumla birlikte"],
  "source": "K-118",
  "modelPath": "backend/src/models/quality-audit-findings.model.js",
  "ownerModules": ["quality"],
  "migration": "20261219000100-quality-audits.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.QualityAuditFinding) return sequelize.models.QualityAuditFinding;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true});
 return sequelize.define('QualityAuditFinding',{id:{...idField('id'),primaryKey:true,autoIncrement:true},created_by:id('created_by'),updated_by:id('updated_by'),
  audit_id:idField('audit_id'),sequence:{type:DataTypes.INTEGER,allowNull:false},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['major','minor','observation','improvement']]}},clause:t(true),description:t(false),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','closed']]}},
  closed_at:{type:DataTypes.DATE,allowNull:true},closed_by:id('closed_by'),close_note:t(true),
 },{sequelize,schema:'quality',tableName:'audit_findings',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
