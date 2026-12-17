/** UYGULANDI: stock.locations Model.init eşdeğeri. Tabloyu yalnız migration 20261125000100-stock-core oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Raf: kod, ad, kapasite (adet).
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "locations",
  "model": "StockLocation",
  "purpose": "Raf: kod, ad, kapasite (adet); doluluk oranı için",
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
      "nullable": true
    },
    {
      "name": "capacity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "UNIQUE code",
    "capacity > 0"
  ],
  "source": "Kullanıcı isteği 25 Kasım 2026; K-083",
  "modelPath": "backend/src/models/stock-locations.model.js",
  "ownerModules": [
    "stock"
  ],
  "migration": "20261125000100-stock-core.js"
});
// Modeli bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.StockLocation) return sequelize.models.StockLocation;
 return sequelize.define('StockLocation',{...commonAttributes(),
  warehouse_id:{type:DataTypes.BIGINT,allowNull:true},
  code:{type:DataTypes.TEXT,allowNull:false},name:{type:DataTypes.TEXT,allowNull:true},capacity:{type:DataTypes.DECIMAL(18,4),allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'stock',tableName:'locations',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
