/** UYGULANDI: stock.movements Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Hareket defteri (salt ekleme): kabul +, çıkış −, iade +, düzeltme ±.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "movements",
  "model": "StockMovement",
  "purpose": "Hareket defteri (salt ekleme): kabul +, çıkış −, iade +, düzeltme ±",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "lot_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "item_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "work_order_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "issue_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "lot_id",
      "target": "stock.lots",
      "onDelete": "RESTRICT"
    },
    {
      "field": "item_id",
      "target": "stock.items",
      "onDelete": "RESTRICT"
    },
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "issue_id",
      "target": "stock.issues",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "Kısıtlar migration'da (CHECK, UNIQUE)"
  ],
  "source": "Firma mimari belgesi Bölüm 07–08; K-079…K-082",
  "modelPath": "backend/src/models/stock-movements.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.StockMovement) return sequelize.models.StockMovement;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('StockMovement',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),
  lot_id:i(false),item_id:i(false),kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['receipt','issue','return','adjustment','transfer_out','transfer_in','scrap']]}},quantity:d(false),
  work_order_id:i(true),issue_id:i(true),reason:t(true),
 },{sequelize,schema:'stock',tableName:'movements',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
