/** UYGULANDI: system.calendar_shifts Model.init eşdeğeri. Tabloyu yalnız migration 20261213000300-planning oluşturur. */
import { DataTypes } from 'sequelize';
// Haftalık çalışma aralığı (K-108).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "calendar_shifts",
  "model": "CalendarShift",
  "purpose": "Haftalık çalışma aralığı: gün (1 Pzt – 7 Paz), başlangıç ve bitiş saati; gün başına birden çok aralık (K-108)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "migration": "20261213000300-planning.js",
  "modelPath": "backend/src/models/system-calendar-shifts.model.js",
  "ownerModules": ["machines"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.CalendarShift) return sequelize.models.CalendarShift;
 return sequelize.define('CalendarShift',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:{type:DataTypes.BIGINT,allowNull:true},
  calendar_id:{type:DataTypes.BIGINT,allowNull:false},weekday:{type:DataTypes.SMALLINT,allowNull:false,validate:{min:1,max:7}},
  start_local:{type:DataTypes.TIME,allowNull:false},end_local:{type:DataTypes.TIME,allowNull:false},
 },{sequelize,schema:'system',tableName:'calendar_shifts',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
