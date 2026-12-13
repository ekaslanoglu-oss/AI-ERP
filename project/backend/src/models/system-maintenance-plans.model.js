/** UYGULANDI: system.maintenance_plans Model.init eşdeğeri. Tabloyu yalnız migration 20261213000100-maintenance oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Periyodik bakım planı (K-106).
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "maintenance_plans",
  "model": "MaintenancePlan",
  "purpose": "Tezgâh başına periyodik bakım planı: gün aralığı ve sıradaki tarih; planlı emir tamamlanınca tarih ileri alınır (K-106)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "machine_id", "type": "bigint", "nullable": false},
    {"name": "name", "type": "text", "nullable": false},
    {"name": "interval_days", "type": "integer", "nullable": false},
    {"name": "next_due_on", "type": "date", "nullable": false},
    {"name": "instructions", "type": "text", "nullable": true},
    {"name": "active", "type": "boolean", "nullable": false}
  ],
  "relations": [
    {"field": "machine_id", "target": "system.machines", "onDelete": "RESTRICT"}
  ],
  "constraints": ["(machine_id, lower(name)) tekil", "interval_days 1–3650"],
  "migration": "20261213000100-maintenance.js",
  "modelPath": "backend/src/models/system-maintenance-plans.model.js",
  "ownerModules": ["machines"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.MaintenancePlan) return sequelize.models.MaintenancePlan;
 return sequelize.define('MaintenancePlan',{...commonAttributes(),
  machine_id:{type:DataTypes.BIGINT,allowNull:false},name:{type:DataTypes.TEXT,allowNull:false},
  interval_days:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:3650}},next_due_on:{type:DataTypes.DATEONLY,allowNull:false},
  instructions:{type:DataTypes.TEXT,allowNull:true},active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'system',tableName:'maintenance_plans',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
