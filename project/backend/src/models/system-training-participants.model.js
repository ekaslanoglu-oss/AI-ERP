/** UYGULANDI: system.training_participants (K-140). Tabloyu yalnız migration 20261226000300 oluşturur; belge alanları 20261226000400 (K-141). */
import { DataTypes } from 'sequelize';
import { idField } from './identity-common.js';
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "training_participants",
  "model": "TrainingParticipant",
  "purpose": "Eğitime katılanlar: katıldı mı, etkili oldu mu (K-140)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id"
  ],
  "fields": [
    {
      "name": "attended",
      "type": "boolean",
      "nullable": true
    },
    {
      "name": "result",
      "type": "text",
      "nullable": true
    },
    {
      "name": "result_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "certificate_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "certificate_place",
      "type": "text",
      "nullable": true
    },
    {
      "name": "certificate_valid_until",
      "type": "date",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "training_id",
      "target": "system.trainings",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "staff_id",
      "target": "system.staff",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "UNIQUE (training_id, staff_id)",
    "result IN ('effective','not_effective')"
  ],
  "source": "K-140",
  "modelPath": "backend/src/models/system-training-participants.model.js",
  "ownerModules": [
    "users"
  ],
  "migration": "20261226000300-trainings.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.TrainingParticipant) return sequelize.models.TrainingParticipant;
 return sequelize.define('TrainingParticipant',{id:{...idField('id'),primaryKey:true,autoIncrement:true},
  training_id:{...idField('training_id')},
  staff_id:{...idField('staff_id')},
  attended:{type:DataTypes.BOOLEAN,allowNull:true},
  result:{type:DataTypes.TEXT,allowNull:true},
  result_note:{type:DataTypes.TEXT,allowNull:true},
  certificate_no:{type:DataTypes.TEXT,allowNull:true},
  certificate_place:{type:DataTypes.TEXT,allowNull:true},
  certificate_valid_until:{type:DataTypes.DATEONLY,allowNull:true},
 },{sequelize,schema:'system',tableName:'training_participants',freezeTableName:true,timestamps:false});
}
