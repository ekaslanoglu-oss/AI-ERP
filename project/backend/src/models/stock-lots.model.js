/** UYGULANDI: stock.lots Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Mal kabul lotu: GKK no, lot / heat no, sertifika, tedarikçi, irsaliye, adet, raf; karantina → serbest / ret.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "lots",
  "model": "Lot",
  "purpose": "Mal kabul lotu: GKK no, lot / heat no, sertifika, tedarikçi, irsaliye, adet, raf; karantina → serbest / ret",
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
      "name": "item_id",
      "type": "bigint",
      "nullable": false
    },
    {
      "name": "gkk_number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "lot_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "heat_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "certificate_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "supplier_id",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "waybill_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "received_on",
      "type": "date",
      "nullable": false
    },
    {
      "name": "received_quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "location_id",
      "type": "bigint",
      "nullable": true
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
      "name": "decision_note",
      "type": "text",
      "nullable": true
    },
    {
      "name": "decided_at",
      "type": "timestamptz",
      "nullable": true
    },
    {
      "name": "decided_by",
      "type": "bigint",
      "nullable": true
    },
    {
      "name": "decided_by_staff_id",
      "type": "bigint",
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
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "onDelete": "RESTRICT"
    },
    {
      "field": "decided_by_staff_id",
      "target": "system.staff",
      "onDelete": "RESTRICT"
    }
  ],
  "constraints": [
    "Kısıtlar migration'da (CHECK, UNIQUE)"
  ],
  "source": "Firma mimari belgesi Bölüm 07–08; K-079…K-082",
  "modelPath": "backend/src/models/stock-lots.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.Lot) return sequelize.models.Lot;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('Lot',{...commonAttributes(),
  item_id:i(false),gkk_number:t(false),lot_no:t(false),heat_no:t(true),certificate_no:t(true),supplier_id:i(true),purchase_request_id:i(true),purchase_order_line_id:i(true),waybill_no:t(true),received_on:{type:DataTypes.DATEONLY,allowNull:false},
  received_quantity:d(false),location_id:i(true),notes:t(true),status:{type:DataTypes.TEXT,allowNull:false,defaultValue:'quarantine',validate:{isIn:[['quarantine','released','rejected','held']]}},
  decision_note:t(true),decided_at:{type:DataTypes.DATE,allowNull:true},decided_by:i(true),decided_by_staff_id:i(true),
 },{sequelize,schema:'stock',tableName:'lots',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
