/** UYGULANDI: stock.issues Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Malzeme çıkış fişi (MCF-YYYY-NNNN): tahsisten, lot ve adet.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "issues",
  "model": "StockIssue",
  "purpose": "Malzeme çıkış fişi (MCF-YYYY-NNNN): tahsisten, lot ve adet",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "reservation_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "work_order_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "lot_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "issued_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "received_by",
      "type": "text",
      "nullable": true
    },
    {
      "name": "received_by_staff_id",
      "type": "bigint",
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
      "field": "reservation_id",
      "target": "stock.reservations",
      "onDelete": "RESTRICT"
    },
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "onDelete": "RESTRICT"
    },
    {
      "field": "lot_id",
      "target": "stock.lots",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "Kısıtlar migration'da (CHECK, UNIQUE)"
  ],
  "source": "Firma mimari belgesi Bölüm 07–08; K-079…K-082",
  "modelPath": "backend/src/models/stock-issues.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.StockIssue) return sequelize.models.StockIssue;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('StockIssue',{id:{type:DataTypes.BIGINT,primaryKey:true,autoIncrement:true},created_by:i(true),
  number:t(false),reservation_id:i(false),work_order_id:i(false),lot_id:i(false),quantity:d(false),issued_on:{type:DataTypes.DATEONLY,allowNull:false},received_by:t(true),received_by_staff_id:i(true),notes:t(true),
 },{sequelize,schema:'stock',tableName:'issues',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:false});
}
