/** UYGULANDI: system.training_topics (K-140). Tabloyu yalnız migration 20261226000300 oluşturur. */
import { DataTypes } from 'sequelize';
import { idField,commonAttributes } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "training_topics",
  "model": "TrainingTopic",
  "purpose": "Eğitim konusu: tekrar süresi (ay) ve herkes için zorunlu işareti (K-140)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "category",
      "type": "text",
      "nullable": false
    },
    {
      "name": "repeat_months",
      "type": "integer",
      "nullable": true
    },
    {
      "name": "required_for_all",
      "type": "boolean",
      "nullable": false
    },
    {
      "name": "active",
      "type": "boolean",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "UNIQUE (lower(name))",
    "repeat_months 1–120"
  ],
  "source": "K-140",
  "modelPath": "backend/src/models/system-training-topics.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261226000300-trainings.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.TrainingTopic) return sequelize.models.TrainingTopic;
 return sequelize.define('TrainingTopic',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},
  category:{type:DataTypes.TEXT,allowNull:false},
  repeat_months:{type:DataTypes.INTEGER,allowNull:true},
  required_for_all:{type:DataTypes.BOOLEAN,allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false},
 },{sequelize,schema:'system',tableName:'training_topics',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
