/** UYGULANDI: quality.risks Model.init eşdeğeri. Tabloyu yalnız migration 20261222000200-risks.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes,idField } from './identity-common.js';
// Risk ve fırsat kaydı (K-124; AS9100 6.1): olasılık × etki, önlem sonrası puan, sonraki gözden geçirme; etkin → kapandı.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "risks",
  "model": "Risk",
  "purpose": "Risk / fırsat: kaynak, başlık, sorumlu, olasılık × etki, önlem sonrası puan, gözden geçirme günü, kapanış",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name":"number","type":"text","nullable":false},{"name":"kind","type":"text","nullable":false},{"name":"category","type":"text","nullable":false},
    {"name":"title","type":"text","nullable":false},{"name":"description","type":"text","nullable":true},
    {"name":"likelihood","type":"smallint","nullable":false},{"name":"impact","type":"smallint","nullable":false},
    {"name":"residual_likelihood","type":"smallint","nullable":true},{"name":"residual_impact","type":"smallint","nullable":true},
    {"name":"review_due","type":"date","nullable":false},{"name":"last_reviewed_on","type":"date","nullable":true},{"name":"status","type":"text","nullable":false},
    {"name":"closed_at","type":"timestamptz","nullable":true},{"name":"closed_by","type":"bigint","nullable":true},{"name":"close_reason","type":"text","nullable":true}
  ],
  "relations": [{"field":"owner_staff_id","target":"system.staff","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["number tekil (RSK-YYYY-NNNN)","önlem sonrası olasılık ve etki birlikte","kapanış bilgisi durumla birlikte"],
  "source": "K-124",
  "modelPath": "backend/src/models/quality-risks.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000200-risks.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Risk) return sequelize.models.Risk;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true}), score=allowNull=>({type:DataTypes.SMALLINT,allowNull,validate:{min:1,max:5}});
 return sequelize.define('Risk',{...commonAttributes(),
  number:t(false),kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['risk','opportunity']]}},
  category:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['supplier','equipment','personnel','customer','quality','safety','finance','other']]}},
  title:t(false),description:t(true),owner_staff_id:idField('owner_staff_id'),likelihood:score(false),impact:score(false),
  residual_likelihood:score(true),residual_impact:score(true),review_due:{type:DataTypes.DATEONLY,allowNull:false},last_reviewed_on:{type:DataTypes.DATEONLY,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','closed']]}},
  closed_at:{type:DataTypes.DATE,allowNull:true},closed_by:id('closed_by'),close_reason:t(true),
 },{sequelize,schema:'quality',tableName:'risks',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
