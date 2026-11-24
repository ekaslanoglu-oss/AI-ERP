/** UYGULANDI: stock.items Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Malzeme kartı: kod, ad, tür, malzeme cinsi, boyut, birim adet, kritik stok.
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "items",
  "model": "StockItem",
  "purpose": "Malzeme kartı: kod, ad, tür, malzeme cinsi, boyut, birim adet, kritik stok",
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
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "material_grade",
      "type": "text",
      "nullable": true
    },
    {
      "name": "dimensions",
      "type": "text",
      "nullable": true
    },
    {
      "name": "unit",
      "type": "text",
      "nullable": false
    },
    {
      "name": "min_quantity",
      "type": "decimal",
      "nullable": true
    },
    {
      "name": "notes",
      "type": "text",
      "nullable": true
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "Kısıtlar migration'da (CHECK, UNIQUE)"
  ],
  "source": "Firma mimari belgesi Bölüm 07–08; K-079…K-082",
  "modelPath": "backend/src/models/stock-items.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.StockItem) return sequelize.models.StockItem;
 const t=allowNull=>({type:DataTypes.TEXT,allowNull}), i=allowNull=>({type:DataTypes.BIGINT,allowNull}), d=allowNull=>({type:DataTypes.DECIMAL(18,4),allowNull});
 return sequelize.define('StockItem',{...commonAttributes(),
  code:t(false),name:t(false),kind:{type:DataTypes.TEXT,allowNull:false,validate:{isIn:[['raw_material','cutting_tool','holder','consumable']]}},material_grade:t(true),
  dimensions:t(true),unit:{type:DataTypes.TEXT,allowNull:false,defaultValue:'adet'},min_quantity:d(true),notes:t(true),active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'stock',tableName:'items',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
