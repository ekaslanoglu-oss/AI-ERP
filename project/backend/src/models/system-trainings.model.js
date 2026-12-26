/** UYGULANDI: system.trainings (K-140). Tabloyu yalnız migration 20261226000300 oluşturur; belge alanları 20261226000400 (K-141). */
import { DataTypes } from 'sequelize';
import { idField,commonAttributes } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "trainings",
  "model": "Training",
  "purpose": "Eğitim: planlandı → yapıldı → değerlendirildi (K-140; AS9100 7.2, 7.3)",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "trainer",
      "type": "text",
      "nullable": false
    },
    {
      "name": "planned_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "held_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "completed_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "completed_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "evaluated_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "evaluated_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancelled_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "cancel_reason",
      "type": "text",
      "nullable": true
    },
    {
      "name": "delivery",
      "type": "text",
      "nullable": false
    },
    {
      "name": "document_place",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "topic_id",
      "target": "system.training_topics",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "repeat_of_id",
      "target": "system.trainings",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "responsible_staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (number)",
    "status IN ('planned','completed','cancelled')"
  ],
  "source": "K-140",
  "modelPath": "backend/src/models/system-trainings.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261226000300-trainings.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.Training) return sequelize.models.Training;
 return sequelize.define('Training',{...commonAttributes(),
  topic_id:{...idField('topic_id')},
  repeat_of_id:{...idField('repeat_of_id'),allowNull:true},
  responsible_staff_id:{...idField('responsible_staff_id')},
  number:{type:DataTypes.TEXT,allowNull:false},
  trainer:{type:DataTypes.TEXT,allowNull:false},
  planned_on:{type:DataTypes.DATEONLY,allowNull:false},
  notes:{type:DataTypes.TEXT,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false},
  held_on:{type:DataTypes.DATEONLY,allowNull:true},
  completed_at:{type:DataTypes.DATE,allowNull:true},
  completed_by:{type:DataTypes.BIGINT,allowNull:true},
  evaluated_at:{type:DataTypes.DATE,allowNull:true},
  evaluated_by:{type:DataTypes.BIGINT,allowNull:true},
  cancelled_at:{type:DataTypes.DATE,allowNull:true},
  cancelled_by:{type:DataTypes.BIGINT,allowNull:true},
  cancel_reason:{type:DataTypes.TEXT,allowNull:true},
  delivery:{type:DataTypes.TEXT,allowNull:false,defaultValue:'internal'},
  document_place:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'system',tableName:'trainings',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
