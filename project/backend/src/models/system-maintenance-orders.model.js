/** UYGULANDI: system.maintenance_orders Model.init eşdeğeri. Tabloyu yalnız migration 20261213000100-maintenance oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Planlı bakım ve arıza emri (K-106).
export const MAINTENANCE_ORDER_STATUSES=Object.freeze(['open','in_progress','completed','approved','cancelled']);
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "maintenance_orders",
  "model": "MaintenanceOrder",
  "purpose": "Planlı bakım ve arıza emri (BKM-2026-0001): açık → devam ediyor → tamamlandı → onaylandı; açıkken / sürerken iptal (K-106)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "number", "type": "text", "nullable": false},
    {"name": "kind", "type": "text", "nullable": false},
    {"name": "status", "type": "text", "nullable": false},
    {"name": "machine_id", "type": "bigint", "nullable": false},
    {"name": "plan_id", "type": "bigint", "nullable": true},
    {"name": "due_on", "type": "date", "nullable": true},
    {"name": "description", "type": "text", "nullable": false},
    {"name": "opened_at", "type": "time", "nullable": false},
    {"name": "started_at", "type": "time", "nullable": true},
    {"name": "started_by", "type": "bigint", "nullable": true},
    {"name": "completed_at", "type": "time", "nullable": true},
    {"name": "completed_by", "type": "bigint", "nullable": true},
    {"name": "work_done", "type": "text", "nullable": true},
    {"name": "duration_minutes", "type": "integer", "nullable": true},
    {"name": "approved_at", "type": "time", "nullable": true},
    {"name": "approved_by", "type": "bigint", "nullable": true},
    {"name": "cancelled_at", "type": "time", "nullable": true},
    {"name": "cancelled_by", "type": "bigint", "nullable": true},
    {"name": "cancel_reason", "type": "text", "nullable": true}
  ],
  "relations": [
    {"field": "machine_id", "target": "system.machines", "onDelete": "RESTRICT"},
    {"field": "plan_id", "target": "system.maintenance_plans", "onDelete": "RESTRICT"},
    {"field": "started_by", "target": "system.users", "onDelete": "RESTRICT"},
    {"field": "completed_by", "target": "system.users", "onDelete": "RESTRICT"},
    {"field": "approved_by", "target": "system.users", "onDelete": "RESTRICT"},
    {"field": "cancelled_by", "target": "system.users", "onDelete": "RESTRICT"}
  ],
  "constraints": ["number tekil", "planned ⇔ plan_id ve due_on dolu", "durum alanları tutarlı", "plan başına tek açık / süren emir"],
  "migration": "20261213000100-maintenance.js",
  "modelPath": "backend/src/models/system-maintenance-orders.model.js",
  "ownerModules": ["machines"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.MaintenanceOrder) return sequelize.models.MaintenanceOrder;
 const text=allowNull=>({type:DataTypes.TEXT,allowNull}), time={type:DataTypes.DATE,allowNull:true}, user={type:DataTypes.BIGINT,allowNull:true};
 return sequelize.define('MaintenanceOrder',{...commonAttributes(),
  number:text(false),kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['planned','breakdown']]}},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[MAINTENANCE_ORDER_STATUSES]}},
  machine_id:{type:DataTypes.BIGINT,allowNull:false},plan_id:{type:DataTypes.BIGINT,allowNull:true},due_on:{type:DataTypes.DATEONLY,allowNull:true},
  description:text(false),opened_at:{type:DataTypes.DATE,allowNull:false},started_at:time,started_by:user,completed_at:time,completed_by:user,
  work_done:text(true),duration_minutes:{type:DataTypes.INTEGER,allowNull:true,validate:{min:1,max:100000}},approved_at:time,approved_by:user,
  cancelled_at:time,cancelled_by:user,cancel_reason:text(true),
  // Duruş nedeni (K-117; migration 20261218000600): yalnız arızada.
  downtime_reason_id:{type:DataTypes.BIGINT,allowNull:true},
 },{sequelize,schema:'system',tableName:'maintenance_orders',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
