/** UYGULANDI: quality.management_review_actions Model.init eşdeğeri. Tabloyu yalnız migration 20261222000100-management-reviews.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// YGG kararı (K-123): sorumlu personel + son tarih; notla ya da DÖF kapanınca tamamlanır. DÖF bağlantısı quality.corrective_actions.management_review_action_id'dedir.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "management_review_actions",
  "model": "ManagementReviewAction",
  "purpose": "YGG kararı: sıra, tür, açıklama, sorumlu, son tarih, açık / tamamlandı",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by"],
  "fields": [
    {"name":"sequence","type":"integer","nullable":false},{"name":"kind","type":"text","nullable":false},{"name":"description","type":"text","nullable":false},
    {"name":"due_date","type":"date","nullable":false},{"name":"status","type":"text","nullable":false},
    {"name":"done_at","type":"timestamptz","nullable":true},{"name":"done_by","type":"bigint","nullable":true},{"name":"done_note","type":"text","nullable":true}
  ],
  "relations": [{"field":"review_id","target":"quality.management_reviews","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"owner_staff_id","target":"system.staff","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["UNIQUE (review_id, sequence)","tamamlanma bilgisi durumla birlikte"],
  "source": "K-123",
  "modelPath": "backend/src/models/quality-management-review-actions.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000100-management-reviews.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ManagementReviewAction) return sequelize.models.ManagementReviewAction;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), id=name=>({...idField(name),allowNull:true});
 return sequelize.define('ManagementReviewAction',{id:{...idField('id'),primaryKey:true,autoIncrement:true},created_by:id('created_by'),updated_by:id('updated_by'),
  review_id:idField('review_id'),sequence:{type:DataTypes.INTEGER,allowNull:false},
  kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['improvement','change','resource','other']]}},description:t(false),owner_staff_id:idField('owner_staff_id'),
  due_date:{type:DataTypes.DATEONLY,allowNull:false},status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','done']]}},
  done_at:{type:DataTypes.DATE,allowNull:true},done_by:id('done_by'),done_note:t(true),
 },{sequelize,schema:'quality',tableName:'management_review_actions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
