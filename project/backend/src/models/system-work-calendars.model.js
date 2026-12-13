/** UYGULANDI: system.work_calendars Model.init eşdeğeri. Tabloyu yalnız migration 20261213000300-planning oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Firma çalışma takvimi (K-108).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "work_calendars",
  "model": "WorkCalendar",
  "purpose": "Firma çalışma takvimi: haftalık vardiyalar ve tatil / özel günler; tek varsayılan kayıt (K-108)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "migration": "20261213000300-planning.js",
  "modelPath": "backend/src/models/system-work-calendars.model.js",
  "ownerModules": ["machines"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.WorkCalendar) return sequelize.models.WorkCalendar;
 return sequelize.define('WorkCalendar',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},timezone:{type:DataTypes.TEXT,allowNull:false,defaultValue:'Europe/Istanbul'},is_default:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
 },{sequelize,schema:'system',tableName:'work_calendars',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
