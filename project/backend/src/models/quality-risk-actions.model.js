/** UYGULANDI: quality.risk_actions Model.init eşdeğeri. Tabloyu yalnız migration 20261222000200-risks.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Risk önlemi (K-124): sorumlu personel + son tarih; notla ya da DÖF kapanınca tamamlanır. DÖF bağlantısı quality.corrective_actions.risk_action_id'dedir.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "risk_actions",
  "model": "RiskAction",
  "purpose": "Risk önlemi: sıra, açıklama, sorumlu, son tarih, açık / tamamlandı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by"],
  "fields": [
    {"name":"sequence","type":"integer","nullable":false},{"name":"description","type":"text","nullable":false},{"name":"due_date","type":"date","nullable":false},
    {"name":"status","type":"text","nullable":false},{"name":"done_at","type":"timestamptz","nullable":true},{"name":"done_by","type":"bigint","nullable":true},
    {"name":"done_note","type":"text","nullable":true}
  ],
  "relations": [{"field":"risk_id","target":"quality.risks","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"owner_staff_id","target":"system.staff","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["UNIQUE (risk_id, sequence)","tamamlanma bilgisi durumla birlikte"],
  "source": "K-124",
  "modelPath": "backend/src/models/quality-risk-actions.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000200-risks.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.RiskAction) return sequelize.models.RiskAction;
 const id=name=>({...idField(name),allowNull:true});
 return sequelize.define('RiskAction',{id:{...idField('id'),primaryKey:true,autoIncrement:true},created_by:id('created_by'),updated_by:id('updated_by'),
  risk_id:idField('risk_id'),sequence:{type:DataTypes.INTEGER,allowNull:false},description:{type:DataTypes.TEXT,allowNull:false},owner_staff_id:idField('owner_staff_id'),
  due_date:{type:DataTypes.DATEONLY,allowNull:false},status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','done']]}},
  done_at:{type:DataTypes.DATE,allowNull:true},done_by:id('done_by'),done_note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'risk_actions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
