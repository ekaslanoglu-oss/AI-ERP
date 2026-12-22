/** UYGULANDI: quality.risk_reviews Model.init eşdeğeri. Tabloyu yalnız migration 20261222000200-risks.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// Risk gözden geçirme geçmişi (K-124): değiştirilemez, silinemez (DB tetikleyicisi).
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "risk_reviews",
  "model": "RiskReview",
  "purpose": "Risk gözden geçirmesi: gün, puanlar, not, sonraki gözden geçirme günü",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name":"reviewed_on","type":"date","nullable":false},{"name":"likelihood","type":"smallint","nullable":false},{"name":"impact","type":"smallint","nullable":false},
    {"name":"residual_likelihood","type":"smallint","nullable":true},{"name":"residual_impact","type":"smallint","nullable":true},
    {"name":"note","type":"text","nullable":false},{"name":"next_review_due","type":"date","nullable":false}
  ],
  "relations": [{"field":"risk_id","target":"quality.risks","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["önlem sonrası olasılık ve etki birlikte","UPDATE / DELETE tetikleyiciyle engelli"],
  "source": "K-124",
  "modelPath": "backend/src/models/quality-risk-reviews.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000200-risks.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.RiskReview) return sequelize.models.RiskReview;
 const score=allowNull=>({type:DataTypes.SMALLINT,allowNull,validate:{min:1,max:5}});
 return sequelize.define('RiskReview',{id:{...idField('id'),primaryKey:true,autoIncrement:true},created_by:{...idField('created_by'),allowNull:true},
  risk_id:idField('risk_id'),reviewed_on:{type:DataTypes.DATEONLY,allowNull:false},likelihood:score(false),impact:score(false),
  residual_likelihood:score(true),residual_impact:score(true),note:{type:DataTypes.TEXT,allowNull:false},next_review_due:{type:DataTypes.DATEONLY,allowNull:false},
 },{sequelize,schema:'quality',tableName:'risk_reviews',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
