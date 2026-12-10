/** UYGULANDI: sales.material_prices Model.init eşdeğeri. Tabloyu yalnız migration 20261201000200-material-prices oluşturur. */
// Sequelize veri tipleri.
import { DataTypes } from 'sequelize';
// Ortak alanlar.
import { commonAttributes } from './identity-common.js';
// Katalogdaki tasarımın kopyası (çalışma zamanında kullanılmaz).
export const modelPlan = Object.freeze({
  "schema": "sales",
  "table": "material_prices",
  "model": "MaterialPrices",
  "purpose": "Malzeme fiyat listesi: yoğunluk ve kg fiyatı (TL); teklifte malzeme maliyeti ölçüden hesaplanır (K-098)",
  "phase": "V1",
  "status": "MODEL_UYGULANDI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": ["id","created_at","created_by","updated_at","updated_by","version"],
  "fields": [
    {"name": "name","type": "text","nullable": false},
    {"name": "standard","type": "text","nullable": true},
    {"name": "density","type": "numeric(8,4)","nullable": false},
    {"name": "kg_price","type": "numeric(14,4)","nullable": false},
    {"name": "active","type": "bool","nullable": false}
  ],
  "relations": [],
  "constraints": ["UNIQUE lower(name)"],
  "source": "K-098",
  "modelPath": "backend/src/models/sales-material-prices.model.js",
  "ownerModules": ["settings"],
  "migration": "20261201000200-material-prices.js"
});
// MaterialPrice modelini bağlantıya kaydeder (tablo oluşturmaz). NUMERIC değerler string olarak korunur.
export function defineModel(sequelize) {
 if(sequelize.models.MaterialPrice) return sequelize.models.MaterialPrice;
 return sequelize.define('MaterialPrice',{...commonAttributes(),
  name:{type:DataTypes.TEXT,allowNull:false},
  standard:{type:DataTypes.TEXT,allowNull:true},
  density:{type:DataTypes.DECIMAL(8,4),allowNull:false},
  kg_price:{type:DataTypes.DECIMAL(14,4),allowNull:false},
  active:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true},
 },{sequelize,schema:'sales',tableName:'material_prices',freezeTableName:true,timestamps:true,createdAt:'created_at',updatedAt:'updated_at'});
}
