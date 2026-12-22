/** UYGULANDI: mes.downtime_logs Model.init eşdeğeri. Tabloyu yalnız migration 20261222000400-downtime-logs.js oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Duruş kaydının kaynağı ve kapanış şekli (migration CHECK listeleriyle aynı).
export const DOWNTIME_SOURCES=Object.freeze(['shop_floor','office','maintenance']);
export const DOWNTIME_END_SOURCES=Object.freeze(['shop_floor','office','maintenance','operation_start']);
// Tezgâh duruş aralığı ve nedeni (Adım 40, K-126).
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "downtime_logs",
  "model": "DowntimeLog",
  "purpose": "Tezgâh duruş aralığı ve nedeni: tablet (PIN), ofis (geçmişe kayıt / düzeltme) veya bakım emri açar; tezgâh başına tek açık duruş, aralıklar üst üste binmez (K-126)",
  "phase": "V1",
  "status": "MODEL_VE_MIGRATION_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "machine_id", "type": "bigint", "nullable": false},
    {"name": "reason_id", "type": "bigint", "nullable": false},
    {"name": "source", "type": "text", "nullable": false},
    {"name": "note", "type": "text", "nullable": true},
    {"name": "started_at", "type": "time", "nullable": false},
    {"name": "started_by_staff_id", "type": "bigint", "nullable": true},
    {"name": "ended_at", "type": "time", "nullable": true},
    {"name": "ended_by_staff_id", "type": "bigint", "nullable": true},
    {"name": "end_source", "type": "text", "nullable": true},
    {"name": "maintenance_order_id", "type": "bigint", "nullable": true}
  ],
  "relations": [
    {"field": "machine_id", "target": "system.machines", "onDelete": "RESTRICT"},
    {"field": "reason_id", "target": "system.downtime_reasons", "onDelete": "RESTRICT"},
    {"field": "started_by_staff_id", "target": "system.staff", "onDelete": "RESTRICT"},
    {"field": "ended_by_staff_id", "target": "system.staff", "onDelete": "RESTRICT"},
    {"field": "maintenance_order_id", "target": "system.maintenance_orders", "onDelete": "RESTRICT"}
  ],
  "constraints": ["ended_at > started_at", "kapanış alanları birlikte", "bakım kaynağı ⇔ bakım emri", "tezgâhta aralıklar üst üste binmez (EXCLUDE gist)",
   "tezgâh başına tek açık duruş"],
  "source": "K-126",
  "migration": "20261222000400-downtime-logs.js",
  "modelPath": "backend/src/models/mes-downtime-logs.model.js",
  "ownerModules": ["mes"]
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz).
export function defineModel(sequelize) {
 if(sequelize.models.DowntimeLog) return sequelize.models.DowntimeLog;
 const id=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('DowntimeLog',{...commonAttributes(),
  machine_id:id(false),reason_id:id(false),
  source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[DOWNTIME_SOURCES]}},
  note:{type:DataTypes.TEXT,allowNull:true},
  started_at:{type:DataTypes.DATE,allowNull:false},started_by_staff_id:id(true),
  ended_at:{type:DataTypes.DATE,allowNull:true},ended_by_staff_id:id(true),
  end_source:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[DOWNTIME_END_SOURCES]}},
  maintenance_order_id:id(true),
 },{sequelize,schema:'mes',tableName:'downtime_logs',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
