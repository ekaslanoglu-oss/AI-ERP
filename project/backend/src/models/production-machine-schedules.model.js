/** UYGULANDI: production.machine_schedules Model.init eşdeğeri. Tabloyu yalnız migration 20261213000300-planning oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Tezgâhın elle sıra başlığı (K-108).
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "machine_schedules",
  "model": "MachineSchedule",
  "purpose": "Tezgâh başına elle düzenlenen sıra başlığı (sürüm kilidi); sıra satırları schedule_slots (K-108)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "migration": "20261213000300-planning.js",
  "modelPath": "backend/src/models/production-machine-schedules.model.js",
  "ownerModules": ["production"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.MachineSchedule) return sequelize.models.MachineSchedule;
 return sequelize.define('MachineSchedule',{...commonAttributes(),machine_id:{type:DataTypes.BIGINT,allowNull:false},
 },{sequelize,schema:'production',tableName:'machine_schedules',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
