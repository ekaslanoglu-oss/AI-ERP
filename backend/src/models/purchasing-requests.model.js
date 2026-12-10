/** UYGULANDI: purchasing.requests Model.init eşdeğeri. Tabloyu yalnız migration 20261125000400-purchase-requests oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Satın alma talebi.
export const modelPlan = Object.freeze({
  "schema": "purchasing",
  "table": "requests",
  "model": "PurchaseRequest",
  "purpose": "Satın alma talebi (ST-YYYY-NNNN): eksik malzeme, sipariş bilgisi, teslim",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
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
      "name": "item_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "needed_by",
      "type": "date",
      "nullable": true
    },
    {
      "name": "stock_request_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "work_order_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "source",
      "type": "text",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "supplier_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "order_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "ordered_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "expected_on",
      "type": "date",
      "nullable": true
    },
    {
      "name": "ordered_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "received_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancelled_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "cancel_reason",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "item_id",
      "target": "stock.items",
      "onDelete": "RESTRICT"
    },
    {
      "field": "stock_request_id",
      "target": "stock.requests",
      "onDelete": "RESTRICT"
    },
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "UNIQUE number",
    "çıkış isteği başına iptal edilmemiş tek talep (kısmi tekil indeks)",
    "durum ile sipariş / teslim / iptal alanları tutarlı"
  ],
  "source": "Firma mimari belgesi Bölüm 08–09; K-087",
  "modelPath": "backend/src/models/purchasing-requests.model.js",
  "ownerModules": [
    "purchasing"
  ],
  "migration": "20261125000400-purchase-requests.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.PurchaseRequest) return sequelize.models.PurchaseRequest;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), day=allowNull=>({type:DataTypes.DATEONLY,allowNull});
 return sequelize.define('PurchaseRequest',{...commonAttributes(),
  number:t(false),item_id:i(false),quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},needed_by:day(true),stock_request_id:i(true),work_order_id:i(true),
  source:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['auto','transfer']]}},notes:t(true),
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','ordered','received','cancelled']]}},supplier_id:i(true),order_no:t(true),
  ordered_on:day(true),expected_on:day(true),ordered_by:i(true),received_at:{type:DataTypes.DATE,allowNull:true},cancelled_at:{type:DataTypes.DATE,allowNull:true},cancel_reason:t(true),
 },{sequelize,schema:'purchasing',tableName:'requests',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
