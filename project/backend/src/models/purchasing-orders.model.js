/** UYGULANDI: purchasing.orders Model.init eşdeğeri. Tabloyu yalnız migration 20261207000100-purchase-orders oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma siparişi.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "orders",
  "model": "PurchaseOrder",
  "purpose": "Satın alma siparişi (SAS-YYYY-NNNN): tedarikçi, para birimi, şartlar, onay/gönderim/teslim (K-099)",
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
    {
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "supplier_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "currency",
      "type": "text",
      "nullable": false
    },
    {
      "name": "supplier_reference",
      "type": "text",
      "nullable": true
    },
    {
      "name": "expected_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "payment_terms",
      "type": "text",
      "nullable": true
    },
    {
      "name": "delivery_terms",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "approved_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "approved_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "ordered_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "sent_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "sent_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "received_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "cancel_reason",
      "type": "text",
      "nullable": true
    },
    {
      "name": "requirements_set",
      "type": "boolean",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "onDelete": "RESTRICT"
    },
    {
      "field": "approved_by",
      "target": "system.users",
      "onDelete": "RESTRICT"
    },
    {
      "field": "sent_by",
      "target": "system.users",
      "onDelete": "RESTRICT"
    }
  ],
  "migration": "20261207000100-purchase-orders.js",
  "modelPath": "backend/src/models/purchasing-orders.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.PurchaseOrder) return sequelize.models.PurchaseOrder;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), day=allowNull=>({type:DataTypes.DATEONLY,allowNull}), at=allowNull=>({type:DataTypes.DATE,allowNull});
 return sequelize.define('PurchaseOrder',{...commonAttributes(),
  number:t(false),supplier_id:i(false),status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'draft',validate:{isIn:[['draft','approved','sent','received','cancelled']]}},
  currency:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['TRY','USD','EUR']]}},supplier_reference:t(true),expected_on:day(true),payment_terms:t(true),delivery_terms:t(true),notes:t(true),
  approved_at:at(true),approved_by:i(true),ordered_on:day(true),sent_at:at(true),sent_by:i(true),received_at:at(true),cancelled_at:at(true),cancel_reason:t(true),
  requirements_set:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false},
 },{sequelize,schema:'purchasing',tableName:'orders',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
