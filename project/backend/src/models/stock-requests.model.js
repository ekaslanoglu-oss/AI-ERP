/** UYGULANDI: stock.requests Model.init eşdeğeri. Tabloyu yalnız migration 20261125000200-stock-requests oluşturur. */
import { DataTypes } from 'sequelize';
import { commonAttributes } from './identity-common.js';
// Malzeme çıkış isteği.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "requests",
  "model": "StockRequest",
  "purpose": "Malzeme çıkış isteği: iş emri, malzeme, adet, ihtiyaç tarihi",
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
      "name": "work_order_id",
      "type": "bigint",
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
      "name": "closed_at",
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
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "item_id",
      "target": "stock.items",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "durum ile kapanış / iptal alanları tutarlı (CHECK)"
  ],
  "source": "Firma mimari belgesi Bölüm 05/08 stock.request; K-085",
  "modelPath": "backend/src/models/stock-requests.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000200-stock-requests.js"
});
export function defineModel(sequelize) {
 if(sequelize.models.StockRequest) return sequelize.models.StockRequest;
 return sequelize.define('StockRequest',{...commonAttributes(),
  work_order_id:{type:DataTypes.BIGINT,allowNull:false},item_id:{type:DataTypes.BIGINT,allowNull:false},quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  needed_by:{type:DataTypes.DATEONLY,allowNull:false},notes:{type:DataTypes.TEXT,allowNull:true},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'open',validate:{isIn:[['open','closed','cancelled']]}},
  closed_at:{type:DataTypes.DATE,allowNull:true},cancelled_at:{type:DataTypes.DATE,allowNull:true},cancel_reason:{type:DataTypes.TEXT,allowNull:true},
 },{sequelize,schema:'stock',tableName:'requests',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
