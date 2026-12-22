/** UYGULANDI: quality.management_review_participants Model.init eşdeğeri. Tabloyu yalnız migration 20261222000100-management-reviews.js oluşturur. */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
// YGG katılımcısı (K-123): personel listesinden; toplantı başına tekil.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "management_review_participants",
  "model": "ManagementReviewParticipant",
  "purpose": "YGG katılımcısı (personel)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [],
  "relations": [{"field":"review_id","target":"quality.management_reviews","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"},
    {"field":"staff_id","target":"system.staff","nullable":false,"onDelete":"RESTRICT","cardinality":"many-to-one"}],
  "constraints": ["UNIQUE (review_id, staff_id)"],
  "source": "K-123",
  "modelPath": "backend/src/models/quality-management-review-participants.model.js",
  "ownerModules": ["quality"],
  "migration": "20261222000100-management-reviews.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.ManagementReviewParticipant) return sequelize.models.ManagementReviewParticipant;
 return sequelize.define('ManagementReviewParticipant',{id:{...idField('id'),primaryKey:true,autoIncrement:true},created_by:{...idField('created_by'),allowNull:true},
  review_id:idField('review_id'),staff_id:idField('staff_id'),
 },{sequelize,schema:'quality',tableName:'management_review_participants',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
