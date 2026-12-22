/** UYGULANDI: sales.returns Model.init eşdeğeri. Tabloyu yalnız migration 20261218000400-sales-returns oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Müşteri iadesi (K-115).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "returns",
  "model": "SalesReturn",
  "purpose": "Müşteri iadesi: sevk edilmiş sevkiyattan dönen adet (IAD-YYYY-NNNN); giriş kalite teslim alır, UYG ('customer_return') açılır, UYG kapanınca kapanır (K-115)",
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
    { "name": "number", "type": "text", "nullable": false },
    { "name": "shipment_id", "type": "bigint", "nullable": false },
    { "name": "quantity", "type": "numeric(18,4)", "nullable": false },
    { "name": "reason", "type": "text", "nullable": false },
    { "name": "customer_reference", "type": "text", "nullable": true },
    { "name": "status", "type": "text", "nullable": false },
    { "name": "received_on", "type": "date", "nullable": true },
    { "name": "received_at", "type": "timestamptz", "nullable": true },
    { "name": "received_by_staff_id", "type": "bigint", "nullable": true },
    { "name": "receive_note", "type": "text", "nullable": true },
    { "name": "nonconformance_id", "type": "bigint", "nullable": true },
    { "name": "closed_at", "type": "timestamptz", "nullable": true },
    { "name": "closed_by", "type": "bigint", "nullable": true },
    { "name": "cancelled_at", "type": "timestamptz", "nullable": true },
    { "name": "cancelled_by", "type": "bigint", "nullable": true },
    { "name": "cancel_reason", "type": "text", "nullable": true }
  ],
  "relations": [
    { "field": "shipment_id", "target": "sales.shipments", "onDelete": "RESTRICT" },
    { "field": "received_by_staff_id", "target": "system.staff", "onDelete": "RESTRICT" },
    { "field": "nonconformance_id", "target": "quality.nonconformances", "onDelete": "RESTRICT" },
    { "field": "closed_by", "target": "system.users", "onDelete": "RESTRICT" },
    { "field": "cancelled_by", "target": "system.users", "onDelete": "RESTRICT" }
  ],
  "migration": "20261218000400-sales-returns.js",
  "modelPath": "backend/src/models/sales-returns.model.js",
  "ownerModules": [
    "sales"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.SalesReturn) return sequelize.models.SalesReturn;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), at=allowNull=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('SalesReturn',{...commonAttributes(),
  number:t(false),shipment_id:i(false),quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},reason:t(false),customer_reference:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'registered',validate:{isIn:[['registered','received','closed','cancelled']]}},
  received_on:{type:DataTypes.DATEONLY,allowNull:true},received_at:at(true),received_by_staff_id:i(true),receive_note:t(true),nonconformance_id:i(true),
  closed_at:at(true),closed_by:i(true),cancelled_at:at(true),cancelled_by:i(true),cancel_reason:t(true),
 },{sequelize,schema:'sales',tableName:'returns',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
