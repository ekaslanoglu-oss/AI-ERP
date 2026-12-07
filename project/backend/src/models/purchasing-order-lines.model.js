/** UYGULANDI: purchasing.order_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261207000100-purchase-orders oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma siparişi kalemi.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "order_lines",
  "model": "PurchaseOrderLine",
  "purpose": "Satın alma siparişi kalemi: malzeme kartı, adet, birim fiyat, isteğe bağlı talep (K-099)",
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
      "name": "order_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "line_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "item_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "request_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "request_link_active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "numeric",
      "nullable": false
    },
    {
      "name": "unit_price",
      "type": "numeric",
      "nullable": false
    },
    {
      "name": "expected_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "order_id",
      "target": "purchasing.orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "item_id",
      "target": "stock.items",
      "onDelete": "RESTRICT"
    },
    {
      "field": "request_id",
      "target": "purchasing.requests",
      "onDelete": "RESTRICT"
    }
  ],
  "migration": "20261207000100-purchase-orders.js",
  "modelPath": "backend/src/models/purchasing-order-lines.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.PurchaseOrderLine) return sequelize.models.PurchaseOrderLine;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('PurchaseOrderLine',{...commonAttributes(),
  order_id:i(false),line_no:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:100}},item_id:i(false),request_id:i(true),
  request_link_active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  unit_price:{type:DataTypes.DECIMAL(18,4),allowNull:false},expected_on:{type:DataTypes.DATEONLY,allowNull:true},notes:t(true),
 },{sequelize,schema:'purchasing',tableName:'order_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
