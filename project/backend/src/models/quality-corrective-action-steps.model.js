/** UYGULANDI: quality.corrective_action_steps Model.init eşdeğeri. Tabloyu yalnız migration 20261128000300-corrective-actions oluşturur. */
import { DataTypes } from 'sequelize';
// DÖF adımı (8D: D1–D8): açılışta yöntemin adım listesinden kopyalanır; içerik ve tamamlanma.
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "corrective_action_steps",
  "model": "CorrectiveActionStep",
  "purpose": "DÖF adımı: kod, başlık, sıra, içerik, tamamlanma",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by"],
  "fields": [
    {"name": "action_id","type": "bigint","nullable": false},
    {"name": "code","type": "text","nullable": false},
    {"name": "title","type": "text","nullable": false},
    {"name": "sort_order","type": "integer","nullable": false},
    {"name": "content","type": "text","nullable": true},
    {"name": "completed_at","type": "timestamptz","nullable": true},
    {"name": "completed_by","type": "bigint","nullable": true}
  ],
  "relations": [{"field": "action_id","target": "quality.corrective_actions","onDelete": "RESTRICT"}],
  "constraints": ["(action_id, code) tekil","(action_id, sort_order) tekil","tamamlanan adımın içeriği var"],
  "source": "K-094 (kullanıcı kararı, 27–28 Kasım 2026)",
  "modelPath": "backend/src/models/quality-corrective-action-steps.model.js",
  "ownerModules": ["quality"],
  "migration": "20261128000300-corrective-actions.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.CorrectiveActionStep) return sequelize.models.CorrectiveActionStep;
 const i=allowNull=>({type:DataTypes.BIGINT,allowNull}), t=allowNull=>({type:DataTypes.TEXT,allowNull});
 return sequelize.define('CorrectiveActionStep',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),updated_by:i(true),
  action_id:i(false),code:t(false),title:t(false),sort_order:{type:DataTypes.INTEGER,allowNull:false},content:t(true),
  completed_at:{type:DataTypes.DATE,allowNull:true},completed_by:i(true),
 },{sequelize,schema:'quality',tableName:'corrective_action_steps',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
