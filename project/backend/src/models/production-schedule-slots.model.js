/** UYGULANDI: production.schedule_slots Model.init eşdeğeri. Tabloyu yalnız migration 20261213000300-planning oluşturur. */
import { DataTypes } from 'sequelize';
// Elle sıralanan adım (K-108).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "schedule_slots",
  "model": "ScheduleSlot",
  "purpose": "Elle sıralanan adım: tezgâh sırası + konum; adım başına tek kayıt. Zaman her okumada hesaplanır (K-108)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "migration": "20261213000300-planning.js",
  "modelPath": "backend/src/models/production-schedule-slots.model.js",
  "ownerModules": ["production"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.ScheduleSlot) return sequelize.models.ScheduleSlot;
 return sequelize.define('ScheduleSlot',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  schedule_id:{type:DataTypes.BIGINT,allowNull:false},operation_id:{type:DataTypes.BIGINT,allowNull:false},position:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:500}},
 },{sequelize,schema:'production',tableName:'schedule_slots',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
