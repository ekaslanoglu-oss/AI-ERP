/** UYGULANDI: quality.corrective_action_reviews Model.init eşdeğeri. Tabloyu yalnız migration 20261128000300-corrective-actions oluşturur. */
import { DataTypes } from 'sequelize';
// DÖF etkinlik kararı geçmişi (K-094): etkin / etkin değil (dönülen adım); yalnız eklenir.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "corrective_action_reviews",
  "model": "CorrectiveActionReview",
  "purpose": "DÖF etkinlik kararı: sonuç, not, etkin değilse dönülen adım",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by"],
  "fields": [
    {"name": "action_id","type": "bigint","nullable": false},
    {"name": "result","type": "text","nullable": false},
    {"name": "note","type": "text","nullable": false},
    {"name": "returned_to_code","type": "text","nullable": true}
  ],
  "relations": [{"field": "action_id","target": "quality.corrective_actions","onDelete": "RESTRICT"}],
  "constraints": ["yalnız eklenir (tetikleyici)","etkin değil ⇔ dönülen adım var"],
  "source": "K-094 (kullanıcı kararı, 27–28 Kasım 2026)",
  "modelPath": "backend/src/models/quality-corrective-action-reviews.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000300-corrective-actions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CorrectiveActionReview) return sequelize.models.CorrectiveActionReview;
 return sequelize.define('CorrectiveActionReview',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:false},
  action_id:{type:DataTypes.BIGINT,allowNull:false},result:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['effective','not_effective']]}},
  note:{type:DataTypes.TEXT,allowNull:false},returned_to_code:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'quality',tableName:'corrective_action_reviews',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
