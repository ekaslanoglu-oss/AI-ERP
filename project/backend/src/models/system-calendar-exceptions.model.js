/** UYGULANDI: system.calendar_exceptions Model.init eşdeğeri. Tabloyu yalnız migration 20261213000300-planning oluşturur. */
import { DataTypes } from 'sequelize';
// Tatil / özel gün (K-108).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "calendar_exceptions",
  "model": "CalendarException",
  "purpose": "Tatil (kapalı) veya o güne özel çalışma aralığı; takvim + gün tekil (K-108)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "migration": "20261213000300-planning.js",
  "modelPath": "backend/src/models/system-calendar-exceptions.model.js",
  "ownerModules": ["machines"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.CalendarException) return sequelize.models.CalendarException;
 return sequelize.define('CalendarException',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  calendar_id:{type:DataTypes.BIGINT,allowNull:false},day:{type:DataTypes.DATEONLY,allowNull:false},
  start_local:{type:DataTypes.TIME,allowNull:true},end_local:{type:DataTypes.TIME,allowNull:true},note:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'system',tableName:'calendar_exceptions',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
