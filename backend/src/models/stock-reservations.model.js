/** UYGULANDI: stock.reservations Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// İş emrine malzeme tahsisi: lot, adet, çıkışı yapılan adet; etkin / verildi / iptal.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "reservations",
  "model": "Reservation",
  "purpose": "İş emrine malzeme tahsisi: lot, adet, çıkışı yapılan adet; etkin / verildi / iptal",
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
    {"name": "request_id", "type": "bigint", "nullable": true},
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
      "name": "issued_quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "released_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "release_reason",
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
      "field": "lot_id",
      "target": "stock.lots",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "Kısıtlar migration'da (CHECK, UNIQUE)"
  ],
  "source": "Firma mimari belgesi Bölüm 07–08; K-079…K-082",
  "modelPath": "backend/src/models/stock-reservations.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Reservation) return sequelize.models.Reservation;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('Reservation',{...commonAttributes(),
  work_order_id:i(false),lot_id:i(false),request_id:i(true),quantity:d(false),issued_quantity:{type:DataTypes.DECIMAL(18,4),allowNull:false,defaultValue:'0'},
  status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'active',validate:{isIn:[['active','issued','released']]}},notes:t(true),released_at:{type:DataTypes.DATE,allowNull:true},release_reason:t(true),
 },{sequelize,schema:'stock',tableName:'reservations',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
