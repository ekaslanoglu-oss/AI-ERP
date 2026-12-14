/** UYGULANDI: purchasing.order_lines Model.init eşdeğeri. Tabloyu yalnız migration 20261207000100-purchase-orders oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma siparişi kalemi.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "order_lines",
  "model": "PurchaseOrderLine",
  "purpose": "Satın alma siparişi kalemi: tür (malzeme / hazır parça / fason / dış proses / hizmet), malzeme kartı veya iş emri adımı veya açıklama, adet, gerçekleşen fiyat, isteğe bağlı talep (K-099, K-110, K-111)",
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
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "item_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "work_order_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "operation_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "description",
      "type": "text",
      "nullable": true
    },
    {
      "name": "material_from",
      "type": "text",
      "nullable": true
    },
    {
      "name": "completed_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "completed_by",
      "type": "bigint",
      "nullable": true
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
      "nullable": true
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
    },
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "onDelete": "RESTRICT"
    },
    {
      "field": "completed_by",
      "target": "system.users",
      "onDelete": "RESTRICT"
    }
  ],
  "migration": "20261207000100-purchase-orders.js; unit_price NULL: 20261214000200-purchase-order-optional-price.js; kalem türü: 20261214000300-purchase-order-line-kinds.js",
  "modelPath": "backend/src/models/purchasing-order-lines.model.js",
  "ownerModules": [
    "purchasing"
  ]
});
export function defineModel(sequelize) {
 if(sequelize.models.PurchaseOrderLine) return sequelize.models.PurchaseOrderLine;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull});
 return sequelize.define('PurchaseOrderLine',{...commonAttributes(),
  order_id:i(false),line_no:{type:DataTypes.INTEGER,allowNull:false,validate:{min:1,max:100}},
  kind:{type:DataTypes.TEXT,allowNull:false,defaultValue:'material',validate:{isIn:[['material','part','subcontract','external_process','service']]}},
  item_id:i(true),work_order_id:i(true),operation_id:i(true),description:t(true),material_from:{type:DataTypes.TEXT,allowNull:true,validate:{isIn:[['ours','supplier']]}},
  completed_at:{type:DataTypes.DATE,allowNull:true},completed_by:i(true),request_id:i(true),
  request_link_active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  unit_price:{type:DataTypes.DECIMAL(18,4),allowNull:true},expected_on:{type:DataTypes.DATEONLY,allowNull:true},notes:t(true),
 },{sequelize,schema:'purchasing',tableName:'order_lines',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
